import { createSSRApp, type Component } from 'vue';
import { renderToString, type SSRContext } from 'vue/server-renderer';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('socket.io-client', () => ({ io: () => ({ on: vi.fn() }) }));

import App from '../src/App.vue';
import ReplayWish from '../src/components/ReplayWish.vue';
import RulesButton from '../src/components/RulesButton.vue';
import ScoreStandings from '../src/components/ScoreStandings.vue';
import SkipIdleTurn from '../src/components/SkipIdleTurn.vue';
import SkipWaiting from '../src/components/SkipWaiting.vue';
import { partyConnectionLost, partyServerRestarting } from '../src/composables/usePartySocket';
import { clientGameRegistry } from '../src/games';
import { i18n, setLocale } from '../src/i18n';
import { usePartyStore } from '../src/stores/party';

/**
 * What shared components show for a given state. They are rendered to HTML, so
 * no DOM library is needed; clicks and focus are covered by the E2E tests.
 */

let pinia: ReturnType<typeof createPinia>;

beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
  setLocale('en');
});

async function render(component: Component, props: Record<string, unknown> = {}) {
  const app = createSSRApp(component, props).use(pinia).use(i18n);
  app.component('RouterView', { render: () => null });
  const context: SSRContext = {};
  const html = await renderToString(app, context);
  return html + Object.values(context.teleports ?? {}).join('');
}

const text = (html: string) =>
  html
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('ScoreStandings', () => {
  const formatPoints = (points: number) => `${points} pts`;

  it('sorts by points, shares ranks and only shows gains above zero', async () => {
    const html = await render(ScoreStandings, {
      formatPoints,
      myId: 'c',
      entries: [
        { id: 'a', name: 'Alice', points: 2, delta: 0 },
        { id: 'b', name: 'Bob', points: 5, delta: 3 },
        { id: 'c', name: 'Carol', points: 5, delta: -1 },
      ],
    });
    const rows = [...html.matchAll(/<li.*?<\/li>/gs)].map(([row]) => row);
    expect(rows.map(text)).toEqual([
      '1. B Bob +3 +3 this round 5 pts',
      '1. C Carol 5 pts',
      '3. A Alice 2 pts',
    ]);
    expect(rows.map((row) => row.includes('aria-current="true"'))).toEqual([false, true, false]);
  });
});

describe('ReplayWish', () => {
  function seat(playerId: string, replayWishes: string[]) {
    const store = usePartyStore();
    store.setSession({ playerId, playerName: playerId, inviteCode: 'ABCDEF', resumeToken: 't' });
    store.applyPartyUpdate({
      hostPlayerId: 'host',
      members: [
        { playerId: 'host', name: 'Hanna' },
        { playerId: 'b', name: 'Bob' },
        { playerId: 'c', name: 'Carol' },
      ],
      activeMatch: { gameId: 'flip7', replayWishes },
    } as never);
  }

  it.each([
    ['a guest', 'b', [], true, ''],
    ['a guest after someone else asked', 'b', ['c'], true, 'Carol'],
    ['a guest who asked already', 'b', ['b', 'c'], false, 'Bob, Carol'],
    ['the host', 'host', ['b'], false, 'Bob'],
  ])('shows %s the right thing', async (_who, playerId, wishes, hasButton, names) => {
    seat(playerId, wishes);
    const html = await render(ReplayWish);
    expect(html.includes('data-testid="replay-wish"')).toBe(hasButton);
    expect(text(html.slice(html.indexOf('<p')))).toBe(names && `Want to play again: ${names}`);
  });
});

describe('SkipWaiting', () => {
  const props = { names: ['Bob', 'Carol'], canSkip: true, help: 'They get nothing.' };

  it('names who is missing and offers to go on', async () => {
    expect(text(await render(SkipWaiting, props))).toBe(
      'Still missing: Bob, Carol Continue without the others They get nothing.'
    );
  });

  it('names a single missing player on the button', async () => {
    expect(text(await render(SkipWaiting, { ...props, names: ['Bob'] }))).toContain(
      'Continue without Bob'
    );
  });

  it('only informs players who may not skip and disappears when nobody is missing', async () => {
    expect(await render(SkipWaiting, { ...props, canSkip: false })).not.toContain('<button');
    expect(text(await render(SkipWaiting, { ...props, names: [] }))).toBe('');
  });
});

describe('SkipIdleTurn', () => {
  it('stays hidden at first, so nobody is rushed', async () => {
    const props = { turnKey: '1|a', names: ['Bob'], help: 'Bob stays.' };
    expect(text(await render(SkipIdleTurn, props))).toBe('');
  });
});

describe('RulesButton', () => {
  it.each(clientGameRegistry.map(({ definition }) => [definition.id, definition.name]))(
    'is offered for %s in both languages',
    async (gameId, name) => {
      expect(await render(RulesButton, { gameId })).toContain(`aria-label="Rules for ${name}"`);
      setLocale('de');
      expect(await render(RulesButton, { gameId })).toContain(name);
    }
  );

  it('stays away for a game without rules', async () => {
    expect(await render(RulesButton, { gameId: 'unknown' })).not.toContain('<button');
  });
});

describe('connection banner', () => {
  afterEach(() => {
    partyConnectionLost.value = false;
    partyServerRestarting.value = false;
  });

  it.each([
    [false, false, null],
    [true, false, 'connection.lost'],
    [false, true, 'connection.restarting'],
    [true, true, 'connection.restarting'],
  ] as const)('lost: %s, restarting: %s', async (lost, restarting, key) => {
    partyConnectionLost.value = lost;
    partyServerRestarting.value = restarting;
    expect(text(await render(App))).toBe(key ? i18n.global.t(key) : '');
  });
});
