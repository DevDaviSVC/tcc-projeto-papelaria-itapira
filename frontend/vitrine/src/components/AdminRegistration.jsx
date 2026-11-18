import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createAdmin } from '../services/auth';

export default function AdminRegistration() {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting.current || sessionExpired || accessDenied) return;
    const form = event.currentTarget;
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    setError('');
    setSuccess('');
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,49}$/.test(username)) {
      setError('Informe um usuário válido de 3 a 50 caracteres.');
      return;
    }
    if ([...password].length < 8 || !password.trim() || new TextEncoder().encode(password).length > 72) {
      setError('A senha deve ter pelo menos 8 caracteres e no máximo 72 bytes.');
      return;
    }
    if (password !== form.elements.confirmPassword.value) {
      setError('As senhas não coincidem.');
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      const admin = await createAdmin(username, password);
      form.reset();
      setSuccess(`Administrador ${admin.username} cadastrado com sucesso. Ele já pode entrar com a nova conta.`);
    } catch (error) {
      setSessionExpired(error.status === 401);
      setAccessDenied(error.status === 403);
      setError(error instanceof TypeError ? 'Não foi possível conectar ao servidor. Tente novamente.' : error.message);
    } finally {
      // Senhas ficam somente nos inputs e são limpas após cada tentativa enviada à API.
      form.elements.password.value = '';
      form.elements.confirmPassword.value = '';
      submitting.current = false;
      setPending(false);
    }
  }

  return <section className="table-panel admin-registration" aria-labelledby="admin-registration-title">
    <div className="section-heading"><h2 id="admin-registration-title">Cadastrar administrador</h2></div>
    <p>Crie uma conta ADMIN para outra pessoa administrar a papelaria. Somente o proprietário pode cadastrar administradores.</p>
    <form onSubmit={handleSubmit} aria-busy={pending}>
      <fieldset disabled={pending || sessionExpired || accessDenied}>
        <legend className="visually-hidden">Dados do novo administrador</legend>
        <div className="field">
          <label htmlFor="new-admin-username">Usuário</label>
          <input id="new-admin-username" name="username" required maxLength={50} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="admin-username-help" />
          <small id="admin-username-help">De 3 a 50 caracteres. Comece por letra ou número; use letras sem acentos, números, ponto, hífen ou sublinhado. Maiúsculas e minúsculas são diferentes.</small>
        </div>
        <div className="field">
          <label htmlFor="new-admin-password">Senha</label>
          <input id="new-admin-password" name="password" type="password" required autoComplete="new-password" aria-describedby="admin-password-help" />
          <small id="admin-password-help">Pelo menos 8 caracteres e no máximo 72 bytes. Acentos e símbolos podem ocupar mais de um byte.</small>
        </div>
        <div className="field">
          <label htmlFor="new-admin-confirm-password">Confirmar senha</label>
          <input id="new-admin-confirm-password" name="confirmPassword" type="password" required autoComplete="new-password" />
        </div>
        <button className="button button-accent" type="submit">{pending ? 'Cadastrando…' : 'Cadastrar administrador'}</button>
      </fieldset>
      {error && <p className="error-message" role="alert">{error}</p>}
      {sessionExpired && <Link className="text-link" to="/login">Entrar novamente</Link>}
      {success && <p role="status">{success}</p>}
    </form>
  </section>;
}
