import { prisma } from '../../core/database/prisma';
import { syncUserSockets } from '../../core/socket/socket';
import { deleteUser, updateUser } from './user.controller';

jest.mock('../../core/logger/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../../core/socket/socket', () => ({ syncUserSockets: jest.fn(), emitToAdmin: jest.fn(), emitToUser: jest.fn() }));
jest.mock('../notifications/notification.service', () => ({ createNotification: jest.fn() }));
jest.mock('../../core/database/prisma', () => ({
    prisma: {
        user: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
        refreshToken: { deleteMany: jest.fn() },
    },
}));

const db = prisma as unknown as {
    user: { findUnique: jest.Mock; update: jest.Mock; delete: jest.Mock };
};
const agent = { id: 'u2', name: 'Agent', email: 'agent@example.com', role: 'agent' };
const admin = { id: 'a1', email: 'admin@example.com', role: 'admin' };

// asyncHandler-wrapped controllers: call and wait for res.json or next(err).
const call = (handler: typeof updateUser, req: object) =>
    new Promise<{ next: jest.Mock }>((resolve) => {
        const next: jest.Mock = jest.fn(() => resolve({ next }));
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn(() => resolve({ next })), clearCookie: jest.fn() };
        handler(req as never, res as never, next);
    });

beforeEach(() => {
    db.user.findUnique.mockResolvedValue(agent);
    db.user.update.mockImplementation(({ data }) => Promise.resolve({ ...agent, ...data }));
    db.user.delete.mockResolvedValue(agent);
});

describe('session effects of admin user changes', () => {
    it("demoting an agent updates their open realtime connections at once", async () => {
        const { next } = await call(updateUser, { params: { id: 'u2' }, body: { role: 'client' }, user: admin });
        expect(next).not.toHaveBeenCalled();
        expect(syncUserSockets).toHaveBeenCalledWith('u2', 'client');
    });

    it('does nothing to connections when the role is unchanged', async () => {
        await call(updateUser, { params: { id: 'u2' }, body: { name: 'Nouveau nom' }, user: admin });
        expect(syncUserSockets).not.toHaveBeenCalled();
    });

    it("deleting a user drops their open realtime connections", async () => {
        const { next } = await call(deleteUser, { params: { id: 'u2' }, user: admin });
        expect(next).not.toHaveBeenCalled();
        expect(syncUserSockets).toHaveBeenCalledWith('u2', null);
    });
});
