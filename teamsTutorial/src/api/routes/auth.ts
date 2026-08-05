import bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { db, users, type User } from '../../db/index.js';
import { signToken } from '../lib/jwt.js';

const SALT_ROUNDS = 10;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

export const authRouter = Router();

function isUniqueViolation(error: unknown): boolean {
  const candidates = [error, (error as { cause?: unknown })?.cause];
  return candidates.some(
    (candidate) =>
      typeof (candidate as { code?: unknown })?.code === 'string' &&
      (candidate as { code: string }).code.startsWith('SQLITE_CONSTRAINT'),
  );
}

function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
  };
}

authRouter.post('/register', async (req, res) => {
  try {
    const { email, password, name } = req.body ?? {};

    if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
      res.status(400).json({ error: 'A valid email is required' });
      return;
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
      return;
    }
    if (typeof name !== 'string' || name.trim().length === 0) {
      res.status(400).json({ error: 'Name is required' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [existing] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    if (existing) {
      res.status(409).json({ error: 'An account with that email already exists' });
      return;
    }

    const [user] = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        password: await bcrypt.hash(password, SALT_ROUNDS),
        name: name.trim(),
      })
      .returning();

    const token = signToken({ userId: user.id, email: user.email });
    res.status(201).json({ data: { token, user: publicUser(user) } });
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: 'An account with that email already exists' });
      return;
    }
    console.error('POST /api/auth/register failed', error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);

    if (!user || !(await bcrypt.compare(password, user.password))) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const token = signToken({ userId: user.id, email: user.email });
    res.json({ data: { token, user: publicUser(user) } });
  } catch (error) {
    console.error('POST /api/auth/login failed', error);
    res.status(500).json({ error: 'Failed to log in' });
  }
});
