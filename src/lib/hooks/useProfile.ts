import { useEffect, useState, useRef } from "react";
import { supabase } from "../supabase";
import { useAuth } from "../auth-context";
import type { Database } from "../database.types";

type DBUser = Database["public"]["Tables"]["users"]["Row"];

// Cache profiles across hook instances
const profileCache = new Map<string, DBUser>();

export function useProfile() {
  const { user } = useAuth();
  const [dbUser, setDBUser] = useState<DBUser | null>(() =>
    user ? profileCache.get(user.id) || null : null
  );
  const [loading, setLoading] = useState(!dbUser);
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    // #region agent log
    fetch("http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "useProfile.ts:20",
        message: "useProfile useEffect triggered",
        data: {
          hasUser: !!user,
          userId: user?.id || null,
          hasCached: user ? profileCache.has(user.id) : false,
          lastUserId: lastUserIdRef.current,
        },
        timestamp: Date.now(),
        sessionId: "debug-session",
        runId: "run1",
        hypothesisId: "B",
      }),
    }).catch(() => {});
    // #endregion
    if (!user) {
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "useProfile.ts:22",
            message: "No user, clearing profile",
            data: {},
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "B",
          }),
        }
      ).catch(() => {});
      // #endregion
      setDBUser(null);
      setLoading(false);
      lastUserIdRef.current = null;
      return;
    }

    // Skip if we're already fetching for this user or have cached data
    if (lastUserIdRef.current === user.id || profileCache.has(user.id)) {
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "useProfile.ts:30",
            message: "Skipping fetch - cached or already fetching",
            data: {
              userId: user.id,
              hasCached: profileCache.has(user.id),
              lastUserId: lastUserIdRef.current,
            },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "B",
          }),
        }
      ).catch(() => {});
      // #endregion
      setLoading(false);
      return;
    }

    const fetchProfile = async () => {
      setLoading(true);
      console.log("Fetching profile for user:", user.id);
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "useProfile.ts:35",
            message: "Before profile query",
            data: { userId: user.id },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "B",
          }),
        }
      ).catch(() => {});
      // #endregion
      const { data, error } = await supabase
        .from("users")
        .select("*")
        .eq("id", user.id)
        .single();

      console.log("Profile data:", data);
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "useProfile.ts:42",
            message: "After profile query",
            data: {
              hasData: !!data,
              hasError: !!error,
              errorMessage: error?.message || null,
              errorCode: error?.code || null,
              userId: data?.id || null,
              userEmail: data?.email || null,
            },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "B",
          }),
        }
      ).catch(() => {});
      // #endregion

      if (!error && data) {
        profileCache.set(user.id, data);
        // #region agent log
        fetch(
          "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "useProfile.ts:46",
              message: "Profile cached",
              data: { userId: user.id },
              timestamp: Date.now(),
              sessionId: "debug-session",
              runId: "run1",
              hypothesisId: "B",
            }),
          }
        ).catch(() => {});
        // #endregion
      }

      setDBUser(error ? null : data);
      setLoading(false);
      lastUserIdRef.current = user.id;
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "useProfile.ts:51",
            message: "Profile state updated",
            data: { hasDbUser: !!data, loading: false },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "B",
          }),
        }
      ).catch(() => {});
      // #endregion
    };

    fetchProfile();
  }, [user]);

  return { dbUser, loading };
}
