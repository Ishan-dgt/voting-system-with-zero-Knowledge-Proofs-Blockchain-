/**
 * server/models/Election.js — Off-chain election metadata
 *
 * Note: The authoritative election data lives on-chain in VotingContract.
 * This MongoDB record stores:
 *   - Rich metadata (descriptions, candidate photos, etc.)
 *   - The chain election ID for reference
 *   - Admin notes and configuration
 */

const mongoose = require("mongoose");

const CandidateSchema = new mongoose.Schema({
  chainId: { type: Number, required: true },   // on-chain candidate ID
  name: { type: String, required: true, trim: true },
  party: { type: String, trim: true },
  description: { type: String, maxlength: 500 },
  imageIpfsCid: { type: String },              // IPFS CID for candidate photo
  manifesto: { type: String, maxlength: 5000 },
  addedAt: { type: Date, default: Date.now },
});

const ElectionSchema = new mongoose.Schema(
  {
    // Links to VotingContract.elections[chainElectionId]
    chainElectionId: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    description: {
      type: String,
      required: true,
      maxlength: 2000,
    },

    // Timing (mirrors on-chain, cached for fast API responses)
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },

    // Current Merkle root of eligible voter commitments
    voterMerkleRoot: {
      type: String,
      required: true,
    },

    // Candidates
    candidates: [CandidateSchema],

    // IPFS CID for election metadata archive
    metadataIpfsCid: { type: String },

    // Status
    status: {
      type: String,
      enum: ["draft", "upcoming", "active", "ended", "finalized"],
      default: "draft",
    },

    // Transaction hash of the createElection tx
    creationTxHash: { type: String },

    // Admin who created
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Voter",
    },

    // Total eligible voters (from Merkle tree leaf count)
    eligibleVoterCount: { type: Number, default: 0 },

    // Cover image IPFS CID
    coverImageIpfsCid: { type: String },

    // Tags for categorization
    tags: [{ type: String }],
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// ─── Virtuals ───────────────────────────────────────────────

ElectionSchema.virtual("isActive").get(function () {
  const now = new Date();
  return now >= this.startTime && now <= this.endTime;
});

ElectionSchema.virtual("hasStarted").get(function () {
  return new Date() >= this.startTime;
});

ElectionSchema.virtual("hasEnded").get(function () {
  return new Date() > this.endTime;
});

// ─── Indexes ────────────────────────────────────────────────

ElectionSchema.index({ status: 1 });
ElectionSchema.index({ startTime: 1, endTime: 1 });

// ─── Methods ────────────────────────────────────────────────

ElectionSchema.methods.updateStatus = async function () {
  const now = new Date();
  if (now < this.startTime) this.status = "upcoming";
  else if (now >= this.startTime && now <= this.endTime) this.status = "active";
  else this.status = "ended";
  return this.save();
};

module.exports = mongoose.model("Election", ElectionSchema);
