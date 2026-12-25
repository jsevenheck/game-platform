import { effectScope } from 'vue';
import { createPinia, setActivePinia } from 'pinia';

const { push, request } = vi.hoisted(() => ({ push: vi.fn(), request: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('../src/composables/usePartySocket', () => ({ usePartySocket: () => ({}) }));
vi.mock('../src/composables/usePartyRequests', () => ({
  usePartyRequests: () => ({ request, isActive: () => true }),
}));

import { useHomePartyActions } from '../src/composables/useHomePartyActions';
import { usePartyStore } from '../src/stores/party';

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  } as Storage;
}

const session = { inviteCode: 'ABCDEF', playerId: 'p1', playerName: 'Alice', resumeToken: 'token' };
const partyView = { inviteCode: 'ABCDEF', members: [], activeMatch: null };
const joined = { ok: true, playerId: 'p1', resumeToken: 'token', partyView };

describe('useHomePartyActions', () => {
  let scope: ReturnType<typeof effectScope>;
  let actions: ReturnType<typeof useHomePartyActions>;

  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    setActivePinia(createPinia());
    request.mockReset();
    scope = effectScope();
    actions = scope.run(() => useHomePartyActions())!;
  });

  afterEach(() => {
    scope.stop();
    vi.unstubAllGlobals();
  });

  it('creates a party with the trimmed name, preselects the game and opens the lobby', async () => {
    request.mockResolvedValue(joined);
    actions.playerName.value = '  Alice ';
    actions.selectedGameId.value = 'flip7';
    await actions.handleCreate();
    expect(request.mock.calls).toEqual([
      ['createParty', { playerName: 'Alice' }],
      ['selectGame', { playerId: 'p1', gameId: 'flip7' }],
    ]);
    expect(push).toHaveBeenCalledExactlyOnceWith('/party/ABCDEF');
    expect(usePartyStore().loadSession()).toMatchObject(session);
  });

  it('opens the created party even if the game could not be preselected', async () => {
    request.mockResolvedValueOnce(joined).mockResolvedValueOnce({ ok: false, error: 'timeout' });
    actions.playerName.value = 'Alice';
    actions.selectedGameId.value = 'flip7';
    await actions.handleCreate();
    expect(push).toHaveBeenCalledWith('/party/ABCDEF');
    expect(actions.submitting.value).toBe(false);
  });

  it('joins with a normalised code', async () => {
    request.mockResolvedValue(joined);
    actions.playerName.value = 'Alice';
    actions.inviteCode.value = ' abcdef ';
    await actions.handleJoin();
    expect(request).toHaveBeenCalledWith('joinParty', {
      playerName: 'Alice',
      inviteCode: 'ABCDEF',
    });
    expect(push).toHaveBeenCalledWith('/party/ABCDEF');
  });

  it('shows a rejected join, stays on the page and allows another try', async () => {
    request.mockResolvedValue({ ok: false, error: 'Party not found' });
    actions.playerName.value = 'Alice';
    actions.inviteCode.value = 'ABCDEF';
    await actions.handleJoin();
    expect(actions.error.value).toBe('Party not found');
    expect(actions.submitting.value).toBe(false);
    expect(push).not.toHaveBeenCalled();
    expect(usePartyStore().playerId).toBeNull();
  });

  it('sends nothing without a name or code, and only once on a double click', async () => {
    actions.playerName.value = '   ';
    await actions.handleCreate();
    actions.playerName.value = 'Alice';
    await actions.handleJoin();
    expect(request).not.toHaveBeenCalled();

    request.mockResolvedValue(joined);
    await Promise.all([actions.handleCreate(), actions.handleCreate()]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it.each([
    [null, '/party/ABCDEF'],
    [{ gameId: 'flip7' }, '/party/ABCDEF/game/flip7'],
  ])('resumes a stored session (active match: %o)', async (activeMatch, target) => {
    const store = usePartyStore();
    store.setSession(session);
    store.saveSession(session.inviteCode);
    request.mockResolvedValue({ ok: true, partyView: { ...partyView, activeMatch } });
    await actions.tryResume();
    expect(push).toHaveBeenCalledExactlyOnceWith(target);
  });

  it('drops the session when the party is gone, but keeps it after a temporary failure', async () => {
    const store = usePartyStore();
    store.setSession(session);
    store.saveSession(session.inviteCode);

    request.mockResolvedValue({ ok: false, error: 'Request timed out' });
    await actions.tryResume();
    expect(actions.error.value).toBe('Request timed out');
    expect(store.loadSession()).not.toBeNull();

    request.mockResolvedValue({ ok: false, error: 'Party not found' });
    await actions.tryResume();
    expect(store.loadSession()).toBeNull();
    expect(store.sessionNotice).toBe('ended');
    expect(push).not.toHaveBeenCalled();
  });
});
