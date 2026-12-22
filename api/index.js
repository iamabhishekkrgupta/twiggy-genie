import { createApp } from '../src/server.js';

// Reuse singleton Express app across warm Vercel serverless invocations
if (!globalThis.__twiggyApp) {
  const { app, store } = createApp({ disableSimulator: Boolean(process.env.VERCEL) });
  globalThis.__twiggyApp = app;
  globalThis.__twiggyStore = store;
}

export default globalThis.__twiggyApp;
