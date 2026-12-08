import './config/load-env.js';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';

import { env, validateEnv } from './config/env.js';
import { configureCloudinary } from './utils/cloudinary.js';
import { ensureUploadDirs } from './utils/upload.js';
import routes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

validateEnv();
configureCloudinary();
await ensureUploadDirs();

// academic structure must be in memory before any term is calculated
const { applyAcademicStructure } = await import('./services/academic.service.js');
await applyAcademicStructure().catch((e) => console.warn('Academic structure not loaded:', e));

const app = express();

if (env.isProduction) {
  app.set('trust proxy', 1);
}

// Requests relayed by the Cloudflare Pages proxy (client/functions) all arrive from Cloudflare's IP;
// the visitor's IP rides in a header that is trusted only with the shared key.
app.use((req, _res, next) => {
  const ip = env.edgeProxyKey && req.get('x-edge-proxy-key') === env.edgeProxyKey ? req.get('x-edge-client-ip') : undefined;
  if (ip) Object.defineProperty(req, 'ip', { value: ip });
  next();
});

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use(
  '/uploads',
  cors({ origin: env.clientUrl }),
  express.static(path.join(__dirname, '../uploads'))
);

app.get(['/api/health', '/api/v1/health'], (_req, res) => {
  res.json({ success: true, message: 'Server is running' });
});

// /api/v1 is the stable path for the mobile app; /api stays for the web client.
// v1 must be mounted first: '/api' would otherwise match the prefix and report 'not found'.
app.use('/api/v1', routes);
app.use('/api', routes);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(env.port, () => {
  console.log(`Server running on port ${env.port} in ${env.nodeEnv} mode`);
});

const { startScheduler } = await import('./services/scheduler.service.js');
startScheduler();

export default app;
