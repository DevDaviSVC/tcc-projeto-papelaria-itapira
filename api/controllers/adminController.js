import bcrypt from "bcrypt";
import adminModel from "../models/adminModel.js";

export async function createAdmin(req, res, next) {
    const { username, password } = req.body ?? {};
    const normalizedUsername = typeof username === "string" ? username.trim() : "";
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,49}$/.test(normalizedUsername)) {
        return res.status(400).json({ error: "Use um usuário de 3 a 50 caracteres, começando por letra ou número e contendo apenas letras sem acentos, números, ponto, hífen ou sublinhado." });
    }
    if (typeof password !== "string" || [...password].length < 8 ||
        !password.trim() || Buffer.byteLength(password, "utf8") > 72) {
        return res.status(400).json({ error: "A senha deve ter pelo menos 8 caracteres e no máximo 72 bytes (acentos e símbolos podem ocupar mais de um byte)." });
    }

    const duplicate = () => res.status(409).json({ error: "Já existe um administrador com esse usuário." });
    try {
        if (await adminModel.existsByUsername(normalizedUsername)) return duplicate();
        const passwordHash = await bcrypt.hash(password, 10);
        const admin = await adminModel.create(normalizedUsername, passwordHash);
        // A restrição UNIQUE também resolve cadastros concorrentes após a consulta inicial.
        if (!admin) return duplicate();
        return res.status(201).json({ admin: {
            id: admin.id, username: admin.username, role: admin.role, created_at: admin.created_at,
        } });
    } catch (error) {
        return next(error);
    }
}
