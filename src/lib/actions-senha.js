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

// Esqueci a senha: manda o link por e-mail. Avisa quando o e-mail não é um login do portal.
export async function requestPasswordReset(_, fd) {
  const email = str(fd, 'email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Digite o e-mail que você usa para entrar.' };
  if (tooMany(email)) return { error: 'Muitos pedidos para este e-mail. Tente de novo daqui a uma hora.' };
  const d = await db.designer.findUnique({ where: { email } });
  if (!d) return { error: `O e-mail ${email} não está cadastrado no portal. Confira se é o mesmo que você usa para entrar.` };
  if (!d.active) return { error: 'Este acesso está desativado. Fale com a administradora do estúdio.' };
  const done = { ok: `Pronto! Enviamos para ${email} um link para criar uma senha nova. Chega em alguns minutos. Confira também o spam.` };
  const token = crypto.randomBytes(32).toString('base64url');
  await db.designer.update({ where: { id: d.id }, data: { resetHash: hash(token), resetExpires: new Date(Date.now() + HOUR) } });
  if (!(await mailPasswordReset(d, token))) return { error: 'Não conseguimos enviar o e-mail agora. Tente de novo em alguns minutos.' };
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
