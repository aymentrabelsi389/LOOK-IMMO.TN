import dotenv from 'dotenv';
// Load environment variables immediately before other imports to prevent hoisting race conditions
dotenv.config();

import * as Sentry from '@sentry/node';

if (process.env.SENTRY_DSN) {
    Sentry.init({
        dsn: process.env.SENTRY_DSN,
        environment: process.env.NODE_ENV || 'development',
        // 100% tracing is fine while validating the integration, but gets
        // expensive (Sentry quota + per-request overhead) at real traffic
        // volume. Default to 10%, override via SENTRY_TRACES_SAMPLE_RATE.
        tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE
            ? parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE)
            : (process.env.NODE_ENV === 'production' ? 0.1 : 1.0),
    });
}


import express from 'express';
import cors from 'cors';
import path from 'path';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import http from 'http';
import routes from './routes';
import seoRoutes from './routes/seo';
import { seoInjector } from './middleware/seoInjector';
import { globalLimiter } from './middleware/rateLimiter';
import { csrfGuard } from './middleware/csrfGuard';
import { requestIdMiddleware, httpLogger } from './middleware/requestLogger';
import { connectRedis } from './core/cache/redis';
import { initSocket } from './core/socket/socket';
import { prisma } from './core/database/prisma';
import { initExchangeRateCron } from './modules/exchange-rates/exchangeRate.service';
import { initMorningReminderCron, initRefreshTokenCleanupCron, initAnalyticsFlushCron } from './jobs/cron';
import { flushVisitBuffer } from './modules/stats/stats.service';
import { startEmailQueueWorker, stopEmailQueueWorker } from './core/email/emailQueue';
import { swaggerRoutes } from './core/docs/swagger';
import { logger } from './core/logger/logger';
import { AppError, ValidationError as AppValidationError } from './core/errors';

// ─── Startup Environment Validation ──────────────────────────────────────────
// Fail fast if critical env vars are missing — prevents silent misconfiguration
const isProd = process.env.NODE_ENV === 'production';
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];

for (const key of REQUIRED_ENV_VARS) {
    if (!process.env[key]) {
        console.error(`\n❌ FATAL: Missing required environment variable: ${key}`);
        console.error('   Please check your .env file and restart the server.\n');
        process.exit(1);
    }
}

if (isProd && !process.env.FRONTEND_URL) {
    logger.warn('FRONTEND_URL is not set — CORS will default to localhost:3000 which will break production!');
}

// ─── App Setup ────────────────────────────────────────────────────────────────
const app = express();
const PORT = process.env.PORT || 5000;

// ─── Core Infrastructure Middleware ──────────────────────────────────────────
// requestIdMiddleware MUST come first — it seeds AsyncLocalStorage so all
// subsequent middleware and route handlers have access to requestId.
app.use(requestIdMiddleware);
app.use(httpLogger);

// Trust proxy (essential for rate limiting behind Nginx/VPS)
app.set('trust proxy', 1);

// CORS — must come before other middleware
// Allow the configured FRONTEND_URL, and common dev ports (5173 for Vite, 3000 for older setups).
// Use a dynamic origin checker so credentials and cookies are accepted by the browser.
const allowedOrigins = [process.env.FRONTEND_URL, 'http://localhost:5173', 'http://localhost:3000'].filter(Boolean);
app.use(cors({
    origin: (origin, callback) => {
        // Allow non-browser requests (like curl, server-to-server) with no origin
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error('CORS policy: origin not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Parse cookies (HTTP-only JWT cookies)
app.use(cookieParser());

// Compress responses (JSON payloads, especially property lists and dashboard
// stats, benefit significantly). Images are already pre-compressed WebP, so
// this mainly helps API/text traffic — negligible CPU cost at this scale.
app.use(compression());

// Base security headers with 1-year HSTS (HTTP Strict Transport Security)
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow loading images cross-origin
    hsts: {
        maxAge: 31536000, // 1 year in seconds
        includeSubDomains: true,
        preload: true,
    }
}));

// Body parsers (Limited to 30mb to prevent DoS)
app.use(express.json({ limit: '30mb' }));
app.use(express.urlencoded({ extended: true, limit: '30mb' }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ─── API Documentation (Swagger / OpenAPI 3.0) ──────────────────────────────
app.use(swaggerRoutes);

// Apply global rate limiting to all /api routes
app.use('/api', globalLimiter);

// Apply CSRF protection to state-mutating API endpoints
app.use('/api', csrfGuard);

// HTTP logging is handled by httpLogger (morgan → winston) registered above.
// The old console-based debug logger has been replaced by structured JSON logs.

// ─── SEO Routes (served at root — before /api) ───────────────────────────────
app.use(seoRoutes); // /sitemap.xml and /robots.txt

// SEO Page Routes (Intercepts crawler bot requests for SPA paths)
app.get('/property/:id', seoInjector);
app.get('/blog-post/:id', seoInjector);

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api', routes);

// Health check
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Test error route for Sentry verification (non-production only)
if (!isProd) {
    app.get('/api/test-error', (_req, _res) => {
        throw new Error('Test Sentry Backend Error Spike');
    });
}

// 404 handler
app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

// Sentry Error Handler (must be registered before custom error handlers and after routes)
if (process.env.SENTRY_DSN) {
    Sentry.setupExpressErrorHandler(app);
}

// ─── Error Handler ────────────────────────────────────────────────────────────
// In production: log full error server-side but return generic message to client
// AppError instances (operational errors) always include their specific status + message
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    // ── Operational errors (expected: 400, 401, 403, 404, 409, 422, 429) ──
    if (err instanceof AppError) {
        // Only log operational errors at warn level (they're expected application flow)
        logger.warn(err.message, { statusCode: err.statusCode, path: req.path, method: req.method });

        const body: Record<string, unknown> = { error: err.message };

        // Include validation details if available (e.g. Zod-style field errors)
        if (err instanceof AppValidationError && err.details) {
            body.details = err.details;
        }

        res.status(err.statusCode).json(body);
        return;
    }

    // ── Unexpected errors (bugs, DB crashes, etc.) ──
    logger.error(err.message, { stack: err.stack, path: req.path, method: req.method });
    const message = isProd ? 'Internal server error' : (err.message || 'Internal server error');
    res.status(500).json({ error: message });
});

// ─── Server Startup ───────────────────────────────────────────────────────────
const server = http.createServer(app);
initSocket(server);
connectRedis();
// The deploy's short-lived standby copy sets RUN_CRON_JOBS=false so jobs with
// outside effects (the 08:00 reminder emails) never run twice.
if (process.env.RUN_CRON_JOBS !== 'false') {
    initExchangeRateCron();
    initMorningReminderCron();
    initRefreshTokenCleanupCron();
    initAnalyticsFlushCron();
}
startEmailQueueWorker();

server.listen(PORT, () => {
    logger.info('Server started', {
        env:        process.env.NODE_ENV || 'development',
        port:       PORT,
        apiBase:    `http://localhost:${PORT}/api`,
        health:     `http://localhost:${PORT}/health`,
        websockets: true,
    });
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
const shutdown = async (signal: string) => {
    logger.info(`Graceful shutdown initiated`, { signal });
    stopEmailQueueWorker();
    server.close(async () => {
        try {
            // Flush any remaining buffered visits to database before disconnecting
            await flushVisitBuffer();
            await prisma.$disconnect();
            logger.info('Database connections closed.');
        } catch (e) {
            logger.error('Error disconnecting Prisma', { error: e });
        }
        logger.info('HTTP server closed.');
        process.exit(0);
    });

    // Force exit after 10 seconds if graceful shutdown fails
    setTimeout(() => {
        console.error('❌ Forced shutdown after timeout.');
        process.exit(1);
    }, 10000);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default app;
