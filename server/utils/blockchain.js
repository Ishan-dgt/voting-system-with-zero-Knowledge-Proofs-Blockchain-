/**
 * server/utils/blockchain.js
 * ──────────────────────────
 * Ethers.js provider and contract instances.
 * The backend acts as a relayer — it signs & submits transactions
 * on behalf of voters so they don't need ETH for gas.
 *
 * In production, use a dedicated relayer service (e.g., OpenGSN / Defender)
 */

const { ethers } = require("ethers");
const path = require("path");
const fs = require("fs");

let provider = null;
let signer = null;
let votingContract = null;
let zkpVerifier = null;

/**
 * Load contract ABI from Hardhat artifacts
 */
function loadABI(contractName) {
  const artifactPath = path.join(
    __dirname,
    "../../contracts/artifacts",
    `${contractName}.sol`,
    `${contractName}.json`
  );

  if (!fs.existsSync(artifactPath)) {
    // Fallback: minimal ABI for development before compilation
    console.warn(
      `⚠️  Artifact not found: ${artifactPath}. Using minimal ABI.`
    );
    return getMinimalABI(contractName);
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  return artifact.abi;
}

/**
 * Minimal ABIs for development (before contract compilation)
 */
function getMinimalABI(contractName) {
  if (contractName === "VotingContract") {
    return [
      "function createElection(string,string,uint256,uint256,bytes32) returns (uint256)",
      "function addCandidate(uint256,string,string,string) returns (uint256)",
      "function castVote(uint256,uint256,bytes32,bytes,uint256[]) external",
      "function getElection(uint256) view returns (tuple(uint256,string,string,uint256,uint256,bytes32,bool,bool,uint256,address,uint256[]))",
      "function getCandidates(uint256) view returns (tuple(uint256,string,string,string,uint256,bool)[])",
      "function hasVoted(uint256,bytes32) view returns (bool)",
      "function getElectionCount() view returns (uint256)",
      "event ElectionCreated(uint256 indexed,string,uint256,uint256,address)",
      "event CandidateAdded(uint256 indexed,uint256 indexed,string)",
      "event VoteCast(uint256 indexed,uint256 indexed,bytes32)",
    ];
  }
  return [];
}

/**
 * Initialize blockchain connection
 * Called once at server startup
 */
async function initBlockchain() {
  try {
    const rpcUrl = process.env.RPC_URL || "http://127.0.0.1:8545";

    // Use JsonRpcProvider for local/testnet
    provider = new ethers.JsonRpcProvider(rpcUrl);

    // Verify connection
    const network = await provider.getNetwork();
    console.log(
      `⛓️  Connected to blockchain: ${network.name} (chainId: ${network.chainId})`
    );

    // Create signer (relayer wallet)
    if (!process.env.DEPLOYER_PRIVATE_KEY) {
      console.warn("⚠️  No DEPLOYER_PRIVATE_KEY — blockchain writes disabled");
      return;
    }

    signer = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
    console.log(`🔑 Relayer wallet: ${signer.address}`);

    const balance = await provider.getBalance(signer.address);
    console.log(`💰 Relayer balance: ${ethers.formatEther(balance)} ETH`);

    if (balance < ethers.parseEther("0.01")) {
      console.warn("⚠️  Low relayer balance — transactions may fail");
    }

    // Initialize contracts
    const votingAddress = process.env.VOTING_CONTRACT_ADDRESS;
    const verifierAddress = process.env.ZKP_VERIFIER_ADDRESS;

    if (votingAddress) {
      const votingABI = loadABI("VotingContract");
      votingContract = new ethers.Contract(votingAddress, votingABI, signer);
      console.log(`📋 VotingContract: ${votingAddress}`);
    } else {
      console.warn("⚠️  VOTING_CONTRACT_ADDRESS not set");
    }

    if (verifierAddress) {
      const verifierABI = loadABI("ZKPVerifier");
      zkpVerifier = new ethers.Contract(verifierAddress, verifierABI, provider);
      console.log(`🔐 ZKPVerifier: ${verifierAddress}`);
    }
  } catch (err) {
    console.error("❌ Blockchain init failed:", err.message);
    // Don't crash server — gracefully degrade
  }
}

/**
 * Get VotingContract instance (throws if not initialized)
 */
function getVotingContract() {
  if (!votingContract) {
    throw new Error(
      "VotingContract not initialized. Check VOTING_CONTRACT_ADDRESS in .env"
    );
  }
  return votingContract;
}

/**
 * Get ZKPVerifier instance
 */
function getZKPVerifier() {
  if (!zkpVerifier) {
    throw new Error("ZKPVerifier not initialized.");
  }
  return zkpVerifier;
}

/**
 * Get provider (read-only)
 */
function getProvider() {
  if (!provider) {
    throw new Error("Blockchain provider not initialized");
  }
  return provider;
}

module.exports = {
  initBlockchain,
  getVotingContract,
  getZKPVerifier,
  getProvider,
};
