# 🗳️ ZKPVote — Blockchain Voting with Zero-Knowledge Proofs & Biometric Auth

> A production-ready, anonymous, tamper-proof voting platform leveraging Ethereum smart contracts, zk-SNARKs, and biometric authentication.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green)](https://nodejs.org)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.19-blue)](https://soliditylang.org)
[![React](https://img.shields.io/badge/React-18-61dafb)](https://reactjs.org)

---

## 📋 Table of Contents
- [Project Overview](#-project-overview)
- [Architecture](#-architecture)
- [Tech Stack](#-tech-stack)
- [Features](#-features)
- [How ZKP Works](#-how-zkp-works-in-this-system)
- [Setup Instructions](#-setup-instructions)
- [API Reference](#-api-reference)
- [Security Considerations](#-security-considerations)
- [Testing](#-testing)
- [Docker](#-docker-support)
- [Future Improvements](#-future-improvements)

---

## 🎯 Project Overview

ZKPVote solves the fundamental paradox of digital voting: **proving you voted without revealing who you are or what you voted for**.

Traditional voting systems face:
- Identity exposure risks
- Double-voting vulnerabilities  
- Centralized tampering potential
- Lack of verifiability

ZKPVote resolves all of these using:
- **Ethereum** for immutable, transparent vote recording
- **zk-SNARKs** so voters prove eligibility without identity disclosure
- **Biometric binding** to prevent Sybil attacks and impersonation
- **MongoDB** for encrypted off-chain voter registry

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React.js)                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│  │  Voter   │  │  Biom.   │  │  Voting  │  │    Admin     │   │
│  │ Register │  │  Auth UI │  │  Booth   │  │    Panel     │   │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘   │
└───────┼─────────────┼──────────────┼────────────────┼───────────┘
        │             │              │                │
        ▼             ▼              ▼                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     BACKEND (Node.js / Express)                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│  │  Auth    │  │  Voter   │  │  ZKP     │  │   Election   │   │
│  │  Routes  │  │  Routes  │  │  Service │  │   Routes     │   │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘   │
└───────┼─────────────┼──────────────┼────────────────┼───────────┘
        │             │              │                │
    ┌───▼───┐    ┌────▼────┐   ┌────▼────┐      ┌───▼──────┐
    │ JWT   │    │ MongoDB │   │SnarkJS  │      │Ethers.js │
    │ Auth  │    │  (off-  │   │ (proof  │      │(on-chain)│
    │       │    │ chain)  │   │  gen)   │      │          │
    └───────┘    └─────────┘   └─────────┘      └──────────┘
                                    │                │
                               ┌────▼────┐      ┌───▼──────────┐
                               │ Circom  │      │  Ethereum    │
                               │Circuits │      │  Smart       │
                               │         │      │  Contracts   │
                               └─────────┘      └──────────────┘

DATA FLOW FOR ANONYMOUS VOTING:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. Voter registers → biometric hash stored in MongoDB
2. At vote time → biometric re-captured, hash compared (never raw data leaves client)
3. ZKP circuit proves: "I am a registered voter" WITHOUT revealing which voter
4. Proof + nullifier submitted to smart contract
5. Smart contract verifies proof on-chain, records nullifier (prevents double vote)
6. Vote tallied anonymously — no link between voter and choice

IPFS FLOW:
━━━━━━━━━
Election metadata & proof archives → IPFS CID stored on-chain
```

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Blockchain | Ethereum (Hardhat) | Immutable vote storage |
| Smart Contracts | Solidity 0.8.19 | Election logic, vote counting |
| ZKP | Circom 2.0 + SnarkJS | Anonymous eligibility proofs |
| Backend | Node.js + Express | API, ZKP orchestration |
| Database | MongoDB + Mongoose | Off-chain voter registry |
| Frontend | React 18 + Vite | Voting UI |
| Web3 | Ethers.js v6 | Wallet + contract interaction |
| Auth | JWT + bcrypt | Session management |
| Storage | IPFS (via web3.storage) | Proof/metadata archival |
| Container | Docker + Compose | Local dev environment |

---

## ✨ Features

### Voter Registration
- Unique voter ID (UUID v4)
- Simulated biometric capture (fingerprint/face)
- SHA-256 hash of biometric — raw data never stored
- Merkle tree commitment for ZKP eligibility

### Authentication
- MetaMask wallet connection
- Biometric re-verification at login
- JWT session tokens

### Smart Contract
- `ElectionFactory` — create unlimited elections
- `VotingContract` — candidate registration, vote casting
- `ZKPVerifier` — on-chain Groth16 proof verification
- Nullifier set — cryptographic double-vote prevention
- Role-based: Admin / Voter

### ZKP Integration
- **Identity Circuit** — proves voter is in Merkle tree without revealing leaf
- **Vote Circuit** — proves vote is for valid candidate without revealing choice
- Groth16 proving scheme (fastest verification)
- Proof generated client-side → verified on-chain

### Admin Panel
- Create/manage elections
- Add candidates with metadata
- Real-time result dashboard
- Voter registry management

---

## 🔐 How ZKP Works in This System

```
REGISTRATION PHASE:
───────────────────
voter_secret = random 256-bit secret (stored only by voter)
biometric_hash = SHA256(biometric_data)
commitment = Poseidon(voter_secret, biometric_hash)  ← stored in Merkle tree

VOTING PHASE:
─────────────
nullifier = Poseidon(voter_secret, election_id)  ← unique per election
                                                    prevents double voting

ZKP Circuit proves (without revealing):
  1. I know voter_secret such that commitment is in the Merkle tree
  2. nullifier = Poseidon(voter_secret, election_id)
  3. My chosen candidate_id is valid

ON-CHAIN VERIFICATION:
───────────────────────
Smart contract:
  1. Verifies Groth16 proof (gas ~300k)
  2. Checks nullifier not used
  3. Records nullifier → prevents reuse
  4. Increments candidate vote count
  5. Emits VoteCast event (no voter identity)
```

---

## 🚀 Setup Instructions

### Prerequisites
```bash
node >= 18.0.0
npm >= 9.0.0
git
MetaMask browser extension
Docker & Docker Compose (optional)
```

### 1. Clone & Install
```bash
git clone https://github.com/yourusername/zkpvote.git
cd zkpvote

# Install all dependencies
npm run install:all
```

### 2. Environment Setup
```bash
cp .env.example .env
# Edit .env with your values (see .env.example for guidance)
```

### 3. Compile ZKP Circuits
```bash
cd zkp
npm install
./scripts/setup_circuits.sh
# This compiles circuits, runs Powers of Tau, generates proving/verification keys
```

### 4. Deploy Smart Contracts (Local)
```bash
# Terminal 1: Start local blockchain
cd contracts
npx hardhat node

# Terminal 2: Deploy contracts
npx hardhat run scripts/deploy.js --network localhost
# Copy deployed addresses to .env
```

### 5. Start Backend
```bash
cd server
npm install
npm run dev
# Runs on http://localhost:5000
```

### 6. Start Frontend
```bash
cd client
npm install
npm run dev
# Runs on http://localhost:3000
```

### 7. Docker (Alternative — runs everything)
```bash
docker-compose up --build
# Frontend: http://localhost:3000
# Backend:  http://localhost:5000
# MongoDB:  mongodb://localhost:27017
```

---

## 📡 API Reference

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/api/auth/register` | Register voter with biometric | No |
| POST | `/api/auth/login` | Login with wallet + biometric | No |
| GET | `/api/elections` | List active elections | JWT |
| POST | `/api/elections` | Create election | Admin JWT |
| POST | `/api/elections/:id/candidates` | Add candidate | Admin JWT |
| POST | `/api/vote/generate-proof` | Generate ZKP proof | JWT |
| POST | `/api/vote/cast` | Cast anonymous vote | JWT |
| GET | `/api/results/:electionId` | Get election results | JWT |
| GET | `/api/admin/voters` | List registered voters | Admin JWT |

---

## 🔒 Security Considerations

1. **Biometric Privacy**: Raw biometric data is hashed client-side; only SHA-256 hash leaves the browser
2. **ZKP Soundness**: Groth16 ceremony uses Powers of Tau for trusted setup; production should use multi-party computation
3. **Nullifier Privacy**: Nullifiers derived via Poseidon hash — unlinkable to voter identity
4. **Smart Contract Reentrancy**: All state changes before external calls; `ReentrancyGuard` applied
5. **Access Control**: OpenZeppelin `Ownable` + custom `RBAC` for admin functions
6. **API Security**: Rate limiting, helmet.js, CORS, input validation via Joi
7. **Secret Storage**: `voter_secret` never leaves the client; derived from wallet signature
8. **IPFS**: Only metadata/proofs stored on IPFS — never PII

---

## 🧪 Testing

```bash
# Smart contract tests
cd contracts && npx hardhat test

# Backend unit tests
cd server && npm test

# Frontend tests
cd client && npm test

# Integration tests
npm run test:integration
```

---

## 🐳 Docker Support

```bash
# Development
docker-compose -f docker-compose.yml up

# Production build
docker-compose -f docker-compose.prod.yml up
```

---

## 🔮 Future Improvements

- [ ] PLONK/FFLONK proving scheme for smaller proof sizes
- [ ] Layer 2 deployment (Polygon zkEVM) for near-zero gas fees
- [ ] Mobile biometric SDK (WebAuthn / FIDO2)
- [ ] Homomorphic encryption for vote tallying
- [ ] Distributed trusted setup (multi-party ceremony)
- [ ] Cross-chain voting via Chainlink CCIP
- [ ] Quadratic voting support
- [ ] DAO governance integration

---

## 📄 License

MIT License — see [LICENSE](LICENSE)

---

## 👥 Contributors

Built as a portfolio/final-year project demonstrating advanced blockchain engineering, cryptographic systems, and full-stack development.
