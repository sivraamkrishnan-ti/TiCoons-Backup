"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type AuthContextType = {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    console.log("AuthProvider: Starting initialization");
    // #region agent log
    fetch("http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "auth-context.tsx:20",
        message: "AuthProvider useEffect started",
        data: { mounted },
        timestamp: Date.now(),
        sessionId: "debug-session",
        runId: "run1",
        hypothesisId: "A",
      }),
    }).catch(() => {});
    // #endregion

    const initializeAuth = async () => {
      try {
        // #region agent log
        fetch(
          "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "auth-context.tsx:25",
              message: "Before getSession call",
              data: {},
              timestamp: Date.now(),
              sessionId: "debug-session",
              runId: "run1",
              hypothesisId: "A",
            }),
          }
        ).catch(() => {});
        // #endregion
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        console.log("AuthProvider: Got session:", session, "Error:", error);
        // #region agent log
        fetch(
          "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "auth-context.tsx:30",
              message: "After getSession call",
              data: {
                hasSession: !!session,
                hasUser: !!session?.user,
                userId: session?.user?.id || null,
                hasError: !!error,
                errorMessage: error?.message || null,
                errorCode: error?.code || null,
              },
              timestamp: Date.now(),
              sessionId: "debug-session",
              runId: "run1",
              hypothesisId: "A",
            }),
          }
        ).catch(() => {});
        // #endregion

        if (!mounted) return;

        if (error) {
          console.error("AuthProvider: Error getting session:", error);
          // #region agent log
          fetch(
            "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                location: "auth-context.tsx:35",
                message: "Session error detected",
                data: { error: error.message, code: error.code },
                timestamp: Date.now(),
                sessionId: "debug-session",
                runId: "run1",
                hypothesisId: "A",
              }),
            }
          ).catch(() => {});
          // #endregion
          setUser(null);
          setLoading(false);
          return;
        }

        if (session?.user) {
          // #region agent log
          fetch(
            "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                location: "auth-context.tsx:42",
                message: "Setting user from session",
                data: { userId: session.user.id, email: session.user.email },
                timestamp: Date.now(),
                sessionId: "debug-session",
                runId: "run1",
                hypothesisId: "A",
              }),
            }
          ).catch(() => {});
          // #endregion
          setUser(session.user);
        } else {
          // #region agent log
          fetch(
            "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                location: "auth-context.tsx:45",
                message: "No session user, setting null",
                data: {},
                timestamp: Date.now(),
                sessionId: "debug-session",
                runId: "run1",
                hypothesisId: "A",
              }),
            }
          ).catch(() => {});
          // #endregion
          setUser(null);
        }
        setLoading(false);
        // #region agent log
        fetch(
          "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "auth-context.tsx:47",
              message: "Loading set to false",
              data: {},
              timestamp: Date.now(),
              sessionId: "debug-session",
              runId: "run1",
              hypothesisId: "A",
            }),
          }
        ).catch(() => {});
        // #endregion
      } catch (error) {
        console.error(
          "AuthProvider: Unexpected error during initialization:",
          error
        );
        // #region agent log
        fetch(
          "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "auth-context.tsx:50",
              message: "Unexpected error in initializeAuth",
              data: {
                error: error instanceof Error ? error.message : String(error),
              },
              timestamp: Date.now(),
              sessionId: "debug-session",
              runId: "run1",
              hypothesisId: "A",
            }),
          }
        ).catch(() => {});
        // #endregion
        if (mounted) {
          setUser(null);
          setLoading(false);
        }
      }
    };

    initializeAuth();

    // Subscribe to auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "auth-context.tsx:65",
            message: "Auth state change event",
            data: {
              event: _event,
              hasSession: !!session,
              hasUser: !!session?.user,
              userId: session?.user?.id || null,
            },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "D",
          }),
        }
      ).catch(() => {});
      // #endregion
      if (!mounted) return;
      setUser(session?.user || null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  console.log("AuthProvider: Rendering with state:", { user, loading });
  // #region agent log
  fetch("http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      location: "auth-context.tsx:82",
      message: "AuthProvider render",
      data: { hasUser: !!user, userId: user?.id || null, loading },
      timestamp: Date.now(),
      sessionId: "debug-session",
      runId: "run1",
      hypothesisId: "A",
    }),
  }).catch(() => {});
  // #endregion

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
