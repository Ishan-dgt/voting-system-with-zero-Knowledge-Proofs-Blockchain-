/**
 * server/routes/admin.js
 *
 * GET  /api/admin/voters              — List all voters
 * PUT  /api/admin/voters/:id/approve  — Approve voter registration
 * PUT  /api/admin/voters/:id/reject   — Reject voter registration
 * GET  /api/admin/stats               — System statistics
 */

const express = require("express");
const router = express.Router();
const Voter = require("../models/Voter");
const Election = require("../models/Election");
const { authenticate, requireAdmin } = require("../middleware/auth");
const { buildMerkleTree } = require("../../zkp/scripts/generate_proof");
const { AppError } = require("../utils/errors");
const { logger } = require("../utils/logger");

// All admin routes require authentication and admin role
router.use(authenticate, requireAdmin);

/**
 * GET /api/admin/voters
 */
router.get("/voters", async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const query = {};
    if (status) query.status = status;

    const voters = await Voter.find(query)
      .select("-biometricHash -refreshTokenHash -nationalIdHash")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Voter.countDocuments(query);

    res.json({ voters, pagination: { page: parseInt(page), limit: parseInt(limit), total } });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/admin/voters/:voterId/approve
 */
router.put("/voters/:voterId/approve", async (req, res, next) => {
  try {
    const voter = await Voter.findOne({ voterId: req.params.voterId });
    if (!voter) throw new AppError("Voter not found", 404);
    if (voter.status === "approved") throw new AppError("Already approved", 400);

    // Assign Merkle leaf index
    const approvedCount = await Voter.countDocuments({ status: "approved" });
    voter.merkleLeafIndex = approvedCount;
    voter.status = "approved";
    voter.approvedAt = new Date();
    await voter.save();

    logger.info(`Voter approved: ${voter.voterId} by admin ${req.voter.voterId}`);

    res.json({ message: "Voter approved", voter });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/admin/voters/:voterId/reject
 */
router.put("/voters/:voterId/reject", async (req, res, next) => {
  try {
    const voter = await Voter.findOne({ voterId: req.params.voterId });
    if (!voter) throw new AppError("Voter not found", 404);

    voter.status = "rejected";
    await voter.save();

    res.json({ message: "Voter rejected" });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/merkle-root
 * Compute current Merkle root of approved voters
 */
router.get("/merkle-root", async (req, res, next) => {
  try {
    const approvedVoters = await Voter.getApprovedVoters();
    if (approvedVoters.length === 0) {
      return res.json({ root: null, voterCount: 0 });
    }

    const commitments = approvedVoters.map((v) => BigInt(v.commitment));
    const { root } = await buildMerkleTree(commitments);
    const rootHex = "0x" + root.toString(16).padStart(64, "0");

    res.json({ root: rootHex, voterCount: approvedVoters.length });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/stats
 */
router.get("/stats", async (req, res, next) => {
  try {
    const [
      totalVoters,
      pendingVoters,
      approvedVoters,
      totalElections,
      activeElections,
    ] = await Promise.all([
      Voter.countDocuments(),
      Voter.countDocuments({ status: "pending" }),
      Voter.countDocuments({ status: "approved" }),
      Election.countDocuments(),
      Election.countDocuments({ status: "active" }),
    ]);

    res.json({
      voters: { total: totalVoters, pending: pendingVoters, approved: approvedVoters },
      elections: { total: totalElections, active: activeElections },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
