// client/src/components/Dashboard/DashboardPage.jsx
import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useWeb3 } from "../../context/Web3Context";
import api from "../../utils/api";

export default function DashboardPage() {
  const { voter, isAdmin } = useAuth();
  const { walletAddress, chainName } = useWeb3();
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/elections?status=active&limit=5")
      .then(({ data }) => setElections(data.elections || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      {/* Welcome banner */}
      <div style={{
        background: "linear-gradient(135deg, var(--accent-cyan-dim) 0%, transparent 60%)",
        border: "1px solid var(--accent-cyan-mid)",
        borderRadius: "var(--radius-xl)",
        padding: "24px 28px",
        marginBottom: "28px",
      }}>
        <div style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--accent-cyan)", letterSpacing: "0.15em", textTransform: "uppercase", marginBottom: "8px" }}>
          Voter Dashboard
        </div>
        <h2 style={{ marginBottom: "6px" }}>
          Welcome{voter?.fullName ? `, ${voter.fullName}` : " back"}
        </h2>
        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", marginTop: "12px" }}>
          <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
            ID: <span style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
              {voter?.voterId?.slice(0, 12)}...
            </span>
          </div>
          {walletAddress && (
            <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
              Wallet: <span style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                {walletAddress.slice(0, 8)}...{walletAddress.slice(-4)}
              </span>
            </div>
          )}
          <span className={`badge badge-${voter?.status}`}>{voter?.status}</span>
          {isAdmin && <span className="badge badge-upcoming">admin</span>}
        </div>
      </div>

      {/* Active elections */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h3>Active Elections</h3>
          <Link to="/elections" style={{ fontSize: "0.875rem" }}>View all →</Link>
        </div>

        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: "80px" }} />
            ))}
          </div>
        ) : elections.length === 0 ? (
          <div style={{
            textAlign: "center",
            padding: "40px",
            background: "var(--bg-card)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            color: "var(--text-muted)",
          }}>
            No active elections at the moment.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {elections.map((election) => (
              <div key={election._id} style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-lg)",
                padding: "16px 20px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}>
                <div>
                  <div style={{ fontWeight: 600, marginBottom: "4px" }}>{election.title}</div>
                  <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                    Ends {new Date(election.endTime).toLocaleDateString()}
                    {" · "}
                    {election.candidates?.length || 0} candidates
                  </div>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Link
                    to={`/elections/${election.chainElectionId}/vote`}
                    className="btn btn-primary btn-sm"
                  >
                    Vote
                  </Link>
                  <Link
                    to={`/elections/${election.chainElectionId}/results`}
                    className="btn btn-secondary btn-sm"
                  >
                    Results
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ZKP explanation card */}
      <div style={{
        marginTop: "28px",
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)",
        padding: "20px 24px",
      }}>
        <h3 style={{ marginBottom: "12px" }}>How Your Privacy is Protected</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
          {[
            { icon: "🔑", title: "Voter Secret", text: "A unique secret derived from your wallet. Only you know it." },
            { icon: "🌳", title: "Merkle Tree", text: "Your commitment is a leaf in a cryptographic tree of voters." },
            { icon: "🔐", title: "ZK Proof", text: "Proves membership without revealing which leaf you are." },
            { icon: "⛓", title: "Blockchain", text: "Nullifier prevents double-voting, anonymously." },
          ].map((item) => (
            <div key={item.title}>
              <div style={{ fontSize: "1.5rem", marginBottom: "8px" }}>{item.icon}</div>
              <div style={{ fontWeight: 600, marginBottom: "4px", fontSize: "0.9375rem" }}>{item.title}</div>
              <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>{item.text}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
