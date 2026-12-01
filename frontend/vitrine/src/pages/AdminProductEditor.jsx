import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { catalogPath } from '../utils/adminNavigation';
import AdminProductLayout from '../components/AdminProductLayout';
import ProductForm from '../components/ProductForm';
import ProductFeedback from '../components/ProductFeedback';
import { getProduct } from '../services/products';

function EditProduct({ id }) {
  const returnPath = catalogPath(useLocation().search);
  const [product, setProduct] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getProduct(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setProduct(data.product);
    }).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [id, attempt]);
  if (error) return <>
    <ProductFeedback error={error} />
    {![400, 401, 403, 404].includes(error.status) && <button className="button button-quiet" onClick={() => { setError(null); setAttempt(attempt + 1); }}>Tentar novamente</button>}
    <Link className="text-link product-back-link" to={returnPath}>Voltar à listagem</Link>
  </>;
  if (!product) return <p role="status">Carregando produto…</p>;
  return <ProductForm product={product} />;
}

export default function AdminProductEditor() {
  const { id } = useParams();
  return <AdminProductLayout title={id ? 'Editar produto' : 'Novo produto'}>
    {id ? <EditProduct key={id} id={id} /> : <ProductForm />}
  </AdminProductLayout>;
}
