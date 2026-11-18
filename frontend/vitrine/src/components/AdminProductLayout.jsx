import { Link } from 'react-router-dom';
import Icon from './Icon';

export default function AdminProductLayout({ title, children }) {
  return <main id="main" className="container admin-products">
    <div className="page-intro admin-heading">
      <div><span className="eyebrow">Papelaria Itapira · Administração</span><h1>{title}</h1></div>
      <Link className="button button-quiet" to="/admin"><Icon name="back" /> Voltar ao dashboard</Link>
    </div>
    {children}
  </main>;
}
