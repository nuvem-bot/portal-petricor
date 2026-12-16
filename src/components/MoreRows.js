'use client';
import { Children, useState } from 'react';

// Mostra as primeiras linhas e um botão para abrir mais (até o total de linhas recebidas)
export default function MoreRows({ initial, addLabel, children }) {
  const rows = Children.toArray(children);
  const [n, setN] = useState(Math.min(Math.max(initial, 1), rows.length));
  return (
    <>
      <ol className="build-edit">{rows.slice(0, n)}</ol>
      {n < rows.length && (
        <div style={{ marginTop: 10 }}><button type="button" className="btn sm ghost" onClick={() => setN((x) => x + 1)}>{addLabel}</button></div>
      )}
    </>
  );
}
