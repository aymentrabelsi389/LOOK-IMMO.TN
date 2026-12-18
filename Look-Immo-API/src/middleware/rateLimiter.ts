import rateLimit, { type Options } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redisClient } from '../core/cache/redis';

const isProd = process.env.NODE_ENV === 'production';

// In production, counters live in Redis so every backend process/replica shares
// one count per IP (the default in-memory store gives each process its own,
// multiplying the effective limit by the replica count). Dev and tests keep the
// in-memory store: dev limits are effectively unlimited and tests need no Redis.
const createStore = (prefix: string) => {
    if (!isProd) return undefined;

    const store = new RedisStore({
        prefix: `rl:${prefix}:`,
        // Fail fast while Redis is unreachable instead of queueing; passOnStoreError
        // below then lets the request through rather than hanging or erroring it.
        sendCommand: (...args: string[]) => {
            if (!redisClient.isReady) {
                return Promise.reject(new Error('Redis not ready'));
            }
            return redisClient.sendCommand(args);
        },
    });

    // The store loads its Lua scripts from its constructor, which runs at import
    // time, before connectRedis(). That first attempt is expected to fail; the
    // store reloads the scripts on its first real request. Mark it handled so it
    // isn't logged as an unhandled rejection on every boot.
    store.incrementScriptSha.catch(() => {});
    store.getScriptSha.catch(() => {});

    return store;
};

const createLimiter = (
    prefix: string,
    windowMs: number,
    prodMax: number,
    message: string,
    devMax = 99999,
) =>
    rateLimit({
        windowMs,
        max: isProd ? prodMax : devMax,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: message },
        store: createStore(prefix),
        passOnStoreError: true,
    } satisfies Partial<Options>);

// Global API rate limiter (generous to handle normal navigation)
export const globalLimiter = createLimiter(
    'global', 15 * 60 * 1000, 5000,
    'Trop de requêtes depuis cette IP, veuillez réessayer dans 15 minutes.',
    999999,
);

// Stricter rate limiter for authentication routes (login, register)
export const authLimiter = createLimiter(
    'auth', 15 * 60 * 1000, 50,
    'Trop de tentatives de connexion depuis cette IP, veuillez réessayer dans 15 minutes.',
);

// Extremely strict rate limiter for password reset requests to prevent abuse
export const forgotPasswordLimiter = createLimiter(
    'forgot-password', 15 * 60 * 1000, 5,
    'Trop de demandes de réinitialisation de mot de passe, veuillez réessayer dans 15 minutes.',
);

// ── Public form submission limiters ─────────────────────────────────────────
// Applied to unauthenticated POST endpoints to prevent bot flooding.

// Contact form: 5 submissions per IP per 15 minutes
export const messageLimiter = createLimiter(
    'message', 15 * 60 * 1000, 5,
    'Trop de messages envoyés depuis cette IP. Veuillez réessayer dans 15 minutes.',
);

// Appointment booking: 5 bookings per IP per 15 minutes
export const appointmentLimiter = createLimiter(
    'appointment', 15 * 60 * 1000, 5,
    'Trop de demandes de rendez-vous depuis cette IP. Veuillez réessayer dans 15 minutes.',
);

// Property ratings: 10 per IP per 15 minutes (slightly more lenient — one per property)
export const ratingLimiter = createLimiter(
    'rating', 15 * 60 * 1000, 10,
    'Trop d\'avis soumis depuis cette IP. Veuillez réessayer dans 15 minutes.',
);

// Visit tracking: generous but bounded — fires on real page navigation
// (multiple per session), and is otherwise an open DB-write flood vector.
export const trackVisitLimiter = createLimiter(
    'track-visit', 5 * 60 * 1000, 100,
    'Trop de requêtes depuis cette IP.',
);
