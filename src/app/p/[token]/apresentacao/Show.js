'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import './show.css';

// Contraste: escolhe texto claro ou escuro sobre uma cor
function onColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#141414' : '#F7F4EE';
}

function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
function contrast(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
// Cor de texto legível sobre um fundo: usa a preferida se der leitura,
// senão a cor da paleta com mais contraste, senão preto/branco.
function inkOn(bgHex, prefer, palette) {
  if (prefer && contrast(bgHex, prefer) >= 3) return prefer;
  const best = palette.map((c) => c.hex).filter(Boolean).sort((a, b) => contrast(bgHex, b) - contrast(bgHex, a))[0];
  return best && contrast(bgHex, best) >= 4.5 ? best : onColor(bgHex);
}

export default function Show({ base, brand, client, date, pres, display, body, logo, pattern, mockups, canDecide }) {
  const root = useRef(null);
  const canvas = useRef(null);
  const [idx, setIdx] = useState(0);
  const [play, setPlay] = useState(0);
  const [playV, setPlayV] = useState(0); // revelação das versões finais do logo
  const swRef = useRef(null);
  // Nome das cores: um tamanho só, o maior em que todos cabem numa linha na própria faixa
  useEffect(() => {
    const grid = swRef.current;
    if (!grid) return;
    const fit = () => {
      const names = [...grid.querySelectorAll('.sw b')];
      grid.style.setProperty('--swf', '100px');
      let size = 34;
      for (const b of names) {
        const box = b.parentElement;
        const cs = getComputedStyle(box);
        const room = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        if (b.scrollWidth > 0) size = Math.min(size, (room / b.scrollWidth) * 100);
      }
      grid.style.setProperty('--swf', `${Math.max(12, Math.floor(size))}px`);
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [pres.palette, display]);
  const [c1, c2, c3, c4] = pres.palette;
  const bg = c1.hex, fg = onColor(c1.hex);
  const ink2 = inkOn(c2.hex, c1.hex, pres.palette); // texto sobre a cor de fundo (construção e marca)
  const pillars = (pres.pillars || []).filter((x) => x.t || x.d);
  const build = (pres.build || []).filter((b) => b.t || b.d || b.src);
  const cover = pres.cover === 'grafismo' && !pattern ? 'liso' : pres.cover || 'liso';
  const versions = (pres.logoVersions || []).filter((v) => v.src);
  const support = (pres.supportVersions || []).filter((v) => v.src);
  const svCols = [3, 3, 3, 3, 2, 3, 3, 4, 4, 3, 4, 4, 4][support.length] || 4;
  const svSpan = svCols - ((support.length - 1) % svCols); // a última preenche o resto da linha
  const slides = ['capa', (pres.concept || pres.conceptText) && 'conceito', build.length && 'construcao', 'marca', versions.length && 'versoes', support.length && 'apoio', 'paleta', 'tipografia', mockups.length && 'aplicacoes', 'fim'].filter(Boolean);

  useEffect(() => {
    document.documentElement.style.overflow = 'hidden';
    const els = [...root.current.querySelectorAll('.slide')];
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const i = els.indexOf(e.target);
      setIdx(i);
      if (e.target.dataset.s === 'marca') setPlay((n) => n + 1);
      if (e.target.dataset.s === 'versoes') setPlayV((n) => n + 1);
      if (e.target.dataset.s === 'construcao') e.target.classList.add('in');
    }), { root: root.current, rootMargin: '-50% 0px -50% 0px', threshold: 0 }); // o slide atual é o que cruza o meio da tela (funciona com slides mais altos que a tela)
    els.forEach((s) => io.observe(s));
    const key = (e) => {
      const h = root.current.clientHeight;
      if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); root.current.scrollBy({ top: h, behavior: 'smooth' }); }
      if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); root.current.scrollBy({ top: -h, behavior: 'smooth' }); }
    };
    window.addEventListener('keydown', key);
    return () => { io.disconnect(); window.removeEventListener('keydown', key); document.documentElement.style.overflow = ''; };
  }, []);

  // Linhas animadas da capa, nas cores da paleta
  useEffect(() => {
    const cv = canvas.current; if (!cv || cover !== 'ondas') return;
    const cx = cv.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf, t = 0;
    const size = () => { cv.width = cv.clientWidth * devicePixelRatio; cv.height = cv.clientHeight * devicePixelRatio; };
    size(); window.addEventListener('resize', size);
    const frame = () => {
      const w = cv.width, h = cv.height; cx.clearRect(0, 0, w, h);
      for (let k = 0; k < 7; k++) {
        cx.beginPath();
        const y0 = h * 0.25 + k * h * 0.11, amp = h * 0.05 * (1 + k * 0.15);
        for (let x = 0; x <= w; x += 8) {
          const y = y0 + Math.sin((x / w) * Math.PI * 2.6 + t * 0.6 + k * 0.7) * amp + Math.sin((x / w) * Math.PI * 6 + t * 0.3) * amp * 0.25;
          x ? cx.lineTo(x, y) : cx.moveTo(x, y);
        }
        cx.globalAlpha = 0.18 + k * 0.06;
        cx.strokeStyle = k % 3 === 0 ? c3.hex : fg;
        cx.lineWidth = 1.4 * devicePixelRatio; cx.stroke();
      }
      t += 0.016; if (!reduce) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); };
  }, [c3.hex, fg, cover]);

  const D = { fontFamily: `"${display}", Georgia, serif` };
  // Paleta: com muitas cores, as faixas ficam mais parecidas para os nomes terem espaço
  const many = pres.palette.length > 4;
  const swFr = pres.palette.map((_, i) => (many ? [1.6][i] || 1 : [2, 1.3, 1, 0.8][i]));
  const cur = slides[idx];
  const onC2 = cur === 'marca' || cur === 'construcao';
  const chrome = onC2 ? { color: ink2, borderColor: ink2 } : cur === 'aplicacoes' ? { color: onColor(c4.hex), borderColor: onColor(c4.hex) } : undefined;

  return (
    <div className="show" ref={root} style={{ background: bg, color: fg, fontFamily: `"${body}", system-ui, sans-serif`, '--fg': fg, '--c3': c3.hex }}>
      <Link href={`${base}/proposta`} className="show-close" style={chrome}>Fechar ✕</Link>
      <div className="show-count" style={chrome && { color: chrome.color }}>{String(idx + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}</div>

      <section className={`slide s-cover cover-${cover}`} data-s="capa"
        style={cover === 'grafismo' ? { backgroundImage: `linear-gradient(90deg, ${bg}f2 0%, ${bg}b3 45%, ${bg}00 100%), url("${pattern}")` } : undefined}>
        <div className="sin">
          <div className="slab up">Petricor apresenta · {date}</div>
          <h1 className="up" style={{ ...D, animationDelay: '.15s' }}>{brand}</h1>
          {pres.title && <p className="lead up" style={{ ...D, animationDelay: '.3s', color: contrast(bg, c3.hex) >= 3 ? c3.hex : fg, opacity: contrast(bg, c3.hex) >= 3 ? 1 : 0.8 }}>{pres.title}</p>}
          <div className="meta up" style={{ animationDelay: '.45s' }}><span className="slab">Identidade visual</span><span className="slab">Para {client}</span><span className="slab">Role para baixo ↓</span></div>
        </div>
        {cover === 'ondas' && <canvas ref={canvas} className="waves" aria-hidden="true" />}
      </section>

      {(pres.concept || pres.conceptText) && (
        <section className="slide" data-s="conceito">
          <div className="sin">
            <div className="slab">Conceito</div>
            {pres.concept && <p className={'big' + (pres.concept.length > 90 ? ' long' : '')} style={D}>{pres.concept}</p>}
            {pres.conceptText && (
              <div className="concept-text">{pres.conceptText.split(/\n\s*\n/).map((par, i) => <p key={i}>{par}</p>)}</div>
            )}
            {pillars.length > 0 && (
              <div className="cols">{pillars.map((pl, i) => <p key={i}><b style={D}>{pl.t}</b>{pl.d}</p>)}</div>
            )}
          </div>
        </section>
      )}

      {build.length > 0 && (
        <section className="slide s-build" data-s="construcao" style={{ background: c2.hex, color: ink2 }}>
          <div className="sin">
            <h2 className="b-title" style={D}>{pres.buildTitle || 'Construção da marca'}</h2>
            <ol className={`b-steps n${Math.min(build.length, 6)}`}>
              {build.map((b, i) => (
                <li key={i} style={{ '--i': i }}>
                  <div className="b-img">{b.src ? <img src={b.src} alt={b.t || `Etapa ${i + 1}`} /> : <span style={D}>{i + 1}</span>}</div>
                  <b>{i + 1}. {(b.t || '').replace(/^\s*\d+\s*[.)\-–:]\s*/, '')}</b>
                  {b.d && <p>{b.d}</p>}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      <section className="slide s-logo" data-s="marca" style={{ background: c2.hex, color: ink2 }}>
        <div className="sin" style={{ textAlign: 'center' }}>
          {pres.gridSrc ? (
            // Malha: só a construção, pequena e sem efeito. A revelação fica no slide das versões.
            <>
              <div className="slab">Malha de construção</div>
              <div className="lock grid"><img src={pres.gridSrc} alt={`Logo ${brand} na malha de construção`} /></div>
            </>
          ) : (
            <>
              <div className="slab">Marca</div>
              <div className={`lock ${play ? 'go' : ''}`} key={play}>
                {logo ? <img src={logo} alt={`Logo ${brand}`} /> : <span className="wm" style={D}>{brand}</span>}
              </div>
              <button type="button" className="replay" onClick={() => setPlay((n) => n + 1)}>↻ ver de novo</button>
            </>
          )}
        </div>
      </section>

      {versions.length > 0 && (
        <section className="slide s-versions" data-s="versoes">
          <div className={`lv-grid n${versions.length} ${playV ? 'go' : ''}`} key={playV}>
            {versions.map((v, i) => (
              <div key={i} className="lv" style={{ background: v.bg, '--d': `${i * 0.35}s` }}>
                <img src={v.src} alt={`Versão ${i + 1} do logo ${brand}`} />
              </div>
            ))}
          </div>
          <button type="button" className="replay lv-replay" style={{ color: onColor(versions[0].bg) }} onClick={() => setPlayV((n) => n + 1)}>↻ ver de novo</button>
        </section>
      )}

      {support.length > 0 && (
        <section className="slide s-support" data-s="apoio">
          <div className={support.length <= 3 ? `lv-grid n${support.length}` : 'sv-grid'} style={{ '--c': svCols }}>
            {support.map((v, i) => (
              <figure key={i} className={support.length <= 3 ? 'lv' : 'sv'} style={{ background: v.bg, margin: 0, ...(support.length > 3 && i === support.length - 1 ? { gridColumn: `span ${svSpan}` } : {}) }}>
                <img src={v.src} alt={`Versão de apoio ${i + 1} do logo ${brand}`} loading="lazy" />
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="slide s-pal" data-s="paleta">
        <div className="sw-grid" ref={swRef} style={{ '--cols': swFr.map((f) => `minmax(0,${f}fr)`).join(' ') }}>
          {pres.palette.map((c, i) => (
            <div className="sw" key={i} style={{ background: c.hex, color: onColor(c.hex) }}>
              {i === 0 && <span className="slab">Paleta</span>}
              <b style={D}>{c.name || `Cor ${i + 1}`}</b>
              <code>{c.hex.toUpperCase()}</code>
              {c.note && <small>{c.note}</small>}
            </div>
          ))}
        </div>
      </section>

      <section className="slide s-type" data-s="tipografia">
        <div className="sin">
          <div className="slab">Tipografia</div>
          <div className="type-rows">
            {pres.fonts.map((f, i) => {
              const { display: di, body: bi } = pres.roles || { display: 0, body: pres.fonts.length - 1 };
              const kind = i === di ? 't0' : i === bi && pres.fonts.length > 1 ? 'body' : 't1';
              // A fonte de acento usa a cor de destaque, se ela tiver leitura sobre o fundo
              const color = kind === 't1' && contrast(bg, c3.hex) >= 3 ? c3.hex : undefined;
              return (
              <div className="type-row" key={i}>
                <div className="type-meta">
                  <b>{f.role || { t0: 'Títulos', t1: 'Acento', body: 'Textos' }[kind]}</b>
                  <span>{f.family}</span>
                  {f.note && <small>{f.note}</small>}
                </div>
                <p className={`type-sample ${kind}`} style={{ fontFamily: `"${f.family}", serif`, fontWeight: f.weight || 400, color }}>
                  {f.sample || (kind === 't0' ? (pres.title || brand) : kind === 'body' ? 'Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz 0123456789' : brand)}
                </p>
              </div>
              );
            })}
          </div>
          {pres.typeNote && <p className="pair">{pres.typeNote}</p>}
        </div>
      </section>

      {mockups.length > 0 && (
        <section className="slide" data-s="aplicacoes" style={{ background: c4.hex, color: onColor(c4.hex) }}>
          <div className="sin">
            <div className="slab">Aplicações</div>
            <div className="apps">
              {mockups.map((m, i) => (
                <figure key={i}><img src={m.src} alt={m.label || `Aplicação ${i + 1}`} loading="lazy" /></figure>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="slide" data-s="fim">
        <div className="sin">
          <div className="slab">E aí?</div>
          <h2 className="end" style={D}>{pres.closing}</h2>
          <div className="end-row">
            {canDecide
              ? <><Link className="b1" href={`${base}/proposta`} style={{ background: fg, color: bg }}>Quero aprovar</Link><Link className="b2" href={`${base}/proposta`}>Quero pedir ajustes</Link></>
              : <Link className="b2" href={`${base}/proposta`}>Voltar ao projeto</Link>}
          </div>
        </div>
      </section>
    </div>
  );
}
