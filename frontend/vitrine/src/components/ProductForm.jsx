import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { catalogPath } from '../utils/adminNavigation';
import { createProduct, replaceProductImage, updateProduct } from '../services/products';
import { readProductFields, validateProductImage } from '../utils/productForm';
import ProductFeedback from './ProductFeedback';

export default function ProductForm({ product }) {
  const navigate = useNavigate();
  const returnPath = catalogPath(useLocation().search);
  const submitting = useRef(false);
  const fileInput = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const editing = Boolean(product);
  const blocked = [401, 403, 404].includes(error?.status);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function chooseImage(event) {
    const image = event.target.files[0];
    setError(null);
    setFile(null);
    setPreview('');
    try {
      validateProductImage(image, false);
      setFile(image || null);
      if (image) setPreview(URL.createObjectURL(image));
    } catch (error) {
      event.target.value = '';
      setError(error);
    }
  }
  async function submit(event) {
    event.preventDefault();
    if (submitting.current || blocked) return;
    setError(null);
    let data;
    try {
      data = readProductFields(event.currentTarget.elements);
      validateProductImage(file, !editing);
    } catch (error) { setError(error); return; }
    submitting.current = true;
    setPending(true);
    let fieldsSaved = false;
    try {
      let result;
      if (editing) {
        result = await updateProduct(product.id, data);
        fieldsSaved = true;
        if (file) result = await replaceProductImage(product.id, file);
      } else result = await createProduct(data, file);
      navigate(editing ? returnPath : '/admin/catalog', { replace: true, state: {
        message: [editing ? 'Produto atualizado com sucesso.' : 'Produto cadastrado com sucesso.', ...(result.warnings || [])].join(' '),
      } });
    } catch (error) {
      setError(fieldsSaved ? Object.assign(new Error(`Os dados foram salvos, mas não foi possível confirmar a troca da imagem. ${error.message}`), { status: error.status }) : error);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return <section className="table-panel product-form-panel">
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending || blocked}>
        <legend className="visually-hidden">Dados do produto</legend>
        <div className="product-form-grid">
          <div>
            <div className="field"><label htmlFor="product-name">Nome</label>
              <input id="product-name" name="name" required maxLength={100} defaultValue={product?.name || ''} /></div>
            <div className="field"><label htmlFor="product-description">Descrição (opcional)</label>
              <textarea id="product-description" name="description" rows={5} maxLength={5000} defaultValue={product?.description || ''} /></div>
            <div className="field"><label htmlFor="product-price">Preço (R$)</label>
              <input id="product-price" name="price" inputMode="decimal" required maxLength={11} defaultValue={product ? String(product.price).replace('.', ',') : ''} aria-describedby="product-price-help" />
              <small id="product-price-help">Exemplo: 29,90. Não use separador de milhares.</small></div>
            <div className="field"><label htmlFor="product-category">Categoria</label>
              <input id="product-category" name="category" required maxLength={100} defaultValue={product?.category || ''} /></div>
          </div>
          <div>
            <div className="field"><label htmlFor="product-image">{editing ? 'Substituir imagem principal (opcional)' : 'Imagem principal'}</label>
              <input ref={fileInput} id="product-image" name="image" type="file" accept="image/jpeg,image/png,image/webp" required={!editing} onChange={chooseImage} aria-describedby="product-image-help" />
              <small id="product-image-help">Uma imagem JPEG, PNG ou WebP de até 5 MiB e 25 megapixels. Imagens animadas não são aceitas.</small></div>
            {(preview || product?.image) && <img className="product-form-preview" src={preview || product.image} alt="Prévia da imagem principal do produto" />}
            {file && <button type="button" className="text-link" onClick={() => { setFile(null); setPreview(''); fileInput.current.value = ''; }}>Remover imagem selecionada</button>}
          </div>
        </div>
        <button className="button button-accent" type="submit">{pending ? 'Salvando…' : editing ? 'Salvar alterações' : 'Cadastrar produto'}</button>
      </fieldset>
      <ProductFeedback error={error} />
      {!pending && <Link className="text-link product-back-link" to={returnPath}>Voltar à listagem</Link>}
    </form>
  </section>;
}
