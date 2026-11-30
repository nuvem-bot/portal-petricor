'use server';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from './db';
import { mailPasswordReset } from './mail';
import { designerByResetToken, resetHash as hash } from './reset';

const str = (fd, k, max = 200) => String(fd.get(k) ?? '').trim().slice(0, max);
const HOUR = 60 * 60 * 1000;

// No máximo 3 pedidos por e-mail a cada hora (evita encher a caixa de alguém)
const asks = new Map();
function tooMany(email) {
  const a = asks.get(email);
  if (!a || Date.now() - a.at > HOUR) { asks.set(email, { n: 1, at: Date.now() }); return false; }
  a.n++;
  return a.n > 3;
}

// Esqueci a senha: manda o link por e-mail. A resposta é sempre a mesma,
// para não revelar quais e-mails têm acesso ao portal.
export async function requestPasswordReset(_, fd) {
  const email = str(fd, 'email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Digite o e-mail que você usa para entrar.' };
  const done = { ok: `Se ${email} tiver acesso ao portal, chega um e-mail em alguns minutos com o link para criar uma senha nova. Confira também o spam.` };
  if (tooMany(email)) return done;
  const d = await db.designer.findUnique({ where: { email } });
  if (!d || !d.active) return done;
  const token = crypto.randomBytes(32).toString('base64url');
  await db.designer.update({ where: { id: d.id }, data: { resetHash: hash(token), resetExpires: new Date(Date.now() + HOUR) } });
  await mailPasswordReset(d, token);
  return done;
}

// Grava a senha nova, apaga o link (uso único) e encerra as sessões abertas.
export async function setNewPassword(_, fd) {
  const d = await designerByResetToken(str(fd, 't', 120));
  if (!d) return { error: 'Este link venceu ou já foi usado. Peça um novo em “Esqueci a senha”.' };
  const senha = str(fd, 'senha');
  if (senha.length < 10) return { error: 'A senha precisa ter pelo menos 10 caracteres.' };
  if (senha !== str(fd, 'senha2')) return { error: 'As duas senhas estão diferentes.' };
  await db.designer.update({
    where: { id: d.id },
    data: { passwordHash: await bcrypt.hash(senha, 12), resetHash: null, resetExpires: null, sessionsFrom: new Date() },
  });
  return { ok: 'Senha nova salva. Agora é só entrar com ela.', done: true };
}
