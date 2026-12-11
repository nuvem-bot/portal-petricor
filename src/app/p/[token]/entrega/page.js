import { cleanName } from '@/lib/names';
import { loadClientProject } from '@/lib/client-project';
import { fileUrl, fmtSize } from '@/lib/url';

export default async function Entrega({ params }) {
  const p = await loadClientProject(params.token);
  const ready = p.stage === 'entrega';
  const files = ready ? p.assets.filter((a) => a.kind === 'entrega') : [];
  const link = ready ? p.deliveryUrl : null;
  return (
    <>
      <div className="vhead">
        <div><span className="label">Entrega</span><h1>Sua marca, pronta para usar</h1><p>Os arquivos ficam aqui. Baixe quando quiser e compartilhe com a gráfica ou com quem cuida das suas redes.</p></div>
        <span className={`pill ${p.stage === 'entrega' ? 'ok' : 'wait'}`}>{p.stage === 'entrega' ? 'Disponível' : 'Libera na entrega'}</span>
      </div>
      <div className="panel">
        {link && (
          <div className="stack" style={{ gap: 10, marginBottom: files.length ? 20 : 0 }}>
            <p style={{ margin: 0 }}>Todos os arquivos da sua marca estão numa pasta no Google Drive: logos, paleta, fontes e manual.</p>
            <div><a className="btn primary" href={link} target="_blank" rel="noopener">Abrir a pasta com os arquivos ↗</a></div>
          </div>
        )}
        {files.length ? (
          <ul className="files">
            {files.map((a) => {
              const ext = a.file.split('.').pop();
              return (
                <li key={a.id}>
                  <span className="ext">{ext}</span>
                  <div><b>{cleanName(a.label)}</b><br /><small className="muted">{ext.toUpperCase()} · {fmtSize(a.size)}</small></div>
                  <a className="btn ghost sm" href={fileUrl(a.file, p.token, { download: true, name: cleanName(a.label) })}>Baixar</a>
                </li>
              );
            })}
          </ul>
        ) : link ? null : <p className="muted">{p.stage === 'entrega' ? 'Os arquivos estão sendo preparados.' : 'Os arquivos finais aparecem aqui depois da aprovação e da finalização.'}</p>}
      </div>
    </>
  );
}
