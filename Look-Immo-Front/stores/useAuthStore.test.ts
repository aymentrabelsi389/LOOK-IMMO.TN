import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/api', () => ({
  authAPI: { getMe: vi.fn(), logout: vi.fn() },
  usersAPI: { update: vi.fn() },
  favoritesAPI: { add: vi.fn(), remove: vi.fn() },
}));
vi.mock('@/services/notificationStore', () => ({
  notify: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

import { authAPI, favoritesAPI, usersAPI } from '@/services/api';
import { notify } from '@/services/notificationStore';
import type { User } from '@/types';
import { useAuthStore } from './useAuthStore';

const api = {
  getMe: vi.mocked(authAPI.getMe),
  logout: vi.mocked(authAPI.logout),
  update: vi.mocked(usersAPI.update),
  addFav: vi.mocked(favoritesAPI.add),
  removeFav: vi.mocked(favoritesAPI.remove),
};

const client = { id: 'u1', name: 'Client', email: 'c@example.com', role: 'client', favorites: ['p1'] } as unknown as User;
const state = () => useAuthStore.getState();

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user: null, isSessionLoading: true, pendingToggles: [] });
});

describe('session', () => {
  it('restores the logged-in user from the server', async () => {
    api.getMe.mockResolvedValue(client);
    await state().initSession();
    expect(state().user).toEqual(client);
    expect(state().isSessionLoading).toBe(false);
  });

  it('clears an invalid session and logs out server-side', async () => {
    api.getMe.mockRejectedValue(new Error('401'));
    api.logout.mockResolvedValue(undefined as never);
    await state().initSession();
    expect(api.logout).toHaveBeenCalled();
    expect(state().user).toBeNull();
    expect(state().isSessionLoading).toBe(false);
  });

  it('still finishes loading when the cleanup logout also fails (e.g. offline)', async () => {
    api.getMe.mockRejectedValue(new Error('network'));
    api.logout.mockRejectedValue(new Error('network'));
    await state().initSession();
    expect(state().user).toBeNull();
    expect(state().isSessionLoading).toBe(false);
  });
});

describe('login / logout', () => {
  it('login stores the user', () => {
    state().handleLogin(client);
    expect(state().user).toEqual(client);
    expect(notify.success).toHaveBeenCalled();
  });

  it('logout clears the user once the server confirms', async () => {
    useAuthStore.setState({ user: client });
    api.logout.mockResolvedValue(undefined as never);
    await state().handleLogout();
    expect(state().user).toBeNull();
  });

  it('a failed logout keeps the user and reports the error instead of pretending', async () => {
    useAuthStore.setState({ user: client });
    api.logout.mockRejectedValue(new Error('500'));
    await state().handleLogout();
    expect(state().user).toEqual(client);
    expect(notify.error).toHaveBeenCalled();
  });
});

describe('profile update', () => {
  it('merges the server response so fields it omits (favorites) are kept', async () => {
    useAuthStore.setState({ user: client });
    api.update.mockResolvedValue({ id: 'u1', name: 'Nouveau nom' } as never);
    await state().handleUpdateUser({ name: 'Nouveau nom' });
    expect(state().user).toMatchObject({ name: 'Nouveau nom', favorites: ['p1'], email: 'c@example.com' });
  });

  it('rethrows on failure so the form can stay open, and leaves the profile unchanged', async () => {
    useAuthStore.setState({ user: client });
    api.update.mockRejectedValue(new Error('400'));
    await expect(state().handleUpdateUser({ name: 'x' })).rejects.toThrow();
    expect(state().user).toEqual(client);
  });
});

describe('favorites', () => {
  it('asks a logged-out visitor to sign in instead of calling the API', async () => {
    const requireAuth = vi.fn();
    await state().handleToggleFavorite('p2', requireAuth);
    expect(requireAuth).toHaveBeenCalled();
    expect(api.addFav).not.toHaveBeenCalled();
  });

  it('adds a favorite immediately (optimistic) and calls the API', async () => {
    useAuthStore.setState({ user: client });
    let resolve!: () => void;
    api.addFav.mockReturnValue(new Promise<void>((r) => { resolve = r; }) as never);

    const pending = state().handleToggleFavorite('p2');
    expect(state().user?.favorites).toEqual(['p1', 'p2']); // shown before the server answers
    resolve();
    await pending;

    expect(api.addFav).toHaveBeenCalledWith('p2');
    expect(state().user?.favorites).toEqual(['p1', 'p2']);
    expect(state().pendingToggles).toEqual([]);
  });

  it('removes an existing favorite', async () => {
    useAuthStore.setState({ user: client });
    api.removeFav.mockResolvedValue(undefined as never);
    await state().handleToggleFavorite('p1');
    expect(api.removeFav).toHaveBeenCalledWith('p1');
    expect(state().user?.favorites).toEqual([]);
  });

  it('rolls back the optimistic change when the API fails', async () => {
    useAuthStore.setState({ user: client });
    api.addFav.mockRejectedValue(new Error('500'));
    await state().handleToggleFavorite('p2');
    expect(state().user?.favorites).toEqual(['p1']);
    expect(notify.error).toHaveBeenCalled();
    expect(state().pendingToggles).toEqual([]);
  });

  it('ignores a double click while the first toggle is still in flight', async () => {
    useAuthStore.setState({ user: client });
    let resolve!: () => void;
    api.addFav.mockReturnValue(new Promise<void>((r) => { resolve = r; }) as never);

    const first = state().handleToggleFavorite('p2');
    await state().handleToggleFavorite('p2'); // second click, same property
    resolve();
    await first;

    expect(api.addFav).toHaveBeenCalledTimes(1);
    expect(api.removeFav).not.toHaveBeenCalled();
    expect(state().user?.favorites).toEqual(['p1', 'p2']);
  });
});
