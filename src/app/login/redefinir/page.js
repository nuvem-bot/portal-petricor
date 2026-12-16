import Link from 'next/link';
import { setNewPassword } from '@/lib/actions-senha';
import { designerByResetToken } from '@/lib/reset';
import StateForm from '@/components/StateForm';
import Submit from '@/components/Submit';
import PasswordInput from '@/components/PasswordInput';
import Logo from '../../Logo';

export const metadata = { title: 'Nova senha · Portal Petricor' };
export const dynamic = 'force-dynamic';

export default async function Redefinir({ searchParams }) {
  const t = String(searchParams?.t || '');
  const d = await designerByResetToken(t);
  return (
    <div className="login">
      <div className="panel">
        <div className="brand" style={{ marginBottom: 24 }}><Logo height={48} /></div>
        <h1 style={{ fontSize: 26, marginBottom: 6 }}>Criar senha nova</h1>
        {d ? (
          <>
            <p className="muted small" style={{ marginBottom: 20 }}>Para {d.email}. Use pelo menos 10 caracteres.</p>
            <StateForm action={setNewPassword}>
              <input type="hidden" name="t" value={t} />
              <div className="field"><label htmlFor="senha">Senha nova</label><PasswordInput id="senha" name="senha" autoComplete="new-password" minLength={10} required /></div>
              <div className="field"><label htmlFor="senha2">Repita a senha</label><PasswordInput id="senha2" name="senha2" autoComplete="new-password" minLength={10} required /></div>
              <Submit>Salvar senha</Submit>
            </StateForm>
            <Link className="forgot" href="/login">Ir para o login</Link>
          </>
        ) : (
          <>
            <p className="msg-err">Este link venceu ou já foi usado.</p>
            <Link className="forgot" href="/login/esqueci">Pedir um link novo</Link>
          </>
        )}
      </div>
    </div>
  );
}
