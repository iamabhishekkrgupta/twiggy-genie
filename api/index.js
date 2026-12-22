import { createApp } from '../src/server.js';

let cachedApp = null;
let initError = null;

function getApp() {
  if (cachedApp) return cachedApp;
  try {
    const { app, store } = createApp({ disableSimulator: true });
    cachedApp = app;
    globalThis.__twiggyStore = store;
    initError = null;
    return cachedApp;
  } catch (err) {
    initError = err;
    console.error('Twiggy Genie init failed:', err);
    return null;
  }
}

export default function handler(req, res) {
  const app = getApp();
  if (!app) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'Server initialization failed',
        message: initError?.message || 'Unknown error',
        cwd: process.cwd()
      })
    );
    return;
  }
  return app(req, res);
}
