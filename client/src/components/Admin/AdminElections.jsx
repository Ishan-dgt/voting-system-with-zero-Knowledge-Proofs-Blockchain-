import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../../utils/api";

function CreateElectionModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    title: "",
    description: "",
    startTime: "",
    endTime: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post("/elections", {
        ...form,
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
      });
      onCreated(data.election);
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.7)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1000,
      padding: "16px",
    }}>
      <div style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)",
        padding: "28px",
        width: "100%",
        maxWidth: "520px",
        maxHeight: "90vh",
        overflowY: "auto",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h3>Create New Election</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "1.25rem" }}>×</button>
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: "16px" }}>{error}</div>}

        <div className="form-group">
          <label className="form-label">Election Title *</label>
          <input
            className="form-input"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. Student Council Election 2025"
          />
        </div>

        <div className="form-group">
          <label className="form-label">Description *</label>
          <textarea
            className="form-textarea"
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Brief description of this election..."
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div className="form-group">
            <label className="form-label">Start Time *</label>
            <input
              type="datetime-local"
              className="form-input"
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">End Time *</label>
            <input
              type="datetime-local"
              className="form-input"
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
            />
          </div>
        </div>

        <div className="alert alert-info" style={{ marginBottom: "20px", fontSize: "0.8125rem" }}>
          The Merkle root of all currently-approved voters will be captured automatically at creation time.
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ flex: 1 }}>
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading || !form.title || !form.description || !form.startTime || !form.endTime}
            className={`btn btn-primary ${loading ? "btn-loading" : ""}`}
            style={{ flex: 1 }}
          >
            {loading ? " Creating..." : "Create Election"}
          </button>
        </div>
      </div>
    </div>
  );
}

function AddCandidateModal({ electionId, onClose, onAdded }) {
  const [form, setForm] = useState({ name: "", party: "", description: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post(`/elections/${electionId}/candidates`, form);
      onAdded(data.candidate);
      setForm({ name: "", party: "", description: "" });
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.7)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1000,
      padding: "16px",
    }}>
      <div style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)",
        padding: "28px",
        width: "100%",
        maxWidth: "440px",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h3>Add Candidate</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "1.25rem" }}>×</button>
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: "16px" }}>{error}</div>}

        <div className="form-group">
          <label className="form-label">Name *</label>
          <input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Candidate full name" />
        </div>
        <div className="form-group">
          <label className="form-label">Party / Affiliation</label>
          <input className="form-input" value={form.party} onChange={(e) => setForm({ ...form, party: e.target.value })} placeholder="Optional" />
        </div>
        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea className="form-textarea" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Brief bio or platform summary" />
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ flex: 1 }}>Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={loading || !form.name}
            className={`btn btn-primary ${loading ? "btn-loading" : ""}`}
            style={{ flex: 1 }}
          >
            {loading ? " Adding..." : "Add Candidate"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminElections() {
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [addCandidateTo, setAddCandidateTo] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    loadElections();
  }, []);

  const loadElections = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/elections?limit=50");
      setElections(data.elections || []);
    } finally {
      setLoading(false);
    }
  };

  const showMsg = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
        <div>
          <h2 style={{ marginBottom: "4px" }}>Election Management</h2>
          <p style={{ color: "var(--text-secondary)" }}>Create elections and manage candidates.</p>
        </div>
        <button onClick={() => setShowCreateModal(true)} className="btn btn-primary">
          + Create Election
        </button>
      </div>

      {message && (
        <div className={`alert alert-${message.type}`} style={{ marginBottom: "16px" }}>
          {message.text}
        </div>
      )}

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: "120px" }} />)}
        </div>
      ) : elections.length === 0 ? (
        <div style={{
          textAlign: "center",
          padding: "60px",
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          color: "var(--text-muted)",
        }}>
          <div style={{ fontSize: "2.5rem", marginBottom: "12px" }}>🗳</div>
          <p>No elections created yet.</p>
          <button onClick={() => setShowCreateModal(true)} className="btn btn-primary" style={{ marginTop: "16px" }}>
            Create First Election
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {elections.map((election) => (
            <div key={election._id} style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-xl)",
              padding: "20px 24px",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
                <div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "6px" }}>
                    <span className={`badge badge-${election.status}`}>{election.status}</span>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                      ID #{election.chainElectionId}
                    </span>
                  </div>
                  <h3 style={{ fontSize: "1rem", marginBottom: "4px" }}>{election.title}</h3>
                  <p style={{ fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
                    {new Date(election.startTime).toLocaleString()} → {new Date(election.endTime).toLocaleString()}
                  </p>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    onClick={() => setAddCandidateTo(election.chainElectionId)}
                    className="btn btn-secondary btn-sm"
                    disabled={new Date() >= new Date(election.startTime)}
                  >
                    + Candidate
                  </button>
                  <Link
                    to={`/elections/${election.chainElectionId}/results`}
                    className="btn btn-secondary btn-sm"
                  >
                    Results
                  </Link>
                </div>
              </div>

              {/* Candidates list */}
              {election.candidates?.length > 0 && (
                <div style={{
                  borderTop: "1px solid var(--border)",
                  paddingTop: "12px",
                  marginTop: "4px",
                }}>
                  <div style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "8px" }}>
                    Candidates ({election.candidates.length})
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {election.candidates.map((c) => (
                      <div key={c.chainId} style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "4px 10px",
                        background: "var(--bg-secondary)",
                        border: "1px solid var(--border)",
                        borderRadius: "20px",
                        fontSize: "0.8125rem",
                      }}>
                        <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.6875rem", color: "var(--text-muted)" }}>
                          #{c.chainId}
                        </span>
                        <span>{c.name}</span>
                        {c.party && <span style={{ color: "var(--text-muted)" }}>· {c.party}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Merkle root */}
              <div style={{ marginTop: "12px", borderTop: "1px solid var(--border)", paddingTop: "10px" }}>
                <div style={{ fontSize: "0.6875rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>
                  Merkle Root: <span style={{ color: "var(--accent-cyan)" }}>
                    {election.voterMerkleRoot?.slice(0, 18)}...{election.voterMerkleRoot?.slice(-8)}
                  </span>
                  <span style={{ marginLeft: "8px" }}>· {election.eligibleVoterCount} eligible voters</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreateModal && (
        <CreateElectionModal
          onClose={() => setShowCreateModal(false)}
          onCreated={(election) => {
            showMsg("success", `Election "${election.title}" created on-chain`);
            loadElections();
          }}
        />
      )}

      {addCandidateTo !== null && (
        <AddCandidateModal
          electionId={addCandidateTo}
          onClose={() => setAddCandidateTo(null)}
          onAdded={(candidate) => {
            showMsg("success", `Candidate "${candidate.name}" added`);
            loadElections();
          }}
        />
      )}
    </div>
  );
}
