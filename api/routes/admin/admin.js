import express from "express";
import productRoutes from "../product.js";
import { createAdmin } from "../../controllers/adminController.js";
import { requireOwner } from "../../middlewares/authMiddleware.js";

const router = express.Router();
router.get("/me", (req, res) => res.json({ admin: req.admin }));
router.post("/admins", requireOwner, createAdmin);
router.use("/products", productRoutes);

export default router;
