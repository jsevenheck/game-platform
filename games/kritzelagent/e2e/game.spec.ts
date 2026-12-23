import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import type { RoomView } from '../core/src/types';

interface Session {
  contexts: BrowserContext[];
  pages: Page[];
}

async function createParty(page: Page, name: string): Promise<string> {
  await page.goto('/?tab=host');
  await page.getByLabel('Your Name').fill(name);
  await page.getByRole('button', { name: 'Create Party', exact: true }).click();
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
  return page.url().split('/party/')[1]?.split('/')[0] ?? '';
}

async function joinParty(page: Page, name: string, inviteCode: string): Promise<void> {
  await page.goto('/?tab=join');
  await page.getByLabel('Your Name').fill(name);
  await page.getByLabel('Invite Code').fill(inviteCode);
  await page.getByRole('button', { name: 'Join Party', exact: true }).click();
  await page.waitForURL(/\/party\/[A-Z0-9]+/);
}

async function createSession(
  browser: Browser,
  observePage?: (page: Page) => void,
  playerCount = 5,
  contextOptions?: BrowserContextOptions
): Promise<Session> {
  const contexts = await Promise.all(
    Array.from({ length: playerCount }, () => browser.newContext(contextOptions))
  );
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  pages.forEach((page) => observePage?.(page));
  const inviteCode = await createParty(pages[0]!, 'Jona');
  await Promise.all(
    pages.slice(1).map((page, index) => joinParty(page, `Spieler ${index + 2}`, inviteCode))
  );
  await expect(pages[0]!.getByRole('heading', { name: `Players (${playerCount})` })).toBeVisible();
  return { contexts, pages };
}

async function closeSession(session: Session): Promise<void> {
  await Promise.all(
    session.contexts.map(async (context) => {
      try {
        await context.close();
      } catch {
        // Playwright may already have disposed a context after a timeout.
      }
    })
  );
}

async function launchGame(session: Session): Promise<void> {
  const host = session.pages[0]!;
  await host.getByRole('button', { name: /Kritzelagent 5–12 players/ }).click();
  await host.getByRole('button', { name: 'Launch Game' }).click();
  await Promise.all(
    session.pages.map((page) => page.waitForURL(/\/game\/kritzelagent/, { timeout: 20_000 }))
  );
  await Promise.all(
    session.pages.map((page) => expect(page.getByTestId('kritzelagent-lobby')).toBeVisible())
  );
}

async function drawStroke(page: Page, steps = 2): Promise<void> {
  const notice = page.getByRole('dialog', { name: 'Your turn to draw!' });
  await expect(notice).toBeVisible();
  const start = notice.getByRole('button', { name: 'Start drawing' });
  await expect(start).toBeFocused();
  await start.press('Tab');
  await expect(start).toBeFocused();
  await start.click();
  await expect(notice).not.toBeVisible();
  const canvas = page.getByRole('img', { name: 'Shared doodle canvas' });
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  const box = bounds!;
  if (steps > 80) {
    await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.25);
    await expect(page.getByText('Invalid stroke.', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Your turn: draw exactly one stroke.')).toBeVisible();
    await expect(notice).not.toBeVisible();
  }
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.75, {
    steps,
  });
  await page.mouse.up();
}

async function completeDrawing(session: Session): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    let activePage: Page | undefined;
    // The next player's page switches only after the room update arrived, so a
    // single pass over the pages can look at it a moment too early.
    await expect
      .poll(
        async () => {
          for (const page of session.pages) {
            if (await page.getByText('Your turn: draw exactly one stroke.').isVisible()) {
              activePage = page;
              return true;
            }
          }
          return false;
        },
        { message: `active page for turn ${turn + 1}` }
      )
      .toBe(true);
    // Exercise a realistic long gesture (>80 pointer samples), not only a two-point line.
    await drawStroke(activePage!, turn === 0 ? 160 : 2);
    await expect(activePage!.getByText('Invalid stroke.', { exact: true })).toHaveCount(0);
    await expect(activePage!.getByText('Your turn: draw exactly one stroke.')).not.toBeVisible();
  }
  await Promise.all(
    session.pages.map((page) => expect(page.getByTestId('kritzelagent-voting')).toBeVisible())
  );
}

test.describe('Kritzelagent game', () => {
  test(
    'keeps accepted mobile drawing and continues after the drawer reconnects',
    { tag: '@webkit-smoke' },
    async ({ browser, browserName }) => {
      const rooms = new Map<Page, RoomView>();
      const session = await createSession(
        browser,
        (page) => {
          page.on('websocket', (socket) =>
            socket.on('framereceived', ({ payload }) => {
              const prefix = '42/g/kritzelagent,';
              if (typeof payload !== 'string' || !payload.startsWith(prefix)) return;
              const [event, room] = JSON.parse(payload.slice(prefix.length));
              if (event === 'roomUpdate') rooms.set(page, room);
            })
          );
        },
        5,
        { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      );
      const [host] = session.pages;
      const notice = (page: Page) => page.getByRole('dialog', { name: 'Your turn to draw!' });
      const activeDrawer = async () => {
        let active: Page[] = [];
        await expect
          .poll(async () => {
            const visible = await Promise.all(
              session.pages.map((page) => notice(page).isVisible())
            );
            active = session.pages.filter((_, index) => visible[index]);
            return active.length;
          })
          .toBe(1);
        return active[0]!;
      };
      const draw = async (page: Page) => {
        await notice(page).getByRole('button', { name: 'Start drawing' }).tap();
        const canvas = page.getByRole('img', { name: 'Shared doodle canvas' });
        await canvas.scrollIntoViewIfNeeded();
        const box = (await canvas.boundingBox())!;
        const point = (fraction: number) => ({
          x: Math.round(box.x + box.width * fraction),
          y: Math.round(box.y + box.height * fraction),
        });
        if (browserName === 'chromium') {
          const input = await page.context().newCDPSession(page);
          try {
            await input.send('Input.dispatchTouchEvent', {
              type: 'touchStart',
              touchPoints: [point(0.25)],
            });
            for (const fraction of [0.4, 0.6, 0.75]) {
              await input.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [point(fraction)],
              });
            }
            await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          } finally {
            await input.detach();
          }
        } else {
          // Playwright exposes touch taps, but not a WebKit touch drag. Use a real pointer drag.
          const start = point(0.25);
          const end = point(0.75);
          await page.mouse.move(start.x, start.y);
          await page.mouse.down();
          await page.mouse.move(end.x, end.y, { steps: 5 });
          await page.mouse.up();
        }
      };
      try {
        await launchGame(session);
        await host!.getByRole('button', { name: 'Start game', exact: true }).tap();
        const first = await activeDrawer();
        const witness = session.pages.find((page) => page !== first)!;
        await expect
          .poll(() => rooms.get(witness)?.players.filter((p) => p.connected).length)
          .toBe(5);
        // All five are connected in the lobby already, so also wait until the
        // started round has reached this page.
        await expect.poll(() => rooms.get(witness)?.activePlayerId).toBeTruthy();
        const firstId = rooms.get(witness)!.activePlayerId;
        await draw(first);
        await expect.poll(() => rooms.get(witness)?.strokes.length).toBe(1);
        const stroke = rooms.get(witness)!.strokes[0];
        expect(stroke!.points.length).toBeGreaterThanOrEqual(2);
        const matchUrl = first.url();
        rooms.delete(first);
        await first.goto('about:blank');
        await expect
          .poll(() => rooms.get(witness)?.players.find((p) => p.id === firstId)?.connected)
          .toBe(false);
        await first.goto(matchUrl);
        await expect
          .poll(() => rooms.get(witness)?.players.find((p) => p.id === firstId)?.connected)
          .toBe(true);
        await expect.poll(() => rooms.get(first)?.strokes).toEqual([stroke]);
        await expect(first.getByRole('img', { name: 'Shared doodle canvas' })).toBeVisible();
        const next = await activeDrawer();
        expect(next).not.toBe(first);
        await draw(next);
        await expect.poll(() => rooms.get(first)?.strokes.length).toBe(2);
        expect(rooms.get(first)!.strokes[0]).toEqual(stroke);
      } finally {
        await closeSession(session);
      }
    }
  );

  test('finishes voting when only one participant and a resumed spectator remain', async ({
    browser,
  }) => {
    let room: RoomView | undefined;
    const session = await createSession(
      browser,
      (page) => {
        page.on('websocket', (socket) =>
          socket.on('framereceived', ({ payload }) => {
            const prefix = '42/g/kritzelagent,';
            if (typeof payload !== 'string' || !payload.startsWith(prefix)) return;
            const packet = JSON.parse(payload.slice(prefix.length));
            if (packet[0] === 'roomUpdate') room = packet[1];
          })
        );
      },
      6
    );
    try {
      await launchGame(session);
      const spectator = session.pages[5]!;
      const url = spectator.url();
      await spectator.goto('about:blank');
      await expect.poll(() => room?.players.filter((p) => p.connected).length).toBe(5);
      await session.pages[0]!.getByRole('button', { name: 'Start game', exact: true }).click();
      await expect.poll(() => room?.phase).toBe('drawing');
      await spectator.goto(url);
      await expect.poll(() => room?.players.filter((p) => p.connected).length).toBe(6);
      expect(room!.players.find((p) => p.name === 'Spieler 6')?.participating).toBe(false);
      await completeDrawing(session);
      await Promise.all(session.contexts.slice(1, 5).map((context) => context.close()));
      await expect(session.pages[0]!.getByTestId('kritzelagent-reveal')).toBeVisible({
        // Voters who dropped get ten seconds to come back before the vote moves on.
        timeout: 15_000,
      });
      await expect(spectator.getByTestId('kritzelagent-reveal')).toBeVisible();
      expect(room!.voteCounts.every((entry) => entry.votes === 0)).toBe(true);
      expect(room!.revealedTopic).not.toBeNull();
    } finally {
      await closeSession(session);
    }
  });

  test('submits closed excursions with stationary tails and aliasing loops using native pointer input', async ({
    browser,
  }) => {
    test.slow();
    const submitted: Array<Array<{ x: number; y: number }>> = [];
    // Observe before party entry: Socket.IO multiplexes the later game
    // namespace onto the already-open party transport.
    const session = await createSession(browser, (page) => {
      page.on('websocket', (socket) => {
        socket.on('framesent', ({ payload }) => {
          const text = String(payload);
          const start = text.indexOf('[');
          if (start < 0) return;
          try {
            const message = JSON.parse(text.slice(start));
            if (message[0] === 'submitStroke') submitted.push(message[1].points);
          } catch {
            /* Other Engine.IO frames are not action payloads. */
          }
        });
      });
    });
    try {
      await launchGame(session);
      await session.pages[0]!.getByRole('button', { name: 'Start game' }).click();
      for (const pattern of ['stationary-tail', 'alternating-loops']) {
        const noticeFor = (page: Page) => page.getByRole('dialog', { name: 'Your turn to draw!' });
        await expect
          .poll(
            async () =>
              (await Promise.all(session.pages.map((page) => noticeFor(page).isVisible()))).filter(
                Boolean
              ).length
          )
          .toBe(1);
        const active = (
          await Promise.all(
            session.pages.map(async (page) => ((await noticeFor(page).isVisible()) ? page : null))
          )
        ).find((page): page is Page => page !== null)!;
        await noticeFor(active).getByRole('button', { name: 'Start drawing' }).click();
        const bounds = (await active
          .getByRole('img', { name: 'Shared doodle canvas' })
          .boundingBox())!;
        const move = (fraction: number) =>
          active.mouse.move(
            bounds.x + bounds.width * fraction,
            bounds.y + bounds.height * fraction
          );
        await move(0.1);
        await active.mouse.down();
        if (pattern === 'stationary-tail') {
          for (let index = 0; index < 10; index += 1) await move(0.9);
          for (let index = 0; index < 1200; index += 1) await move(0.1);
        } else {
          for (let index = 0; index < 79; index += 1) {
            await move(0.9);
            await move(0.1);
          }
        }
        const before = submitted.length;
        await active.mouse.up();
        await expect.poll(() => submitted.length).toBe(before + 1);
        const points = submitted.at(-1)!;
        expect(points.length).toBeLessThanOrEqual(80);
        expect(points.length).toBeGreaterThanOrEqual(3);
        expect(points[0]!.x).toBeCloseTo(points.at(-1)!.x, 2);
        expect(points[0]!.y).toBeCloseTo(points.at(-1)!.y, 2);
        expect(
          Math.max(...points.map((point) => point.x)) - Math.min(...points.map((point) => point.x))
        ).toBeGreaterThan(0.6);
        await expect(active.getByText('Your turn: draw exactly one stroke.')).not.toBeVisible();
        await expect(active.getByText('Invalid stroke.', { exact: true })).toHaveCount(0);
      }
    } finally {
      await closeSession(session);
    }
  });

  test('announces a turn on a narrow screen and dismisses with Escape', async ({ browser }) => {
    const session = await createSession(browser);
    try {
      await launchGame(session);
      await session.pages[0]!.getByRole('button', { name: 'Start game' }).click();
      const noticeFor = (page: Page) => page.getByRole('dialog', { name: 'Your turn to draw!' });
      await expect
        .poll(async () => {
          const visible = await Promise.all(
            session.pages.map((page) => noticeFor(page).isVisible())
          );
          return visible.filter(Boolean).length;
        })
        .toBe(1);
      const active = (
        await Promise.all(
          session.pages.map(async (page) => ((await noticeFor(page).isVisible()) ? page : null))
        )
      ).find((page): page is Page => page !== null)!;
      await active.setViewportSize({ width: 320, height: 700 });
      const notice = noticeFor(active);
      await expect(notice).toBeVisible();
      await active.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const bounds = await notice.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
      await expect
        .poll(() =>
          active.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
          )
        )
        .toBe(true);
      await expect(notice.getByRole('button', { name: 'Start drawing' })).toBeFocused();
      await active.keyboard.press('Escape');
      await expect(notice).not.toBeVisible();
      await expect(active.getByText('Your turn: draw exactly one stroke.')).toBeVisible();
      await expect
        .poll(() =>
          active.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
          )
        )
        .toBe(true);
    } finally {
      await closeSession(session);
    }
  });

  test('runs all five rounds, preserves private assignments, and renders the platform overlay', async ({
    browser,
  }) => {
    // A full five-round match across several browser contexts; the default
    // 60 s budget is too tight on loaded CI runners.
    test.slow();
    const session = await createSession(browser);
    try {
      await launchGame(session);
      await expect(session.pages[1]!.getByTestId('kritzelagent-rounds')).toHaveCount(0);
      await expect(session.pages[0]!.getByTestId('kritzelagent-rounds-value')).toHaveText('5');
      await session.pages[0]!.getByTestId('kritzelagent-rounds-plus').click();
      await session.pages[0]!.getByTestId('kritzelagent-rounds-minus').click();
      await expect(session.pages[0]!.getByTestId('kritzelagent-rounds-value')).toHaveText('5');
      await session.pages[0]!.getByRole('button', { name: 'Start game' }).click();
      await Promise.all(
        session.pages.map((page) => expect(page.getByTestId('kritzelagent-drawing')).toBeVisible())
      );

      let agentIndex = -1;
      for (let index = 0; index < session.pages.length; index += 1) {
        if (
          await session.pages[index]!.getByText(
            'You are the Kritzelagent. Find out what is being drawn.'
          ).isVisible()
        ) {
          agentIndex = index;
          break;
        }
      }
      expect(agentIndex).toBeGreaterThanOrEqual(0);
      const artistPage = session.pages.findIndex((_, index) => index !== agentIndex);
      const artistBody = await session.pages[artistPage]!.locator('body').innerText();
      const topic = artistBody.match(/Motif: ([^\n]+)/)?.[1];
      expect(topic).toBeTruthy();
      await expect(session.pages[agentIndex]!.locator('body')).not.toContainText(topic!);

      await completeDrawing(session);
      const agentName = agentIndex === 0 ? 'Jona' : `Spieler ${agentIndex + 1}`;
      const fallbackTarget = agentIndex === 0 ? 'Spieler 2' : 'Jona';
      await Promise.all(
        session.pages.map(async (page, index) => {
          const targetName = index === agentIndex ? fallbackTarget : agentName;
          await page.getByRole('radio', { name: targetName }).check();
          await page.getByRole('button', { name: 'Cast vote' }).click();
        })
      );

      await expect(
        session.pages[agentIndex]!.getByTestId('kritzelagent-agent-guess')
      ).toBeVisible();
      await expect(
        session.pages[(agentIndex + 1) % 5]!.getByText('Waiting for the reveal…')
      ).toBeVisible();
      await session.pages[agentIndex]!.getByLabel('Your motif guess').fill('Unbekanntes Motiv');
      await session.pages[agentIndex]!.getByRole('button', { name: 'Guess motif' }).click();

      await Promise.all(
        session.pages.map((page) => expect(page.getByTestId('kritzelagent-reveal')).toBeVisible())
      );
      await expect(session.pages[0]!.getByText('The reveal')).toBeVisible();
      await Promise.all(
        session.pages.map(async (page) => {
          const standings = page.getByTestId('kritzelagent-standings');
          await expect(standings).toBeVisible();
          await expect(standings.getByRole('listitem')).toHaveCount(5);
        })
      );

      const playerNames = ['Jona', 'Spieler 2', 'Spieler 3', 'Spieler 4', 'Spieler 5'];
      for (let round = 2; round <= 5; round += 1) {
        await session.pages[0]!.getByRole('button', { name: 'Next round' }).click();
        await Promise.all(
          session.pages.map((page) =>
            expect(page.getByTestId('kritzelagent-drawing')).toBeVisible()
          )
        );

        let nextAgentIndex = -1;
        for (let index = 0; index < session.pages.length; index += 1) {
          if (
            await session.pages[index]!.getByText(
              'You are the Kritzelagent. Find out what is being drawn.'
            ).isVisible()
          ) {
            nextAgentIndex = index;
            break;
          }
        }
        expect(nextAgentIndex).toBeGreaterThanOrEqual(0);
        await completeDrawing(session);

        const nextAgentName = playerNames[nextAgentIndex]!;
        const nextFallbackTarget = playerNames[nextAgentIndex === 0 ? 1 : 0]!;
        await Promise.all(
          session.pages.map(async (page, index) => {
            const targetName = index === nextAgentIndex ? nextFallbackTarget : nextAgentName;
            await page.getByRole('radio', { name: targetName }).check();
            await page.getByRole('button', { name: 'Cast vote' }).click();
          })
        );
        await expect(
          session.pages[nextAgentIndex]!.getByTestId('kritzelagent-agent-guess')
        ).toBeVisible();
        await session.pages[nextAgentIndex]!.getByLabel('Your motif guess').fill(
          'Unbekanntes Motiv'
        );
        await session.pages[nextAgentIndex]!.getByRole('button', { name: 'Guess motif' }).click();
        await Promise.all(
          session.pages.map((page) => expect(page.getByTestId('kritzelagent-reveal')).toBeVisible())
        );
      }

      await session.pages[0]!.getByRole('button', { name: 'Show result' }).click();
      await Promise.all(
        session.pages.map((page) =>
          expect(page.getByTestId('kritzelagent-game-over')).toBeVisible()
        )
      );
      await expect(session.pages[0]!.getByTestId('platform-replay')).toBeVisible();
    } finally {
      await closeSession(session);
    }
  });
});
