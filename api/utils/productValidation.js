import HttpError from './httpError.js';

const invalid = message => { throw new HttpError(400, message); };
export function productId(value) {
    if (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483647) invalid('Identificador de produto inválido.');
    return Number(value);
}

export function productData(body, partial = false) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Dados do produto inválidos.');
    const fields = ['name', 'description', 'price', 'category'];
    if (Object.keys(body).some(key => !fields.includes(key))) invalid('Campo de produto não permitido.');
    if (!Object.keys(body).length) invalid('Informe os dados do produto.');
    const data = {};
    for (const [field, limit] of [['name', 100], ['category', 100], ['description', 5000]]) {
        if (!(field in body)) {
            if (!partial && field !== 'description') invalid(`Campo obrigatório: ${field}.`);
            continue;
        }
        const value = body[field];
        if (field === 'description' && value === null) { data[field] = null; continue; }
        if (typeof value !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value) ||
            [...value.trim()].length > limit || (field !== 'description' && !value.trim())) invalid(`Campo inválido: ${field}.`);
        data[field] = value.trim() || null;
    }
    if ('price' in body) {
        if (!['string', 'number'].includes(typeof body.price)) invalid('Preço inválido.');
        const price = String(body.price);
        if (!/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(price)) invalid('Use um preço entre 0 e 99999999.99, com até duas casas decimais e ponto decimal.');
        const [integer, cents = ''] = price.split('.');
        data.price = `${integer}.${cents.padEnd(2, '0')}`;
    } else if (!partial) invalid('Campo obrigatório: price.');
    return data;
}

export function pagination(query) {
    if (Object.keys(query).some(key => !['limit', 'offset'].includes(key))) invalid('Parâmetro de consulta não permitido.');
    const result = {};
    for (const [key, fallback, maximum] of [['limit', 20, 100], ['offset', 0, 2147483647]]) {
        const value = query[key] ?? String(fallback);
        if (typeof value !== 'string' || !/^(0|[1-9]\d*)$/.test(value) || Number(value) > maximum || (key === 'limit' && Number(value) < 1)) invalid(`Parâmetro inválido: ${key}.`);
        result[key] = Number(value);
    }
    return result;
}
