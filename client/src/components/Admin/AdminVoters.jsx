import React, { useState, useEffect } from "react";
import api from "../../utils/api";

export default function AdminVoters() {
  const [voters, setVoters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("pending");
  const [actionLoading, setActionLoading] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    loadVoters();
  }, [filter]);

  const loadVoters = async () => {
    setLoading(true);
    try {
      const params = filter !== "all" ? `?status=${filter}` : "";
      const { data } = await api.get(`/admin/voters${params}`);
      setVoters(data.voters || []);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (voterId) => {
    setActionLoading(voterId);
    try {
      await api.put(`/admin/voters/${voterId}/approve`);
      setMessage({ type: "success", text: "Voter approved successfully" });
      loadVoters();
    } catch (err) {
      setMessage({ type: "error", text: err.response?.data?.error || "Action failed" });
    } finally {
      setActionLoading(null);
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const handleReject = async (voterId) => {
    if (!confirm("Reject this voter registration?")) return;
    setActionLoading(voterId);
    try {
      await api.put(`/admin/voters/${voterId}/reject`);
      setMessage({ type: "success", text: "Voter rejected" });
      loadVoters();
    } catch (err) {
      setMessage({ type: "error", text: err.response?.data?.error || "Action failed" });
    } finally {
      setActionLoading(null);
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const STATUS_TABS = ["pending", "approved", "rejected", "all"];

  return (
    <div>
      <div style={{ marginBottom: "24px" }}>
        <h2 style={{ marginBottom: "4px" }}>Voter Registry</h2>
        <p style={{ color: "var(--text-secondary)" }}>
          Approve or reject voter registrations. Approved voters are added to the Merkle tree.
        </p>
      </div>

      {message && (
        <div className={`alert alert-${message.type}`} style={{ marginBottom: "16px" }}>
          {message.text}
        </div>
      )}

      {/* Filter tabs */}
      <div style={{ display: "flex", gap: "4px", marginBottom: "20px", background: "var(--bg-secondary)", padding: "4px", borderRadius: "var(--radius-lg)", width: "fit-content" }}>
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            style={{
              padding: "6px 16px",
              background: filter === tab ? "var(--bg-card)" : "transparent",
              border: "none",
              borderRadius: "var(--radius-md)",
              color: filter === tab ? "var(--text-primary)" : "var(--text-muted)",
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

      {/* Table */}
      <div style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)",
        overflow: "hidden",
      }}>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
            Loading voters...
          </div>
        ) : voters.length === 0 ? (
          <div style={{ padding: "60px", textAlign: "center", color: "var(--text-muted)" }}>
            No voters found with status: {filter}
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Voter ID</th>
                <th>Wallet</th>
                <th>Name</th>
                <th>Biometric</th>
                <th>Registered</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {voters.map((voter) => (
                <tr key={voter.voterId}>
                  <td>
                    <code style={{ fontSize: "0.75rem", color: "var(--accent-cyan)" }}>
                      {voter.voterId?.slice(0, 12)}...
                    </code>
                  </td>
                  <td>
                    <code style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                      {voter.walletAddress?.slice(0, 8)}...{voter.walletAddress?.slice(-4)}
                    </code>
                  </td>
                  <td>{voter.fullName || <span style={{ color: "var(--text-muted)" }}>—</span>}</td>
                  <td>
                    <span className="badge" style={{ background: "var(--bg-secondary)", color: "var(--text-secondary)", border: "1px solid var(--border)" }}>
                      {voter.biometricType || "fingerprint"}
                    </span>
                  </td>
                  <td style={{ color: "var(--text-secondary)", fontSize: "0.8125rem" }}>
                    {new Date(voter.createdAt).toLocaleDateString()}
                  </td>
                  <td>
                    <span className={`badge badge-${voter.status}`}>{voter.status}</span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "6px" }}>
                      {voter.status === "pending" && (
                        <>
                          <button
                            onClick={() => handleApprove(voter.voterId)}
                            disabled={actionLoading === voter.voterId}
                            className="btn btn-success btn-sm"
                          >
                            {actionLoading === voter.voterId ? "..." : "Approve"}
                          </button>
                          <button
                            onClick={() => handleReject(voter.voterId)}
                            disabled={actionLoading === voter.voterId}
                            className="btn btn-danger btn-sm"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {voter.status === "approved" && (
                        <span style={{ fontSize: "0.8125rem", color: "var(--accent-green)" }}>
                          ✓ Leaf #{voter.merkleLeafIndex}
                        </span>
                      )}
                      {voter.status === "rejected" && (
                        <button
                          onClick={() => handleApprove(voter.voterId)}
                          disabled={actionLoading === voter.voterId}
                          className="btn btn-secondary btn-sm"
                        >
                          Re-approve
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ZKP note */}
      <div style={{ marginTop: "16px", padding: "12px 16px", background: "var(--bg-secondary)", borderRadius: "var(--radius-md)", fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", gap: "8px" }}>
        <span>🔐</span>
        <span>
          Voter biometric data is never displayed or stored in plaintext.
          Commitments are Poseidon hashes used to build the anonymous Merkle tree.
          After approving voters, update election Merkle roots to include new registrations.
        </span>
      </div>
    </div>
  );
}
