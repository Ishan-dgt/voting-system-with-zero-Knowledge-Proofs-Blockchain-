/**
 * zkp/scripts/generate_proof.js
 * ─────────────────────────────
 * ZK Proof generation service using SnarkJS (Groth16)
 *
 * Can be used:
 *   1. As a CLI tool:  node generate_proof.js input.json
 *   2. As a module:    require('./generate_proof').generateVoteProof(inputs)
 *
 * The generated proof is submitted to the VotingContract.castVote()
 */

const snarkjs = require("snarkjs");
const { buildPoseidon } = require("circomlibjs");
const { ethers } = require("ethers");
const path = require("path");
const fs = require("fs");

// Paths to compiled circuit artifacts
const VOTE_WASM = path.join(__dirname, "../build/vote_js/vote.wasm");
const VOTE_ZKEY = path.join(__dirname, "../keys/vote_final.zkey");
const VOTE_VKEY = path.join(__dirname, "../keys/vote_verification_key.json");
const IDENTITY_WASM = path.join(__dirname, "../build/identity_js/identity.wasm");
const IDENTITY_ZKEY = path.join(__dirname, "../keys/identity_final.zkey");

let poseidon = null;

/**
 * Lazy-load Poseidon hasher (expensive to initialize)
 */
async function getPoseidon() {
  if (!poseidon) {
    poseidon = await buildPoseidon();
  }
  return poseidon;
}

/**
 * Convert BigInt to hex string with 0x prefix
 */
function toHex(value) {
  return "0x" + BigInt(value).toString(16).padStart(64, "0");
}

/**
 * Compute voter commitment: Poseidon(voter_secret, biometric_hash)
 * This is the Merkle tree leaf for a voter.
 *
 * @param {bigint} voterSecret - Random 256-bit secret
 * @param {bigint} biometricHash - Hash of biometric data
 * @returns {bigint} commitment
 */
async function computeCommitment(voterSecret, biometricHash) {
  const p = await getPoseidon();
  const hash = p([voterSecret, biometricHash]);
  return p.F.toObject(hash);
}

/**
 * Compute nullifier: Poseidon(voter_secret, election_id)
 * Unique per voter per election — prevents double voting.
 *
 * @param {bigint} voterSecret
 * @param {bigint} electionId
 * @returns {bigint} nullifier
 */
async function computeNullifier(voterSecret, electionId) {
  const p = await getPoseidon();
  const hash = p([voterSecret, electionId]);
  return p.F.toObject(hash);
}

/**
 * Compute a simplified Merkle tree for a list of commitments
 * Uses Poseidon as the hash function (ZK-friendly)
 *
 * @param {bigint[]} leaves - Array of voter commitments
 * @param {number} depth - Tree depth
 * @returns {{ root: bigint, tree: bigint[][] }}
 */
async function buildMerkleTree(leaves, depth = 20) {
  const p = await getPoseidon();
  const ZERO_VALUE = BigInt(
    "21663839004416932945382355908790599225266501822907911457504978515578255421292"
  ); // Poseidon("zero")

  // Pad leaves to 2^depth
  const size = 1 << depth;
  const paddedLeaves = [...leaves];
  while (paddedLeaves.length < size) {
    paddedLeaves.push(ZERO_VALUE);
  }

  let currentLevel = paddedLeaves;
  const tree = [currentLevel];

  for (let level = 0; level < depth; level++) {
    const nextLevel = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      const hash = p([currentLevel[i], currentLevel[i + 1]]);
      nextLevel.push(p.F.toObject(hash));
    }
    tree.push(nextLevel);
    currentLevel = nextLevel;
  }

  return {
    root: currentLevel[0],
    tree,
  };
}

/**
 * Generate Merkle path for a leaf at the given index
 *
 * @param {bigint[][]} tree - Full tree from buildMerkleTree
 * @param {number} leafIndex - Index of the leaf
 * @returns {{ path: bigint[], indices: number[] }}
 */
function getMerklePath(tree, leafIndex) {
  const path = [];
  const indices = [];

  let currentIndex = leafIndex;

  for (let level = 0; level < tree.length - 1; level++) {
    const isRight = currentIndex % 2 === 1;
    const siblingIndex = isRight ? currentIndex - 1 : currentIndex + 1;

    path.push(tree[level][siblingIndex] || BigInt(0));
    indices.push(isRight ? 1 : 0);

    currentIndex = Math.floor(currentIndex / 2);
  }

  return { path, indices };
}

/**
 * Generate a vote ZK proof
 *
 * @param {Object} params
 * @param {bigint} params.voterSecret - Voter's private secret
 * @param {bigint} params.biometricHash - Hash of voter's biometric
 * @param {bigint} params.electionId - Election ID
 * @param {bigint} params.candidateId - Chosen candidate ID
 * @param {bigint} params.merkleRoot - Current Merkle root
 * @param {bigint[]} params.merklePath - Sibling hashes
 * @param {number[]} params.merkleIndices - Path direction indicators
 *
 * @returns {Promise<{ proof: string, publicSignals: bigint[], nullifier: bigint }>}
 */
async function generateVoteProof({
  voterSecret,
  biometricHash,
  electionId,
  candidateId,
  merkleRoot,
  merklePath,
  merkleIndices,
}) {
  // Ensure all values are BigInt
  voterSecret = BigInt(voterSecret);
  biometricHash = BigInt(biometricHash);
  electionId = BigInt(electionId);
  candidateId = BigInt(candidateId);
  merkleRoot = BigInt(merkleRoot);

  // Compute nullifier
  const nullifier = await computeNullifier(voterSecret, electionId);

  // Prepare circuit inputs
  const circuitInputs = {
    // Public
    merkle_root: merkleRoot.toString(),
    nullifier: nullifier.toString(),
    candidate_id: candidateId.toString(),
    election_id: electionId.toString(),
    // Private
    voter_secret: voterSecret.toString(),
    biometric_hash: biometricHash.toString(),
    merkle_path: merklePath.map((x) => BigInt(x).toString()),
    merkle_indices: merkleIndices.map((x) => x.toString()),
  };

  console.log("🔐 Generating ZK proof...");
  const startTime = Date.now();

  // Generate proof using SnarkJS Groth16
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    circuitInputs,
    VOTE_WASM,
    VOTE_ZKEY
  );

  const elapsed = Date.now() - startTime;
  console.log(`✅ Proof generated in ${elapsed}ms`);

  // Encode proof for Solidity contract
  // VotingContract expects: abi.encode(pA[2], pB[2][2], pC[2])
  const calldata = await snarkjs.groth16.exportSolidityCallData(
    proof,
    publicSignals
  );

  // Parse calldata string into arrays
  const calldataParsed = JSON.parse("[" + calldata + "]");
  const pA = calldataParsed[0];
  const pB = calldataParsed[1];
  const pC = calldataParsed[2];
  const pubInputs = calldataParsed[3];

  // ABI-encode the proof for the contract
  const abiCoder = new ethers.AbiCoder();
  const proofEncoded = abiCoder.encode(
    ["uint256[2]", "uint256[2][2]", "uint256[2]"],
    [pA, pB, pC]
  );

  return {
    proof: proofEncoded,
    publicSignals: pubInputs,
    nullifier: toHex(nullifier),
    rawProof: proof,
  };
}

/**
 * Generate an identity commitment proof (used at registration)
 *
 * @param {bigint} voterSecret
 * @param {bigint} biometricHash
 * @returns {Promise<{ commitment: string, proof: Object }>}
 */
async function generateIdentityProof(voterSecret, biometricHash) {
  voterSecret = BigInt(voterSecret);
  biometricHash = BigInt(biometricHash);

  const circuitInputs = {
    biometric_hash: biometricHash.toString(),
    voter_secret: voterSecret.toString(),
  };

  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    circuitInputs,
    IDENTITY_WASM,
    IDENTITY_ZKEY
  );

  const commitment = publicSignals[0]; // First public output is the commitment

  return {
    commitment: toHex(BigInt(commitment)),
    proof,
    publicSignals,
  };
}

/**
 * Verify a proof off-chain (for testing/backend verification)
 *
 * @param {Object} proof - Raw SnarkJS proof object
 * @param {bigint[]} publicSignals
 * @returns {Promise<boolean>}
 */
async function verifyProofOffChain(proof, publicSignals) {
  const vKey = JSON.parse(fs.readFileSync(VOTE_VKEY, "utf8"));
  return await snarkjs.groth16.verify(vKey, publicSignals, proof);
}

// ─────────────────────────────────────────────────────────────
// CLI entry point
// ─────────────────────────────────────────────────────────────
if (require.main === module) {
  const inputFile = process.argv[2];

  if (!inputFile) {
    console.error("Usage: node generate_proof.js <input.json>");
    process.exit(1);
  }

  const inputs = JSON.parse(fs.readFileSync(inputFile, "utf8"));

  generateVoteProof(inputs)
    .then((result) => {
      console.log("\nProof generated:");
      console.log("  Nullifier:", result.nullifier);
      console.log("  Proof length:", result.proof.length, "bytes");
      console.log(
        "  Public signals:",
        result.publicSignals.map((s) => s.toString())
      );

      const outputFile = inputFile.replace(".json", "_proof.json");
      fs.writeFileSync(outputFile, JSON.stringify(result, null, 2));
      console.log(`\n✅ Saved to: ${outputFile}`);
    })
    .catch((err) => {
      console.error("❌ Proof generation failed:", err.message);
      process.exit(1);
    });
}

module.exports = {
  generateVoteProof,
  generateIdentityProof,
  verifyProofOffChain,
  computeCommitment,
  computeNullifier,
  buildMerkleTree,
  getMerklePath,
};
