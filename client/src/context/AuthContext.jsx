/**
 * client/src/context/AuthContext.jsx
 * ────────────────────────────────────
 * Global authentication state provider.
 * Manages voter session, JWT tokens, and biometric state.
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import api from "../utils/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [voter, setVoter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accessToken, setAccessToken] = useState(
    () => localStorage.getItem("zkpvote_token") || null
  );

  // ─── Load profile on mount ──────────────────────────────

  useEffect(() => {
    if (accessToken) {
      loadProfile();
    } else {
      setLoading(false);
    }
  }, []);

  const loadProfile = async () => {
    try {
      const { data } = await api.get("/auth/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      setVoter(data.voter);
    } catch {
      // Token invalid/expired
      logout();
    } finally {
      setLoading(false);
    }
  };

  // ─── Login ──────────────────────────────────────────────

  const login = useCallback((token, voterData) => {
    localStorage.setItem("zkpvote_token", token);
    setAccessToken(token);
    setVoter(voterData);
  }, []);

  // ─── Logout ─────────────────────────────────────────────

  const logout = useCallback(async () => {
    try {
      await api.post(
        "/auth/logout",
        {},
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
    } catch {
      // Ignore errors on logout
    } finally {
      localStorage.removeItem("zkpvote_token");
      setAccessToken(null);
      setVoter(null);
    }
  }, [accessToken]);

  // ─── Token refresh ──────────────────────────────────────

  const refreshToken = useCallback(async () => {
    try {
      const { data } = await api.post("/auth/refresh");
      localStorage.setItem("zkpvote_token", data.accessToken);
      setAccessToken(data.accessToken);
      return data.accessToken;
    } catch {
      logout();
      return null;
    }
  }, []);

  const value = {
    voter,
    loading,
    accessToken,
    login,
    logout,
    refreshToken,
    isAdmin: voter?.role === "admin",
    isApproved: voter?.status === "approved",
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
