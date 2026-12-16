import Link from 'next/link';
import { requestPasswordReset } from '@/lib/actions-senha';
import StateForm from '@/components/StateForm';
import Submit from '@/components/Submit';
import Logo from '../../Logo';

export const metadata = { title: 'Esqueci a senha · Portal Petricor' };

export default function Esqueci() {
  return (
    <div className="login">
      <div className="panel">
        <div className="brand" style={{ marginBottom: 24 }}><Logo height={48} /></div>
        <h1 style={{ fontSize: 26, marginBottom: 6 }}>Esqueci a senha</h1>
        <p className="muted small" style={{ marginBottom: 20 }}>Digite o e-mail que você usa para entrar. Mandamos um link para você criar uma senha nova.</p>
        <StateForm action={requestPasswordReset}>
          <div className="field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" autoComplete="username" required /></div>
          <Submit pendingText="Enviando…">Enviar link</Submit>
        </StateForm>
        <Link className="forgot" href="/login">Voltar para o login</Link>
      </div>
    </div>
  );
}
