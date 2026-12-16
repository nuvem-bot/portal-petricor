'use client';

// Botão de envio que pergunta antes (para apagar arquivos e outras ações sem volta).
export default function ConfirmButton({ message, children, ...rest }) {
  return (
    <button type="submit" {...rest} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
