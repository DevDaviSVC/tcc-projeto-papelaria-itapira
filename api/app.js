import express from "express";
import path from "path";

import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Importando rotas
import adminRoutes from "./routes/admin/admin.js";
import publicRoutes, { sendNotFound } from "./routes/public/static/public.js";
import authRoutes from "./routes/auth/auth.js";
import productRoutes from './routes/public/products.js';
import HttpError from './utils/httpError.js';

// Instanciando servidor express
const app = express();
app.disable('x-powered-by');

// Middlewares
app.use(express.json({ limit: "16kb" }));
app.use(['/products', '/auth', '/admin'], (req, res, next) => {
    res.set('X-Robots-Tag', 'noindex');
    next();
});

// Rotas
// Arquivos históricos preservados por solicitação não fazem parte do site publicado.
app.get(['/parts.html', '/product2.html'], (req, res) => {
    res.set('X-Robots-Tag', 'noindex').status(404).json({ error: 'Recurso não encontrado' });
});
app.get('/index.html', (req, res) => res.redirect(301, '/'));
app.use(express.static(path.join(__dirname, 'public')));
app.use("/", publicRoutes);
app.use("/auth", authRoutes);
app.use('/products', productRoutes);

app.use("/admin", adminRoutes);

function acceptsHtmlNavigation(req) {
    const accept = req.get('Accept') || '';
    return ['GET', 'HEAD'].includes(req.method) &&
        /(?:^|,)\s*text\/html(?:\s*;|\s*,|\s*$)/i.test(accept);
}

function isApiRequest(req) {
    return ['/auth', '/admin', '/products', '/health'].some(prefix =>
        req.path === prefix || req.path.startsWith(`${prefix}/`));
}

function isStaticResourceRequest(req) {
    return path.extname(req.path) !== '' ||
        ['/assets', '/app-assets', '/css', '/fonts', '/js'].some(prefix =>
            req.path === prefix || req.path.startsWith(`${prefix}/`));
}

// Navegações públicas desconhecidas recebem a página React 404 com status 404.
// APIs e recursos estáticos continuam com respostas próprias e nunca recebem o app shell.
app.use((req, res, next) => {
    if (acceptsHtmlNavigation(req) && !isApiRequest(req) && !isStaticResourceRequest(req)) {
        return sendNotFound(req, res, next);
    }
    res.set('X-Robots-Tag', 'noindex').status(404).json({ error: 'Recurso não encontrado' });
});

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({ error: "JSON inválido" });
    }
    if (error.type === "entity.too.large") {
        return res.status(413).json({ error: "Corpo da requisição muito grande" });
    }
    console.error("Erro interno da API:", error.code || "INTERNAL_ERROR");
    return res.status(500).json({ error: "Erro interno do servidor" });
});

export default app;
