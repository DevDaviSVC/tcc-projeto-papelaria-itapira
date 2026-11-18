import { Link, Navigate } from 'react-router-dom';
import AdminRegistration from '../components/AdminRegistration';
import Icon from '../components/Icon';

export default function NewAdmin({ admin }) {
  if (admin?.role !== 'OWNER') return <Navigate to="/admin" replace />;

  return <main id="main" className="container">
    <div className="page-intro admin-heading">
      <div>
        <span className="eyebrow">Papelaria Itapira · Administração</span>
        <h1>Novo administrador</h1>
        <p>Cadastre uma pessoa para ajudar a administrar a papelaria.</p>
      </div>
      <Link className="button button-quiet" to="/admin">
        <Icon name="back" /> Voltar ao dashboard
      </Link>
    </div>
    <AdminRegistration />
  </main>;
}
