'use client';
import { useState } from 'react';
import Icon from './Icon';

// Campo de senha com um olhinho para ver o que foi digitado.
export default function PasswordInput({ id, ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <span className="pwd">
      <input id={id} type={show ? 'text' : 'password'} {...rest} />
      <button type="button" className="eye" onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Esconder a senha' : 'Mostrar a senha'} aria-pressed={show} aria-controls={id} title={show ? 'Esconder a senha' : 'Mostrar a senha'}>
        <Icon name={show ? 'eyeoff' : 'eye'} size={18} />
      </button>
    </span>
  );
}
