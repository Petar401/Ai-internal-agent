import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import casesRouter from './routes/cases.js';
import searchRouter from './routes/search.js';
import reportsRouter from './routes/reports.js';
import auditRouter from './routes/audit.js';
import metaRouter from './routes/meta.js';
import { loadStore } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4000;

const app = express();
app.use(cors());
app.use(express.json({ limit: '20mb' }));

// Health and basic info.
app.get('/api/health', (req, res) => {
  const store = loadStore();
  res.json({
    status: 'ok',
    cases: store.cases.length,
    documents: store.documents.length,
    events: store.events.length,
    time: new Date().toISOString()
  });
});

app.use('/api/cases', casesRouter);
app.use('/api/search', searchRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/audit', auditRouter);
app.use('/api/meta', metaRouter);

// Serve the built frontend if present (for `npm start` after `npm run build`).
const distDir = path.resolve(__dirname, '..', '..', 'web', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api\/).*/, (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Auto-seed on first start if data is empty, so the demo always has cases.
import('./seed/seed.js').then(({ seedIfEmpty }) => {
  seedIfEmpty();
}).catch((err) => {
  console.warn('[seed] skipped:', err?.message);
});

app.listen(PORT, () => {
  console.log(`[idia] api listening on http://localhost:${PORT}`);
});
