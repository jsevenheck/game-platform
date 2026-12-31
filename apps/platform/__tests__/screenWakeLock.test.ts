const hooks = vi.hoisted(() => ({ mounted: () => {}, unmount: () => {} }));
vi.mock('vue', () => ({
  onMounted: (fn: () => void) => (hooks.mounted = fn),
  onBeforeUnmount: (fn: () => void) => (hooks.unmount = fn),
}));

import { useScreenWakeLock } from '../src/composables/useScreenWakeLock';

const flush = () => new Promise((resolve) => setTimeout(resolve));

function makeLock() {
  const lock = { released: false, release: vi.fn(async () => void (lock.released = true)) };
  return lock;
}

let onVisibility: (() => void) | undefined;
const page = {
  visibilityState: 'visible',
  addEventListener: (_: string, fn: () => void) => (onVisibility = fn),
  removeEventListener: () => (onVisibility = undefined),
};

beforeEach(() => {
  page.visibilityState = 'visible';
  vi.stubGlobal('document', page);
});
afterEach(() => vi.unstubAllGlobals());

describe('useScreenWakeLock', () => {
  it('holds one lock, renews it after the page was hidden and releases it on leave', async () => {
    const locks = [makeLock(), makeLock()];
    const request = vi.fn(async () => locks[request.mock.calls.length - 1]);
    vi.stubGlobal('navigator', { wakeLock: { request } });
    useScreenWakeLock();
    hooks.mounted();
    await flush();
    onVisibility?.();
    await flush();
    expect(request).toHaveBeenCalledTimes(1);

    locks[0]!.released = true;
    page.visibilityState = 'hidden';
    onVisibility?.();
    expect(request).toHaveBeenCalledTimes(1);
    page.visibilityState = 'visible';
    onVisibility?.();
    await flush();
    expect(request).toHaveBeenCalledTimes(2);

    hooks.unmount();
    expect(locks[1]!.release).toHaveBeenCalled();
    expect(onVisibility).toBeUndefined();
  });

  it('releases a lock that arrives after leaving', async () => {
    const lock = makeLock();
    vi.stubGlobal('navigator', { wakeLock: { request: async () => lock } });
    useScreenWakeLock();
    hooks.mounted();
    hooks.unmount();
    await flush();
    expect(lock.release).toHaveBeenCalled();
  });

  it('stays quiet when the browser has no wake lock or refuses it', async () => {
    vi.stubGlobal('navigator', {});
    useScreenWakeLock();
    hooks.mounted();
    await flush();
    hooks.unmount();
    vi.stubGlobal('navigator', {
      wakeLock: { request: () => Promise.reject(new Error('NotAllowedError')) },
    });
    useScreenWakeLock();
    hooks.mounted();
    await flush();
    hooks.unmount();
  });
});
