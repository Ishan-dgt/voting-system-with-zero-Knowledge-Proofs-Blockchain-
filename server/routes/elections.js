/**
 * server/routes/elections.js
 *
 * GET  /api/elections           — List elections
 * GET  /api/elections/:id       — Get election details
 * POST /api/elections           — Create election (admin)
 * PUT  /api/elections/:id       — Update election (admin)
 * POST /api/elections/:id/candidates — Add candidate (admin)
 */

const express = require("express");
const router = express.Router();
const Joi = require("joi");
const Election = require("../models/Election");
const { authenticate, requireAdmin } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { getVotingContract } = require("../utils/blockchain");
const { buildMerkleTree } = require("../../zkp/scripts/generate_proof");
const Voter = require("../models/Voter");
const { AppError } = require("../utils/errors");
const { logger } = require("../utils/logger");

// ─── Create Election ─────────────────────────────────────────

const createElectionSchema = Joi.object({
  title: Joi.string().max(200).required(),
  description: Joi.string().max(2000).required(),
  startTime: Joi.date().min("now").required(),
  endTime: Joi.date().greater(Joi.ref("startTime")).required(),
  tags: Joi.array().items(Joi.string()).optional(),
  coverImageIpfsCid: Joi.string().optional(),
});

router.post(
  "/",
  authenticate,
  requireAdmin,
  validate(createElectionSchema),
  async (req, res, next) => {
    try {
      const { title, description, startTime, endTime, tags, coverImageIpfsCid } =
        req.body;

      // Build current voter Merkle tree
      const approvedVoters = await Voter.getApprovedVoters();
      if (approvedVoters.length === 0) {
        throw new AppError("No approved voters to include in Merkle tree", 400);
      }

      const commitments = approvedVoters.map((v) => BigInt(v.commitment));
      const { root } = await buildMerkleTree(commitments);
      const merkleRoot = "0x" + root.toString(16).padStart(64, "0");

      // Deploy to blockchain
      const contract = getVotingContract();
      const tx = await contract.createElection(
        title,
        description,
        Math.floor(new Date(startTime).getTime() / 1000),
        Math.floor(new Date(endTime).getTime() / 1000),
        merkleRoot
      );
      const receipt = await tx.wait();

      // Extract election ID from event
      const event = receipt.logs.find(
        (log) => log.fragment?.name === "ElectionCreated"
      );
      const chainElectionId = Number(event?.args?.[0] || 0);

      // Save to MongoDB
      const election = new Election({
        chainElectionId,
        title,
        description,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        voterMerkleRoot: merkleRoot,
        status: "upcoming",
        creationTxHash: receipt.hash,
        createdBy: req.voter.voterId,
        eligibleVoterCount: approvedVoters.length,
        tags,
        coverImageIpfsCid,
      });
      await election.save();

      logger.info(`Election created: chainId=${chainElectionId}, title="${title}"`);

      res.status(201).json({ election });
    } catch (err) {
      next(err);
    }
  }
);

// ─── Add Candidate ───────────────────────────────────────────

const addCandidateSchema = Joi.object({
  name: Joi.string().max(100).required(),
  party: Joi.string().max(100).optional(),
  description: Joi.string().max(500).optional(),
  manifesto: Joi.string().max(5000).optional(),
  imageIpfsCid: Joi.string().optional(),
});

router.post(
  "/:id/candidates",
  authenticate,
  requireAdmin,
  validate(addCandidateSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { name, party, description, manifesto, imageIpfsCid } = req.body;

      const election = await Election.findOne({ chainElectionId: parseInt(id) });
      if (!election) throw new AppError("Election not found", 404);

      if (new Date() >= election.startTime) {
        throw new AppError("Cannot add candidates after election starts", 400);
      }

      // Add on-chain
      const contract = getVotingContract();
      const tx = await contract.addCandidate(
        parseInt(id),
        name,
        party || "",
        description || ""
      );
      const receipt = await tx.wait();

      const event = receipt.logs.find(
        (log) => log.fragment?.name === "CandidateAdded"
      );
      const chainCandidateId = Number(event?.args?.[1] || 0);

      // Store rich metadata in MongoDB
      election.candidates.push({
        chainId: chainCandidateId,
        name,
        party,
        description,
        manifesto,
        imageIpfsCid,
      });
      await election.save();

      res.status(201).json({
        candidate: { chainId: chainCandidateId, name, party },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── List Elections ──────────────────────────────────────────

router.get("/", authenticate, async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    const query = {};
    if (status) query.status = status;

    const elections = await Election.find(query)
      .sort({ startTime: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .lean({ virtuals: true });

    const total = await Election.countDocuments(query);

    res.json({
      elections,
      pagination: { page: parseInt(page), limit: parseInt(limit), total },
    });
  } catch (err) {
    next(err);
  }
});

// ─── Get Single Election ─────────────────────────────────────

router.get("/:id", authenticate, async (req, res, next) => {
  try {
    const election = await Election.findOne({
      chainElectionId: parseInt(req.params.id),
    }).lean({ virtuals: true });

    if (!election) throw new AppError("Election not found", 404);

    res.json({ election });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
