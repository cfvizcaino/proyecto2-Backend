import jwt from "jsonwebtoken";
import Usuario from "../models/usuarioModel.js";

export const protegerRuta = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      token = req.headers.authorization.split(" ")[1];

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.usuario = await Usuario.findById(decoded.id).select("-password");

      if (!req.usuario || req.usuario.inhabilitado) {
        return res.status(401).json({ message: "Token inválido o expirado" });
      }

      return next();
    } catch (error) {
      return res.status(401).json({ message: "Token inválido o expirado" });
    }
  }

  if (!token) {
    return res.status(401).json({ message: "No autorizado, falta token" });
  }
};
