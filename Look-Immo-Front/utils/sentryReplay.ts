// Kept in its own module so Session Replay (rrweb, ~250 kB raw) lands in a
// lazily loaded chunk instead of the entry bundle every visitor downloads.
// Only re-export what the lazy loader needs: importing the '@sentry/react'
// namespace dynamically would make every export "used" and pull it back in.
export { replayIntegration } from '@sentry/react';
