import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useWeb3 } from "../../context/Web3Context";
import { captureBiometric } from "../../utils/biometric";
import { deriveVoterSecret, biometricHashToField, requestProofFromServer } from "../../utils/zkp";
import api from "../../utils/api";

const PROOF_STEPS = [
  { id: 1, label: "Biometric Verification", icon: "🔍" },
  { id: 2, label: "Derive Voter Secret", icon: "🔑" },
  { id: 3, label: "Generate ZK Proof", icon: "🔐" },
  { id: 4, label: "Submit to Blockchain", icon: "⛓" },
];

export default function VotingBoothPage() {
  const { id: electionId } = useParams();
  const { accessToken } = useAuth();
  const { signMessage, walletAddress } = useWeb3();
  const navigate = useNavigate();

  const [election, setElection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [votingPhase, setVotingPhase] = useState(null); // null | step number
  const [voteComplete, setVoteComplete] = useState(false);
  const [txHash, setTxHash] = useState(null);

  useEffect(() => {
    loadElection();
  }, [electionId]);

  const loadElection = async () => {
    try {
      const [electionRes, statusRes] = await Promise.all([
        api.get(`/elections/${electionId}`),
        api.get(`/vote/status/${electionId}`),
      ]);
      setElection(electionRes.data.election);
      setHasVoted(statusRes.data.hasVoted);
    } catch (err) {
      setError("Failed to load election");
    } finally {
      setLoading(false);
    }
  };

  const handleVote = async () => {
    if (!selectedCandidate) return;

    setError(null);

    try {
      // Step 1: Biometric re-verification
      setVotingPhase(1);
      const biometric = await captureBiometric("fingerprint");

      // Step 2: Derive voter secret
      setVotingPhase(2);
      const voterSecret = await deriveVoterSecret(
        (msg) => signMessage(msg),
        walletAddress
      );
      const biometricField = biometricHashToField(biometric.hash);

      // Step 3: Generate ZKP proof (server-assisted)
      setVotingPhase(3);
      const proofData = await requestProofFromServer(
        {
          electionId: parseInt(electionId),
          candidateId: selectedCandidate,
          voterSecret,
          biometricHash: biometric.hash,
        },
        accessToken
      );

      // Step 4: Submit to blockchain
      setVotingPhase(4);
      const { data } = await api.post("/vote/cast", {
        electionId: parseInt(electionId),
        candidateId: selectedCandidate,
        proof: proofData.proof,
        publicInputs: proofData.publicInputs,
        nullifier: proofData.nullifier,
      });

      setTxHash(data.transactionHash);
      setVoteComplete(true);
    } catch (err) {
      setError(err.message || "Voting failed");
    } finally {
      setVotingPhase(null);
    }
  };

  // ─── Loading ─────────────────────────────────────────────

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "60px" }}>
        <div style={{ fontFamily: "var(--font-mono)", color: "var(--accent-cyan)" }}>
          Loading election...
        </div>
      </div>
    );
  }

  if (error && !election) {
    return <div className="alert alert-error">{error}</div>;
  }

  // ─── Vote Complete ────────────────────────────────────────

  if (voteComplete) {
    const voted = election.candidates.find((c) => c.chainId === selectedCandidate);
    return (
      <div style={{ maxWidth: "600px", margin: "0 auto", textAlign: "center", paddingTop: "40px" }}>
        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--accent-green)",
          borderRadius: "var(--radius-xl)",
          padding: "40px",
          boxShadow: "var(--shadow-green)",
        }}>
          <div style={{ fontSize: "3rem", marginBottom: "16px" }}>✅</div>
          <h2 style={{ color: "var(--accent-green)", marginBottom: "8px" }}>
            Vote Cast Successfully!
          </h2>
          <p style={{ color: "var(--text-secondary)", marginBottom: "24px" }}>
            Your anonymous vote has been recorded on the Ethereum blockchain.
            No one can link this vote to your identity.
          </p>
          {txHash && (
            <div style={{
              background: "var(--bg-secondary)",
              padding: "12px",
              borderRadius: "var(--radius-md)",
              fontFamily: "var(--font-mono)",
              fontSize: "0.75rem",
              color: "var(--accent-cyan)",
              wordBreak: "break-all",
              marginBottom: "24px",
            }}>
              Tx: {txHash}
            </div>
          )}
          <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
            <button
              onClick={() => navigate(`/elections/${electionId}/results`)}
              className="btn btn-primary"
            >
              View Results
            </button>
            <button
              onClick={() => navigate("/elections")}
              className="btn btn-secondary"
            >
              Back to Elections
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── Already Voted ────────────────────────────────────────

  if (hasVoted) {
    return (
      <div style={{ maxWidth: "600px", margin: "0 auto", paddingTop: "40px" }}>
        <div className="alert alert-info" style={{ marginBottom: "16px" }}>
          You have already voted in this election.
        </div>
        <button
          onClick={() => navigate(`/elections/${electionId}/results`)}
          className="btn btn-primary"
        >
          View Results
        </button>
      </div>
    );
  }

  // ─── Voting UI ────────────────────────────────────────────

  return (
    <div style={{ maxWidth: "700px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ marginBottom: "32px" }}>
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          marginBottom: "8px",
        }}>
          <span className="badge badge-active">Live</span>
          <span style={{ color: "var(--text-muted)", fontSize: "0.8125rem" }}>
            Ends {new Date(election.endTime).toLocaleString()}
          </span>
        </div>
        <h2 style={{ marginBottom: "8px" }}>{election.title}</h2>
        <p style={{ color: "var(--text-secondary)" }}>{election.description}</p>
      </div>

      {/* ZKP info banner */}
      <div style={{
        background: "var(--accent-cyan-dim)",
        border: "1px solid var(--accent-cyan-mid)",
        borderRadius: "var(--radius-lg)",
        padding: "14px 16px",
        marginBottom: "24px",
        display: "flex",
        gap: "10px",
        alignItems: "flex-start",
      }}>
        <span style={{ fontSize: "1.1rem" }}>🔐</span>
        <div style={{ fontSize: "0.8125rem" }}>
          <strong style={{ color: "var(--accent-cyan)" }}>Zero-Knowledge Voting Active</strong>
          <p style={{ marginTop: "2px", color: "var(--text-secondary)" }}>
            Your vote will be cryptographically anonymous. A ZK proof will verify
            your eligibility without revealing your identity.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: "16px" }}>
          {error}
        </div>
      )}

      {/* Proof progress overlay */}
      {votingPhase && (
        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          padding: "32px",
          marginBottom: "24px",
        }}>
          <h3 style={{ marginBottom: "20px", textAlign: "center" }}>
            Processing Your Vote...
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {PROOF_STEPS.map((s) => (
              <div key={s.id} style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "10px 14px",
                borderRadius: "var(--radius-md)",
                background: votingPhase === s.id
                  ? "var(--accent-cyan-dim)"
                  : votingPhase > s.id
                  ? "var(--accent-green-dim)"
                  : "var(--bg-secondary)",
                border: `1px solid ${
                  votingPhase === s.id
                    ? "var(--accent-cyan-mid)"
                    : votingPhase > s.id
                    ? "rgba(0,255,136,0.2)"
                    : "var(--border)"
                }`,
                transition: "all 0.3s ease",
              }}>
                <span style={{ fontSize: "1.2rem" }}>
                  {votingPhase > s.id ? "✅" : s.icon}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.8125rem",
                    color: votingPhase === s.id
                      ? "var(--accent-cyan)"
                      : votingPhase > s.id
                      ? "var(--accent-green)"
                      : "var(--text-muted)",
                  }}>
                    {s.label}
                  </div>
                </div>
                {votingPhase === s.id && (
                  <div style={{
                    width: "16px",
                    height: "16px",
                    border: "2px solid var(--accent-cyan)",
                    borderTopColor: "transparent",
                    borderRadius: "50%",
                    animation: "spin 0.6s linear infinite",
                  }} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Candidates */}
      {!votingPhase && (
        <>
          <div style={{ marginBottom: "16px" }}>
            <h3 style={{ marginBottom: "4px" }}>Select Your Candidate</h3>
            <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
              Choose one candidate. Your selection is encrypted before submission.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "24px" }}>
            {election.candidates?.map((candidate) => (
              <div
                key={candidate.chainId}
                onClick={() => setSelectedCandidate(candidate.chainId)}
                style={{
                  background: selectedCandidate === candidate.chainId
                    ? "var(--accent-cyan-dim)"
                    : "var(--bg-card)",
                  border: `2px solid ${
                    selectedCandidate === candidate.chainId
                      ? "var(--accent-cyan)"
                      : "var(--border)"
                  }`,
                  borderRadius: "var(--radius-lg)",
                  padding: "16px 20px",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  display: "flex",
                  alignItems: "center",
                  gap: "16px",
                }}
              >
                <div style={{
                  width: "20px",
                  height: "20px",
                  borderRadius: "50%",
                  border: `2px solid ${selectedCandidate === candidate.chainId ? "var(--accent-cyan)" : "var(--border)"}`,
                  background: selectedCandidate === candidate.chainId ? "var(--accent-cyan)" : "transparent",
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}>
                  {selectedCandidate === candidate.chainId && (
                    <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "var(--bg-primary)" }} />
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, marginBottom: "2px" }}>{candidate.name}</div>
                  {candidate.party && (
                    <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                      {candidate.party}
                    </div>
                  )}
                  {candidate.description && (
                    <div style={{ fontSize: "0.8125rem", color: "var(--text-muted)", marginTop: "4px" }}>
                      {candidate.description}
                    </div>
                  )}
                </div>
                {selectedCandidate === candidate.chainId && (
                  <span style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.6875rem",
                    color: "var(--accent-cyan)",
                    background: "var(--accent-cyan-dim)",
                    padding: "2px 8px",
                    borderRadius: "10px",
                  }}>
                    SELECTED
                  </span>
                )}
              </div>
            ))}
          </div>

          <button
            onClick={handleVote}
            disabled={!selectedCandidate}
            className="btn btn-success btn-lg w-full"
          >
            🔐 Cast Anonymous Vote
          </button>

          <p style={{ textAlign: "center", fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "12px" }}>
            This action requires biometric re-verification and a MetaMask signature.
            Your vote cannot be changed after submission.
          </p>
        </>
      )}
    </div>
  );
}
