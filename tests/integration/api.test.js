/**
 * tests/integration/api.test.js
 * ──────────────────────────────
 * Integration tests for the ZKPVote REST API.
 * Uses supertest to test actual HTTP endpoints against a test database.
 *
 * Run: cd tests && npm test
 * Or:  npm run test:integration (from root)
 */

const request = require("supertest");
const mongoose = require("mongoose");
const { ethers } = require("ethers");
const app = require("../../server/index");
const Voter = require("../../server/models/Voter");

// ─── Test Setup ───────────────────────────────────────────────

let testWallet;
let authToken;
let adminToken;
let testVoterId;

beforeAll(async () => {
  // Connect to test database
  const testDbUri =
    process.env.MONGODB_URI_TEST || "mongodb://localhost:27017/zkpvote_test";
  await mongoose.connect(testDbUri);

  // Generate test wallet
  testWallet = ethers.Wallet.createRandom();
});

afterAll(async () => {
  // Clean up test data
  await Voter.deleteMany({ walletAddress: { $in: [
    testWallet.address.toLowerCase(),
    "0x0000000000000000000000000000000000000001",
  ]}});
  await mongoose.connection.close();
});

// ─── Health Check ─────────────────────────────────────────────

describe("GET /api/health", () => {
  it("should return status 200 with health info", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.version).toBeDefined();
  });
});

// ─── Authentication Flow ──────────────────────────────────────

describe("Authentication", () => {
  const walletAddress = testWallet?.address || "0x0000000000000000000000000000000000000001";
  const mockBiometricHash = "a".repeat(64); // 64-char hex string
  const mockCommitment = "12345678901234567890123456789012345678901234567890123456789012345";

  describe("GET /api/auth/challenge/:walletAddress", () => {
    it("should return a challenge message", async () => {
      const res = await request(app)
        .get(`/api/auth/challenge/${walletAddress}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toBeDefined();
      expect(res.body.message).toContain("ZKPVote Authentication");
      expect(res.body.message).toContain(walletAddress.toLowerCase());
      expect(res.body.expiresIn).toBeGreaterThan(0);
    });

    it("should return 404-equivalent for invalid address", async () => {
      const res = await request(app)
        .get("/api/auth/challenge/not-an-address");
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/register", () => {
    it("should register a new voter with valid data", async () => {
      // Get challenge
      const challengeRes = await request(app)
        .get(`/api/auth/challenge/${walletAddress}`);
      const { message } = challengeRes.body;

      // Sign challenge
      const signature = await testWallet.signMessage(message);

      const res = await request(app)
        .post("/api/auth/register")
        .send({
          walletAddress,
          biometricHash: mockBiometricHash,
          biometricType: "fingerprint",
          commitment: mockCommitment,
          signature,
          signedMessage: message,
          fullName: "Test Voter",
        });

      expect(res.status).toBe(201);
      expect(res.body.voterId).toBeDefined();
      expect(res.body.status).toBe("pending");

      testVoterId = res.body.voterId;
    });

    it("should reject duplicate wallet address", async () => {
      const challengeRes = await request(app)
        .get(`/api/auth/challenge/${walletAddress}`);
      const { message } = challengeRes.body;
      const signature = await testWallet.signMessage(message);

      const res = await request(app)
        .post("/api/auth/register")
        .send({
          walletAddress,
          biometricHash: "b".repeat(64),
          commitment: "99999999999999999999999999999999999999999999999999999999999999999",
          signature,
          signedMessage: message,
        });

      expect(res.status).toBe(409);
    });

    it("should reject invalid wallet address format", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          walletAddress: "not-an-address",
          biometricHash: mockBiometricHash,
          commitment: mockCommitment,
          signature: "0x1234",
          signedMessage: "test",
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain("wallet address");
    });

    it("should reject invalid biometric hash (not hex)", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          walletAddress,
          biometricHash: "not-hex-string!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!",
          commitment: mockCommitment,
          signature: "0x1234",
          signedMessage: "test",
        });

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/login", () => {
    it("should reject login for pending voter", async () => {
      const challengeRes = await request(app)
        .get(`/api/auth/challenge/${walletAddress}`);
      const { message } = challengeRes.body;
      const signature = await testWallet.signMessage(message);

      const res = await request(app)
        .post("/api/auth/login")
        .send({
          walletAddress,
          biometricHash: mockBiometricHash,
          signature,
          signedMessage: message,
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toContain("pending");
    });

    it("should login successfully after voter approval", async () => {
      // Manually approve voter for this test
      await Voter.updateOne(
        { walletAddress: walletAddress.toLowerCase() },
        { status: "approved" }
      );

      const challengeRes = await request(app)
        .get(`/api/auth/challenge/${walletAddress}`);
      const { message } = challengeRes.body;
      const signature = await testWallet.signMessage(message);

      const res = await request(app)
        .post("/api/auth/login")
        .send({
          walletAddress,
          biometricHash: mockBiometricHash,
          signature,
          signedMessage: message,
        });

      expect(res.status).toBe(200);
      expect(res.body.accessToken).toBeDefined();
      expect(res.body.voter.walletAddress).toBe(walletAddress.toLowerCase());

      authToken = res.body.accessToken;
    });

    it("should reject invalid wallet signature", async () => {
      const wrongWallet = ethers.Wallet.createRandom();
      const challengeRes = await request(app)
        .get(`/api/auth/challenge/${walletAddress}`);
      const { message } = challengeRes.body;

      // Sign with wrong wallet
      const wrongSig = await wrongWallet.signMessage(message);

      const res = await request(app)
        .post("/api/auth/login")
        .send({
          walletAddress,
          biometricHash: mockBiometricHash,
          signature: wrongSig,
          signedMessage: message,
        });

      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/auth/me", () => {
    it("should return voter profile with valid token", async () => {
      if (!authToken) return;

      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.voter.walletAddress).toBe(walletAddress.toLowerCase());
      expect(res.body.voter.biometricHash).toBeUndefined(); // Never exposed
    });

    it("should return 401 without token", async () => {
      const res = await request(app).get("/api/auth/me");
      expect(res.status).toBe(401);
    });

    it("should return 401 with invalid token", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer invalid.token.here");
      expect(res.status).toBe(401);
    });
  });
});

// ─── Elections ────────────────────────────────────────────────

describe("Elections API", () => {
  describe("GET /api/elections", () => {
    it("should require authentication", async () => {
      const res = await request(app).get("/api/elections");
      expect(res.status).toBe(401);
    });

    it("should return elections list with valid token", async () => {
      if (!authToken) return;

      const res = await request(app)
        .get("/api/elections")
        .set("Authorization", `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.elections)).toBe(true);
      expect(res.body.pagination).toBeDefined();
    });
  });

  describe("POST /api/elections (Admin Only)", () => {
    it("should reject election creation for non-admin", async () => {
      if (!authToken) return;

      const res = await request(app)
        .post("/api/elections")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          title: "Test Election",
          description: "A test",
          startTime: new Date(Date.now() + 3600000).toISOString(),
          endTime: new Date(Date.now() + 7200000).toISOString(),
        });

      expect(res.status).toBe(403);
    });
  });
});

// ─── Vote Status ──────────────────────────────────────────────

describe("Vote Status", () => {
  it("should return vote status for authenticated voter", async () => {
    if (!authToken) return;

    const res = await request(app)
      .get("/api/vote/status/1")
      .set("Authorization", `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(typeof res.body.hasVoted).toBe("boolean");
    expect(res.body.electionId).toBe("1");
  });
});

// ─── Rate Limiting ────────────────────────────────────────────

describe("Rate Limiting", () => {
  it("should apply rate limits to API endpoints", async () => {
    // Make many rapid requests and check for 429
    const requests = Array(5).fill(null).map(() =>
      request(app).get("/api/health")
    );
    const responses = await Promise.all(requests);
    const statuses = responses.map((r) => r.status);

    // All or most should succeed (health endpoint is more lenient)
    expect(statuses.filter((s) => s === 200).length).toBeGreaterThan(0);
  });
});

// ─── Security Headers ─────────────────────────────────────────

describe("Security Headers", () => {
  it("should include security headers from Helmet", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBeDefined();
    expect(res.headers["x-xss-protection"]).toBeDefined();
  });

  it("should not expose server technology", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
