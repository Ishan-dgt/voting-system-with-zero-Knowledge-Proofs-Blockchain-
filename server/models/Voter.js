/**
 * server/models/Voter.js — Voter data model
 *
 * Security design:
 *   - Raw biometric data is NEVER stored here (hashed client-side)
 *   - voter_secret is NEVER stored (kept only by the voter)
 *   - commitment is the Poseidon hash used in the ZKP Merkle tree
 *   - walletAddress binds voter to their Ethereum wallet
 */

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");

const VoterSchema = new mongoose.Schema(
  {
    // Unique voter identifier (UUID v4)
    voterId: {
      type: String,
      default: uuidv4,
      unique: true,
      index: true,
    },

    // Ethereum wallet address (lowercase for consistency)
    walletAddress: {
      type: String,
      required: [true, "Wallet address is required"],
      unique: true,
      lowercase: true,
      match: [/^0x[a-fA-F0-9]{40}$/, "Invalid Ethereum address"],
      index: true,
    },

    // Full name (optional — for admin display only)
    fullName: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    // Email (hashed for privacy-preserving uniqueness check)
    emailHash: {
      type: String,
      unique: true,
      sparse: true, // Allow null
    },

    // Biometric commitment: Poseidon(voter_secret, biometric_hash)
    // This is the Merkle tree leaf — does NOT reveal biometric or secret
    commitment: {
      type: String,
      required: [true, "ZKP commitment is required"],
      unique: true,
    },

    // SHA-256 of biometric data (fingerprint/face vector hash)
    // Used to verify re-authentication; raw biometric NEVER stored
    biometricHash: {
      type: String,
      required: [true, "Biometric hash is required"],
    },

    // Biometric type registered with
    biometricType: {
      type: String,
      enum: ["fingerprint", "face", "iris", "voice"],
      default: "fingerprint",
    },

    // National ID hash (for identity uniqueness — optional)
    nationalIdHash: {
      type: String,
      unique: true,
      sparse: true,
    },

    // Merkle tree leaf index (assigned by admin after registration)
    merkleLeafIndex: {
      type: Number,
      default: null,
    },

    // Registration status
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "suspended"],
      default: "pending",
    },

    // Role
    role: {
      type: String,
      enum: ["voter", "admin"],
      default: "voter",
    },

    // Elections this voter has participated in (nullifiers stored on-chain,
    // but we track election IDs here for UX purposes)
    votedElections: [
      {
        electionId: String,
        votedAt: Date,
      },
    ],

    // Admin approval metadata
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Voter",
    },
    approvedAt: Date,

    // Last login
    lastLoginAt: Date,
    lastLoginIp: String,

    // JWT refresh token hash (for session management)
    refreshTokenHash: String,
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        // Never expose sensitive fields in JSON responses
        delete ret.biometricHash;
        delete ret.nationalIdHash;
        delete ret.emailHash;
        delete ret.refreshTokenHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// ─────────────────────────────────────────────────────────────
// Indexes
// ─────────────────────────────────────────────────────────────

VoterSchema.index({ status: 1 });
VoterSchema.index({ role: 1 });
VoterSchema.index({ createdAt: -1 });

// ─────────────────────────────────────────────────────────────
// Instance Methods
// ─────────────────────────────────────────────────────────────

/**
 * Verify biometric hash matches stored hash
 * @param {string} incomingBiometricHash - SHA-256 hash from client
 */
VoterSchema.methods.verifyBiometric = async function (incomingBiometricHash) {
  // We use bcrypt to compare so timing attacks are mitigated
  // biometricHash is stored as bcrypt(sha256(biometric))
  return await bcrypt.compare(incomingBiometricHash, this.biometricHash);
};

/**
 * Mark as having voted in an election
 * @param {string} electionId
 */
VoterSchema.methods.recordVote = async function (electionId) {
  this.votedElections.push({ electionId, votedAt: new Date() });
  return this.save();
};

/**
 * Check if already voted in election (local check — on-chain is authoritative)
 * @param {string} electionId
 */
VoterSchema.methods.hasVotedIn = function (electionId) {
  return this.votedElections.some((v) => v.electionId === electionId);
};

// ─────────────────────────────────────────────────────────────
// Static Methods
// ─────────────────────────────────────────────────────────────

/**
 * Find voter by wallet address (case-insensitive)
 */
VoterSchema.statics.findByWallet = function (walletAddress) {
  return this.findOne({ walletAddress: walletAddress.toLowerCase() });
};

/**
 * Get all approved voters (for building Merkle tree)
 */
VoterSchema.statics.getApprovedVoters = function () {
  return this.find({ status: "approved" }).select("commitment merkleLeafIndex");
};

// ─────────────────────────────────────────────────────────────
// Pre-save hooks
// ─────────────────────────────────────────────────────────────

VoterSchema.pre("save", async function (next) {
  // Hash biometric on first save (if it looks unhashed)
  if (this.isModified("biometricHash") && !this.biometricHash.startsWith("$2")) {
    const salt = await bcrypt.genSalt(12);
    this.biometricHash = await bcrypt.hash(this.biometricHash, salt);
  }
  next();
});

module.exports = mongoose.model("Voter", VoterSchema);
