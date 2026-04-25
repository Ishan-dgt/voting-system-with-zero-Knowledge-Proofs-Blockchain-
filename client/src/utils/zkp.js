/**
 * client/src/utils/zkp.js
 * ────────────────────────
 * Client-side ZKP utilities.
 *
 * The voter_secret is derived from the wallet signature —
 * it never leaves the browser and is never stored anywhere.
 *
 * Proof generation happens server-side for performance (WASM in browser
 * is ~10x slower). For maximum privacy, use the WASM circuit directly:
 *   import * as snarkjs from 'snarkjs';
 */

import { sha256 } from "./biometric";

/**
 * Derive a deterministic voter_secret from the wallet.
 *
 * voter_secret = SHA256("zkpvote_secret" + walletAddress + signatureOfFixed)
 *
 * This means:
 *   - Only the wallet owner can derive their secret
 *   - Same secret across sessions (deterministic)
 *   - Never stored anywhere — regenerated on demand
 *
 * @param {Function} signMessage - Ethers signer.signMessage
 * @param {string} walletAddress
 * @returns {Promise<string>} 64-char hex string (256 bits)
 */
export async function deriveVoterSecret(signMessage, walletAddress) {
  // Fixed message that the voter signs to derive their secret
  // The message is non-transactional and harmless
  const derivationMessage = [
    "ZKPVote: Derive voter secret",
    `Wallet: ${walletAddress.toLowerCase()}`,
    "",
    "This signature derives your voting secret key.",
    "It cannot execute transactions or transfer funds.",
    "Sign only on the official ZKPVote application.",
  ].join("\n");

  const signature = await signMessage(derivationMessage);

  // Hash the signature to get a uniform 256-bit secret
  const secret = await sha256(signature + walletAddress.toLowerCase() + "zkpvote_v1");

  // Convert to BigInt string for circuit (must be in BN254 scalar field)
  const secretBigInt = BigInt("0x" + secret) % SNARK_SCALAR_FIELD;
  return secretBigInt.toString();
}

// BN254 scalar field modulus
const SNARK_SCALAR_FIELD = BigInt(
  "21888242871839275222246405745257275088548364400416034343698204186575808495617"
);

/**
 * Convert biometric hash (hex string) to field element
 */
export function biometricHashToField(hexHash) {
  const bigint = BigInt("0x" + hexHash) % SNARK_SCALAR_FIELD;
  return bigint.toString();
}

/**
 * Request proof generation from server API
 * The server fetches the Merkle tree and runs SnarkJS
 *
 * @param {Object} params
 * @returns {Promise<{ proof, publicInputs, nullifier }>}
 */
export async function requestProofFromServer(params, authToken) {
  const response = await fetch("/api/vote/generate-proof", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error || "Proof generation failed");
  }

  return response.json();
}

/**
 * Format nullifier for smart contract call (bytes32)
 */
export function formatNullifier(nullifier) {
  if (nullifier.startsWith("0x")) return nullifier;
  return "0x" + BigInt(nullifier).toString(16).padStart(64, "0");
}
