import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { CommerceStore } from './commerce/store.js';
import { createCommerceRouter, resolveUserFromRequest } from './commerce/routes.js';
import { mountMcpRoutes } from './mcp/server.js';
import { runGenieTurn } from './agent/genie.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = fs.existsSync(path.resolve(__dirname, '../public'))
  ? path.resolve(__dirname, '../public')
  : path.join(process.cwd(), 'public');

export function createApp(storeOptions = {}) {
  const store = new CommerceStore(storeOptions);
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.static(PUBLIC_DIR));

  // Serve shared group order page
  app.get('/group/:code', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'group.html'));
  });

  // Commerce REST API
  app.use('/api', createCommerceRouter(store));

  // Authenticated Streamable HTTP MCP Server
  mountMcpRoutes(app, store);

  // Genie Web Agent SSE Chat endpoint
  app.post('/api/chat', async (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const { messages = [], llmConfig = {} } = req.body || {};

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    const host = req.get('host') || `localhost:${process.env.PORT || 3000}`;
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const mcpUrl = `${protocol}://${host}/mcp`;

    try {
      const result = await runGenieTurn({
        mcpUrl,
        token: user.token,
        messages,
        llmConfig,
        emit: sendEvent
      });
      sendEvent({ type: 'done', reply: result.reply, toolCalls: result.toolCalls });
    } catch (err) {
      sendEvent({ type: 'error', error: err.message });
    } finally {
      res.end();
    }
  });

  return { app, store };
}

const { app } = createApp();

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => {
    console.log(`Twiggy Genie running at http://localhost:${port}`);
    console.log(`Streamable HTTP MCP endpoint: http://localhost:${port}/mcp`);
  });
}

export default app;
