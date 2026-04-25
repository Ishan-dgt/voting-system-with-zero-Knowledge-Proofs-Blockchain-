import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useWeb3 } from "../../context/Web3Context";
import { captureBiometric } from "../../utils/biometric";
import { deriveVoterSecret, biometricHashToField } from "../../utils/zkp";
import { buildPoseidon } from "circomlibjs";
import api from "../../utils/api";

const STEPS = [
  { id: 1, label: "Connect Wallet" },
  { id: 2, label: "Biometric Capture" },
  { id: 3, label: "Generate ZKP Commitment" },
  { id: 4, label: "Register" },
];

export default function RegisterPage() {
  const { connect, signMessage, walletAddress, isConnected } = useWeb3();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  // Biometric state
  const [biometricType, setBiometricType] = useState("fingerprint");
  const [biometricResult, setBiometricResult] = useState(null);
  const [bioProgress, setBioProgress] = useState(0);
  const [bioMessage, setBioMessage] = useState("");

  // ZKP state
  const [commitment, setCommitment] = useState(null);
  const [voterSecret, setVoterSecret] = useState(null);
  const [secretBackedUp, setSecretBackedUp] = useState(false);

  // Form
  const [fullName, setFullName] = useState("");

  // ─── Step 1: Connect Wallet ─────────────────────────────

  const handleConnectWallet = async () => {
    setLoading(true);
    setError(null);
    try {
      const addr = await connect();
      if (addr) setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Step 2: Capture Biometric ──────────────────────────

  const handleCaptureBiometric = async () => {
    setLoading(true);
    setError(null);
    setBioProgress(0);

    try {
      const result = await captureBiometric(biometricType, (progress, msg) => {
        setBioProgress(progress);
        setBioMessage(msg);
      });

      setBiometricResult(result);
      setStep(3);
    } catch (err) {
      setError("Biometric capture failed: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Step 3: Generate ZKP Commitment ───────────────────

  const handleGenerateCommitment = async () => {
    setLoading(true);
    setError(null);

    try {
      // Derive deterministic voter secret from wallet signature
      const secret = await deriveVoterSecret(
        (msg) => signMessage(msg),
        walletAddress
      );
      setVoterSecret(secret);

      // Compute commitment = Poseidon(voter_secret, biometric_hash)
      const poseidon = await buildPoseidon();
      const biometricField = biometricHashToField(biometricResult.hash);

      const commitment = poseidon([BigInt(secret), BigInt(biometricField)]);
      const commitmentStr = poseidon.F.toObject(commitment).toString();

      setCommitment(commitmentStr);
      setStep(4);
    } catch (err) {
      setError("Failed to generate ZKP commitment: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Step 4: Register ───────────────────────────────────

  const handleRegister = async () => {
    if (!secretBackedUp) {
      setError("Please confirm you have backed up your voter secret.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Get challenge from server
      const { data: challengeData } = await api.get(
        `/auth/challenge/${walletAddress}`
      );

      // Sign challenge with wallet
      const signature = await signMessage(challengeData.message);

      // Submit registration
      await api.post("/auth/register", {
        walletAddress,
        biometricHash: biometricResult.hash,
        biometricType,
        commitment,
        signature,
        signedMessage: challengeData.message,
        fullName: fullName || undefined,
      });

      setSuccess(true);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Render ─────────────────────────────────────────────

  if (success) {
    return (
      <div style={styles.page}>
        <div style={styles.container}>
          <div style={styles.card}>
            <div style={{ textAlign: "center", padding: "32px 0" }}>
              <div style={{ fontSize: "3rem", marginBottom: "16px" }}>✅</div>
              <h2 style={{ color: "var(--accent-green)", marginBottom: "12px" }}>
                Registration Submitted
              </h2>
              <p style={{ color: "var(--text-secondary)", marginBottom: "24px" }}>
                Your registration is pending admin approval. You'll be able to
                vote once approved.
              </p>
              <div className="alert alert-warning" style={{ marginBottom: "24px", textAlign: "left" }}>
                <div>
                  <strong>⚠️ Save Your Voter Secret</strong>
                  <div style={{ marginTop: "8px", fontFamily: "var(--font-mono)", fontSize: "0.75rem", wordBreak: "break-all" }}>
                    {voterSecret}
                  </div>
                  <div style={{ marginTop: "8px", fontSize: "0.8125rem" }}>
                    This secret is required to vote. It is not stored anywhere.
                    If you lose it, you cannot vote.
                  </div>
                </div>
              </div>
              <Link to="/login" className="btn btn-primary btn-lg">
                Go to Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "32px" }}>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: "2rem", fontWeight: 700, marginBottom: "8px" }}>
            🗳 ZKP<span style={{ color: "var(--accent-cyan)" }}>Vote</span>
          </div>
          <p style={{ color: "var(--text-secondary)" }}>
            Register as a voter — private, secure, anonymous.
          </p>
        </div>

        {/* Step Indicator */}
        <div style={styles.stepBar}>
          {STEPS.map((s, i) => (
            <React.Fragment key={s.id}>
              <div style={styles.stepItem(step, s.id)}>
                <div style={styles.stepDot(step, s.id)}>{step > s.id ? "✓" : s.id}</div>
                <span style={{ fontSize: "0.75rem", marginTop: "4px", whiteSpace: "nowrap" }}>
                  {s.label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div style={{
                  flex: 1,
                  height: "1px",
                  background: step > s.id ? "var(--accent-cyan)" : "var(--border)",
                  margin: "0 4px",
                  alignSelf: "flex-start",
                  marginTop: "14px",
                }} />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Step Content */}
        <div style={styles.card}>
          {error && (
            <div className="alert alert-error" style={{ marginBottom: "20px" }}>
              {error}
            </div>
          )}

          {/* Step 1 */}
          {step === 1 && (
            <div>
              <h3 style={{ marginBottom: "8px" }}>Connect Your Wallet</h3>
              <p style={{ marginBottom: "24px" }}>
                Connect your MetaMask wallet to associate your voting identity.
                Your wallet address serves as your unique identifier on the blockchain.
              </p>
              <div className="alert alert-info" style={{ marginBottom: "24px" }}>
                Your wallet address is public. Your vote remains anonymous through
                zero-knowledge proofs.
              </div>
              {isConnected ? (
                <div>
                  <div className="alert alert-success" style={{ marginBottom: "16px" }}>
                    ✓ Connected: {walletAddress?.slice(0, 10)}...{walletAddress?.slice(-6)}
                  </div>
                  <button onClick={() => setStep(2)} className="btn btn-primary btn-lg w-full">
                    Continue →
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleConnectWallet}
                  disabled={loading}
                  className={`btn btn-primary btn-lg w-full ${loading ? "btn-loading" : ""}`}
                >
                  {loading ? " Connecting..." : "🦊 Connect MetaMask"}
                </button>
              )}
              <div style={{ textAlign: "center", marginTop: "16px" }}>
                <span style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
                  Already registered?{" "}
                </span>
                <Link to="/login">Log in</Link>
              </div>
            </div>
          )}

          {/* Step 2 */}
          {step === 2 && (
            <div>
              <h3 style={{ marginBottom: "8px" }}>Biometric Capture</h3>
              <p style={{ marginBottom: "24px" }}>
                Capture your biometric to bind your identity to this wallet.
                <strong style={{ color: "var(--accent-green)" }}> Raw biometric data never leaves your device.</strong>
                Only a one-way hash is stored.
              </p>

              <div className="form-group">
                <label className="form-label">Biometric Type</label>
                <select
                  className="form-select"
                  value={biometricType}
                  onChange={(e) => setBiometricType(e.target.value)}
                >
                  <option value="fingerprint">Fingerprint</option>
                  <option value="face">Face Recognition</option>
                </select>
              </div>

              {loading && (
                <div style={{ marginBottom: "20px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                    <span style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>{bioMessage}</span>
                    <span style={{ fontSize: "0.8125rem", color: "var(--accent-cyan)", fontFamily: "var(--font-mono)" }}>
                      {bioProgress}%
                    </span>
                  </div>
                  <div style={{ height: "4px", background: "var(--border)", borderRadius: "2px" }}>
                    <div style={{
                      height: "100%",
                      width: `${bioProgress}%`,
                      background: "var(--accent-cyan)",
                      borderRadius: "2px",
                      transition: "width 0.3s ease"
                    }} />
                  </div>
                </div>
              )}

              <button
                onClick={handleCaptureBiometric}
                disabled={loading}
                className={`btn btn-primary btn-lg w-full ${loading ? "btn-loading" : ""}`}
              >
                {loading ? " Scanning..." : `🔍 Capture ${biometricType === "fingerprint" ? "Fingerprint" : "Face"}`}
              </button>
            </div>
          )}

          {/* Step 3 */}
          {step === 3 && (
            <div>
              <h3 style={{ marginBottom: "8px" }}>Generate ZKP Commitment</h3>
              <p style={{ marginBottom: "16px" }}>
                We'll derive your unique voter secret from your wallet signature
                and compute a cryptographic commitment using the Poseidon hash function.
                This commitment is your anonymous identity in the voting system.
              </p>
              <div className="alert alert-warning" style={{ marginBottom: "24px" }}>
                <div>
                  <strong>⚠️ Important</strong>
                  <p style={{ marginTop: "6px", color: "var(--accent-amber)" }}>
                    Your voter secret will be shown after commitment generation.
                    Save it securely — it cannot be recovered if lost.
                  </p>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Full Name (Optional)</label>
                <input
                  className="form-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="For admin identification only"
                />
              </div>
              <button
                onClick={handleGenerateCommitment}
                disabled={loading}
                className={`btn btn-primary btn-lg w-full ${loading ? "btn-loading" : ""}`}
              >
                {loading ? " Generating commitment..." : "🔐 Generate ZKP Commitment"}
              </button>
            </div>
          )}

          {/* Step 4 */}
          {step === 4 && (
            <div>
              <h3 style={{ marginBottom: "8px" }}>Complete Registration</h3>

              <div className="alert alert-success" style={{ marginBottom: "16px" }}>
                ✓ ZKP Commitment generated
              </div>

              <div style={{ marginBottom: "20px" }}>
                <div style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)", marginBottom: "4px" }}>
                  YOUR COMMITMENT (public)
                </div>
                <div style={{
                  background: "var(--bg-secondary)",
                  padding: "10px 12px",
                  borderRadius: "var(--radius-md)",
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.75rem",
                  wordBreak: "break-all",
                  color: "var(--accent-cyan)",
                  border: "1px solid var(--border)"
                }}>
                  {commitment}
                </div>
              </div>

              <div style={{
                background: "rgba(255, 170, 0, 0.05)",
                border: "1px solid rgba(255, 170, 0, 0.3)",
                borderRadius: "var(--radius-lg)",
                padding: "16px",
                marginBottom: "20px"
              }}>
                <div style={{ fontWeight: 600, color: "var(--accent-amber)", marginBottom: "8px" }}>
                  ⚠️ SAVE YOUR VOTER SECRET — NEVER STORED ANYWHERE
                </div>
                <div style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.75rem",
                  color: "var(--text-primary)",
                  wordBreak: "break-all",
                  background: "var(--bg-secondary)",
                  padding: "10px",
                  borderRadius: "var(--radius-md)",
                  marginBottom: "8px"
                }}>
                  {voterSecret}
                </div>
                <p style={{ fontSize: "0.8125rem", color: "var(--accent-amber)" }}>
                  This secret is required each time you vote. It is deterministically
                  derived from your wallet — you can regenerate it by signing the same
                  message again.
                </p>
              </div>

              <div className="form-group">
                <label style={{ display: "flex", gap: "8px", alignItems: "flex-start", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={secretBackedUp}
                    onChange={(e) => setSecretBackedUp(e.target.checked)}
                    style={{ marginTop: "2px", flexShrink: 0 }}
                  />
                  <span style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
                    I have saved my voter secret in a secure location and understand
                    it cannot be recovered if lost.
                  </span>
                </label>
              </div>

              <button
                onClick={handleRegister}
                disabled={loading || !secretBackedUp}
                className={`btn btn-success btn-lg w-full ${loading ? "btn-loading" : ""}`}
              >
                {loading ? " Registering..." : "✓ Complete Registration"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "32px 16px",
  },
  container: {
    width: "100%",
    maxWidth: "560px",
  },
  card: {
    background: "var(--bg-card)",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius-xl)",
    padding: "32px",
  },
  stepBar: {
    display: "flex",
    alignItems: "flex-start",
    marginBottom: "24px",
    padding: "0 8px",
  },
  stepItem: (current, id) => ({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "4px",
    color: current >= id ? "var(--accent-cyan)" : "var(--text-muted)",
  }),
  stepDot: (current, id) => ({
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "var(--font-mono)",
    fontWeight: 700,
    fontSize: "0.75rem",
    background: current > id
      ? "var(--accent-cyan)"
      : current === id
      ? "var(--accent-cyan-dim)"
      : "var(--bg-card)",
    border: `2px solid ${current >= id ? "var(--accent-cyan)" : "var(--border)"}`,
    color: current > id ? "var(--bg-primary)" : current === id ? "var(--accent-cyan)" : "var(--text-muted)",
    flexShrink: 0,
  }),
};
