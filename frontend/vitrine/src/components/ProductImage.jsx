import { useState } from 'react';
import { MdInventory2 } from 'react-icons/md';

export default function ProductImage({ product, badge = false, priority = false }) {
  const [failed, setFailed] = useState(false);
  return <div className="product-image">
    {product.image && !failed
      ? <img src={product.image} alt={product.alt || product.name} width={600} height={priority ? 600 : 500} decoding="async" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} onError={() => setFailed(true)} />
      : <MdInventory2 className="product-symbol" aria-label={`Imagem indisponível de ${product.name}`} role="img" />}
    {badge && product.badge && <span className="pill">{product.badge}</span>}
  </div>;
}
