import 'dotenv/config';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { pathToFileURL } from 'node:url';
import { authRouter } from './routes/auth.js';
import { tasksRouter } from './routes/tasks.js';

export const app = express();

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ data: { status: 'ok' } });
});

app.use('/api/auth', authRouter);
app.use('/api/tasks', tasksRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error('Unhandled request error', err);
  const status = typeof err?.status === 'number' ? err.status : 500;
  res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Bad request' });
};

app.use(errorHandler);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3001);
  app.listen(port, () => {
    console.log(`TaskFlow API listening on http://localhost:${port}`);
  });
}
