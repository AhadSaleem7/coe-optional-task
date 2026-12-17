import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { databaseStatus } from './config/db.js';
import { getRagStatus } from './services/rag.js';
import { requestTrace, setTraceTelemetry } from './middleware/requestTrace.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { screeningRouter } from './routes/screening.js';
import { hrCopilotRouter } from './routes/hrCopilot.js';

export const app = express();

const allowedOrigins = env.CLIENT_ORIGIN.split(',').map((origin) => origin.trim());

function isSameOrigin(origin: string, host: string | undefined): boolean {
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// Trace first so every request — including CORS rejections, malformed JSON,
// health checks, and 404s — gets a trace id and exactly one completion log.
app.use(requestTrace);

// Allow same-origin requests (the single-service deployment serves both the
// SPA and the API from one host) plus any explicitly allowlisted origins.
app.use(
  cors((req, callback) => {
    const origin = req.header('Origin');
    const allowed =
      !origin ||
      isSameOrigin(origin, req.get('host')) ||
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin);
    callback(null, { origin: allowed });
  }),
);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  setTraceTelemetry(res, { workflow: 'health' });
  res.status(200).json({
    status: 'ok',
    service: 'peoplepulse-express-server',
    timestamp: new Date().toISOString(),
    database: databaseStatus(),
    rag: getRagStatus(),
    model: env.GEMINI_MODEL,
    maxAgentSteps: env.MAX_AGENT_STEPS,
  });
});

app.use('/api', screeningRouter);
app.use('/api', hrCopilotRouter);

// In production the Express server also serves the built React client from the
// sibling client project, so the app runs as a single Render Web Service.
const clientDistPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../peoplepulse-react-client/dist',
);

if (existsSync(path.join(clientDistPath, 'index.html'))) {
  app.use(express.static(clientDistPath));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);
