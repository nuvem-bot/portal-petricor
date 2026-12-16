'use server';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from './db';
import { requireDesigner, startSession, endSession, newToken } from './auth';
import { saveUpload, removeUpload } from './files';
import { labelFromFile, cleanName } from './names';
import { mailClientStage, mailClientAccess, mailClientProposal } from './mail';
import { STAGES } from './stages';
import { answersFromForm } from './briefing';
import { fontRoles, isHex, safeFont, EMPTY_PRESENTATION, COVERS, draftSnapshot, BUILD_SLOTS, MAX_COLORS, MAX_FONTS, LOGO_VERSIONS, SUPPORT_VERSIONS, WEIGHTS } from './presentation';

const str = (fd, k, max = 4000) => String(fd.get(k) ?? '').trim().slice(0, max);
const log = (projectId, text) => db.event.create({ data: { projectId, actor: 'estudio', text } });
const back = (id) => revalidatePath(`/estudio/projetos/${id}`);
const validEmail = (e) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const IMAGE = /\.(png|jpe?g|webp|gif|svg)$/i;

// Tentativas de login erradas por e-mail: depois de 5 em 15 minutos, espera.
const fails = new Map();
const WINDOW = 15 * 60 * 1000;
function blocked(email) {
  const f = fails.get(email);
  return f && f.n >= 5 && Date.now() - f.at < WINDOW;
}
function failed(email) {
  const f = fails.get(email);
  fails.set(email, f && Date.now() - f.at < WINDOW ? { n: f.n + 1, at: f.at } : { n: 1, at: Date.now() });
}

// Uma etapa só pode ser liberada para o cliente quando tem o que mostrar.
async function stageBlocker(projectId, stage) {
  if (stage === 'moodboard' && !(await db.moodItem.count({ where: { projectId } }))) return 'Adicione as imagens do moodboard antes de mover o projeto para Moodboard.';
  if (stage === 'entrega') {
    const p = await db.project.findUnique({ where: { id: projectId }, select: { deliveryUrl: true } });
    if (!p?.deliveryUrl && !(await db.asset.count({ where: { projectId, kind: 'entrega' } }))) return 'Cole o link da pasta de entrega antes de mover o projeto para Entrega.';
  }
  return null;
}

// Arquivos usados por alguma versão já liberada não podem sumir do disco.
async function usedByVersion(projectId, file) {
  const versions = await db.proposalVersion.findMany({ where: { projectId }, select: { snapshot: true } });
  return versions.some((v) => v.snapshot.includes(`"${file}"`));
}

export async function login(_, fd) {
  const email = str(fd, 'email', 200).toLowerCase();
  if (blocked(email)) return { error: 'Muitas tentativas. Espere 15 minutos e tente de novo.' };
  const d = await db.designer.findUnique({ where: { email } });
  if (!d || !(await bcrypt.compare(str(fd, 'senha', 200), d.passwordHash))) {
    failed(email);
    return { error: 'E-mail ou senha incorretos.' };
  }
  fails.delete(email);
  if (!d.active) return { error: 'Seu acesso está desativado. Fale com a administração do estúdio.' };
  startSession(d.id);
  redirect('/estudio');
}

export async function logout() {
  endSession();
  redirect('/login');
}

export async function createProject(_, fd) {
  const me = await requireDesigner();
  const brandName = str(fd, 'brandName', 120);
  const clientName = str(fd, 'clientName', 120);
  if (!brandName || !clientName) return { error: 'Preencha o nome da marca e do cliente.' };
  if (!validEmail(str(fd, 'clientEmail', 200))) return { error: 'O e-mail do cliente parece errado. Confira.' };
  const due = str(fd, 'dueDate', 20);
  const p = await db.project.create({
    data: {
      brandName, clientName,
      clientEmail: str(fd, 'clientEmail', 200) || null,
      dueDate: due ? new Date(`${due}T12:00:00`) : null,
      token: newToken(),
      designerId: me.id,
    },
  });
  await log(p.id, `${me.name} criou o projeto`);
  redirect(`/estudio/projetos/${p.id}`);
}

async function own(id) {
  const me = await requireDesigner();
  const p = await db.project.findUnique({ where: { id } });
  if (!p) throw new Error('Projeto não encontrado.');
  return { me, p };
}

export async function setStage(fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  const stage = str(fd, 'stage', 30);
  if (!STAGES.some((s) => s.id === stage) || stage === p.stage) return;
  if (await stageBlocker(p.id, stage)) return;
  const data = { stage };
  // Voltar para o Moodboard depois do feedback reabre os campos para o cliente (os comentários ficam).
  if (stage === 'moodboard' && p.moodSentAt) data.moodSentAt = null;
  await db.project.update({ where: { id: p.id }, data });
  await log(p.id, `${me.name} moveu o projeto para ${STAGES.find((s) => s.id === stage).name}`);
  if (stage !== 'proposta') void mailClientStage({ ...p, stage }, stage);
  back(p.id);
}

// Entrega: link da pasta no Drive (ou outro serviço) com os arquivos finais
export async function setDeliveryLink(_, fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  const url = str(fd, 'deliveryUrl', 500);
  if (url && !/^https:\/\/[^\s]+$/i.test(url)) return { error: 'Cole o link completo, começando com https://' };
  await db.project.update({ where: { id: p.id }, data: { deliveryUrl: url || null } });
  if (url !== (p.deliveryUrl || '')) await log(p.id, url ? `${me.name} salvou o link da entrega` : `${me.name} tirou o link da entrega`);
  back(p.id);
  return { ok: url ? 'Link salvo. O cliente vê o botão quando a etapa for Entrega.' : 'Link removido.' };
}

export async function updateProject(fd) {
  const { p } = await own(str(fd, 'id', 40));
  const due = str(fd, 'dueDate', 20);
  await db.project.update({
    where: { id: p.id },
    data: {
      brandName: str(fd, 'brandName', 120) || p.brandName,
      clientName: str(fd, 'clientName', 120) || p.clientName,
      clientEmail: validEmail(str(fd, 'clientEmail', 200)) ? str(fd, 'clientEmail', 200) || null : p.clientEmail,
      dueDate: due ? new Date(`${due}T12:00:00`) : null,
      roundsIncluded: Math.max(0, Math.min(10, Number(fd.get('roundsIncluded')) || 0)),
      notifyClient: fd.get('notifyClient') === '1',
    },
  });
  back(p.id);
}

export async function regenerateLink(fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  if (me.role !== 'adm') return;
  const np = await db.project.update({ where: { id: p.id }, data: { token: newToken() } });
  await log(p.id, `${me.name} gerou um novo link para o cliente`);
  if (np.clientAccess && np.notifyClient) void mailClientAccess(np, { reason: 'novo-link' });
  back(p.id);
}

export async function sendClientLink(_, fd) {
  const { p } = await own(str(fd, 'id', 40));
  if (!p.clientEmail) return { error: 'Cadastre o e-mail do cliente em Dados do projeto.' };
  if (!p.clientAccess) return { error: 'O acesso do cliente está pausado.' };
  const ok = await mailClientAccess(p);
  back(p.id);
  return ok ? { ok: `Link enviado para ${p.clientEmail}.` } : { error: 'Não foi possível enviar. Confira a configuração de e-mail.' };
}

export async function addMoodItems(_, fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  const files = fd.getAll('imagens').filter((f) => f && typeof f !== 'string' && f.size);
  const last = await db.moodItem.count({ where: { projectId: p.id } });
  let n = 0;
  const skipped = [];
  for (const f of files) {
    if (!IMAGE.test(f.name || '')) { skipped.push(cleanName(f.name)); continue; }
    try {
      const saved = await saveUpload(p.id, f);
      await db.moodItem.create({ data: { projectId: p.id, file: saved.rel, position: last + n } });
      n++;
    } catch { skipped.push(cleanName(f.name)); }
  }
  if (n) await log(p.id, `${me.name} adicionou ${n} ${n === 1 ? 'imagem' : 'imagens'} ao moodboard`);
  back(p.id);
  return skipped.length ? { error: `Não entrou: ${skipped.join(', ')}. Use imagens (PNG, JPG, WebP, GIF ou SVG) de até 25 MB.` } : null;
}

// A designer sobe um briefing que o cliente já respondeu fora do portal (ex.: no Respondi)
export async function studioSaveBriefing(_, fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  const { answers, tooMany } = answersFromForm(fd);
  if (tooMany) return { error: `Escolha no máximo ${tooMany.max} em “${tooMany.label}”.` };
  let files = 0;
  try {
    const last = await db.asset.count({ where: { projectId: p.id, kind: 'briefing' } });
    for (const f of fd.getAll('arquivos')) {
      const saved = await saveUpload(p.id, f);
      if (!saved) continue;
      await db.asset.create({ data: { projectId: p.id, kind: 'briefing', file: saved.rel, size: saved.size, position: last + files, label: labelFromFile(f.name) } });
      files++;
    }
  } catch (e) { return { error: e.message }; }
  await db.project.update({ where: { id: p.id }, data: { briefing: JSON.stringify(answers), briefingAt: p.briefingAt || new Date() } });
  await log(p.id, `${me.name} subiu o briefing do cliente${files ? ` (com ${files} ${files === 1 ? 'arquivo' : 'arquivos'})` : ''}`);
  back(p.id);
  return { ok: 'Briefing salvo. O cliente vê essas respostas como já enviadas.' };
}

// A designer registra o que o cliente já comentou numa imagem (ex.: no Notion)
export async function studioMoodNote(fd) {
  const item = await db.moodItem.findUnique({ where: { id: str(fd, 'itemId', 40) } });
  if (!item) return;
  await own(item.projectId);
  await db.moodItem.update({ where: { id: item.id }, data: { liked: str(fd, 'liked', 600) || null, disliked: str(fd, 'disliked', 600) || null } });
  back(item.projectId);
}

// Marca o feedback do moodboard como recebido (quando ele foi dado fora do portal)
export async function studioMoodReceived(fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  if (p.moodSentAt) return;
  await db.project.update({ where: { id: p.id }, data: { moodSentAt: new Date() } });
  await log(p.id, `${me.name} marcou o feedback do moodboard como recebido`);
  back(p.id);
}

export async function updateMoodCaption(fd) {
  const item = await db.moodItem.findUnique({ where: { id: str(fd, 'itemId', 40) } });
  if (!item) return;
  await own(item.projectId);
  await db.moodItem.update({ where: { id: item.id }, data: { caption: str(fd, 'caption', 200) || null } });
  back(item.projectId);
}

export async function deleteMoodItem(fd) {
  const item = await db.moodItem.findUnique({ where: { id: str(fd, 'itemId', 40) } });
  if (!item) return;
  await own(item.projectId);
  await db.moodItem.delete({ where: { id: item.id } });
  await removeUpload(item.file);
  back(item.projectId);
}

// Campo de imagem do formulário da apresentação: <key> (arquivo novo), <key>old (atual), <key>del (tirar)
async function imageField(fd, key, projectId) {
  let img = str(fd, `${key}old`, 200);
  if (img && !img.startsWith(`${projectId}/`)) img = '';
  if (fd.get(`${key}del`) === '1') img = '';
  const f = fd.get(key);
  if (f && typeof f !== 'string' && f.size) {
    if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(f.name || '')) throw new Error('Envie imagens (PNG, JPG, SVG ou WebP).');
    img = (await saveUpload(projectId, f)).rel;
  }
  return img || null;
}

// Etapas da construção da marca: título, texto e imagem
async function buildFromForm(fd, projectId) {
  const steps = [];
  for (let i = 0; i < BUILD_SLOTS; i++) {
    const img = await imageField(fd, `bimg${i}`, projectId);
    const t = str(fd, `bt${i}`, 80), d = str(fd, `bd${i}`, 300);
    if (t || d || img) steps.push({ t, d, img });
  }
  return steps;
}

async function presentationFromForm(fd, projectId) {
  const palette = [];
  for (let i = 0; i < MAX_COLORS; i++) {
    if (i >= 4 && !fd.has(`ch${i}`)) continue;
    const hex = str(fd, `ch${i}`, 7);
    palette.push({
      name: str(fd, `cn${i}`, 40),
      hex: isHex(hex) ? hex : (EMPTY_PRESENTATION.palette[i]?.hex || '#888888'),
      note: str(fd, `cd${i}`, 140),
    });
  }
  const fonts = [];
  for (let i = 0; i < MAX_FONTS; i++) {
    const family = safeFont(str(fd, `ff${i}`, 40), '');
    if (!family) continue;
    fonts.push({
      role: str(fd, `fr${i}`, 40), family,
      weight: WEIGHTS.includes(str(fd, `fw${i}`, 3)) ? str(fd, `fw${i}`, 3) : '400',
      note: str(fd, `fn${i}`, 120), sample: str(fd, `fs${i}`, 200),
    });
  }
  if (!fonts.length) fonts.push(...EMPTY_PRESENTATION.fonts);
  const logoVersions = [];
  for (let i = 0; i < LOGO_VERSIONS; i++) {
    const img = await imageField(fd, `lv${i}`, projectId);
    const bg = str(fd, `lvbg${i}`, 7);
    if (img) logoVersions.push({ img, bg: isHex(bg) ? bg : '#FFFFFF' });
  }
  const supportVersions = [];
  for (let i = 0; i < SUPPORT_VERSIONS; i++) {
    const img = await imageField(fd, `sv${i}`, projectId);
    const bg = str(fd, `svbg${i}`, 7);
    if (img) supportVersions.push({ img, bg: isHex(bg) ? bg : '#FFFFFF' });
  }
  return {
    ...EMPTY_PRESENTATION,
    title: str(fd, 'title', 200),
    concept: str(fd, 'concept', 1000),
    conceptText: str(fd, 'conceptText', 4000),
    buildTitle: str(fd, 'buildTitle', 60) || EMPTY_PRESENTATION.buildTitle,
    build: await buildFromForm(fd, projectId),
    gridImg: await imageField(fd, 'grid', projectId),
    logoVersions,
    supportVersions,
    palette,
    fonts,
    displayFont: fonts[fontRoles(fonts).display].family,
    bodyFont: fonts[fontRoles(fonts).body].family,
    typeNote: str(fd, 'typeNote', 400),
    closing: str(fd, 'closing', 120) || EMPTY_PRESENTATION.closing,
    cover: COVERS.some((c) => c.id === str(fd, 'cover', 20)) ? str(fd, 'cover', 20) : 'liso',
  };
}

// Salva só o rascunho. O cliente continua vendo a última versão liberada (ou nada).
// Impressão digital do rascunho salvo: a página manda a que viu ao abrir. Se mudou desde então
// (outra aba ou outra pessoa salvou), não grava, para não apagar o que foi salvo lá.
const presRev = (raw) => crypto.createHash('sha1').update(raw || '').digest('hex').slice(0, 16);
export async function presentationRev(raw) { return presRev(raw); }

export async function presentationAction(_, fd) {
  const { p } = await own(str(fd, 'id', 40));
  if (str(fd, 'rev', 40) !== presRev(p.presentation)) {
    return { error: 'Esta apresentação foi salva em outra aba ou por outra pessoa depois que você abriu esta página. Para não apagar o que foi salvo lá, nada foi gravado agora. Recarregue a página, confira e faça a sua mudança de novo.' };
  }
  if (str(fd, 'intent', 10) === 'publicar') {
    if (p.decision === 'aprovado' && p.stage !== 'proposta') return { error: 'O cliente já aprovou. Para mandar uma nova versão, mova o projeto de volta para Proposta.' };
    await publishPresentation(fd);
    return { ok: 'Versão liberada para o cliente. Ele recebe um e-mail avisando.' };
  }
  await savePresentation(fd);
  return { ok: 'Rascunho salvo. O cliente ainda não vê estas mudanças.' };
}

async function savePresentation(fd) {
  const { p } = await own(str(fd, 'id', 40));
  await db.project.update({ where: { id: p.id }, data: { presentation: JSON.stringify(await presentationFromForm(fd, p.id)) } });
  back(p.id);
}

// Salva e libera a apresentação para o cliente: tira uma foto do rascunho e dos arquivos
// e move o projeto para a etapa Proposta, aguardando a resposta dele.
async function publishPresentation(fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  if (p.decision === 'aprovado' && p.stage !== 'proposta') return;
  const pres = await presentationFromForm(fd, p.id);
  const assets = await db.asset.findMany({ where: { projectId: p.id }, orderBy: { position: 'asc' } });
  const snap = draftSnapshot({ presentation: JSON.stringify(pres), assets });
  const last = await db.proposalVersion.findFirst({ where: { projectId: p.id }, orderBy: { number: 'desc' } });
  const number = (last?.number || 0) + 1;
  await db.proposalVersion.create({ data: { projectId: p.id, number, snapshot: JSON.stringify(snap) } });
  await db.project.update({
    where: { id: p.id },
    data: {
      presentation: JSON.stringify(pres),
      publishedAt: new Date(),
      stage: 'proposta',
      proposalSentAt: new Date(),
      decision: null, decisionNote: null, decisionAt: null,
    },
  });
  await log(p.id, `${me.name} liberou a versão ${number} da proposta para o cliente`);
  void mailClientProposal(p, number);
  back(p.id);
}

export async function addAssets(_, fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  const kind = str(fd, 'kind', 20);
  if (!['logo', 'mockup', 'grafismo', 'entrega'].includes(kind)) return null;
  const files = fd.getAll('arquivos').filter((f) => f && typeof f !== 'string' && f.size);
  const label = str(fd, 'label', 120);
  const last = await db.asset.count({ where: { projectId: p.id, kind } });
  let n = 0;
  const skipped = [];
  for (const f of files) {
    if (kind !== 'entrega' && !IMAGE.test(f.name || '')) { skipped.push(`${cleanName(f.name)} (não é imagem)`); continue; }
    try {
      const saved = await saveUpload(p.id, f);
      await db.asset.create({
        data: { projectId: p.id, kind, file: saved.rel, size: saved.size, position: last + n, label: (files.length === 1 && label) || labelFromFile(f.name) },
      });
      n++;
    } catch (e) { skipped.push(`${cleanName(f.name)} (${e.message.replace(/\.$/, '').toLowerCase()})`); }
  }
  if (n && kind === 'entrega') await log(p.id, `${me.name} adicionou ${n} ${n === 1 ? 'arquivo' : 'arquivos'} à entrega`);
  back(p.id);
  return skipped.length ? { error: `Não entrou: ${skipped.join(', ')}.` } : (n && kind === 'entrega' ? { ok: `${n} ${n === 1 ? 'arquivo adicionado' : 'arquivos adicionados'} à entrega.` } : null);
}

export async function renameAsset(fd) {
  const a = await db.asset.findUnique({ where: { id: str(fd, 'assetId', 40) } });
  if (!a) return;
  await own(a.projectId);
  const label = cleanName(str(fd, 'label', 120));
  if (!label || label === a.label) return;
  await db.asset.update({ where: { id: a.id }, data: { label } });
  back(a.projectId);
}

export async function deleteAsset(fd) {
  const a = await db.asset.findUnique({ where: { id: str(fd, 'assetId', 40) } });
  if (!a) return;
  await own(a.projectId);
  await db.asset.delete({ where: { id: a.id } });
  // Se uma versão liberada usa o arquivo, ele continua no disco para o cliente ver aquela versão.
  if (!(await usedByVersion(a.projectId, a.file))) await removeUpload(a.file);
  back(a.projectId);
}

export async function postNote(fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  const text = str(fd, 'text', 1000);
  if (!text) return;
  await db.event.create({ data: { projectId: p.id, actor: 'estudio', text: `${me.name}: ${text}` } });
  back(p.id);
}

export async function deleteProject(fd) {
  const { me, p } = await own(str(fd, 'id', 40));
  if (me.role !== 'adm') return;
  if (str(fd, 'confirm', 200) !== p.brandName) return;
  const files = [...(await db.moodItem.findMany({ where: { projectId: p.id } })), ...(await db.asset.findMany({ where: { projectId: p.id } }))];
  await db.project.delete({ where: { id: p.id } });
  for (const f of files) await removeUpload(f.file);
  redirect('/estudio');
}
