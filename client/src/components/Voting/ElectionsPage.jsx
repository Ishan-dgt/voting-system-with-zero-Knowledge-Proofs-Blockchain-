import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../../utils/api";

const STATUS_TABS = ["all", "active", "upcoming", "ended"];

export default function ElectionsPage() {
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [votedElections, setVotedElections] = useState(new Set());

  useEffect(() => {
    loadElections();
  }, [activeTab]);

  const loadElections = async () => {
    setLoading(true);
    try {
      const params = activeTab !== "all" ? `?status=${activeTab}` : "";
      const { data } = await api.get(`/elections${params}`);
      setElections(data.elections || []);

      // Check vote status for each
      const voted = new Set();
      for (const e of data.elections || []) {
        try {
          const { data: s } = await api.get(`/vote/status/${e.chainElectionId}`);
          if (s.hasVoted) voted.add(e.chainElectionId);
        } catch {}
      }
      setVotedElections(voted);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: "24px" }}>
        <h2 style={{ marginBottom: "8px" }}>Elections</h2>
        <p style={{ color: "var(--text-secondary)" }}>
          Participate anonymously using zero-knowledge proofs.
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "4px", marginBottom: "20px", background: "var(--bg-secondary)", padding: "4px", borderRadius: "var(--radius-lg)", width: "fit-content" }}>
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: "6px 16px",
              background: activeTab === tab ? "var(--bg-card)" : "transparent",
              border: "none",
              borderRadius: "var(--radius-md)",
              color: activeTab === tab ? "var(--text-primary)" : "var(--text-muted)",
              fontFamily: "var(--font-mono)",
              fontSize: "0.75rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "16px" }}>
          {[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: "160px" }} />)}
        </div>
      ) : elections.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px", color: "var(--text-muted)" }}>
          No elections found.
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "16px" }}>
          {elections.map((election) => {
            const hasVoted = votedElections.has(election.chainElectionId);
            return (
              <div key={election._id} style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-xl)",
                padding: "20px",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                    <span className={`badge badge-${election.status}`}>{election.status}</span>
                    {hasVoted && (
                      <span className="badge badge-approved">✓ Voted</span>
                    )}
                  </div>
                  <h3 style={{ fontSize: "1rem", marginBottom: "6px" }}>{election.title}</h3>
                  <p style={{ fontSize: "0.8125rem", color: "var(--text-secondary)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {election.description}
                  </p>
                </div>

                <div style={{ display: "flex", gap: "12px", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  <span>👥 {election.eligibleVoterCount} eligible</span>
                  <span>👤 {election.candidates?.length || 0} candidates</span>
                </div>

                <div style={{ display: "flex", gap: "8px", marginTop: "auto" }}>
                  {election.status === "active" && !hasVoted ? (
                    <Link
                      to={`/elections/${election.chainElectionId}/vote`}
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1, justifyContent: "center" }}
                    >
                      🔐 Vote Now
                    </Link>
                  ) : (
                    <Link
                      to={`/elections/${election.chainElectionId}/results`}
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1, justifyContent: "center" }}
                    >
                      View Results
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
