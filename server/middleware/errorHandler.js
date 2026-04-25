/**
 * server/middleware/errorHandler.js — Global error handler
 */
const { logger } = require("../utils/logger");

const errorHandler = (err, req, res, next) => {
  // Default to 500 if no status
  err.statusCode = err.statusCode || 500;
  err.status = err.status || "error";

  // Log server errors
  if (err.statusCode >= 500) {
    logger.error({
      message: err.message,
      stack: err.stack,
      url: req.url,
      method: req.method,
    });
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ status: "fail", error: messages.join("; ") });
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({
      status: "fail",
      error: `${field} already exists`,
    });
  }

  // Operational errors (known, expected)
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      status: err.status,
      error: err.message,
    });
  }

  // Unknown errors — don't leak details in production
  if (process.env.NODE_ENV === "production") {
    return res.status(500).json({
      status: "error",
      error: "Internal server error",
    });
  }

  // Dev: send full error
  res.status(err.statusCode).json({
    status: err.status,
    error: err.message,
    stack: err.stack,
  });
};

module.exports = { errorHandler };
