import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import api from "../../utils/api";

const COLORS = [
  "#00d4ff",
  "#00ff88",
  "#ffaa00",
  "#8855ff",
  "#ff4466",
  "#ff8800",
  "#00ffcc",
];

const CustomTooltip = ({ active, payload }) => {
  if (active && payload?.length) {
    const d = payload[0].payload;
    return (
      <div style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-md)",
        padding: "10px 14px",
        fontFamily: "var(--font-mono)",
        fontSize: "0.8125rem",
      }}>
        <div style={{ color: "var(--text-primary)", marginBottom: "4px" }}>{d.name}</div>
        <div style={{ color: "var(--accent-cyan)" }}>{d.voteCount} votes ({d.percentage}%)</div>
      </div>
    );
  }
  return null;
};

export default function ResultsPage() {
  const { id: electionId } = useParams();
  const navigate = useNavigate();
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadResults();
    // Poll every 15 seconds for live updates during active election
    const interval = setInterval(loadResults, 15000);
    return () => clearInterval(interval);
  }, [electionId]);

  const loadResults = async () => {
    try {
      const { data } = await api.get(`/results/${electionId}`);
      setResults(data);
    } catch (err) {
      setError("Failed to load results");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "60px", color: "var(--accent-cyan)", fontFamily: "var(--font-mono)" }}>
        Loading results...
      </div>
    );
  }

  if (error || !results) {
    return <div className="alert alert-error">{error}</div>;
  }

  const winner = results.results[0];
  const isFinalized = results.status === "finalized" || results.status === "ended";

  return (
    <div style={{ maxWidth: "800px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ marginBottom: "24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
          <span className={`badge badge-${results.status === "active" ? "active" : "ended"}`}>
            {results.status}
          </span>
          {results.status === "active" && (
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              Live • Updates every 15s
            </span>
          )}
        </div>
        <h2 style={{ marginBottom: "4px" }}>{results.title}</h2>
        {results.endTime && (
          <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
            {new Date(results.endTime) > new Date()
              ? `Ends ${new Date(results.endTime).toLocaleString()}`
              : `Ended ${new Date(results.endTime).toLocaleString()}`}
          </p>
        )}
      </div>

      {/* Stats row */}
      <div className="grid grid-3 gap-4" style={{ marginBottom: "24px" }}>
        {[
          { label: "Total Votes", value: results.totalVotes, color: "var(--accent-cyan)" },
          { label: "Eligible Voters", value: results.eligibleVoters, color: "var(--text-primary)" },
          { label: "Turnout", value: `${results.turnout}%`, color: "var(--accent-green)" },
        ].map((stat) => (
          <div key={stat.label} style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            padding: "20px",
            textAlign: "center",
          }}>
            <div style={{
              fontFamily: "var(--font-mono)",
              fontSize: "1.75rem",
              fontWeight: 700,
              color: stat.color,
              marginBottom: "4px",
            }}>
              {stat.value}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* Winner banner (if ended) */}
      {isFinalized && winner && (
        <div style={{
          background: "linear-gradient(135deg, rgba(0,255,136,0.05) 0%, rgba(0,212,255,0.05) 100%)",
          border: "1px solid rgba(0,255,136,0.3)",
          borderRadius: "var(--radius-xl)",
          padding: "20px 24px",
          marginBottom: "24px",
          display: "flex",
          alignItems: "center",
          gap: "16px",
        }}>
          <span style={{ fontSize: "2rem" }}>🏆</span>
          <div>
            <div style={{ fontSize: "0.75rem", color: "var(--accent-green)", fontFamily: "var(--font-mono)", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "4px" }}>
              Winner
            </div>
            <div style={{ fontSize: "1.25rem", fontWeight: 700 }}>{winner.name}</div>
            <div style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
              {winner.party} · {winner.voteCount} votes ({winner.percentage}%)
            </div>
          </div>
        </div>
      )}

      {/* Bar chart */}
      <div style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)",
        padding: "24px",
        marginBottom: "24px",
      }}>
        <h3 style={{ marginBottom: "20px" }}>Vote Distribution</h3>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={results.results} margin={{ top: 10, right: 10, left: 0, bottom: 40 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
              axisLine={{ stroke: "var(--border)" }}
              tickLine={false}
              angle={-20}
              textAnchor="end"
            />
            <YAxis
              tick={{ fill: "var(--text-muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: "var(--accent-cyan-dim)" }} />
            <Bar dataKey="voteCount" radius={[4, 4, 0, 0]}>
              {results.results.map((_, idx) => (
                <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Candidate table */}
      <div style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-xl)",
        overflow: "hidden",
        marginBottom: "24px",
      }}>
        <div style={{ padding: "20px 24px 16px", borderBottom: "1px solid var(--border)" }}>
          <h3>Detailed Results</h3>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Candidate</th>
              <th>Party</th>
              <th>Votes</th>
              <th>Share</th>
            </tr>
          </thead>
          <tbody>
            {results.results.map((c, idx) => (
              <tr key={c.id}>
                <td>
                  <span style={{
                    fontFamily: "var(--font-mono)",
                    color: idx === 0 ? "var(--accent-green)" : "var(--text-muted)",
                    fontWeight: idx === 0 ? 700 : 400,
                  }}>
                    {idx === 0 && isFinalized ? "🏆" : `#${idx + 1}`}
                  </span>
                </td>
                <td style={{ fontWeight: 500 }}>{c.name}</td>
                <td style={{ color: "var(--text-secondary)" }}>{c.party || "—"}</td>
                <td style={{ fontFamily: "var(--font-mono)", color: "var(--accent-cyan)" }}>
                  {c.voteCount}
                </td>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <div style={{
                      flex: 1,
                      height: "6px",
                      background: "var(--bg-secondary)",
                      borderRadius: "3px",
                      overflow: "hidden",
                      maxWidth: "120px",
                    }}>
                      <div style={{
                        height: "100%",
                        width: `${c.percentage}%`,
                        background: COLORS[idx % COLORS.length],
                        borderRadius: "3px",
                      }} />
                    </div>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.8125rem", color: "var(--text-secondary)", minWidth: "44px" }}>
                      {c.percentage}%
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: "flex", gap: "12px" }}>
        <button
          onClick={() => navigate(`/elections/${electionId}/vote`)}
          className="btn btn-primary"
          style={{ display: results.status === "active" ? "flex" : "none" }}
        >
          Cast Your Vote
        </button>
        <Link to="/elections" className="btn btn-secondary">
          ← All Elections
        </Link>
      </div>

      {/* ZKP verification note */}
      <div style={{
        marginTop: "16px",
        padding: "12px 16px",
        background: "var(--bg-secondary)",
        borderRadius: "var(--radius-md)",
        fontSize: "0.75rem",
        color: "var(--text-muted)",
        display: "flex",
        gap: "8px",
      }}>
        <span>🔐</span>
        <span>
          All votes were verified by on-chain zero-knowledge proofs. Each voter's
          identity is cryptographically unlinkable from their vote choice.
          Results can be independently verified on-chain.
        </span>
      </div>
    </div>
  );
}
