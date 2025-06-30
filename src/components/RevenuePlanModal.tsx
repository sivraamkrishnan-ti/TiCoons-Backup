"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";
import type { Database } from "@/lib/database.types";
import { Lock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/lib/hooks/useProfile";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Textarea } from "@/components/ui/textarea";
import { fetchTicoonTrilovation } from "@/lib/supabase-helpers";
import ReactMarkdown from "react-markdown";

interface RevenuePlanModalProps {
  trilovationId: string;
  trigger: React.ReactNode;
  onSuccess?: () => void;
}

export function RevenuePlanModal({
  trilovationId,
  trigger,
  onSuccess,
}: RevenuePlanModalProps) {
  const [revenuePlan, setRevenuePlan] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editedPlan, setEditedPlan] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewResult, setReviewResult] = useState<{
    hasIssues: boolean;
    review: string;
  } | null>(null);
  const [open, setOpen] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const { showToast } = useToast();
  const { dbUser } = useProfile();

  // Check if the content is sufficient for review (minimum 20 characters)
  const isContentSufficient = editedPlan.trim().length >= 20;

  // Clear review when content changes
  useEffect(() => {
    if (reviewResult) {
      setReviewResult(null);
    }
    // Note: reviewResult is intentionally excluded from deps to prevent infinite loop
    // We want to clear review when content changes, not when reviewResult changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editedPlan]);

  useEffect(() => {
    const initializeAuth = async () => {
      if (!dbUser) {
        setIsAuthorized(false);
        return;
      }

      // Check if user is admin
      if (dbUser.role === "admin") {
        setIsAuthorized(true);
        return;
      }

      // Check if user is a TiCoon for this trilovation using helper
      const { data: connection } = await fetchTicoonTrilovation(
        trilovationId,
        dbUser.id
      );
      setIsAuthorized(Boolean(connection));
    };
    initializeAuth();
  }, [trilovationId, dbUser]);

  const fetchRevenuePlan = async () => {
    try {
      const { data, error } = await supabase
        .from("trilovations")
        .select<
          string,
          Database["public"]["Tables"]["trilovations"]["Row"]
        >("revenue_plan")
        .eq("id", trilovationId)
        .maybeSingle();

      if (error) throw error;
      setRevenuePlan(data?.revenue_plan ?? null);
      setEditedPlan(data?.revenue_plan ?? "");
    } catch (error) {
      console.error("Error fetching revenue plan:", error);
      showToast(handleError(error));
    } finally {
      setLoading(false);
    }
  };

  const handleReview = async () => {
    if (!isContentSufficient) return;

    try {
      setIsReviewing(true);

      // Get the current session token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("No authentication token available");
      }

      // Call the review API
      const response = await fetch("/api/review-revenue-plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          revenuePlan: editedPlan,
          trilovationId: trilovationId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to review revenue plan");
      }

      if (result.success) {
        setReviewResult({
          hasIssues: result.hasIssues,
          review: result.review,
        });

        showToast({
          title: "Review Complete",
          description: result.hasIssues
            ? "Issues found - please review"
            : "Revenue plan looks good!",
          variant: result.hasIssues ? "destructive" : "default",
        });
      } else {
        throw new Error("No review content received");
      }
    } catch (error) {
      console.error("Error getting AI review:", error);
      showToast(handleError(error));
    } finally {
      setIsReviewing(false);
    }
  };

  const handleSave = async () => {
    try {
      setIsSubmitting(true);
      const { error } = await supabase
        .from("trilovations")
        .update({ revenue_plan: editedPlan } satisfies Partial<
          Database["public"]["Tables"]["trilovations"]["Update"]
        >)
        .eq("id", trilovationId);

      if (error) throw error;

      setRevenuePlan(editedPlan);
      setIsEditing(false);
      setReviewResult(null);
      showToast({
        title: "Success",
        description: "Revenue plan updated successfully",
        variant: "default",
      });
      onSuccess?.();
    } catch (error) {
      console.error("Error updating revenue plan:", error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(newOpen) => {
        setOpen(newOpen);
        if (newOpen) {
          setLoading(true);
          fetchRevenuePlan();
        } else {
          setIsEditing(false);
          setReviewResult(null);
        }
      }}
    >
      <DialogTrigger
        asChild
        onClick={() => {
          setOpen(true);
          setLoading(true);
          fetchRevenuePlan();
        }}
      >
        {trigger}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[700px]">
        <DialogHeader>
          <DialogTitle>Revenue Plan</DialogTitle>
        </DialogHeader>

        <div className="min-h-[300px] max-h-[600px] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" />
            </div>
          ) : isEditing ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Textarea
                  value={editedPlan}
                  onChange={(e) => setEditedPlan(e.target.value)}
                  placeholder="Enter your revenue plan..."
                  className="min-h-[200px]"
                  data-testid="revenue-plan-input"
                />
                <div className="text-xs text-gray-500">
                  {editedPlan.trim().length} characters (minimum 20 required for
                  review)
                </div>
              </div>

              {/* Review Result */}
              {reviewResult && (
                <div
                  className={`p-4 rounded-lg border ${
                    reviewResult.hasIssues
                      ? "bg-yellow-50 border-yellow-200"
                      : "bg-green-50 border-green-200"
                  }`}
                >
                  <div className="flex justify-between items-start mb-2">
                    {!reviewResult.hasIssues && (
                      <h4 className={`text-sm font-semibold text-green-800`}>
                        ✅ Looks Good!"
                      </h4>
                    )}
                  </div>
                  <div
                    className={`text-sm max-h-[100px] overflow-y-auto prose prose-sm ${
                      reviewResult.hasIssues
                        ? "text-yellow-700"
                        : "text-green-700"
                    }`}
                  >
                    <ReactMarkdown>{reviewResult.review}</ReactMarkdown>
                  </div>
                </div>
              )}

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsEditing(false);
                    setEditedPlan(revenuePlan || "");
                    setReviewResult(null);
                  }}
                  data-testid="revenue-plan-cancel-button"
                >
                  Cancel
                </Button>

                <Button
                  type="button"
                  variant={reviewResult ? "outline" : "default"}
                  onClick={handleReview}
                  disabled={!isContentSufficient || isReviewing}
                  data-testid="revenue-plan-review-button"
                  className={
                    !isContentSufficient || isReviewing
                      ? "opacity-50 cursor-not-allowed"
                      : reviewResult
                        ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 hover:text-amber-800"
                        : "bg-blue-600 hover:bg-blue-700 text-white"
                  }
                >
                  {isReviewing
                    ? "Reviewing..."
                    : reviewResult
                      ? "Review Again"
                      : "Review"}
                </Button>

                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={isSubmitting || !reviewResult}
                  data-testid="revenue-plan-save-button"
                  variant={reviewResult?.hasIssues ? "destructive" : "default"}
                  className={
                    !reviewResult ? "opacity-50 cursor-not-allowed" : ""
                  }
                >
                  {isSubmitting
                    ? "Saving..."
                    : !reviewResult
                      ? "Review Required First"
                      : reviewResult?.hasIssues
                        ? "Override Review & Save"
                        : "Save Plan"}
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="min-h-[200px] p-4 bg-gray-50 rounded-lg whitespace-pre-wrap">
                {revenuePlan || "No revenue plan defined yet."}
              </div>
              <div className="flex justify-end">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>
                        <Button
                          variant="outline"
                          onClick={() => setIsEditing(true)}
                          disabled={!isAuthorized}
                          className={!isAuthorized ? "cursor-not-allowed" : ""}
                          data-testid="revenue-plan-edit-button"
                        >
                          {isAuthorized ? (
                            "Edit Plan"
                          ) : (
                            <Lock className="h-4 w-4" />
                          )}
                        </Button>
                      </span>
                    </TooltipTrigger>
                    {!isAuthorized && (
                      <TooltipContent>
                        <p>Only TiCoons and Admins can edit the revenue plan</p>
                      </TooltipContent>
                    )}
                  </Tooltip>
                </TooltipProvider>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
