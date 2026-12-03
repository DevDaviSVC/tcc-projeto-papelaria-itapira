import Icon from '../components/Icon';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return <main id="main" className="container section"><div className="empty-state"><span className="eyebrow">Erro 404</span><h1>Página não encontrada</h1><p>Este endereço não está disponível. Volte ao início ou explore os produtos da papelaria.</p><div className="product-actions"><a className="button button-quiet" href="/">Voltar ao início</a><Link className="button button-accent" to="/vitrine">Ver os produtos <Icon name="forward" /></Link></div></div></main>;
}
