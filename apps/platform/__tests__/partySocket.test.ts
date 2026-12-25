const listeners = new Map<string, (...args: any[]) => void>();
const fakeSocket = {
  on: vi.fn((event: string, handler: (...args: any[]) => void) => {
    listeners.set(event, handler);
  }),
  connect: vi.fn(),
  disconnect: vi.fn(),
};
vi.mock('socket.io-client', () => ({ io: () => fakeSocket }));

import {
  disconnectPartySocket,
  partyConnectionLost,
  partyServerRestarting,
  usePartySocket,
} from '../src/composables/usePartySocket';

describe('usePartySocket', () => {
  beforeEach(() => {
    disconnectPartySocket();
    usePartySocket();
    fakeSocket.connect.mockClear();
  });

  it('reconnects after the server closed the socket, which Socket.IO does not do itself', () => {
    listeners.get('disconnect')!('io server disconnect');
    expect(fakeSocket.connect).toHaveBeenCalledTimes(1);
    expect(partyConnectionLost.value).toBe(true);
    listeners.get('connect')!();
    expect(partyConnectionLost.value).toBe(false);
  });

  it.each(['transport close', 'io client disconnect'])('leaves "%s" to Socket.IO', (reason) => {
    listeners.get('disconnect')!(reason);
    expect(fakeSocket.connect).not.toHaveBeenCalled();
  });

  it('announces a server restart until the server is reachable again', () => {
    listeners.get('serverShuttingDown')!();
    listeners.get('disconnect')!('transport close');
    expect(partyServerRestarting.value).toBe(true);
    listeners.get('connect_error')!(new Error('refused'));
    expect(partyServerRestarting.value).toBe(true);
    listeners.get('connect')!();
    expect(partyServerRestarting.value).toBe(false);
    expect(partyConnectionLost.value).toBe(false);
  });
});
