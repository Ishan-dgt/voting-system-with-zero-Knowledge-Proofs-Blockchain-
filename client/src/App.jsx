import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Web3Provider } from "./context/Web3Context";

import Layout from "./components/Layout";
import LandingPage from "./components/LandingPage";
import RegisterPage from "./components/Auth/RegisterPage";
import LoginPage from "./components/Auth/LoginPage";
import DashboardPage from "./components/Dashboard/DashboardPage";
import ElectionsPage from "./components/Voting/ElectionsPage";
import VotingBoothPage from "./components/Voting/VotingBoothPage";
import ResultsPage from "./components/Dashboard/ResultsPage";
import AdminPanel from "./components/Admin/AdminPanel";
import AdminElections from "./components/Admin/AdminElections";
import AdminVoters from "./components/Admin/AdminVoters";

// ─── Protected Route ──────────────────────────────────────────

function ProtectedRoute({ children, adminOnly = false }) {
  const { voter, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          fontFamily: "var(--font-mono)",
          color: "var(--accent-cyan)",
        }}
      >
        <div>
          <div style={{ fontSize: "0.75rem", letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: "8px" }}>
            Authenticating
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: "var(--accent-cyan)",
                  animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!voter) {
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && voter.role !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

// ─── App ──────────────────────────────────────────────────────

export default function App() {
  return (
    <Web3Provider>
      <AuthProvider>
        <Routes>
          {/* Public */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Protected — voter */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Layout>
                  <DashboardPage />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/elections"
            element={
              <ProtectedRoute>
                <Layout>
                  <ElectionsPage />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/elections/:id/vote"
            element={
              <ProtectedRoute>
                <Layout>
                  <VotingBoothPage />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/elections/:id/results"
            element={
              <ProtectedRoute>
                <Layout>
                  <ResultsPage />
                </Layout>
              </ProtectedRoute>
            }
          />

          {/* Protected — admin */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <Layout>
                  <AdminPanel />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/elections"
            element={
              <ProtectedRoute adminOnly>
                <Layout>
                  <AdminElections />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/voters"
            element={
              <ProtectedRoute adminOnly>
                <Layout>
                  <AdminVoters />
                </Layout>
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </Web3Provider>
  );
}
