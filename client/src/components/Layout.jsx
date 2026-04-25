import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useWeb3 } from "../context/Web3Context";

const NAV_ITEMS = [
  { path: "/dashboard", label: "Dashboard", icon: "⬡" },
  { path: "/elections", label: "Elections", icon: "◈" },
];

const ADMIN_NAV_ITEMS = [
  { path: "/admin", label: "Overview", icon: "◉" },
  { path: "/admin/elections", label: "Elections", icon: "◈" },
  { path: "/admin/voters", label: "Voters", icon: "◎" },
];

export default function Layout({ children }) {
  const { voter, logout, isAdmin } = useAuth();
  const { walletAddress, isConnected, chainName } = useWeb3();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const navItems = isAdmin ? [...NAV_ITEMS, ...ADMIN_NAV_ITEMS] : NAV_ITEMS;

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      {/* ─── Sidebar ─────────────────────────────────────── */}
      <aside
        style={{
          width: sidebarOpen ? "240px" : "60px",
          background: "var(--bg-secondary)",
          borderRight: "1px solid var(--border)",
          display: "flex",
          flexDirection: "column",
          transition: "width 0.25s ease",
          flexShrink: 0,
          position: "sticky",
          top: 0,
          height: "100vh",
          overflow: "hidden",
        }}
      >
        {/* Logo */}
        <div
          style={{
            padding: "20px 16px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <span style={{ fontSize: "1.5rem", flexShrink: 0 }}>🗳</span>
          {sidebarOpen && (
            <span
              style={{
                fontFamily: "var(--font-mono)",
                fontWeight: 700,
                fontSize: "1rem",
                color: "var(--accent-cyan)",
                letterSpacing: "0.05em",
                whiteSpace: "nowrap",
              }}
            >
              ZKP<span style={{ color: "var(--text-primary)" }}>Vote</span>
            </span>
          )}
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, padding: "12px 0" }}>
          {navItems.map((item) => {
            const active = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "10px 16px",
                  color: active ? "var(--accent-cyan)" : "var(--text-secondary)",
                  background: active ? "var(--accent-cyan-dim)" : "transparent",
                  borderLeft: active
                    ? "2px solid var(--accent-cyan)"
                    : "2px solid transparent",
                  textDecoration: "none",
                  transition: "all 0.15s ease",
                  whiteSpace: "nowrap",
                  fontSize: "0.875rem",
                  fontWeight: active ? 600 : 400,
                }}
              >
                <span style={{ flexShrink: 0, fontSize: "1rem" }}>{item.icon}</span>
                {sidebarOpen && item.label}
              </Link>
            );
          })}
        </nav>

        {/* Voter info */}
        {sidebarOpen && voter && (
          <div
            style={{
              padding: "16px",
              borderTop: "1px solid var(--border)",
            }}
          >
            <div
              style={{
                fontSize: "0.6875rem",
                fontFamily: "var(--font-mono)",
                color: "var(--text-muted)",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                marginBottom: "8px",
              }}
            >
              Connected Voter
            </div>
            <div
              style={{
                fontSize: "0.75rem",
                color: "var(--text-secondary)",
                marginBottom: "4px",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {voter.walletAddress
                ? `${voter.walletAddress.slice(0, 6)}...${voter.walletAddress.slice(-4)}`
                : "Unknown"}
            </div>
            <div style={{ marginBottom: "8px" }}>
              <span
                className={`badge badge-${voter.status}`}
                style={{ fontSize: "0.625rem" }}
              >
                {voter.status}
              </span>
              {isAdmin && (
                <span
                  className="badge badge-upcoming"
                  style={{ fontSize: "0.625rem", marginLeft: "4px" }}
                >
                  admin
                </span>
              )}
            </div>
            {chainName && (
              <div style={{ fontSize: "0.6875rem", color: "var(--text-muted)", marginBottom: "8px" }}>
                ⛓ {chainName}
              </div>
            )}
            <button
              onClick={handleLogout}
              className="btn btn-danger btn-sm"
              style={{ width: "100%", fontSize: "0.6875rem" }}
            >
              Logout
            </button>
          </div>
        )}

        {/* Collapse toggle */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          style={{
            padding: "12px",
            background: "none",
            border: "none",
            borderTop: "1px solid var(--border)",
            color: "var(--text-muted)",
            cursor: "pointer",
            textAlign: "center",
            fontSize: "1rem",
          }}
          title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        >
          {sidebarOpen ? "◁" : "▷"}
        </button>
      </aside>

      {/* ─── Main content ─────────────────────────────────── */}
      <main
        style={{
          flex: 1,
          padding: "32px",
          maxWidth: "calc(100vw - 240px)",
          overflow: "auto",
        }}
      >
        {children}
      </main>
    </div>
  );
}
