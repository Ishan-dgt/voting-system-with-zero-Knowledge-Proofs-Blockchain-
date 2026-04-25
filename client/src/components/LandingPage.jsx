import React from "react";
import { Link } from "react-router-dom";

const FEATURES = [
  {
    icon: "🔐",
    title: "Zero-Knowledge Proofs",
    desc: "Prove voter eligibility without revealing identity. Powered by Groth16 zk-SNARKs via Circom + SnarkJS.",
    color: "var(--accent-cyan)",
  },
  {
    icon: "🧬",
    title: "Biometric Binding",
    desc: "Fingerprint or face recognition binds your physical identity to your wallet. Raw biometrics never leave your device.",
    color: "var(--accent-green)",
  },
  {
    icon: "⛓",
    title: "Ethereum Blockchain",
    desc: "Immutable, transparent vote storage on Ethereum. Smart contracts enforce one-vote-per-voter with nullifiers.",
    color: "var(--accent-purple)",
  },
  {
    icon: "🌳",
    title: "Merkle Tree Registry",
    desc: "Voters are committed as leaves in a Poseidon Merkle tree. Membership proofs enable anonymous eligibility.",
    color: "var(--accent-amber)",
  },
  {
    icon: "🛡",
    title: "Double-Vote Prevention",
    desc: "Cryptographic nullifiers — unique per voter per election — permanently prevent casting a second vote.",
    color: "var(--accent-red)",
  },
  {
    icon: "📊",
    title: "Real-Time Results",
    desc: "Live on-chain vote tallies with no identity exposure. Independently verifiable by anyone.",
    color: "var(--accent-cyan)",
  },
];

const STEPS = [
  { num: "01", title: "Register", desc: "Connect wallet, capture biometric, generate ZKP commitment." },
  { num: "02", title: "Get Approved", desc: "Admin verifies your registration and adds you to the Merkle tree." },
  { num: "03", title: "Vote Anonymously", desc: "Generate a zero-knowledge proof of eligibility and cast your encrypted vote." },
  { num: "04", title: "Verify On-Chain", desc: "Your nullifier is recorded. Vote is permanent, anonymous, and tamper-proof." },
];

export default function LandingPage() {
  return (
    <div style={{ minHeight: "100vh" }}>
      {/* ─── Nav ─────────────────────────────────────── */}
      <nav style={{
        position: "sticky",
        top: 0,
        zIndex: 100,
        background: "rgba(10,12,16,0.85)",
        backdropFilter: "blur(12px)",
        borderBottom: "1px solid var(--border)",
        padding: "0 40px",
        height: "60px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}>
        <div style={{
          fontFamily: "var(--font-mono)",
          fontWeight: 700,
          fontSize: "1.125rem",
          color: "var(--text-primary)",
        }}>
          🗳 ZKP<span style={{ color: "var(--accent-cyan)" }}>Vote</span>
        </div>
        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <a
            href="https://github.com/yourusername/zkpvote"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}
          >
            GitHub
          </a>
          <Link to="/login" className="btn btn-secondary btn-sm">Log In</Link>
          <Link to="/register" className="btn btn-primary btn-sm">Register</Link>
        </div>
      </nav>

      {/* ─── Hero ─────────────────────────────────────── */}
      <section style={{
        padding: "100px 40px 80px",
        textAlign: "center",
        maxWidth: "900px",
        margin: "0 auto",
      }}>
        {/* Badge */}
        <div style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          padding: "4px 14px",
          background: "var(--accent-cyan-dim)",
          border: "1px solid var(--accent-cyan-mid)",
          borderRadius: "20px",
          fontFamily: "var(--font-mono)",
          fontSize: "0.75rem",
          color: "var(--accent-cyan)",
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          marginBottom: "28px",
        }}>
          <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--accent-cyan)", animation: "pulse 2s infinite" }} />
          Ethereum · zk-SNARKs · Biometric Auth
        </div>

        <h1 style={{
          fontSize: "clamp(2.5rem, 7vw, 4.5rem)",
          lineHeight: 1.1,
          marginBottom: "24px",
          background: "linear-gradient(135deg, #e8edf2 0%, #00d4ff 100%)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          backgroundClip: "text",
        }}>
          Anonymous Voting<br />Without Compromise
        </h1>

        <p style={{
          fontSize: "1.125rem",
          color: "var(--text-secondary)",
          maxWidth: "600px",
          margin: "0 auto 40px",
          lineHeight: 1.7,
        }}>
          A production-ready blockchain voting platform combining
          zero-knowledge proofs, biometric authentication, and
          Ethereum smart contracts for provably fair elections.
        </p>

        <div style={{ display: "flex", gap: "14px", justifyContent: "center", flexWrap: "wrap" }}>
          <Link to="/register" className="btn btn-primary btn-lg">
            Register to Vote →
          </Link>
          <Link to="/login" className="btn btn-secondary btn-lg">
            Sign In
          </Link>
        </div>

        {/* Tech stack pills */}
        <div style={{
          display: "flex",
          gap: "8px",
          justifyContent: "center",
          flexWrap: "wrap",
          marginTop: "48px",
        }}>
          {["Solidity 0.8", "Circom 2.0", "SnarkJS", "Groth16", "React 18", "Ethers.js v6", "MongoDB", "Node.js"].map((tech) => (
            <span key={tech} style={{
              padding: "4px 12px",
              background: "var(--bg-card)",
              border: "1px solid var(--border)",
              borderRadius: "20px",
              fontFamily: "var(--font-mono)",
              fontSize: "0.75rem",
              color: "var(--text-secondary)",
            }}>
              {tech}
            </span>
          ))}
        </div>
      </section>

      {/* ─── Architecture diagram ─────────────────────── */}
      <section style={{
        padding: "60px 40px",
        maxWidth: "900px",
        margin: "0 auto",
      }}>
        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          padding: "28px 32px",
          fontFamily: "var(--font-mono)",
          fontSize: "0.8rem",
          lineHeight: 1.8,
          color: "var(--text-secondary)",
          overflow: "auto",
        }}>
          <div style={{ color: "var(--accent-cyan)", fontWeight: 700, marginBottom: "12px", fontSize: "0.875rem" }}>
            // ZKP VOTE FLOW
          </div>
          <pre style={{ margin: 0, whiteSpace: "pre", color: "var(--text-secondary)" }}>
{`Voter                   Backend                  Blockchain
  │                         │                          │
  ├─ captureFingerprint()   │                          │
  ├─ SHA256(biometric) ─────►                          │
  ├─ signMessage(wallet) ───► verifySignature()        │
  │                         ├─ store commitment        │
  │   REGISTRATION DONE     │                          │
  │                         │                          │
  │   AT VOTE TIME:         │                          │
  ├─ recaptureBiometric()   │                          │
  ├─ deriveVoterSecret()    │                          │
  ├─ requestProof() ────────► buildMerkleTree()        │
  │                         ├─ getMerklePath()         │
  │                         ├─ snarkjs.prove() ────────►
  │                         │   [off-chain ZKP gen]    │
  │◄──────── { proof, nullifier, publicInputs } ───────┤
  │                         │                          │
  ├─ castVote(proof) ───────────────────────────────── ►
  │                         │   verifyProof() ✓        │
  │                         │   nullifier not used ✓   │
  │                         │   candidate valid ✓      │
  │                         │   voteCount++ ✓          │
  │                         │   emit VoteCast(nullifier)│
  │◄─────────────── { txHash, blockNumber } ───────────┤
  │                                                     │
  │  VOTER IDENTITY NEVER APPEARS ON-CHAIN ✓           │`}
          </pre>
        </div>
      </section>

      {/* ─── Features ─────────────────────────────────── */}
      <section style={{ padding: "60px 40px", maxWidth: "1100px", margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: "48px" }}>
          <h2 style={{ marginBottom: "12px" }}>Built for Security, Privacy, and Trust</h2>
          <p style={{ color: "var(--text-secondary)", maxWidth: "500px", margin: "0 auto" }}>
            Every component is designed with adversarial assumptions — no single point of trust.
          </p>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
          gap: "20px",
        }}>
          {FEATURES.map((f) => (
            <div key={f.title} style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-xl)",
              padding: "24px",
              transition: "border-color 0.2s ease, transform 0.2s ease",
              cursor: "default",
            }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = f.color;
                e.currentTarget.style.transform = "translateY(-2px)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = "var(--border)";
                e.currentTarget.style.transform = "translateY(0)";
              }}
            >
              <div style={{ fontSize: "1.75rem", marginBottom: "12px" }}>{f.icon}</div>
              <h3 style={{ fontSize: "1rem", marginBottom: "8px", color: f.color }}>{f.title}</h3>
              <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ─── How it works ─────────────────────────────── */}
      <section style={{ padding: "60px 40px", maxWidth: "900px", margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: "48px" }}>
          <h2>How It Works</h2>
        </div>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "0",
          position: "relative",
        }}>
          {STEPS.map((step, i) => (
            <div key={step.num} style={{
              padding: "24px 20px",
              position: "relative",
              borderRight: i < STEPS.length - 1 ? "1px solid var(--border)" : "none",
            }}>
              <div style={{
                fontFamily: "var(--font-mono)",
                fontSize: "2.5rem",
                fontWeight: 700,
                color: "var(--border)",
                marginBottom: "8px",
                lineHeight: 1,
              }}>
                {step.num}
              </div>
              <div style={{ fontWeight: 600, marginBottom: "8px" }}>{step.title}</div>
              <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ─── ZKP Explanation ──────────────────────────── */}
      <section style={{ padding: "60px 40px", maxWidth: "900px", margin: "0 auto" }}>
        <div style={{
          background: "linear-gradient(135deg, rgba(0,212,255,0.03) 0%, rgba(136,85,255,0.03) 100%)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          padding: "36px 40px",
        }}>
          <h2 style={{ marginBottom: "20px" }}>Zero-Knowledge Proofs, Explained Simply</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "32px" }}>
            <div>
              <h3 style={{ fontSize: "1rem", color: "var(--accent-red)", marginBottom: "12px" }}>
                ❌ Without ZKP
              </h3>
              <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
                {[
                  "Server knows who voted for whom",
                  "Wallet address links to vote choice",
                  "Biometric exposed at vote time",
                  "Coercion is possible",
                ].map((item) => (
                  <li key={item} style={{ fontSize: "0.875rem", color: "var(--text-secondary)", display: "flex", gap: "8px" }}>
                    <span style={{ color: "var(--accent-red)", flexShrink: 0 }}>✗</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 style={{ fontSize: "1rem", color: "var(--accent-green)", marginBottom: "12px" }}>
                ✅ With ZKP
              </h3>
              <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
                {[
                  "Only nullifier recorded on-chain",
                  "No link between wallet and vote",
                  "Biometric never transmitted",
                  "Coercion resistance built-in",
                ].map((item) => (
                  <li key={item} style={{ fontSize: "0.875rem", color: "var(--text-secondary)", display: "flex", gap: "8px" }}>
                    <span style={{ color: "var(--accent-green)", flexShrink: 0 }}>✓</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ─── CTA ──────────────────────────────────────── */}
      <section style={{ padding: "80px 40px", textAlign: "center" }}>
        <h2 style={{ marginBottom: "16px" }}>Ready to Vote?</h2>
        <p style={{ color: "var(--text-secondary)", marginBottom: "32px", maxWidth: "400px", margin: "0 auto 32px" }}>
          Register in under 2 minutes. Your privacy is mathematically guaranteed.
        </p>
        <Link to="/register" className="btn btn-primary btn-lg">
          Get Started →
        </Link>
      </section>

      {/* ─── Footer ───────────────────────────────────── */}
      <footer style={{
        borderTop: "1px solid var(--border)",
        padding: "24px 40px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        color: "var(--text-muted)",
        fontSize: "0.8125rem",
        flexWrap: "wrap",
        gap: "8px",
      }}>
        <div style={{ fontFamily: "var(--font-mono)" }}>
          🗳 ZKPVote · MIT License
        </div>
        <div style={{ display: "flex", gap: "20px" }}>
          <a href="https://github.com/yourusername/zkpvote" style={{ color: "var(--text-muted)" }}>GitHub</a>
          <span>Ethereum · Circom · SnarkJS</span>
        </div>
      </footer>
    </div>
  );
}
