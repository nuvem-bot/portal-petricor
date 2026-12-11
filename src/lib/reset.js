import 'server-only';
import crypto from 'node:crypto';
import { db } from './db';

export const resetHash = (t) => crypto.createHash('sha256').update(t).digest('hex');

// Quem é dono de um link de "esqueci a senha" ainda válido. null se venceu, foi usado ou não existe.
export async function designerByResetToken(token) {
  if (!token || token.length < 20 || token.length > 100) return null;
  const d = await db.designer.findFirst({ where: { resetHash: resetHash(token) } });
  if (!d || !d.active || !d.resetExpires || d.resetExpires < new Date()) return null;
  return d;
}
