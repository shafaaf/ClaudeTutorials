import jwt from 'jsonwebtoken';

export const TOKEN_EXPIRY = '7d';
const ALGORITHM = 'HS256';

export interface TokenPayload {
  userId: number;
  email: string;
}

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set');
  }
  return secret;
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, getSecret(), { expiresIn: TOKEN_EXPIRY, algorithm: ALGORITHM });
}

export function verifyToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, getSecret(), { algorithms: [ALGORITHM] });
  if (typeof decoded === 'string' || typeof decoded.userId !== 'number') {
    throw new Error('Malformed token payload');
  }
  return { userId: decoded.userId, email: String(decoded.email) };
}
