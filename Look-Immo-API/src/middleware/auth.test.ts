import jwt from 'jsonwebtoken';
import { prisma } from '../core/database/prisma';
import { authMiddleware, optionalAuth, AuthRequest } from './auth';

jest.mock('../core/logger/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../core/database/prisma', () => ({ prisma: { user: { findUnique: jest.fn() } } }));

const SECRET = 'test-secret';
const findUser = prisma.user.findUnique as jest.Mock;

// A token issued while the user was an admin.
const adminToken = (opts: jwt.SignOptions = { expiresIn: '15m' }) =>
    jwt.sign({ id: 'u1', email: 'old@example.com', role: 'admin' }, SECRET, opts);

const run = async (mw: typeof authMiddleware, token?: string) => {
    const req = { cookies: token ? { access_token: token } : {}, headers: {} } as unknown as AuthRequest;
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await mw(req, res as never, next);
    return { req, res, next };
};

beforeAll(() => { process.env.JWT_SECRET = SECRET; });
beforeEach(() => findUser.mockReset());

describe('authMiddleware', () => {
    it('uses the role and email from the database, not the token', async () => {
        findUser.mockResolvedValue({ id: 'u1', email: 'new@example.com', role: 'client' }); // demoted since login
        const { req, next, res } = await run(authMiddleware, adminToken());

        expect(next).toHaveBeenCalledWith();
        expect(res.status).not.toHaveBeenCalled();
        expect(req.user).toEqual({ id: 'u1', email: 'new@example.com', role: 'client' });
        expect(findUser).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'u1' } }));
    });

    it('rejects a still-valid token whose user was deleted', async () => {
        findUser.mockResolvedValue(null);
        const { res, next } = await run(authMiddleware, adminToken());

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('rejects expired or forged tokens without touching the database', async () => {
        for (const token of [adminToken({ expiresIn: -10 }), jwt.sign({ id: 'u1', role: 'admin' }, 'wrong-secret')]) {
            const { res, next } = await run(authMiddleware, token);
            expect(res.status).toHaveBeenCalledWith(401);
            expect(next).not.toHaveBeenCalled();
        }
        expect(findUser).not.toHaveBeenCalled();
    });

    it('treats a database failure as a server error, not a logout', async () => {
        const dbError = new Error('connection refused');
        findUser.mockRejectedValue(dbError);
        const { res, next } = await run(authMiddleware, adminToken());

        expect(res.status).not.toHaveBeenCalled();
        expect(next).toHaveBeenCalledWith(dbError);
    });

    it('requires a token', async () => {
        const { res } = await run(authMiddleware);
        expect(res.status).toHaveBeenCalledWith(401);
    });
});

describe('optionalAuth', () => {
    it('attaches the current database role', async () => {
        findUser.mockResolvedValue({ id: 'u1', email: 'new@example.com', role: 'client' });
        const { req, next } = await run(optionalAuth, adminToken());
        expect(req.user?.role).toBe('client');
        expect(next).toHaveBeenCalledWith();
    });

    it('continues as anonymous for a deleted user or a bad token', async () => {
        findUser.mockResolvedValue(null);
        const deleted = await run(optionalAuth, adminToken());
        expect(deleted.req.user).toBeUndefined();
        expect(deleted.next).toHaveBeenCalledWith();

        const expired = await run(optionalAuth, adminToken({ expiresIn: -10 }));
        expect(expired.req.user).toBeUndefined();
        expect(expired.next).toHaveBeenCalledWith();
    });
});
