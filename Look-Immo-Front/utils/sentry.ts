import * as Sentry from '@sentry/react';

const sentryDsn = import.meta.env.VITE_SENTRY_DSN;

export function initSentry() {
  if (sentryDsn) {
    Sentry.init({
      dsn: sentryDsn,
      // Replay is added below once the page is idle, so its code doesn't
      // delay the first render. Sessions that error before it loads still
      // reach Sentry as normal error events, just without a recording.
      integrations: [
        Sentry.browserTracingIntegration(),
      ],
      // Performance Monitoring
      tracesSampleRate: 1.0, 
      // Session Replay
      replaysSessionSampleRate: 0.1, 
      replaysOnErrorSampleRate: 1.0, 
      environment: import.meta.env.MODE,
    });
    const loadReplay = () => {
      import('./sentryReplay')
        .then(({ replayIntegration }) => Sentry.addIntegration(replayIntegration()))
        .catch(() => { /* replay is optional; error reporting keeps working */ });
    };
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(loadReplay, { timeout: 5000 });
    } else {
      setTimeout(loadReplay, 3000);
    }

    console.log('[SENTRY] Initialized successfully');
  } else {
    console.log('[SENTRY] No VITE_SENTRY_DSN configured. Running in no-op mode.');
  }
}
