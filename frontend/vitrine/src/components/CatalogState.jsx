export default function CatalogState({ error, onRetry }) {
  return <div className="empty-state" role={error ? 'alert' : 'status'}>
    <p>{error?.message || error || 'Carregando produtos…'}</p>
    {error && onRetry && <button className="button button-quiet" onClick={onRetry}>Tentar novamente</button>}
  </div>;
}
