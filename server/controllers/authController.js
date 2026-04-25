/**
 * server/controllers/authController.js
 * ─────────────────────────────────────
 * Handles voter registration and authentication.
 *
 * Security model:
 *   1. Wallet signature proves ownership of Ethereum address
 *   2. Biometric hash comparison verifies physical presence
 *   3. ZKP commitment stored for Merkle tree construction
 *   4. JWT tokens for API session management
 */

const jwt = require("jsonwebtoken");
const { ethers } = require("ethers");
const crypto = require("crypto");
const Voter = require("../models/Voter");
const { logger } = require("../utils/logger");
const { AppError } = require("../utils/errors");

// In-memory challenge store (use Redis in production)
const challengeStore = new Map();
const CHALLENGE_TTL = 5 * 60 * 1000; // 5 minutes

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

/**
 * Generate a cryptographically secure nonce for wallet signing
 */
function generateChallenge(walletAddress) {
  const nonce = crypto.randomBytes(32).toString("hex");
  const message = [
    "ZKPVote Authentication",
    `Wallet: ${walletAddress.toLowerCase()}`,
    `Nonce: ${nonce}`,
    `Timestamp: ${Date.now()}`,
    "",
    "By signing this message, you confirm ownership of this wallet.",
    "This signature cannot be used to execute transactions.",
  ].join("\n");

  challengeStore.set(walletAddress.toLowerCase(), {
    message,
    nonce,
    expiresAt: Date.now() + CHALLENGE_TTL,
  });

  // Auto-cleanup
  setTimeout(() => {
    challengeStore.delete(walletAddress.toLowerCase());
  }, CHALLENGE_TTL);

  return message;
}

/**
 * Verify that the signature was produced by walletAddress signing message
 */
function verifyWalletSignature(walletAddress, message, signature) {
  try {
    const recoveredAddress = ethers.verifyMessage(message, signature);
    return recoveredAddress.toLowerCase() === walletAddress.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Generate JWT access token
 */
function generateAccessToken(voter) {
  return jwt.sign(
    {
      voterId: voter.voterId,
      walletAddress: voter.walletAddress,
      role: voter.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

/**
 * Generate JWT refresh token
 */
function generateRefreshToken(voter) {
  return jwt.sign(
    { voterId: voter.voterId },
    process.env.JWT_SECRET + "_refresh",
    { expiresIn: "7d" }
  );
}

// ─────────────────────────────────────────────────────────────
// Controllers
// ─────────────────────────────────────────────────────────────

const authController = {
  /**
   * GET /api/auth/challenge/:walletAddress
   * Returns a challenge message for wallet signing
   */
  getChallenge: async (req, res, next) => {
    try {
      const { walletAddress } = req.params;

      if (!ethers.isAddress(walletAddress)) {
        throw new AppError("Invalid wallet address", 400);
      }

      const message = generateChallenge(walletAddress);
      res.json({ message, expiresIn: CHALLENGE_TTL / 1000 });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/auth/register
   * Register a new voter
   */
  register: async (req, res, next) => {
    try {
      const {
        walletAddress,
        biometricHash,
        biometricType,
        commitment,
        signature,
        signedMessage,
        fullName,
        nationalIdHash,
      } = req.body;

      // 1. Verify wallet signature
      const challenge = challengeStore.get(walletAddress.toLowerCase());
      if (!challenge || challenge.expiresAt < Date.now()) {
        throw new AppError("Challenge expired or not found. Request a new one.", 400);
      }

      if (signedMessage !== challenge.message) {
        throw new AppError("Signed message does not match challenge", 400);
      }

      const sigValid = verifyWalletSignature(walletAddress, signedMessage, signature);
      if (!sigValid) {
        throw new AppError("Invalid wallet signature", 401);
      }

      // Clear used challenge
      challengeStore.delete(walletAddress.toLowerCase());

      // 2. Check if wallet already registered
      const existing = await Voter.findByWallet(walletAddress);
      if (existing) {
        throw new AppError("Wallet address already registered", 409);
      }

      // 3. Check if commitment already registered (prevents commitment reuse)
      const commitmentExists = await Voter.findOne({ commitment });
      if (commitmentExists) {
        throw new AppError("Commitment already registered", 409);
      }

      // 4. (Optional) Check national ID uniqueness
      if (nationalIdHash) {
        const idExists = await Voter.findOne({ nationalIdHash });
        if (idExists) {
          throw new AppError("National ID already registered", 409);
        }
      }

      // 5. Create voter record
      // Note: biometricHash is stored as bcrypt(biometricHash) via pre-save hook
      const voter = new Voter({
        walletAddress: walletAddress.toLowerCase(),
        biometricHash,
        biometricType: biometricType || "fingerprint",
        commitment,
        fullName,
        nationalIdHash,
        status: "pending", // Requires admin approval before voting
      });

      await voter.save();

      logger.info(`New voter registered: ${voter.voterId} (wallet: ${walletAddress})`);

      res.status(201).json({
        message: "Registration successful. Awaiting admin approval.",
        voterId: voter.voterId,
        status: voter.status,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/auth/login
   * Authenticate voter
   */
  login: async (req, res, next) => {
    try {
      const { walletAddress, biometricHash, signature, signedMessage } = req.body;

      // 1. Find voter
      const voter = await Voter.findOne({
        walletAddress: walletAddress.toLowerCase(),
      });

      if (!voter) {
        // Don't reveal whether wallet exists — prevents enumeration
        throw new AppError("Invalid credentials", 401);
      }

      // 2. Check voter status
      if (voter.status === "pending") {
        throw new AppError("Your registration is pending approval", 403);
      }
      if (voter.status === "rejected" || voter.status === "suspended") {
        throw new AppError("Your account has been suspended", 403);
      }

      // 3. Verify challenge signature
      const challenge = challengeStore.get(walletAddress.toLowerCase());
      if (!challenge || challenge.expiresAt < Date.now()) {
        throw new AppError("Challenge expired. Please request a new challenge.", 400);
      }

      if (signedMessage !== challenge.message) {
        throw new AppError("Signed message does not match challenge", 400);
      }

      const sigValid = verifyWalletSignature(walletAddress, signedMessage, signature);
      if (!sigValid) {
        throw new AppError("Invalid wallet signature", 401);
      }

      challengeStore.delete(walletAddress.toLowerCase());

      // 4. Verify biometric
      const bioValid = await voter.verifyBiometric(biometricHash);
      if (!bioValid) {
        logger.warn(`Failed biometric verification for voter ${voter.voterId}`);
        throw new AppError("Biometric verification failed", 401);
      }

      // 5. Generate tokens
      const accessToken = generateAccessToken(voter);
      const refreshToken = generateRefreshToken(voter);

      // Store refresh token hash
      const crypto = require("crypto");
      voter.refreshTokenHash = crypto
        .createHash("sha256")
        .update(refreshToken)
        .digest("hex");
      voter.lastLoginAt = new Date();
      voter.lastLoginIp = req.ip;
      await voter.save();

      // Set refresh token as httpOnly cookie
      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      logger.info(`Voter logged in: ${voter.voterId}`);

      res.json({
        accessToken,
        voter: voter.toJSON(),
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/auth/refresh
   */
  refreshToken: async (req, res, next) => {
    try {
      const { refreshToken } = req.cookies;
      if (!refreshToken) throw new AppError("No refresh token", 401);

      const decoded = jwt.verify(
        refreshToken,
        process.env.JWT_SECRET + "_refresh"
      );

      const voter = await Voter.findOne({ voterId: decoded.voterId });
      if (!voter) throw new AppError("Voter not found", 401);

      // Verify token matches stored hash
      const crypto = require("crypto");
      const tokenHash = crypto
        .createHash("sha256")
        .update(refreshToken)
        .digest("hex");

      if (voter.refreshTokenHash !== tokenHash) {
        throw new AppError("Invalid refresh token", 401);
      }

      const newAccessToken = generateAccessToken(voter);
      res.json({ accessToken: newAccessToken });
    } catch (err) {
      if (err.name === "JsonWebTokenError") {
        return next(new AppError("Invalid token", 401));
      }
      next(err);
    }
  },

  /**
   * POST /api/auth/logout
   */
  logout: async (req, res, next) => {
    try {
      const voter = await Voter.findOne({ voterId: req.voter.voterId });
      if (voter) {
        voter.refreshTokenHash = undefined;
        await voter.save();
      }

      res.clearCookie("refreshToken");
      res.json({ message: "Logged out successfully" });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/auth/me
   */
  getProfile: async (req, res, next) => {
    try {
      const voter = await Voter.findOne({
        voterId: req.voter.voterId,
      }).select("-biometricHash -refreshTokenHash");

      if (!voter) throw new AppError("Voter not found", 404);

      res.json({ voter });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = { authController };
