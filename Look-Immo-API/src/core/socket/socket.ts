import { Server as SocketServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import { parse as parseCookie } from 'cookie';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import { logger } from '../logger/logger';
import { resolveTokenUser } from '../../middleware/auth';

interface AuthedSocket extends Socket {
    data: {
        userId?: string;
        role?: string;
    };
}

let io: SocketServer;
let pubClient: ReturnType<typeof createClient> | null = null;
let subClient: ReturnType<typeof createClient> | null = null;

/**
 * Verifies the `access_token` HTTP-only cookie (same cookie/secret used by
 * the REST auth middleware) during the Socket.io handshake.
 *
 * Sockets are never trusted to self-report their identity or role — the
 * server derives both from a verified JWT and uses them to decide which
 * rooms the socket is allowed to join. A socket with no valid token still
 * connects (so anonymous visitors can use non-privileged, unauthenticated
 * features if any exist) but is not joined to any admin/user room.
 */
const authenticateSocket = async (socket: AuthedSocket, next: (err?: Error) => void) => {
    try {
        const cookieHeader = socket.handshake.headers.cookie;
        const cookies = cookieHeader ? parseCookie(cookieHeader) : {};
        let token = cookies['access_token'];

        // Fallback: allow token via auth payload for non-browser/native clients
        if (!token && socket.handshake.auth?.token) {
            token = socket.handshake.auth.token as string;
        }

        if (!token) {
            // No credentials — connect as anonymous, no privileged rooms.
            return next();
        }

        // Same check as the REST API: role from the database, deleted users
        // connect as anonymous. Later role changes are applied to open sockets
        // by syncUserSockets().
        const user = await resolveTokenUser(token);
        if (user) {
            socket.data.userId = user.id;
            socket.data.role = user.role;
        }
        next();
    } catch (err) {
        // Invalid/expired token (or lookup failure) — treat as anonymous rather
        // than hard-failing the connection; no privileged rooms are joined.
        logger.debug('[SOCKET] handshake auth failed, connecting as anonymous', { message: (err as Error)?.message });
        next();
    }
};

export const initSocket = (server: HttpServer) => {
    // Mirror the same multi-origin allow-list used by the REST CORS config.
    // This handles both bare domain and www, plus local dev ports.
    const allowedOrigins = [
        process.env.FRONTEND_URL,
        'https://www.look-immo.tn',
        'https://look-immo.tn',
        'http://localhost:5173',
        'http://localhost:3000',
    ].filter(Boolean) as string[];

    io = new SocketServer(server, {
        cors: {
            origin: (origin, callback) => {
                // Allow server-to-server or non-browser requests (no origin header)
                if (!origin) return callback(null, true);
                if (allowedOrigins.includes(origin)) return callback(null, true);
                return callback(new Error('Socket.io CORS: origin not allowed'));
            },
            methods: ["GET", "POST"],
            credentials: true
        },
        // Allow both transports so nginx can perform the HTTP→WS upgrade cleanly
        transports: ['polling', 'websocket'],
    });

    // ── Attach Redis Adapter for Multi-Process Cluster Scaling ────────────────
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    pubClient = createClient({ url: redisUrl });
    subClient = pubClient.duplicate();

    pubClient.on('error', () => {});
    subClient.on('error', () => {});

    Promise.all([pubClient.connect(), subClient.connect()])
        .then(() => {
            if (pubClient && subClient) {
                io.adapter(createAdapter(pubClient, subClient));
                logger.info('[SOCKET] Redis adapter attached for multi-core clustering.');
            }
        })
        .catch((err) => {
            logger.warn('[SOCKET] Could not attach Redis adapter (fallback to standalone in-memory):', err.message);
        });

    io.use(authenticateSocket as any);

    io.on('connection', (socket: AuthedSocket) => {
        const { userId, role } = socket.data;
        logger.info('Client connected to socket:', socket.id, userId ? `(user:${userId}, role:${role})` : '(anonymous)');

        // Room membership is derived ONLY from the verified JWT — never from
        // client-declared events. This prevents any socket from joining
        // another user's room or the admin room without a valid token.
        if (userId) {
            socket.join(`user:${userId}`);
            if (isStaff(role)) {
                socket.join('admin-room');
            }
        }

        socket.on('disconnect', () => {
            logger.info('Client disconnected from socket:', socket.id);
        });
    });

    return io;
};

export const closeSocket = async () => {
    try {
        if (pubClient?.isOpen) await pubClient.disconnect();
        if (subClient?.isOpen) await subClient.disconnect();
        if (io) io.close();
    } catch (e) {
        logger.warn('[SOCKET] Error closing socket/adapter connections:', e);
    }
};

export const getIO = () => {
    if (!io) {
        throw new Error('Socket.io not initialized!');
    }
    return io;
};

export const emitToAdmin = (event: string, data: any) => {
    if (io) {
        io.to('admin-room').emit(event, data);
    }
};

const isStaff = (role?: string | null) => role === 'admin' || role === 'agent';

/**
 * Apply a role change or account deletion to the user's already-open sockets
 * (they are only authenticated at handshake, and a tab can stay connected for
 * hours). role = null means the account was deleted: disconnect them.
 * Works across processes through the Redis adapter.
 */
export const syncUserSockets = async (userId: string, role: string | null): Promise<void> => {
    if (!io) return;
    const sockets = io.in(`user:${userId}`);
    if (role === null) {
        sockets.disconnectSockets(true);
    } else if (isStaff(role)) {
        sockets.socketsJoin('admin-room');
    } else {
        sockets.socketsLeave('admin-room');
    }
};

export const emitToUser = (userId: string, event: string, data: any) => {
    if (io) {
        io.to(`user:${userId}`).emit(event, data);
    }
};

