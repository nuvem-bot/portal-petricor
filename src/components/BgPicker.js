'use client';
import { useState } from 'react';

// Escolha da cor de fundo em bolinhas (paleta + branco). Atualiza a miniatura da linha na hora.
export default function BgPicker({ name, form, options: base, initial, label }) {
  // Se a cor salva saiu da paleta, ela continua disponível até ser trocada
  const options = initial && !base.some((o) => o.hex.toLowerCase() === initial.toLowerCase()) ? [...base, { hex: initial, name: 'Cor anterior' }] : base;
  const start = options.find((o) => o.hex.toLowerCase() === String(initial || '').toLowerCase())?.hex || options[0]?.hex;
  const [cur, setCur] = useState(start);
  const pick = (hex, el) => {
    setCur(hex);
    el.closest('li, .be-row')?.style.setProperty('--bg', hex);
  };
  const sel = options.find((o) => o.hex === cur);
  return (
    <div className="bgpick" role="radiogroup" aria-label={label}>
      <span className="bgpick-l">Fundo</span>
      {options.map((o) => (
        <label key={o.hex} className="bgdot" title={`${o.name} (${o.hex.toUpperCase()})`}>
          <input type="radio" form={form} name={name} value={o.hex} checked={cur === o.hex} onChange={(e) => pick(o.hex, e.target)} aria-label={o.name} />
          <span style={{ background: o.hex }} />
        </label>
      ))}
      {sel && <span className="bgpick-n">{sel.name}</span>}
    </div>
  );
}
