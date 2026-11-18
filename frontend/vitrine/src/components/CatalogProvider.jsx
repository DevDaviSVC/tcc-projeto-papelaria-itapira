import { useEffect, useState } from 'react';
import CatalogContext from '../context/CatalogContext';
import { loadCatalog, loadProduct } from '../services/catalog';

export default function CatalogProvider({ pathname, children }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ catalog: null, product: null, loading: true, productLoading: true, error: null, productError: null });
  useEffect(() => {
    const detail = /^\/product\/([^/]+)\/?$/.exec(pathname);
    if (pathname.replace(/\/$/, '') !== '/vitrine' && !detail) return;
    const controller = new AbortController();
    const update = changes => { if (!controller.signal.aborted) setState(current => ({ ...current, ...changes })); };
    // Deferred start avoids a duplicate request during StrictMode's setup/cleanup probe.
    const timer = setTimeout(() => {
      loadCatalog(controller.signal).then(catalog => update({ catalog, loading: false }))
        .catch(error => update({ error, loading: false }));
      if (detail) loadProduct(detail[1], controller.signal).then(product => update({ product, productLoading: false }))
        .catch(productError => update({ productError, productLoading: false }));
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [pathname, attempt]);
  function reload() {
    setState({ catalog: null, product: null, loading: true, productLoading: true, error: null, productError: null });
    setAttempt(value => value + 1);
  }
  return <CatalogContext.Provider value={{ ...state, reload }}>{children}</CatalogContext.Provider>;
}
