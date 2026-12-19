import { createServer } from 'http';

// Fake socket.io server: records which room operations hit which room.
const roomOps = { socketsJoin: jest.fn(), socketsLeave: jest.fn(), disconnectSockets: jest.fn() };
const fakeIo = { in: jest.fn(), use: jest.fn(), on: jest.fn(), adapter: jest.fn(), close: jest.fn() };
jest.mock('socket.io', () => ({ Server: jest.fn(() => fakeIo) }));
jest.mock('redis', () => ({
    createClient: () => {
        const c = { on: jest.fn(), connect: jest.fn().mockRejectedValue(new Error('no redis in tests')), duplicate: () => c, isOpen: false };
        return c;
    },
}));
jest.mock('../logger/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../database/prisma', () => ({ prisma: { user: { findUnique: jest.fn() } } }));

import { initSocket, syncUserSockets } from './socket';

beforeAll(() => initSocket(createServer()));
// jest.config resets mock implementations before each test, so set it here.
beforeEach(() => fakeIo.in.mockReturnValue(roomOps));

describe('syncUserSockets: role changes reach already-open connections', () => {
    it('removes a demoted admin/agent from the admin room', async () => {
        await syncUserSockets('u1', 'client');
        expect(fakeIo.in).toHaveBeenCalledWith('user:u1');
        expect(roomOps.socketsLeave).toHaveBeenCalledWith('admin-room');
        expect(roomOps.socketsJoin).not.toHaveBeenCalled();
        expect(roomOps.disconnectSockets).not.toHaveBeenCalled();
    });

    it.each(['agent', 'admin'])('adds a user promoted to %s to the admin room', async (role) => {
        await syncUserSockets('u1', role);
        expect(roomOps.socketsJoin).toHaveBeenCalledWith('admin-room');
        expect(roomOps.socketsLeave).not.toHaveBeenCalled();
    });

    it('disconnects every socket of a deleted user', async () => {
        await syncUserSockets('u1', null);
        expect(fakeIo.in).toHaveBeenCalledWith('user:u1');
        expect(roomOps.disconnectSockets).toHaveBeenCalledWith(true);
    });
});
