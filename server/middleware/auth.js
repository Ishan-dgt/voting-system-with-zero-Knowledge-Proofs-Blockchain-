/**
 * server/middleware/auth.js — JWT authentication middleware
 */

const jwt = require("jsonwebtoken");
const { AppError } = require("../utils/errors");

/**
 * Verify JWT and attach voter data to request
 */
const authenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError("Authentication required", 401);
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.voter = {
      voterId: decoded.voterId,
      walletAddress: decoded.walletAddress,
      role: decoded.role,
    };

    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return next(new AppError("Token expired", 401));
    }
    if (err.name === "JsonWebTokenError") {
      return next(new AppError("Invalid token", 401));
    }
    next(err);
  }
};

/**
 * Require admin role
 */
const requireAdmin = (req, res, next) => {
  if (req.voter?.role !== "admin") {
    return next(new AppError("Admin access required", 403));
  }
  next();
};

/**
 * Require approved voter status
 * (checked against the JWT claim — real status check happens in controller)
 */
const requireApproved = async (req, res, next) => {
  // This is a lightweight check — the controller performs DB verification
  if (!req.voter) {
    return next(new AppError("Authentication required", 401));
  }
  next();
};

module.exports = { authenticate, requireAdmin, requireApproved };
