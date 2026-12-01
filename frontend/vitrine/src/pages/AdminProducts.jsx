import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import AdminProductLayout from '../components/AdminProductLayout';
import ProductFeedback from '../components/ProductFeedback';
import ProductImage from '../components/ProductImage';
import Icon from '../components/Icon';
import { deleteProduct, listProducts } from '../services/products';
import { formatPrice } from '../utils/format';
import { adminPage, ADMIN_PAGE_SIZE } from '../utils/adminNavigation';

export default function AdminProducts() {
  const location = useLocation();
  const [message, setMessage] = useState(location.state?.message || '');
  const [, setParams] = useSearchParams();
  const page = adminPage(location.search);
  const offset = (page - 1) * ADMIN_PAGE_SIZE;
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [pending, setPending] = useState(false);
  const deleting = useRef(false);
  const dialog = useRef(null);
  const loading = response?.offset !== offset || response?.revision !== revision;
  const result = loading ? null : response?.data;
  const blocked = [401, 403].includes(error?.status);

  useEffect(() => {
    const controller = new AbortController();
    listProducts(offset, controller.signal, ADMIN_PAGE_SIZE).then(data => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(data?.products) || typeof data.pagination?.hasMore !== 'boolean' ||
          data.products.length > ADMIN_PAGE_SIZE ||
          (data.pagination.offset !== undefined && data.pagination.offset !== offset)) {
        throw new Error('O servidor retornou uma paginação inválida. Tente novamente.');
      }
      if (!data.products.length && offset > 0) {
        // A stale/direct URL should recover in one request, not walk thousands of pages.
        setParams({}, { replace: true });
        return;
      }
      setError(null);
      setResponse({ offset, revision, data });
    }).catch(error => {
      if (controller.signal.aborted) return;
      setError(error);
      setResponse({ offset, revision, data: null });
    });
    return () => controller.abort();
  }, [offset, revision, setParams]);

  function load(nextPage = page) {
    setError(null);
    if (nextPage !== page) setParams(nextPage > 1 ? { page: String(nextPage) } : {});
    else setRevision(current => current + 1);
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
      load(result?.products.length === 1 && page > 1 ? page - 1 : page);
    } catch (error) {
      setError(error);
      if (error.status === 404) {
        setMessage('Este produto já foi removido. A lista foi atualizada.');
        load(result?.products.length === 1 && page > 1 ? page - 1 : page);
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
      <Link className="button button-accent" to={`/admin/catalog/new${page > 1 ? `?page=${page}` : ''}`}><Icon name="add" /> Novo produto</Link>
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
                <ProductImage key={`${product.id}:${product.image}`} product={product} />
                <div><strong>{product.name}</strong><small>#{product.id}</small></div>
              </div></td>
              <td>{product.category || 'Sem categoria'}</td><td>{formatPrice(Number(product.price))}</td>
              <td><div className="product-actions">
                <Link className="button button-quiet button-small" to={`/admin/catalog/${product.id}/edit${page > 1 ? `?page=${page}` : ''}`} aria-label={`Editar ${product.name}`}><Icon name="edit" /> Editar</Link>
                <button className="button button-danger button-small" disabled={pending || blocked} onClick={() => confirm(product)} aria-label={`Excluir ${product.name}`}><Icon name="delete" /> Excluir</button>
              </div></td>
            </tr>)}</tbody>
          </table></div>
          <nav className="product-pagination" aria-label="Páginas de produtos">
            <button className="button button-quiet" disabled={page === 1 || pending} onClick={() => load(page - 1)}>Anterior</button>
            <span role="status">Página {page} · {result.products.length} {result.products.length === 1 ? 'produto' : 'produtos'} nesta página{page === 1 && !result.pagination.hasMore ? ' · Página única' : ''}</span>
            <button className="button button-quiet" disabled={!result.pagination.hasMore || pending} onClick={() => load(page + 1)}>Próxima</button>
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
