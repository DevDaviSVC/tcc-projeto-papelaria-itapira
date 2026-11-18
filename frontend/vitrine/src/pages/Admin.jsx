import Icon from '../components/Icon';
import { Link, useNavigate } from 'react-router-dom';
import { clearToken } from '../services/auth';

export default function Admin({ admin }) {
  const navigate = useNavigate();
  return <main id="main" className="container">
    <div className="page-intro admin-heading">
      <div>
        <span className="eyebrow">Papelaria Itapira · Administração</span>
        <h1 id="boasVindas">Olá, {admin.username}!</h1>
        <p>Gerencie os produtos da papelaria.</p>
      </div>
      <button id="authLogoutBtn" className="button button-quiet" onClick={() => { clearToken(); navigate('/login', { replace: true }); }}>
        Sair da conta <Icon name="logout" />
      </button>
    </div>
    <section className="table-panel admin-registration">
      <div className="section-heading"><h2>Produtos da loja</h2><Icon name="inventory" /></div>
      <p>Consulte os produtos cadastrados, adicione novos itens e atualize informações e imagens.</p>
      <div className="product-actions product-dashboard-actions">
        <Link className="button button-accent" to="/admin/catalog">Gerenciar produtos <Icon name="forward" /></Link>
        <Link className="button button-quiet" to="/admin/catalog/new"><Icon name="add" /> Novo produto</Link>
      </div>
    </section>
    {admin.role === 'OWNER' && <div className="section-heading">
      <Link className="button button-accent" to="/admin/new">Cadastrar novo administrador <Icon name="forward" /></Link>
    </div>}
  </main>;
}
