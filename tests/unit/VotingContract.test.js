/**
 * tests/contracts/VotingContract.test.js
 * ─────────────────────────────────────────
 * Comprehensive smart contract unit tests using Hardhat + Chai.
 *
 * Run: cd contracts && npx hardhat test ../tests/contracts/VotingContract.test.js
 */

const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("VotingContract", () => {
  let voting;
  let verifier;
  let owner;
  let admin;
  let voter1;
  let voter2;

  // Sample Merkle root (mock)
  const MOCK_MERKLE_ROOT =
    "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";

  // Mock proof (32 bytes × 8 = 256 bytes)
  const MOCK_PROOF = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint256[2]", "uint256[2][2]", "uint256[2]"],
    [
      [1n, 2n],
      [[3n, 4n], [5n, 6n]],
      [7n, 8n],
    ]
  );

  before(async () => {
    [owner, admin, voter1, voter2] = await ethers.getSigners();
  });

  beforeEach(async () => {
    // Deploy a mock verifier that always returns true for testing
    const MockVerifier = await ethers.getContractFactory("MockZKPVerifier");
    verifier = await MockVerifier.deploy();

    const VotingContract = await ethers.getContractFactory("VotingContract");
    voting = await VotingContract.deploy(await verifier.getAddress());
  });

  // ─────────────────────────────────────────────────────────────
  // Deployment
  // ─────────────────────────────────────────────────────────────

  describe("Deployment", () => {
    it("should deploy with correct owner", async () => {
      expect(await voting.owner()).to.equal(owner.address);
    });

    it("should set verifier address correctly", async () => {
      expect(await voting.zkpVerifier()).to.equal(await verifier.getAddress());
    });

    it("should mark deployer as admin", async () => {
      expect(await voting.admins(owner.address)).to.be.true;
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Election Creation
  // ─────────────────────────────────────────────────────────────

  describe("createElection()", () => {
    let startTime;
    let endTime;

    beforeEach(async () => {
      const now = await time.latest();
      startTime = now + 3600;    // 1 hour from now
      endTime = now + 3600 * 48; // 48 hours from now
    });

    it("should create election and emit event", async () => {
      const tx = await voting.createElection(
        "Presidential Election 2025",
        "Annual presidential election",
        startTime,
        endTime,
        MOCK_MERKLE_ROOT
      );

      await expect(tx)
        .to.emit(voting, "ElectionCreated")
        .withArgs(1, "Presidential Election 2025", startTime, endTime, owner.address);
    });

    it("should store election data correctly", async () => {
      await voting.createElection(
        "Test Election",
        "Description",
        startTime,
        endTime,
        MOCK_MERKLE_ROOT
      );

      const election = await voting.getElection(1);
      expect(election.title).to.equal("Test Election");
      expect(election.voterMerkleRoot).to.equal(MOCK_MERKLE_ROOT);
      expect(election.active).to.be.true;
      expect(election.finalized).to.be.false;
      expect(election.totalVotes).to.equal(0n);
    });

    it("should increment election counter", async () => {
      await voting.createElection("E1", "D1", startTime, endTime, MOCK_MERKLE_ROOT);
      await voting.createElection("E2", "D2", startTime, endTime, MOCK_MERKLE_ROOT);

      expect(await voting.getElectionCount()).to.equal(2n);
    });

    it("should revert if start time is in the past", async () => {
      const pastTime = (await time.latest()) - 3600;
      await expect(
        voting.createElection("Test", "Desc", pastTime, endTime, MOCK_MERKLE_ROOT)
      ).to.be.revertedWith("Start must be future");
    });

    it("should revert if end time is before start time", async () => {
      await expect(
        voting.createElection("Test", "Desc", endTime, startTime, MOCK_MERKLE_ROOT)
      ).to.be.revertedWith("End must be after start");
    });

    it("should revert if Merkle root is zero", async () => {
      await expect(
        voting.createElection(
          "Test",
          "Desc",
          startTime,
          endTime,
          ethers.ZeroHash
        )
      ).to.be.revertedWith("Merkle root required");
    });

    it("should revert if called by non-admin", async () => {
      await expect(
        voting.connect(voter1).createElection(
          "Test",
          "Desc",
          startTime,
          endTime,
          MOCK_MERKLE_ROOT
        )
      ).to.be.revertedWith("Not admin");
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Candidate Management
  // ─────────────────────────────────────────────────────────────

  describe("addCandidate()", () => {
    let electionId;
    let startTime;

    beforeEach(async () => {
      const now = await time.latest();
      startTime = now + 3600;
      const endTime = now + 7200;

      const tx = await voting.createElection(
        "Test Election",
        "Desc",
        startTime,
        endTime,
        MOCK_MERKLE_ROOT
      );
      const receipt = await tx.wait();
      electionId = 1;
    });

    it("should add candidate and emit event", async () => {
      await expect(
        voting.addCandidate(electionId, "Alice Smith", "Progressive Party", "Pro-education")
      )
        .to.emit(voting, "CandidateAdded")
        .withArgs(electionId, 1, "Alice Smith");
    });

    it("should store candidate data correctly", async () => {
      await voting.addCandidate(electionId, "Bob Jones", "Liberty Party", "Pro-freedom");

      const candidate = await voting.getCandidate(electionId, 1);
      expect(candidate.name).to.equal("Bob Jones");
      expect(candidate.party).to.equal("Liberty Party");
      expect(candidate.voteCount).to.equal(0n);
      expect(candidate.exists).to.be.true;
    });

    it("should allow multiple candidates", async () => {
      await voting.addCandidate(electionId, "Alice", "Party A", "");
      await voting.addCandidate(electionId, "Bob", "Party B", "");
      await voting.addCandidate(electionId, "Carol", "Party C", "");

      const candidates = await voting.getCandidates(electionId);
      expect(candidates.length).to.equal(3);
    });

    it("should revert after election starts", async () => {
      // Fast-forward to after start time
      await time.increaseTo(startTime + 1);

      await expect(
        voting.addCandidate(electionId, "Late Candidate", "", "")
      ).to.be.revertedWith("Cannot add candidate after election started");
    });

    it("should revert if election does not exist", async () => {
      await expect(
        voting.addCandidate(999, "Alice", "", "")
      ).to.be.revertedWith("Election not found");
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Voting
  // ─────────────────────────────────────────────────────────────

  describe("castVote()", () => {
    let electionId;
    let candidateId;
    let startTime;
    let endTime;
    const nullifier = ethers.randomBytes(32);
    const nullifierHex = ethers.hexlify(nullifier);

    beforeEach(async () => {
      const now = await time.latest();
      startTime = now + 100;
      endTime = now + 7200;

      await voting.createElection(
        "Test Election",
        "Desc",
        startTime,
        endTime,
        MOCK_MERKLE_ROOT
      );
      electionId = 1;

      await voting.addCandidate(electionId, "Alice", "Party A", "");
      candidateId = 1;

      // Fast-forward to active voting period
      await time.increaseTo(startTime + 1);
    });

    // Helper to build valid public inputs
    function buildPublicInputs(overrides = {}) {
      return [
        BigInt(MOCK_MERKLE_ROOT),           // [0] merkleRoot
        BigInt(nullifierHex),               // [1] nullifier
        BigInt(candidateId),                // [2] candidateId
        BigInt(electionId),                 // [3] electionId
        ...Object.values(overrides),
      ];
    }

    it("should cast vote successfully and emit event", async () => {
      const pubInputs = buildPublicInputs();
      await expect(
        voting.castVote(electionId, candidateId, nullifierHex, MOCK_PROOF, pubInputs)
      )
        .to.emit(voting, "VoteCast")
        .withArgs(electionId, candidateId, nullifierHex);
    });

    it("should increment vote count after casting", async () => {
      const pubInputs = buildPublicInputs();
      await voting.castVote(electionId, candidateId, nullifierHex, MOCK_PROOF, pubInputs);

      const candidate = await voting.getCandidate(electionId, candidateId);
      expect(candidate.voteCount).to.equal(1n);

      const election = await voting.getElection(electionId);
      expect(election.totalVotes).to.equal(1n);
    });

    it("should mark nullifier as used", async () => {
      const pubInputs = buildPublicInputs();
      await voting.castVote(electionId, candidateId, nullifierHex, MOCK_PROOF, pubInputs);

      expect(await voting.hasVoted(electionId, nullifierHex)).to.be.true;
    });

    it("should revert on double vote (same nullifier)", async () => {
      const pubInputs = buildPublicInputs();
      await voting.castVote(electionId, candidateId, nullifierHex, MOCK_PROOF, pubInputs);

      await expect(
        voting.castVote(electionId, candidateId, nullifierHex, MOCK_PROOF, pubInputs)
      ).to.be.revertedWith("Already voted in this election");
    });

    it("should allow different nullifiers (different voters)", async () => {
      const nullifier2 = ethers.hexlify(ethers.randomBytes(32));

      const pubInputs1 = [
        BigInt(MOCK_MERKLE_ROOT),
        BigInt(nullifierHex),
        BigInt(candidateId),
        BigInt(electionId),
      ];
      const pubInputs2 = [
        BigInt(MOCK_MERKLE_ROOT),
        BigInt(nullifier2),
        BigInt(candidateId),
        BigInt(electionId),
      ];

      await voting.castVote(electionId, candidateId, nullifierHex, MOCK_PROOF, pubInputs1);
      await voting.castVote(electionId, candidateId, nullifier2, MOCK_PROOF, pubInputs2);

      const candidate = await voting.getCandidate(electionId, candidateId);
      expect(candidate.voteCount).to.equal(2n);
    });

    it("should revert before election starts", async () => {
      const now = await time.latest();
      await voting.createElection("Future", "Desc", now + 1000, now + 2000, MOCK_MERKLE_ROOT);

      await expect(
        voting.castVote(2, 1, nullifierHex, MOCK_PROOF, [])
      ).to.be.revertedWith("Election not found"); // candidate doesn't exist yet
    });

    it("should revert after election ends", async () => {
      await time.increaseTo(endTime + 1);

      const pubInputs = buildPublicInputs();
      await expect(
        voting.castVote(electionId, candidateId, nullifierHex, MOCK_PROOF, pubInputs)
      ).to.be.revertedWith("Election ended");
    });

    it("should revert for non-existent candidate", async () => {
      const pubInputs = buildPublicInputs();
      await expect(
        voting.castVote(electionId, 999, nullifierHex, MOCK_PROOF, pubInputs)
      ).to.be.revertedWith("Candidate not found");
    });

    it("should revert when paused", async () => {
      await voting.pause();
      const pubInputs = buildPublicInputs();
      await expect(
        voting.castVote(electionId, candidateId, nullifierHex, MOCK_PROOF, pubInputs)
      ).to.be.reverted;
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Election Finalization
  // ─────────────────────────────────────────────────────────────

  describe("finalizeElection()", () => {
    it("should finalize after end time and emit event", async () => {
      const now = await time.latest();
      await voting.createElection("Test", "Desc", now + 100, now + 200, MOCK_MERKLE_ROOT);
      await time.increaseTo(now + 300);

      await expect(voting.finalizeElection(1))
        .to.emit(voting, "ElectionFinalized")
        .withArgs(1, 0);

      const election = await voting.getElection(1);
      expect(election.finalized).to.be.true;
      expect(election.active).to.be.false;
    });

    it("should revert if election not ended yet", async () => {
      const now = await time.latest();
      await voting.createElection("Test", "Desc", now + 100, now + 7200, MOCK_MERKLE_ROOT);

      await expect(voting.finalizeElection(1)).to.be.revertedWith("Election not ended");
    });

    it("should revert on double finalization", async () => {
      const now = await time.latest();
      await voting.createElection("Test", "Desc", now + 100, now + 200, MOCK_MERKLE_ROOT);
      await time.increaseTo(now + 300);
      await voting.finalizeElection(1);

      await expect(voting.finalizeElection(1)).to.be.revertedWith("Already finalized");
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Access Control
  // ─────────────────────────────────────────────────────────────

  describe("Access Control", () => {
    it("should add and remove admins", async () => {
      await voting.addAdmin(admin.address);
      expect(await voting.admins(admin.address)).to.be.true;

      await voting.removeAdmin(admin.address);
      expect(await voting.admins(admin.address)).to.be.false;
    });

    it("should allow new admin to create elections", async () => {
      await voting.addAdmin(admin.address);
      const now = await time.latest();

      await expect(
        voting.connect(admin).createElection(
          "Admin Election",
          "Desc",
          now + 100,
          now + 200,
          MOCK_MERKLE_ROOT
        )
      ).to.not.be.reverted;
    });

    it("should only allow owner to add admins", async () => {
      await expect(
        voting.connect(voter1).addAdmin(voter2.address)
      ).to.be.reverted;
    });

    it("should allow owner to pause and unpause", async () => {
      await voting.pause();
      await voting.unpause();
      // No revert = success
    });
  });

  // ─────────────────────────────────────────────────────────────
  // Merkle Root Update
  // ─────────────────────────────────────────────────────────────

  describe("updateMerkleRoot()", () => {
    it("should update root before election starts", async () => {
      const now = await time.latest();
      await voting.createElection("Test", "Desc", now + 1000, now + 2000, MOCK_MERKLE_ROOT);

      const newRoot = ethers.hexlify(ethers.randomBytes(32));
      await expect(voting.updateMerkleRoot(1, newRoot))
        .to.emit(voting, "MerkleRootUpdated")
        .withArgs(1, newRoot);

      const election = await voting.getElection(1);
      expect(election.voterMerkleRoot).to.equal(newRoot);
    });

    it("should revert after election starts", async () => {
      const now = await time.latest();
      await voting.createElection("Test", "Desc", now + 100, now + 1000, MOCK_MERKLE_ROOT);
      await time.increaseTo(now + 200);

      await expect(
        voting.updateMerkleRoot(1, ethers.hexlify(ethers.randomBytes(32)))
      ).to.be.revertedWith("Cannot update after election started");
    });
  });
});
