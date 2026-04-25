/**
 * tests/unit/zkp.test.js
 * ─────────────────────────
 * Unit tests for ZKP utility functions (Merkle tree, nullifiers, commitments).
 *
 * Run: cd zkp && npm test
 * Or:  node --experimental-vm-modules node_modules/.bin/jest tests/unit/zkp.test.js
 */

const {
  computeCommitment,
  computeNullifier,
  buildMerkleTree,
  getMerklePath,
} = require("../../zkp/scripts/generate_proof");

describe("ZKP Utilities", () => {
  // ─── Commitment ────────────────────────────────────────────

  describe("computeCommitment()", () => {
    it("should compute a deterministic commitment", async () => {
      const secret = BigInt("12345678901234567890");
      const bioHash = BigInt("98765432109876543210");

      const c1 = await computeCommitment(secret, bioHash);
      const c2 = await computeCommitment(secret, bioHash);

      expect(c1).toBe(c2);
    });

    it("should produce different commitments for different secrets", async () => {
      const bioHash = BigInt("98765432109876543210");
      const c1 = await computeCommitment(BigInt("1"), bioHash);
      const c2 = await computeCommitment(BigInt("2"), bioHash);

      expect(c1).not.toBe(c2);
    });

    it("should produce different commitments for different biometric hashes", async () => {
      const secret = BigInt("12345678901234567890");
      const c1 = await computeCommitment(secret, BigInt("1"));
      const c2 = await computeCommitment(secret, BigInt("2"));

      expect(c1).not.toBe(c2);
    });

    it("should return a BigInt", async () => {
      const c = await computeCommitment(BigInt("1"), BigInt("2"));
      expect(typeof c).toBe("bigint");
    });
  });

  // ─── Nullifier ─────────────────────────────────────────────

  describe("computeNullifier()", () => {
    it("should compute deterministic nullifier", async () => {
      const secret = BigInt("99999");
      const electionId = BigInt("1");

      const n1 = await computeNullifier(secret, electionId);
      const n2 = await computeNullifier(secret, electionId);

      expect(n1).toBe(n2);
    });

    it("should produce different nullifiers for different elections", async () => {
      const secret = BigInt("99999");
      const n1 = await computeNullifier(secret, BigInt("1"));
      const n2 = await computeNullifier(secret, BigInt("2"));

      expect(n1).not.toBe(n2);
    });

    it("should produce different nullifiers for different secrets", async () => {
      const electionId = BigInt("1");
      const n1 = await computeNullifier(BigInt("1"), electionId);
      const n2 = await computeNullifier(BigInt("2"), electionId);

      expect(n1).not.toBe(n2);
    });

    it("nullifier should be in BN254 scalar field", async () => {
      const SNARK_FIELD = BigInt(
        "21888242871839275222246405745257275088548364400416034343698204186575808495617"
      );
      const nullifier = await computeNullifier(BigInt("12345"), BigInt("1"));
      expect(nullifier < SNARK_FIELD).toBe(true);
    });
  });

  // ─── Merkle Tree ───────────────────────────────────────────

  describe("buildMerkleTree()", () => {
    it("should build a tree with 1 leaf", async () => {
      const leaves = [BigInt("111")];
      const { root, tree } = await buildMerkleTree(leaves, 4);

      expect(root).toBeDefined();
      expect(typeof root).toBe("bigint");
      expect(tree.length).toBe(5); // depth + 1 levels
    });

    it("should produce the same root for the same leaves", async () => {
      const leaves = [BigInt("111"), BigInt("222"), BigInt("333")];
      const { root: r1 } = await buildMerkleTree(leaves, 4);
      const { root: r2 } = await buildMerkleTree(leaves, 4);

      expect(r1).toBe(r2);
    });

    it("should produce different roots for different leaves", async () => {
      const { root: r1 } = await buildMerkleTree([BigInt("111")], 4);
      const { root: r2 } = await buildMerkleTree([BigInt("222")], 4);

      expect(r1).not.toBe(r2);
    });

    it("should handle multiple leaves", async () => {
      const leaves = Array.from({ length: 10 }, (_, i) => BigInt(i + 1));
      const { root, tree } = await buildMerkleTree(leaves, 20);

      expect(root).toBeDefined();
      expect(tree[0].length).toBe(1 << 20); // 2^20 padded leaves
    });

    it("should pad to 2^depth with zero value", async () => {
      const leaves = [BigInt("1"), BigInt("2")];
      const { tree } = await buildMerkleTree(leaves, 3);

      // Level 0 should have 8 entries (2^3)
      expect(tree[0].length).toBe(8);
    });
  });

  // ─── Merkle Path ───────────────────────────────────────────

  describe("getMerklePath()", () => {
    it("should return path with correct length", async () => {
      const DEPTH = 4;
      const leaves = [BigInt("1"), BigInt("2"), BigInt("3")];
      const { tree } = await buildMerkleTree(leaves, DEPTH);

      const { path, indices } = getMerklePath(tree, 0);

      expect(path.length).toBe(DEPTH);
      expect(indices.length).toBe(DEPTH);
    });

    it("should return valid path for leaf at index 0 (leftmost)", async () => {
      const leaves = [BigInt("1"), BigInt("2")];
      const { tree } = await buildMerkleTree(leaves, 4);
      const { indices } = getMerklePath(tree, 0);

      // Leftmost leaf: all indices should be 0 (left child)
      expect(indices[0]).toBe(0);
    });

    it("should return valid path for leaf at index 1 (right of root pair)", async () => {
      const leaves = [BigInt("1"), BigInt("2")];
      const { tree } = await buildMerkleTree(leaves, 4);
      const { indices } = getMerklePath(tree, 1);

      // Second leaf: first index should be 1 (right child)
      expect(indices[0]).toBe(1);
    });

    it("indices should only contain 0 or 1", async () => {
      const leaves = Array.from({ length: 8 }, (_, i) => BigInt(i + 1));
      const { tree } = await buildMerkleTree(leaves, 5);

      for (let i = 0; i < 8; i++) {
        const { indices } = getMerklePath(tree, i);
        indices.forEach((idx) => {
          expect([0, 1]).toContain(idx);
        });
      }
    });

    it("should allow root recomputation from path", async () => {
      const { buildPoseidon } = require("circomlibjs");
      const poseidon = await buildPoseidon();

      const leaves = [BigInt("100"), BigInt("200"), BigInt("300")];
      const DEPTH = 4;
      const { root, tree } = await buildMerkleTree(leaves, DEPTH);

      // Verify leaf 0 path leads back to root
      const { path, indices } = getMerklePath(tree, 0);

      let current = leaves[0];
      for (let i = 0; i < DEPTH; i++) {
        const sibling = path[i];
        let left, right;
        if (indices[i] === 0) {
          left = current;
          right = sibling;
        } else {
          left = sibling;
          right = current;
        }
        const hash = poseidon([left, right]);
        current = poseidon.F.toObject(hash);
      }

      expect(current).toBe(root);
    }, 30000); // Allow 30s for Poseidon init
  });
});
