import Link from 'next/link';
import { loadClientProject } from '@/lib/client-project';
import { versionSnapshot } from '@/lib/presentation';
import { fileUrl, fmtDate } from '@/lib/url';
import { decide } from '@/lib/actions-client';
import StateForm from '@/components/StateForm';
import Submit from '@/components/Submit';

export default async function Proposta({ params }) {
  const p = await loadClientProject(params.token);
  const base = `/p/${p.token}`;
  const latest = p.versions[0];
  const older = p.versions.slice(1);
  const snap = versionSnapshot(latest);
  const ready = !!snap && ['proposta', 'finalizacao', 'entrega'].includes(p.stage);
  const pres = snap?.pres;
  const logo = snap?.logo ? { file: snap.logo } : null;
  const left = p.roundsIncluded - p.roundsUsed;

  if (!ready) {
    return (
      <>
        <div className="vhead"><div><span className="label">Proposta</span><h1>A proposta ainda está sendo criada</h1><p>Quando estiver pronta, ela aparece aqui com uma apresentação completa da sua marca.</p></div></div>
      </>
    );
  }
  return (
    <>
      <div className="vhead">
        <div><span className="label">Proposta e aprovação</span><h1>Sua identidade visual{p.versions.length > 1 ? ` · versão ${latest.number}` : ''}</h1><p>Abra a apresentação em tela cheia. Leva uns 3 minutos.</p></div>
        <span className={`pill ${p.decision === 'aprovado' ? 'ok' : p.decision === 'ajustes' ? 'warn' : 'now'}`}>
          {p.decision === 'aprovado' ? `Aprovada em ${fmtDate(p.decisionAt)}` : p.decision === 'ajustes' ? 'Ajustes pedidos' : 'Aguardando você'}
        </span>
      </div>
      <div className="grid2">
        <Link href={`${base}/apresentacao`} className="panel" style={{ background: pres.palette[0].hex, borderColor: 'transparent', aspectRatio: '16/9', display: 'grid', placeItems: 'center', position: 'relative', padding: 0, overflow: 'hidden', textDecoration: 'none' }}>
          {logo ? <img src={fileUrl(logo.file, p.token)} alt={`Logo ${p.brandName}`} style={{ maxWidth: '40%', maxHeight: '45%', objectFit: 'contain' }} />
            : <span style={{ fontFamily: 'var(--display)', fontSize: 'clamp(32px,6vw,64px)', color: pres.palette[1].hex }}>{p.brandName}</span>}
          <span className="pill" style={{ position: 'absolute', left: 16, bottom: 16, background: pres.palette[1].hex, color: pres.palette[0].hex }}>Abrir apresentação{p.versions.length > 1 ? ` · versão ${latest.number}` : ''}</span>
        </Link>
        <div className="panel">
          <span className="label">O que você achou?</span>
          {p.decision === 'aprovado' && <p className="msg-ok">Você aprovou a identidade. A designer já está finalizando os arquivos.</p>}
          {p.decision === 'ajustes' && (
            <div className="stack" style={{ gap: 10 }}>
              <p className="msg-ok" style={{ color: 'var(--warn)' }}>Pedido de ajuste enviado em {fmtDate(p.decisionAt)}.</p>
              <p className="muted small">“{p.decisionNote}”</p>
              <p className="muted small">A nova versão aparece aqui quando estiver pronta.</p>
            </div>
          )}
          {!p.decision && p.stage === 'proposta' && (
            <StateForm action={decide}>
              <input type="hidden" name="token" value={p.token} />
              <p className="small">Se estiver tudo certo, aprove e a designer parte para a finalização. Se quiser mudar algo, descreva o ajuste. {left > 1 ? `Você tem ${left} rodadas de ajuste.` : left === 1 ? <b>Esta é a sua última rodada de ajuste: se pedir mudanças agora, a próxima versão já vem para a aprovação final.</b> : 'As rodadas de ajuste incluídas já foram usadas.'}</p>
              <div className="field"><label htmlFor="note">Comentários</label><textarea id="note" name="note" placeholder="Ex.: amei o símbolo, mas queria testar o azul um pouco mais escuro." /></div>
              <div className="row">
                <Submit name="decision" value="aprovado" pendingText="Enviando…">Aprovar identidade</Submit>
                {left > 0 && <Submit className="btn ghost" name="decision" value="ajustes" pendingText="Enviando…">Pedir ajustes</Submit>}
              </div>
            </StateForm>
          )}
        </div>
      </div>
      {older.length > 0 && (
        <div className="panel" style={{ marginTop: 20 }}>
          <span className="label">Versões anteriores</span>
          <ul className="files">
            {older.map((v) => (
              <li key={v.id}>
                <span className="ext">v{v.number}</span>
                <div><b>Versão {v.number}</b><br /><small className="muted">{fmtDate(v.publishedAt)}{v.decision === 'ajustes' && v.decisionNote ? ` · você pediu: “${v.decisionNote}”` : ''}</small></div>
                <Link className="btn ghost sm" href={`${base}/apresentacao?v=${v.number}`}>Ver versão {v.number}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
