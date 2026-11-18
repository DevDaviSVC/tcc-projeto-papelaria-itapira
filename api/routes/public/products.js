import express from 'express';
import { listProducts, getProduct } from '../../controllers/productController.js';
import { productId } from '../../utils/productValidation.js';

const router = express.Router();
router.use((req, res, next) => { res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex'); next(); });
router.param('id', (req, res, next, id) => { req.productId = productId(id); next(); });
router.get('/', listProducts);
router.get('/:id', getProduct);
export default router;
