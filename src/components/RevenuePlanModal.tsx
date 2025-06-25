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
  const [open, setOpen] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const { showToast } = useToast();
  const { dbUser } = useProfile();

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
      <DialogContent className="sm:max-w-[600px]">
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
              <Textarea
                value={editedPlan}
                onChange={(e) => setEditedPlan(e.target.value)}
                placeholder="Enter your revenue plan..."
                className="min-h-[200px]"
                data-testid="revenue-plan-input"
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsEditing(false);
                    setEditedPlan(revenuePlan || "");
                  }}
                  data-testid="revenue-plan-cancel-button"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={isSubmitting}
                  data-testid="revenue-plan-save-button"
                >
                  {isSubmitting ? "Saving..." : "Save"}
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
