/**
 * server/routes/vote.js + inline controller
 * ──────────────────────────────────────────
 * POST /api/vote/generate-proof  — Server-assisted ZKP generation
 * POST /api/vote/cast            — Submit vote to blockchain
 * GET  /api/vote/status/:electionId — Check if voter has voted
 */

const express = require("express");
const router = express.Router();
const Joi = require("joi");
const { ethers } = require("ethers");
const {
  generateVoteProof,
  buildMerkleTree,
  getMerklePath,
  computeNullifier,
} = require("../../zkp/scripts/generate_proof");
const Voter = require("../models/Voter");
const Election = require("../models/Election");
const { authenticate, requireApproved } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { getVotingContract } = require("../utils/blockchain");
const { AppError } = require("../utils/errors");
const { logger } = require("../utils/logger");

// ─── Validation ──────────────────────────────────────────────

const generateProofSchema = Joi.object({
  electionId: Joi.number().integer().positive().required(),
  candidateId: Joi.number().integer().positive().required(),
  // voter_secret is provided client-side; never stored server-side
  voterSecret: Joi.string().required(),
  // biometricHash for re-verification at vote time
  biometricHash: Joi.string().length(64).hex().required(),
});

const castVoteSchema = Joi.object({
  electionId: Joi.number().integer().positive().required(),
  candidateId: Joi.number().integer().positive().required(),
  // ZKP proof encoded as hex string
  proof: Joi.string().required(),
  // Public signals from the proof
  publicInputs: Joi.array().items(Joi.string()).min(4).max(4).required(),
  nullifier: Joi.string().required(),
});

// ─── Routes ──────────────────────────────────────────────────

/**
 * POST /api/vote/generate-proof
 * ─────────────────────────────
 * Server-assisted proof generation.
 * The server:
 *   1. Fetches voter Merkle tree
 *   2. Computes Merkle path for this voter
 *   3. Generates ZKP proof using SnarkJS
 *
 * NOTE: In a fully client-side setup, the browser generates the proof
 * using the WASM circuit. Both patterns are supported.
 */
router.post(
  "/generate-proof",
  authenticate,
  requireApproved,
  validate(generateProofSchema),
  async (req, res, next) => {
    try {
      const { electionId, candidateId, voterSecret, biometricHash } = req.body;

      // 1. Get voter from database
      const voter = await Voter.findOne({ voterId: req.voter.voterId });
      if (!voter) throw new AppError("Voter not found", 404);

      // 2. Re-verify biometric (prevents token theft attacks)
      const bioValid = await voter.verifyBiometric(biometricHash);
      if (!bioValid) {
        throw new AppError("Biometric verification failed", 401);
      }

      // 3. Get election details
      const election = await Election.findOne({ chainElectionId: electionId });
      if (!election) throw new AppError("Election not found", 404);

      if (!election.isActive) {
        throw new AppError("Election is not currently active", 400);
      }

      // 4. Check on-chain: has this voter already voted? (via nullifier)
      const nullifier = await computeNullifier(
        BigInt(voterSecret),
        BigInt(electionId)
      );

      const contract = getVotingContract();
      const alreadyVoted = await contract.hasVoted(
        electionId,
        "0x" + nullifier.toString(16).padStart(64, "0")
      );

      if (alreadyVoted) {
        throw new AppError("You have already voted in this election", 400);
      }

      // 5. Build voter Merkle tree from all approved voters
      const approvedVoters = await Voter.getApprovedVoters();
      const commitments = approvedVoters.map((v) => BigInt(v.commitment));

      const { root, tree } = await buildMerkleTree(commitments);

      // Find voter's index in the tree
      const voterIndex = approvedVoters.findIndex(
        (v) => v.voterId === voter.voterId
      );

      if (voterIndex === -1) {
        throw new AppError("Voter commitment not found in Merkle tree", 400);
      }

      // Verify root matches what's on-chain
      const rootHex = "0x" + root.toString(16).padStart(64, "0");
      if (rootHex.toLowerCase() !== election.voterMerkleRoot.toLowerCase()) {
        logger.warn(
          `Merkle root mismatch for election ${electionId}: ` +
            `computed=${rootHex}, onchain=${election.voterMerkleRoot}`
        );
        throw new AppError(
          "Merkle root mismatch — voter registry may have changed",
          400
        );
      }

      // 6. Get Merkle path for voter
      const { path: merklePath, indices: merkleIndices } = getMerklePath(
        tree,
        voterIndex
      );

      // 7. Generate ZKP proof
      const proofResult = await generateVoteProof({
        voterSecret: BigInt(voterSecret),
        biometricHash: BigInt("0x" + biometricHash),
        electionId: BigInt(electionId),
        candidateId: BigInt(candidateId),
        merkleRoot: root,
        merklePath,
        merkleIndices,
      });

      logger.info(
        `Proof generated for voter ${voter.voterId}, election ${electionId}`
      );

      res.json({
        proof: proofResult.proof,
        publicInputs: proofResult.publicSignals,
        nullifier: proofResult.nullifier,
        merkleRoot: rootHex,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/vote/cast
 * ───────────────────
 * Submit a vote to the blockchain.
 * The server acts as a relayer to abstract gas fees from voters.
 * (In a production system, consider meta-transactions / EIP-2612)
 */
router.post(
  "/cast",
  authenticate,
  requireApproved,
  validate(castVoteSchema),
  async (req, res, next) => {
    try {
      const { electionId, candidateId, proof, publicInputs, nullifier } =
        req.body;

      // 1. Check election is active
      const election = await Election.findOne({ chainElectionId: electionId });
      if (!election) throw new AppError("Election not found", 404);
      if (!election.isActive) {
        throw new AppError("Election is not currently active", 400);
      }

      // 2. Check nullifier not already used (fast check before blockchain)
      const voter = await Voter.findOne({ voterId: req.voter.voterId });
      if (voter.hasVotedIn(electionId.toString())) {
        throw new AppError("Already voted in this election", 400);
      }

      // 3. Submit to blockchain
      const contract = getVotingContract();

      const tx = await contract.castVote(
        electionId,
        candidateId,
        nullifier,
        proof,
        publicInputs
      );

      const receipt = await tx.wait();

      // 4. Record vote locally (UX — authoritative record is on-chain)
      await voter.recordVote(electionId.toString());

      logger.info(
        `Vote cast: election=${electionId}, tx=${receipt.hash}, voter=${voter.voterId}`
      );

      res.json({
        success: true,
        transactionHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        message: "Vote cast successfully",
      });
    } catch (err) {
      // Provide useful error messages for common contract reverts
      if (err.message?.includes("Already voted")) {
        return next(new AppError("You have already voted in this election", 400));
      }
      if (err.message?.includes("Invalid ZK proof")) {
        return next(new AppError("ZK proof verification failed", 400));
      }
      next(err);
    }
  }
);

/**
 * GET /api/vote/status/:electionId
 * ─────────────────────────────────
 * Check whether the authenticated voter has voted in an election
 */
router.get("/status/:electionId", authenticate, async (req, res, next) => {
  try {
    const voter = await Voter.findOne({ voterId: req.voter.voterId });
    const hasVoted = voter.hasVotedIn(req.params.electionId);

    res.json({ hasVoted, electionId: req.params.electionId });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
