/**
 * server/routes/auth.js — Authentication routes
 *
 * POST /api/auth/register  — Voter registration with biometric
 * POST /api/auth/login     — Login with wallet + biometric
 * POST /api/auth/verify    — Verify wallet signature
 * POST /api/auth/refresh   — Refresh JWT token
 * POST /api/auth/logout    — Logout
 */

const express = require("express");
const router = express.Router();
const Joi = require("joi");
const { authController } = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

// ─── Validation schemas ─────────────────────────────────────

const registerSchema = Joi.object({
  walletAddress: Joi.string()
    .pattern(/^0x[a-fA-F0-9]{40}$/)
    .required()
    .messages({ "string.pattern.base": "Invalid Ethereum wallet address" }),

  // Biometric hash: SHA-256 hex string (64 chars)
  biometricHash: Joi.string()
    .length(64)
    .hex()
    .required()
    .messages({ "string.hex": "biometricHash must be a hex string" }),

  biometricType: Joi.string()
    .valid("fingerprint", "face", "iris", "voice")
    .default("fingerprint"),

  // ZKP commitment: Poseidon(voter_secret, biometric_hash)
  commitment: Joi.string().required(),

  // Wallet signature proving ownership of walletAddress
  signature: Joi.string().required(),

  // The message that was signed (we verify it matches expected)
  signedMessage: Joi.string().required(),

  fullName: Joi.string().max(100).optional(),
  nationalIdHash: Joi.string().optional(),
});

const loginSchema = Joi.object({
  walletAddress: Joi.string()
    .pattern(/^0x[a-fA-F0-9]{40}$/)
    .required(),

  // Fresh biometric hash for re-verification
  biometricHash: Joi.string().length(64).hex().required(),

  // Signed challenge from /api/auth/challenge
  signature: Joi.string().required(),
  signedMessage: Joi.string().required(),
});

const challengeSchema = Joi.object({
  walletAddress: Joi.string()
    .pattern(/^0x[a-fA-F0-9]{40}$/)
    .required(),
});

// ─── Routes ─────────────────────────────────────────────────

/**
 * GET /api/auth/challenge
 * Returns a nonce that the wallet must sign to prove ownership.
 * Prevents replay attacks on login.
 */
router.get("/challenge/:walletAddress", authController.getChallenge);

/**
 * POST /api/auth/register
 * Register a new voter.
 * Validates wallet signature and stores hashed biometric + ZKP commitment.
 */
router.post("/register", validate(registerSchema), authController.register);

/**
 * POST /api/auth/login
 * Authenticate with wallet signature + biometric verification.
 * Returns JWT access token.
 */
router.post("/login", validate(loginSchema), authController.login);

/**
 * POST /api/auth/refresh
 * Refresh JWT access token using refresh token cookie.
 */
router.post("/refresh", authController.refreshToken);

/**
 * POST /api/auth/logout
 * Invalidate refresh token.
 */
router.post("/logout", authenticate, authController.logout);

/**
 * GET /api/auth/me
 * Get current voter profile.
 */
router.get("/me", authenticate, authController.getProfile);

module.exports = router;
