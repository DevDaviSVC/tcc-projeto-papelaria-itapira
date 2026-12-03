import express from "express";
import productRoutes from "../product.js";
import { createAdmin } from "../../controllers/adminController.js";
import authenticateAdmin, { requireOwner } from "../../middlewares/authMiddleware.js";

const router = express.Router();
router.get("/me", authenticateAdmin, (req, res) => res.json({ admin: req.admin }));
router.post("/admins", authenticateAdmin, requireOwner, createAdmin);
router.use("/products", authenticateAdmin, productRoutes);

export default router;
