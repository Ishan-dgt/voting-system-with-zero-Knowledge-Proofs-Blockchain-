/**
 * server/routes/results.js
 * GET /api/results/:electionId — Get live election results
 */

const express = require("express");
const router = express.Router();
const Election = require("../models/Election");
const { authenticate } = require("../middleware/auth");
const { getVotingContract } = require("../utils/blockchain");
const { AppError } = require("../utils/errors");

router.get("/:electionId", authenticate, async (req, res, next) => {
  try {
    const { electionId } = req.params;

    const election = await Election.findOne({
      chainElectionId: parseInt(electionId),
    });
    if (!election) throw new AppError("Election not found", 404);

    // Fetch live vote counts from blockchain (authoritative)
    const contract = getVotingContract();
    const onChainCandidates = await contract.getCandidates(parseInt(electionId));
    const onChainElection = await contract.getElection(parseInt(electionId));

    // Merge on-chain counts with off-chain metadata
    const results = onChainCandidates.map((c) => {
      const meta = election.candidates.find((m) => m.chainId === Number(c.id));
      return {
        id: Number(c.id),
        name: c.name,
        party: c.party,
        voteCount: Number(c.voteCount),
        imageIpfsCid: meta?.imageIpfsCid,
        description: meta?.description,
      };
    });

    // Sort by vote count
    results.sort((a, b) => b.voteCount - a.voteCount);

    const totalVotes = Number(onChainElection.totalVotes);

    // Add percentage
    results.forEach((r) => {
      r.percentage = totalVotes > 0
        ? ((r.voteCount / totalVotes) * 100).toFixed(2)
        : "0.00";
    });

    res.json({
      electionId: parseInt(electionId),
      title: election.title,
      totalVotes,
      eligibleVoters: election.eligibleVoterCount,
      turnout: election.eligibleVoterCount > 0
        ? ((totalVotes / election.eligibleVoterCount) * 100).toFixed(2)
        : "0.00",
      status: election.status,
      endTime: election.endTime,
      results,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
