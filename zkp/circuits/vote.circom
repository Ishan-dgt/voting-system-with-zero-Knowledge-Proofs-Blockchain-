pragma circom 2.0.0;

/*
 * vote.circom — Anonymous Voting ZK Circuit
 * ==========================================
 *
 * This circuit proves:
 *   1. The prover knows a voter_secret whose commitment is in the voter Merkle tree
 *   2. The nullifier is correctly computed: Poseidon(voter_secret, election_id)
 *   3. The candidate_id is within the valid range [1, max_candidates]
 *
 * Without revealing:
 *   - voter_secret (private)
 *   - voter identity (which leaf in the Merkle tree)
 *   - The actual vote choice beyond what the contract can observe
 *
 * Public Inputs (visible on-chain):
 *   - merkle_root: Root of the eligible voters Merkle tree
 *   - nullifier: Poseidon(voter_secret, election_id) — unique per voter per election
 *   - candidate_id: The candidate being voted for
 *   - election_id: The election being voted in
 *
 * Private Inputs (known only to the voter):
 *   - voter_secret: Random 256-bit value generated at registration
 *   - merkle_path_elements[LEVELS]: Sibling hashes along the Merkle path
 *   - merkle_path_indices[LEVELS]: 0 (left) or 1 (right) at each level
 *
 * LEVELS = 20 supports up to 2^20 = 1,048,576 voters
 */

include "node_modules/circomlib/circuits/poseidon.circom";
include "node_modules/circomlib/circuits/comparators.circom";
include "node_modules/circomlib/circuits/mux1.circom";
include "node_modules/circomlib/circuits/bitify.circom";

// ─────────────────────────────────────────────────────────────
// Merkle Tree Inclusion Proof
// ─────────────────────────────────────────────────────────────

/**
 * @template MerkleTreeChecker
 * @notice Verifies a Merkle proof for a leaf in a binary Merkle tree
 *         using Poseidon hash function (ZK-friendly, ~30x cheaper than SHA256)
 *
 * @param levels Tree depth (20 for 1M voters)
 */
template MerkleTreeChecker(levels) {
    signal input leaf;
    signal input root;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    component hashers[levels];
    component muxes[levels];

    signal currentHash[levels + 1];
    currentHash[0] <== leaf;

    for (var i = 0; i < levels; i++) {
        pathIndices[i] * (pathIndices[i] - 1) === 0; // Must be 0 or 1

        hashers[i] = Poseidon(2);
        muxes[i] = MultiMux1(2);

        // If index is 0: hash(current, sibling)
        // If index is 1: hash(sibling, current)
        muxes[i].c[0][0] <== currentHash[i];
        muxes[i].c[0][1] <== pathElements[i];
        muxes[i].c[1][0] <== pathElements[i];
        muxes[i].c[1][1] <== currentHash[i];
        muxes[i].s <== pathIndices[i];

        hashers[i].inputs[0] <== muxes[i].out[0];
        hashers[i].inputs[1] <== muxes[i].out[1];

        currentHash[i + 1] <== hashers[i].out;
    }

    // Computed root must match the public root
    root === currentHash[levels];
}

// ─────────────────────────────────────────────────────────────
// Identity Commitment
// ─────────────────────────────────────────────────────────────

/**
 * @template CommitmentHasher
 * @notice Computes voter commitment = Poseidon(voter_secret, biometric_hash)
 *         This commitment is the Merkle tree leaf
 */
template CommitmentHasher() {
    signal input voter_secret;
    signal input biometric_hash;
    signal output commitment;

    component hasher = Poseidon(2);
    hasher.inputs[0] <== voter_secret;
    hasher.inputs[1] <== biometric_hash;

    commitment <== hasher.out;
}

// ─────────────────────────────────────────────────────────────
// Nullifier
// ─────────────────────────────────────────────────────────────

/**
 * @template NullifierHasher
 * @notice Computes nullifier = Poseidon(voter_secret, election_id)
 *         Nullifier is unique per voter per election.
 *         Exposing nullifier reveals neither voter identity nor secret.
 */
template NullifierHasher() {
    signal input voter_secret;
    signal input election_id;
    signal output nullifier;

    component hasher = Poseidon(2);
    hasher.inputs[0] <== voter_secret;
    hasher.inputs[1] <== election_id;

    nullifier <== hasher.out;
}

// ─────────────────────────────────────────────────────────────
// Main Vote Circuit
// ─────────────────────────────────────────────────────────────

/**
 * @template Vote
 * @notice Main circuit tying together:
 *         1. Commitment derivation from voter_secret + biometric_hash
 *         2. Merkle inclusion proof
 *         3. Nullifier computation
 *         4. Candidate validity range check
 *
 * @param levels Merkle tree depth (20)
 * @param max_candidates Maximum candidates in any election (100)
 */
template Vote(levels, max_candidates) {
    // ─── Public Inputs ───────────────────────────────────────
    signal input merkle_root;       // Root of eligible voter Merkle tree
    signal input nullifier;         // Poseidon(voter_secret, election_id)
    signal input candidate_id;      // Chosen candidate (1-indexed)
    signal input election_id;       // Election identifier

    // ─── Private Inputs ──────────────────────────────────────
    signal input voter_secret;           // Random 256-bit secret (never leaves client)
    signal input biometric_hash;         // SHA256(biometric_data) from registration
    signal input merkle_path[levels];    // Sibling nodes in Merkle path
    signal input merkle_indices[levels]; // Left/right indicators per level

    // ─── Step 1: Derive voter commitment ─────────────────────
    component commitmentHasher = CommitmentHasher();
    commitmentHasher.voter_secret <== voter_secret;
    commitmentHasher.biometric_hash <== biometric_hash;

    // ─── Step 2: Verify Merkle inclusion ─────────────────────
    component treeChecker = MerkleTreeChecker(levels);
    treeChecker.leaf <== commitmentHasher.commitment;
    treeChecker.root <== merkle_root;

    for (var i = 0; i < levels; i++) {
        treeChecker.pathElements[i] <== merkle_path[i];
        treeChecker.pathIndices[i] <== merkle_indices[i];
    }

    // ─── Step 3: Verify nullifier correctness ────────────────
    component nullifierHasher = NullifierHasher();
    nullifierHasher.voter_secret <== voter_secret;
    nullifierHasher.election_id <== election_id;

    // The computed nullifier must match the public nullifier claim
    nullifier === nullifierHasher.nullifier;

    // ─── Step 4: Candidate range validation ──────────────────
    // candidate_id must be in [1, max_candidates]

    component gtZero = GreaterThan(32);
    gtZero.in[0] <== candidate_id;
    gtZero.in[1] <== 0;
    gtZero.out === 1;

    component ltMax = LessEqThan(32);
    ltMax.in[0] <== candidate_id;
    ltMax.in[1] <== max_candidates;
    ltMax.out === 1;

    // ─── Step 5: Bind election_id to nullifier derivation ────
    // (implicitly done by step 3 — nullifier is computed from election_id)
    // Extra constraint: election_id must be positive
    component electionPositive = GreaterThan(64);
    electionPositive.in[0] <== election_id;
    electionPositive.in[1] <== 0;
    electionPositive.out === 1;
}

// Instantiate with:
//   levels = 20 (supports 1M voters)
//   max_candidates = 100
component main {public [merkle_root, nullifier, candidate_id, election_id]} =
    Vote(20, 100);
