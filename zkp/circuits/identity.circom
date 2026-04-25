pragma circom 2.0.0;

/*
 * identity.circom — Voter Identity Registration Circuit
 * ======================================================
 *
 * This circuit proves:
 *   1. The prover knows a voter_secret
 *   2. commitment = Poseidon(voter_secret, biometric_hash) is correctly computed
 *
 * Used during registration to generate the Merkle tree leaf commitment
 * without revealing the voter_secret.
 *
 * Public Inputs:
 *   - commitment: The leaf to be inserted into the voter Merkle tree
 *   - biometric_hash: Public hash of biometric data
 *
 * Private Inputs:
 *   - voter_secret: Random 256-bit value only the voter knows
 */

include "node_modules/circomlib/circuits/poseidon.circom";
include "node_modules/circomlib/circuits/bitify.circom";

template IdentityCommitment() {
    // Public
    signal input biometric_hash;
    signal output commitment;

    // Private
    signal input voter_secret;

    // Validate voter_secret is in the BN254 scalar field
    component n2b = Num2Bits(254);
    n2b.in <== voter_secret;

    // Compute commitment = Poseidon(voter_secret, biometric_hash)
    component hasher = Poseidon(2);
    hasher.inputs[0] <== voter_secret;
    hasher.inputs[1] <== biometric_hash;

    commitment <== hasher.out;
}

component main {public [biometric_hash]} = IdentityCommitment();
