import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../../utils/api";

export default function AdminPanel() {
  const [stats, setStats] = useState(null);
  const [merkleRoot, setMerkleRoot] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get("/admin/stats"),
      api.get("/admin/merkle-root"),
    ]).then(([statsRes, merkleRes]) => {
      setStats(statsRes.data);
      setMerkleRoot(merkleRes.data.root);
    }).finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div style={{ marginBottom: "24px" }}>
        <h2 style={{ marginBottom: "4px" }}>Admin Panel</h2>
        <p style={{ color: "var(--text-secondary)" }}>Manage elections, voters, and system state.</p>
      </div>

      {/* Stats */}
      {loading ? (
        <div className="grid grid-3 gap-4" style={{ marginBottom: "24px" }}>
          {[1,2,3,4,5,6].map((i) => <div key={i} className="skeleton" style={{ height: "90px" }} />)}
        </div>
      ) : stats && (
        <div className="grid grid-3 gap-4" style={{ marginBottom: "24px" }}>
          {[
            { label: "Total Voters", value: stats.voters?.total || 0, color: "var(--text-primary)" },
            { label: "Pending Approval", value: stats.voters?.pending || 0, color: "var(--accent-amber)" },
            { label: "Approved Voters", value: stats.voters?.approved || 0, color: "var(--accent-green)" },
            { label: "Total Elections", value: stats.elections?.total || 0, color: "var(--text-primary)" },
            { label: "Active Elections", value: stats.elections?.active || 0, color: "var(--accent-cyan)" },
            { label: "Merkle Tree Size", value: stats.voters?.approved || 0, color: "var(--accent-purple)" },
          ].map((stat) => (
            <div key={stat.label} style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              padding: "20px",
            }}>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: "1.75rem", fontWeight: 700, color: stat.color, marginBottom: "4px" }}>
                {stat.value}
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Merkle root */}
      {merkleRoot && (
        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          padding: "16px 20px",
          marginBottom: "24px",
        }}>
          <div style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)", marginBottom: "6px", textTransform: "uppercase", letterSpacing: "0.1em" }}>
            Current Voter Merkle Root
          </div>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.8125rem", color: "var(--accent-cyan)", wordBreak: "break-all" }}>
            {merkleRoot}
          </div>
        </div>
      )}

      {/* Quick actions */}
      <div>
        <h3 style={{ marginBottom: "16px" }}>Quick Actions</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "12px" }}>
          <Link to="/admin/voters" style={{ textDecoration: "none" }}>
            <div style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              padding: "20px",
              display: "flex",
              gap: "14px",
              alignItems: "center",
              transition: "border-color 0.15s ease",
            }}
              onMouseEnter={(e) => e.currentTarget.style.borderColor = "var(--accent-cyan-mid)"}
              onMouseLeave={(e) => e.currentTarget.style.borderColor = "var(--border)"}
            >
              <span style={{ fontSize: "1.5rem" }}>👥</span>
              <div>
                <div style={{ fontWeight: 600, marginBottom: "2px" }}>Manage Voters</div>
                <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                  {stats?.voters?.pending || 0} pending approvals
                </div>
              </div>
            </div>
          </Link>
          <Link to="/admin/elections" style={{ textDecoration: "none" }}>
            <div style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              padding: "20px",
              display: "flex",
              gap: "14px",
              alignItems: "center",
              transition: "border-color 0.15s ease",
            }}
              onMouseEnter={(e) => e.currentTarget.style.borderColor = "var(--accent-cyan-mid)"}
              onMouseLeave={(e) => e.currentTarget.style.borderColor = "var(--border)"}
            >
              <span style={{ fontSize: "1.5rem" }}>🗳</span>
              <div>
                <div style={{ fontWeight: 600, marginBottom: "2px" }}>Manage Elections</div>
                <div style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                  Create & configure elections
                </div>
              </div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
