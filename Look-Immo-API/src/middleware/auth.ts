import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { logger } from '../core/logger/logger';
import { prisma } from '../core/database/prisma';

export interface AuthRequest extends Request {
    user?: {
        id: string;
        email: string;
        role: string;
    };
}

const getAccessTokenSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET environment variable is not set');
    }
    return secret;
};

export type TokenUser = { id: string; email: string; role: string };

/**
 * Verify an access token, then load the user it names. Returns null for a
 * user that no longer exists; throws if the token itself is invalid/expired.
 *
 * The role and email come from the database, not the token, so deleting a
 * user or changing their role takes effect on their next request instead of
 * when their (up to 15-minute) access token expires. One primary-key lookup.
 */
export const resolveTokenUser = async (token: string): Promise<TokenUser | null> => {
    const { id } = jwt.verify(token, getAccessTokenSecret()) as { id: string };
    return prisma.user.findUnique({ where: { id }, select: { id: true, email: true, role: true } });
};

export const authMiddleware = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        // 1. Prefer HTTP-only cookie
        let token = req.cookies?.access_token;

        logger.debug('auth check', { hasCookie: !!req.cookies?.access_token, hasAuthHeader: !!req.headers.authorization });

        // 2. Fallback to Bearer header (for backward compatibility)
        if (!token) {
            const authHeader = req.headers.authorization;
            if (authHeader && authHeader.startsWith('Bearer ')) {
                token = authHeader.split(' ')[1];
            }
        }

        if (!token) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }

        const user = await resolveTokenUser(token);
        if (!user) {
            res.status(401).json({ error: 'Account no longer exists' });
            return;
        }

        req.user = user;
        next();
    } catch (err) {
        // Only a bad/expired token means "log in again". Anything else (e.g. the
        // database briefly unavailable) is a server error, not a logout.
        if (err instanceof jwt.JsonWebTokenError) {
            logger.debug('token verify error', { message: err.message });
            res.status(401).json({ error: 'Invalid or expired token' });
            return;
        }
        next(err);
    }
};

export const optionalAuth = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        let token = req.cookies?.access_token;

        if (!token) {
            const authHeader = req.headers.authorization;
            if (authHeader && authHeader.startsWith('Bearer ')) {
                token = authHeader.split(' ')[1];
            }
        }

        if (token) {
            // Same check as authMiddleware: a deleted user continues as anonymous,
            // and staff-only behaviour follows the current role.
            const user = await resolveTokenUser(token);
            if (user) req.user = user;
        }

        next();
    } catch (err) {
        // Bad/expired token: continue as anonymous. Other errors are real failures.
        if (err instanceof jwt.JsonWebTokenError) next();
        else next(err);
    }
};
