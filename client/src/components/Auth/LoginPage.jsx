import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useWeb3 } from "../../context/Web3Context";
import { useAuth } from "../../context/AuthContext";
import { captureBiometric } from "../../utils/biometric";
import api from "../../utils/api";

export default function LoginPage() {
  const { connect, signMessage, walletAddress, isConnected } = useWeb3();
  const { login } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [bioProgress, setBioProgress] = useState(0);
  const [bioMessage, setBioMessage] = useState("");
  const [phase, setPhase] = useState("connect"); // connect | biometric | signing

  const handleLogin = async () => {
    setLoading(true);
    setError(null);

    try {
      // 1. Connect wallet if not connected
      let address = walletAddress;
      if (!isConnected) {
        setPhase("connect");
        address = await connect();
        if (!address) throw new Error("Wallet connection cancelled");
      }

      // 2. Capture biometric
      setPhase("biometric");
      const biometric = await captureBiometric("fingerprint", (p, msg) => {
        setBioProgress(p);
        setBioMessage(msg);
      });

      // 3. Get challenge and sign
      setPhase("signing");
      const { data: challengeData } = await api.get(
        `/auth/challenge/${address}`
      );
      const signature = await signMessage(challengeData.message);

      // 4. Login API call
      const { data } = await api.post("/auth/login", {
        walletAddress: address,
        biometricHash: biometric.hash,
        signature,
        signedMessage: challengeData.message,
      });

      login(data.accessToken, data.voter);

      // Redirect based on role
      if (data.voter.role === "admin") {
        navigate("/admin");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
      setPhase("connect");
    }
  };

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "32px 16px",
    }}>
      <div style={{ width: "100%", maxWidth: "440px" }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "32px" }}>
          <div style={{
            fontFamily: "var(--font-mono)",
            fontSize: "2rem",
            fontWeight: 700,
            marginBottom: "8px",
          }}>
            🗳 ZKP<span style={{ color: "var(--accent-cyan)" }}>Vote</span>
          </div>
          <p style={{ color: "var(--text-secondary)" }}>
            Secure anonymous voting on Ethereum
          </p>
        </div>

        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          padding: "32px",
        }}>
          <h3 style={{ marginBottom: "8px" }}>Sign In</h3>
          <p style={{ color: "var(--text-secondary)", marginBottom: "24px", fontSize: "0.875rem" }}>
            Authenticate with your wallet and biometric to access your voting profile.
          </p>

          {error && (
            <div className="alert alert-error" style={{ marginBottom: "20px" }}>
              {error}
            </div>
          )}

          {/* Current phase indicator */}
          {loading && (
            <div style={{ marginBottom: "20px" }}>
              <div style={{
                display: "flex",
                gap: "8px",
                marginBottom: "12px",
              }}>
                {["connect", "biometric", "signing"].map((p) => (
                  <div key={p} style={{
                    flex: 1,
                    height: "3px",
                    borderRadius: "2px",
                    background: phase === p
                      ? "var(--accent-cyan)"
                      : ["connect", "biometric", "signing"].indexOf(p) <
                        ["connect", "biometric", "signing"].indexOf(phase)
                      ? "var(--accent-green)"
                      : "var(--border)",
                    transition: "background 0.3s ease",
                  }} />
                ))}
              </div>
              {phase === "biometric" && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                    <span style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>{bioMessage}</span>
                    <span style={{ fontSize: "0.8125rem", fontFamily: "var(--font-mono)", color: "var(--accent-cyan)" }}>
                      {bioProgress}%
                    </span>
                  </div>
                  <div style={{ height: "4px", background: "var(--border)", borderRadius: "2px" }}>
                    <div style={{
                      height: "100%",
                      width: `${bioProgress}%`,
                      background: "var(--accent-cyan)",
                      borderRadius: "2px",
                      transition: "width 0.3s ease",
                    }} />
                  </div>
                </div>
              )}
              {phase === "signing" && (
                <div className="alert alert-info">
                  Please sign the challenge in MetaMask...
                </div>
              )}
            </div>
          )}

          <button
            onClick={handleLogin}
            disabled={loading}
            className={`btn btn-primary btn-lg w-full ${loading ? "btn-loading" : ""}`}
          >
            {loading ? ` ${
              phase === "connect" ? "Connecting wallet..." :
              phase === "biometric" ? "Scanning biometric..." :
              "Signing challenge..."
            }` : "🔐 Sign In with Wallet"}
          </button>

          <div style={{ marginTop: "16px" }}>
            <div style={{
              display: "flex",
              gap: "8px",
              marginBottom: "16px",
              padding: "12px",
              background: "var(--bg-secondary)",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--border)",
            }}>
              <div style={{ flexShrink: 0 }}>🔒</div>
              <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                Login uses wallet ownership proof + biometric re-verification.
                Your identity is never transmitted to the server.
              </div>
            </div>
          </div>

          <div style={{ textAlign: "center", paddingTop: "16px", borderTop: "1px solid var(--border)" }}>
            <span style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
              New voter?{" "}
            </span>
            <Link to="/register">Register here</Link>
          </div>
        </div>

        <div style={{ textAlign: "center", marginTop: "16px" }}>
          <Link to="/" style={{ color: "var(--text-muted)", fontSize: "0.8125rem" }}>
            ← Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
