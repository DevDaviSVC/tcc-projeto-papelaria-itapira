import Icon from '../components/Icon';
import { Link } from "react-router-dom";
import useCatalog from "../hooks/useCatalog";
import ProductImage from "../components/ProductImage";
import ProductCard from "../components/ProductCard";
import CatalogState from "../components/CatalogState";
import { formatPrice, getContactLink } from "../utils/format";
import NotFound from "./NotFound";

export default function Product() {
  const { catalog, product, productError: error, productLoading, reload } = useCatalog();
  if (error?.status === 404) return <NotFound />;
  if (productLoading || error || !product)
    return (
      <main id="main" className="container section">
        <CatalogState error={error} onRetry={reload} />
      </main>
    );
  const contactLink = getContactLink(product);
  const related = (catalog?.products || [])
    .filter((item) => item.id !== product.id && item.category === product.category)
    .slice(0, 3);
  return (
    <main id="main" className="container">
      <nav className="breadcrumb" aria-label="Caminho da página">
        <a href="/">Início</a>
        <span>/</span>
        <Link to="/vitrine">Produtos</Link>
        <span>/</span>
        <span aria-current="page">{product.name}</span>
      </nav>
      <section className="product-detail">
        <ProductImage key={`${product.id}:${product.image}`} product={product} priority />
        <div className="product-details">
          <Link className="eyebrow" to={`/vitrine?cat=${encodeURIComponent(product.category)}`}>
            {product.categoryLabel}
          </Link>
          <h1>{product.name}</h1>
          <p>{product.description || 'Converse com a loja para saber mais sobre este produto.'}</p>
          <div className="price">{formatPrice(product.price)}</div>
          <p className="fine-print">
            Consulte a disponibilidade e o preço com a loja.
          </p>
          <div className="actions">
            <a
              className="button button-accent"
              href={contactLink}
              target={contactLink.startsWith("https:") ? "_blank" : undefined}
              rel="noreferrer"
            >
              {contactLink.startsWith("https:")
                ? "Conversar no WhatsApp"
                : "Consultar com a loja"} <Icon name="arrow" />
            </a>
            <Link className="text-link" to="/vitrine">
              Voltar à vitrine
            </Link>
          </div>
          <div className="product-description">
            <h2>Feito para sua rotina</h2>
            <p>
              Conte com nosso atendimento para escolher seus materiais. A compra
              é combinada diretamente com a papelaria.
            </p>
          </div>
        </div>
      </section>
      <button className="text-link catalog-refresh" onClick={reload}>Atualizar produto</button>
      {related.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <h2>Combine com suas ideias</h2>
            <Link className="text-link" to="/vitrine">
              Explorar a loja <Icon name="forward" />
            </Link>
          </div>
          <div className="product-grid">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
