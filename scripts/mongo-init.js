/**
 * scripts/mongo-init.js
 * ─────────────────────
 * MongoDB initialization script (runs on first container start).
 * Creates indexes and initial admin user for development.
 */

db = db.getSiblingDB("zkpvote");

// Create voters collection with indexes
db.createCollection("voters");
db.voters.createIndex({ walletAddress: 1 }, { unique: true });
db.voters.createIndex({ voterId: 1 }, { unique: true });
db.voters.createIndex({ commitment: 1 }, { unique: true });
db.voters.createIndex({ status: 1 });
db.voters.createIndex({ createdAt: -1 });

// Create elections collection with indexes
db.createCollection("elections");
db.elections.createIndex({ chainElectionId: 1 }, { unique: true });
db.elections.createIndex({ status: 1 });
db.elections.createIndex({ startTime: 1, endTime: 1 });

print("✅ ZKPVote database initialized with indexes");
print("   Collections: voters, elections");
