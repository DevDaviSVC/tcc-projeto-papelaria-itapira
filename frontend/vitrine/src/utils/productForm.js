export function readProductFields(elements) {
  const data = {};
  for (const [key, limit] of [['name', 100], ['category', 100], ['description', 5000]]) {
    const value = elements.namedItem(key).value.trim();
    const hasInvalidControl = [...value].some(character => {
      const code = character.charCodeAt(0);
      return code < 32 && ![9, 10, 13].includes(code);
    });
    if ((key !== 'description' && !value) || [...value].length > limit || hasInvalidControl) {
      throw new Error('Confira o nome, a categoria e a descrição do produto.');
    }
    data[key] = value;
  }
  const price = elements.namedItem('price').value.trim().replace(',', '.');
  if (!/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(price)) throw new Error('Informe um preço de 0 a 99999999,99, com até duas casas decimais, sem separador de milhares.');
  const [integer, cents = ''] = price.split('.');
  data.price = `${integer}.${cents.padEnd(2, '0')}`;
  return data;
}

export function validateProductImage(file, required) {
  if (!file) {
    if (required) throw new Error('Selecione a imagem principal do produto.');
    return;
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Selecione uma imagem JPEG, PNG ou WebP.');
  if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('A imagem deve ter conteúdo e no máximo 5 MiB.');
}
