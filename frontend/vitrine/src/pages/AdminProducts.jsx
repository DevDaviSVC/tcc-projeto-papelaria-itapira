import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import AdminProductLayout from '../components/AdminProductLayout';
import ProductFeedback from '../components/ProductFeedback';
import Icon from '../components/Icon';
import { deleteProduct, listProducts } from '../services/products';
import { formatPrice } from '../utils/format';

export default function AdminProducts() {
  const location = useLocation();
  const [message, setMessage] = useState(location.state?.message || '');
  const [page, setPage] = useState({ offset: 0, revision: 0 });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [pending, setPending] = useState(false);
  const deleting = useRef(false);
  const dialog = useRef(null);
  const blocked = [401, 403].includes(error?.status);

  useEffect(() => {
    const controller = new AbortController();
    listProducts(page.offset, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (!data.products.length && page.offset > 0) {
        setPage(current => ({ ...current, offset: Math.max(0, current.offset - 20) }));
        return;
      }
      setResult(data);
      setLoading(false);
    }).catch(error => {
      if (controller.signal.aborted) return;
      setError(error);
      setLoading(false);
    });
    return () => controller.abort();
  }, [page]);

  function load(offset = page.offset) {
    setLoading(true);
    setError(null);
    setPage(current => ({ offset, revision: current.revision + 1 }));
  }
  function confirm(product) {
    setSelected(product);
    dialog.current.showModal();
  }
  async function remove() {
    if (deleting.current || !selected) return;
    deleting.current = true;
    setPending(true);
    setError(null);
    setMessage('');
    try {
      const data = await deleteProduct(selected.id);
      setMessage([`Produto “${selected.name}” excluído com sucesso.`, ...(data.warnings || [])].join(' '));
      load();
    } catch (error) {
      setError(error);
      if (error.status === 404) {
        setMessage('Este produto já foi removido. A lista foi atualizada.');
        load();
      }
    } finally {
      dialog.current.close();
      setSelected(null);
      setPending(false);
      deleting.current = false;
    }
  }

  return <AdminProductLayout title="Gerenciar produtos">
    <div className="section-heading">
      <p>Cadastre e atualize os produtos da papelaria.</p>
      <Link className="button button-accent" to="/admin/catalog/new"><Icon name="add" /> Novo produto</Link>
    </div>
    <ProductFeedback error={error} message={message} />
    {loading ? <p role="status">Carregando produtos…</p> : error ?
      !blocked && <button className="button button-quiet" onClick={() => load()}>Tentar novamente</button> :
      !result?.products.length ? <div className="empty-state"><h2>Nenhum produto cadastrado</h2><p>Use “Novo produto” para começar o catálogo.</p></div> :
        <section className="table-panel">
          <div className="table-scroll"><table>
            <caption className="visually-hidden">Produtos cadastrados na papelaria</caption>
            <thead><tr><th scope="col">Produto</th><th scope="col">Categoria</th><th scope="col">Preço</th><th scope="col">Ações</th></tr></thead>
            <tbody>{result.products.map(product => <tr key={product.id}>
              <td><div className="admin-product-cell">
                {product.image ? <img src={product.image} alt={product.name} loading="lazy" width="64" height="64" /> : <span className="product-image-placeholder">Sem imagem</span>}
                <div><strong>{product.name}</strong><small>#{product.id}</small></div>
              </div></td>
              <td>{product.category || 'Sem categoria'}</td><td>{formatPrice(Number(product.price))}</td>
              <td><div className="product-actions">
                <Link className="button button-quiet button-small" to={`/admin/catalog/${product.id}/edit`} aria-label={`Editar ${product.name}`}><Icon name="edit" /> Editar</Link>
                <button className="button button-danger button-small" disabled={pending || blocked} onClick={() => confirm(product)} aria-label={`Excluir ${product.name}`}><Icon name="delete" /> Excluir</button>
              </div></td>
            </tr>)}</tbody>
          </table></div>
          <nav className="product-pagination" aria-label="Páginas de produtos">
            <button className="button button-quiet" disabled={page.offset === 0 || pending} onClick={() => load(Math.max(0, page.offset - 20))}>Anterior</button>
            <span>Página {Math.floor(page.offset / 20) + 1}</span>
            <button className="button button-quiet" disabled={!result.pagination.hasMore || pending} onClick={() => load(page.offset + 20)}>Próxima</button>
          </nav>
        </section>}
    <dialog ref={dialog} className="product-dialog" aria-labelledby="delete-product-title" aria-describedby="delete-product-description" onCancel={event => { if (pending) event.preventDefault(); }}>
      <h2 id="delete-product-title">Excluir produto?</h2>
      <p id="delete-product-description">O produto “{selected?.name}” será excluído. Esta ação não pode ser desfeita.</p>
      <div className="product-actions">
        <button className="button button-quiet" autoFocus disabled={pending} onClick={() => dialog.current.close()}>Cancelar</button>
        <button className="button button-danger" disabled={pending} onClick={remove}>{pending ? 'Excluindo…' : 'Confirmar exclusão'}</button>
      </div>
    </dialog>
  </AdminProductLayout>;
}
