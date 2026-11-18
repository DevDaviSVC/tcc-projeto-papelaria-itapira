import { Link } from 'react-router-dom';

export default function ProductFeedback({ error, message }) {
  return <>
    {error && <div className="product-feedback error-message" role="alert">
      <p>{error.message}</p>
      {error.status === 401 && <Link className="text-link" to="/login">Entrar novamente</Link>}
    </div>}
    {message && <p className="product-feedback" role="status">{message}</p>}
  </>;
}
