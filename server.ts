import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { initDatabase } from './server/db.ts';
import { authenticateRequest } from './server/auth.ts';
import { authRouter } from './server/routes/auth.ts';
import { adminRouter } from './server/routes/admin.ts';
import { curriculumRouter } from './server/routes/curriculum.ts';
import { studyRouter } from './server/routes/study.ts';
import { starsRouter } from './server/routes/stars.ts';
import { majratiRouter } from './server/routes/majrati.ts';
import { examsRouter } from './server/routes/exams.ts';
import { aiRouter } from './server/routes/ai.ts';
import { worldsRouter } from './server/routes/worlds.ts';

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '25mb' }));

// Origin / custom header check on mutating API calls for CSRF defense
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;

  if (hasCustomHeader) {
    next();
    return;
  }
  if (typeof origin === 'string' && typeof host === 'string') {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  // Allow non-browser / direct API callers without Origin when using Bearer or no cookie
  if (!origin && !req.headers.cookie) {
    next();
    return;
  }
  res.status(403).json({ error: 'تعذر التحقق من مصدر الطلب الأمني.' });
});

app.use(authenticateRequest);

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/curriculum', curriculumRouter);
app.use('/api/study', studyRouter);
app.use('/api/stars', starsRouter);
app.use('/api/majrati', majratiRouter);
app.use('/api/exams', examsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/worlds', worldsRouter);

// Unhandled API 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'المسار المطلوب غير موجود.' });
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Majrati Vocational server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
