"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";
import type { Database } from "@/lib/database.types";
import { format } from "date-fns";
import { Check, Clock, Plus, Lock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTrigger,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useProfile } from "@/lib/hooks/useProfile";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { DialogFooter } from "@/components/ui/dialog";
import { fetchTicoonTrilovation } from "@/lib/supabase-helpers";
import ReactMarkdown from "react-markdown";

type Milestone = Database["public"]["Tables"]["milestones"]["Row"];

interface MilestoneModalProps {
  trilovationId: string;
  trigger: React.ReactNode;
  onSuccess?: () => void;
}

interface AddMilestoneFormProps {
  trilovationId: string;
  onSuccess?: () => void;
  onCancel: () => void;
}

interface EditMilestoneFormProps {
  milestone: Milestone;
  onSuccess?: () => void;
  onCancel: () => void;
}

interface MilestoneRowProps {
  milestone: Milestone;
  isAuthorized: boolean;
  updatingId: string | null;
  onComplete: (id: string) => Promise<void>;
  onReopen: (id: string) => Promise<void>;
  onEdit: (milestone: Milestone) => void;
}

function MilestoneRow({
  milestone,
  isAuthorized,
  updatingId,
  onComplete,
  onReopen,
  onEdit,
}: MilestoneRowProps) {
  const [expanded, setExpanded] = useState(false);

  const handleRowClick = (e: React.MouseEvent) => {
    // Only toggle expansion if clicking directly on the row or cell, not on buttons
    if (
      e.target instanceof HTMLTableRowElement ||
      e.target instanceof HTMLTableCellElement ||
      (e.target instanceof HTMLElement &&
        (e.target.parentElement instanceof HTMLTableCellElement ||
          e.target.parentElement instanceof HTMLTableRowElement))
    ) {
      setExpanded(!expanded);
      // Don't stop propagation here to allow DialogContent to handle double-clicks
    }
  };

  return (
    <TableRow
      key={milestone.id}
      onClick={handleRowClick}
      onDoubleClick={(e) => {
        e.stopPropagation();
      }}
      className="cursor-pointer hover:bg-gray-50"
      data-testid="milestone-row"
    >
      <TableCell className="font-medium">{milestone.title}</TableCell>
      <TableCell>{milestone.beneficiary}</TableCell>
      <TableCell
        className={expanded ? "max-w-md" : "max-w-md truncate"}
        title={milestone.benefit}
        data-testid="milestone-benefit-cell"
      >
        {milestone.benefit}
      </TableCell>
      <TableCell>
        {format(new Date(milestone.due_date), "MMM d, yyyy")}
      </TableCell>
      <TableCell>
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
            milestone.completed
              ? "bg-green-100 text-green-800"
              : "bg-yellow-100 text-yellow-800"
          }`}
        >
          {milestone.completed ? (
            <>
              <Check className="h-3 w-3 mr-1" />
              Completed
            </>
          ) : (
            <>
              <Clock className="h-3 w-3 mr-1" />
              Pending
            </>
          )}
        </span>
      </TableCell>
      <TableCell className="text-right">
        {updatingId === milestone.id ? (
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-900 mx-auto" />
        ) : (
          <div className="flex items-center justify-end gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isAuthorized) return;
                        onEdit(milestone);
                      }}
                      data-testid="milestone-edit-button"
                      disabled={!isAuthorized}
                      className={`bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:text-blue-800 ${
                        !isAuthorized ? "cursor-not-allowed opacity-50" : ""
                      }`}
                    >
                      {isAuthorized ? "Edit" : <Lock className="h-4 w-4" />}
                    </Button>
                  </span>
                </TooltipTrigger>
                {!isAuthorized && (
                  <TooltipContent>
                    <p>
                      You are not authorized to edit milestones for this
                      trilovation
                    </p>
                  </TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    {!milestone.completed ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!isAuthorized) return;
                          onComplete(milestone.id);
                        }}
                        data-testid="milestone-complete-button"
                        disabled={!isAuthorized}
                        className={`bg-green-50 text-green-700 border-green-200 hover:bg-green-100 hover:text-green-800 ${
                          !isAuthorized ? "cursor-not-allowed opacity-50" : ""
                        }`}
                      >
                        {isAuthorized ? (
                          "Complete"
                        ) : (
                          <Lock className="h-4 w-4" />
                        )}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!isAuthorized) return;
                          onReopen(milestone.id);
                        }}
                        data-testid="milestone-reopen-button"
                        disabled={!isAuthorized}
                        className={`bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 hover:text-amber-800 ${
                          !isAuthorized ? "cursor-not-allowed opacity-50" : ""
                        }`}
                      >
                        {isAuthorized ? "Reopen" : <Lock className="h-4 w-4" />}
                      </Button>
                    )}
                  </span>
                </TooltipTrigger>
                {!isAuthorized && (
                  <TooltipContent>
                    <p>
                      You are not authorized to manage milestones for this
                      trilovation
                    </p>
                  </TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}

function AddMilestoneForm({
  trilovationId,
  onSuccess,
  onCancel,
}: AddMilestoneFormProps) {
  const [title, setTitle] = useState("");
  const [beneficiary, setBeneficiary] = useState("");
  const [benefit, setBenefit] = useState("");
  const [dueDate, setDueDate] = useState<Date | undefined>(new Date());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewResult, setReviewResult] = useState<{
    hasIssues: boolean;
    review: string;
  } | null>(null);
  const { showToast } = useToast();

  // Check if all required fields are filled
  const isFormComplete =
    title.trim() && beneficiary.trim() && benefit.trim() && dueDate;

  // Clear review when form fields change
  useEffect(() => {
    if (reviewResult) {
      setReviewResult(null);
    }
    // Note: reviewResult is intentionally excluded from deps to prevent infinite loop
    // We want to clear review when form fields change, not when reviewResult changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, beneficiary, benefit, dueDate]);

  const handleReview = async () => {
    if (!isFormComplete || !dueDate) return;

    try {
      setIsReviewing(true);

      // Get the current session token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("No authentication token available");
      }

      // Create a temporary milestone object for review
      const tempMilestone = {
        id: "temp",
        trilovation_id: trilovationId,
        title,
        beneficiary,
        benefit,
        due_date: dueDate.toISOString(),
        completed: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Call the review API
      const response = await fetch("/api/review-milestone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ milestone: tempMilestone }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to review milestone");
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
            : "Milestone looks good!",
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // No need for stopPropagation since we've disabled all automatic closing

    if (!dueDate) {
      showToast({
        title: "Error",
        description: "Please select a due date",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const { error } = await supabase.from("milestones").insert({
        trilovation_id: trilovationId,
        title,
        beneficiary,
        benefit,
        due_date: dueDate.toISOString(),
        completed: false,
      } satisfies Database["public"]["Tables"]["milestones"]["Insert"]);

      if (error) throw error;

      showToast({
        title: "Success",
        description: "Milestone created successfully",
        variant: "default",
      });

      // Reset form
      setTitle("");
      setBeneficiary("");
      setBenefit("");
      setDueDate(new Date());
      setReviewResult(null);

      // Call onSuccess to update the list
      onSuccess?.();
    } catch (error) {
      console.error("Error creating milestone:", error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Enter milestone title"
          required
          data-testid="milestone-title-input"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="beneficiary">Who benefits? (Name/Role)</Label>
        <Input
          id="beneficiary"
          value={beneficiary}
          onChange={(e) => setBeneficiary(e.target.value)}
          placeholder="Who benefits from this milestone?"
          required
          data-testid="milestone-beneficiary-input"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="benefit">Benefit</Label>
        <Textarea
          id="benefit"
          value={benefit}
          onChange={(e) => setBenefit(e.target.value)}
          placeholder="Describe the benefit of this milestone"
          required
          className="min-h-[100px]"
          data-testid="milestone-benefit-input"
        />
      </div>

      <div className="space-y-2">
        <Label>Due Date</Label>
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                "w-full justify-start text-left font-normal",
                !dueDate && "text-muted-foreground"
              )}
              data-testid="milestone-date-trigger"
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {dueDate ? format(dueDate, "PPP") : "Pick a date"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={dueDate}
              onSelect={(date) => {
                setDueDate(date);
                setCalendarOpen(false);
              }}
              initialFocus
              data-testid="milestone-date-calendar"
            />
          </PopoverContent>
        </Popover>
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
            <h4
              className={`text-sm font-semibold ${
                reviewResult.hasIssues ? "text-yellow-800" : "text-green-800"
              }`}
            >
              {reviewResult.hasIssues ? "⚠️ Issues Found" : "✅ Looks Good!"}
            </h4>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setReviewResult(null)}
              className={`p-1 h-auto ${
                reviewResult.hasIssues
                  ? "text-yellow-600 hover:text-yellow-800"
                  : "text-green-600 hover:text-green-800"
              }`}
            >
              ×
            </Button>
          </div>
          <div
            className={`text-sm max-h-[100px] overflow-y-auto prose prose-sm ${
              reviewResult.hasIssues ? "text-yellow-700" : "text-green-700"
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
          onClick={onCancel}
          data-testid="milestone-cancel-button"
        >
          Cancel
        </Button>

        <Button
          type="button"
          variant={reviewResult ? "outline" : "default"}
          onClick={handleReview}
          disabled={!isFormComplete || isReviewing}
          data-testid="milestone-review-button"
          className={`${
            reviewResult
              ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 hover:text-amber-800"
              : "bg-blue-600 hover:bg-blue-700 text-white"
          } disabled:opacity-50`}
        >
          {isReviewing
            ? "Reviewing..."
            : reviewResult
              ? "Review Again"
              : "Review"}
        </Button>

        <Button
          type="submit"
          disabled={isSubmitting || !reviewResult}
          data-testid="milestone-submit-button"
          variant={reviewResult?.hasIssues ? "destructive" : "default"}
          className={!reviewResult ? "opacity-50 cursor-not-allowed" : ""}
        >
          {isSubmitting
            ? "Creating..."
            : !reviewResult
              ? "Review Required First"
              : reviewResult?.hasIssues
                ? "Override Review & Create"
                : "Create Milestone"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function EditMilestoneForm({
  milestone,
  onSuccess,
  onCancel,
}: EditMilestoneFormProps) {
  const [title, setTitle] = useState(milestone.title);
  const [beneficiary, setBeneficiary] = useState(milestone.beneficiary);
  const [benefit, setBenefit] = useState(milestone.benefit);
  const [dueDate, setDueDate] = useState<Date>(new Date(milestone.due_date));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewResult, setReviewResult] = useState<{
    hasIssues: boolean;
    review: string;
  } | null>(null);
  const { showToast } = useToast();

  // Check if all required fields are filled
  const isFormComplete =
    title.trim() && beneficiary.trim() && benefit.trim() && dueDate;

  // Clear review when form fields change
  useEffect(() => {
    if (reviewResult) {
      setReviewResult(null);
    }
    // Note: reviewResult is intentionally excluded from deps to prevent infinite loop
    // We want to clear review when form fields change, not when reviewResult changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, beneficiary, benefit, dueDate]);

  const handleReview = async () => {
    if (!isFormComplete || !dueDate) return;

    try {
      setIsReviewing(true);

      // Get the current session token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("No authentication token available");
      }

      // Create an updated milestone object for review
      const updatedMilestone = {
        ...milestone,
        title,
        beneficiary,
        benefit,
        due_date: dueDate.toISOString(),
      };

      // Call the review API
      const response = await fetch("/api/review-milestone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ milestone: updatedMilestone }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to review milestone");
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
            : "Milestone looks good!",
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!dueDate) {
      showToast({
        title: "Error",
        description: "Please select a due date",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const { error } = await supabase
        .from("milestones")
        .update({
          title,
          beneficiary,
          benefit,
          due_date: dueDate.toISOString(),
          updated_at: new Date().toISOString(),
        } satisfies Partial<
          Database["public"]["Tables"]["milestones"]["Update"]
        >)
        .eq("id", milestone.id);

      if (error) throw error;

      showToast({
        title: "Success",
        description: "Milestone updated successfully",
        variant: "default",
      });

      setReviewResult(null);
      onSuccess?.();
    } catch (error) {
      console.error("Error updating milestone:", error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Enter milestone title"
          required
          data-testid="milestone-title-input"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="beneficiary">Who benefits? (Name/Role)</Label>
        <Input
          id="beneficiary"
          value={beneficiary}
          onChange={(e) => setBeneficiary(e.target.value)}
          placeholder="Who benefits from this milestone?"
          required
          data-testid="milestone-beneficiary-input"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="benefit">Benefit</Label>
        <Textarea
          id="benefit"
          value={benefit}
          onChange={(e) => setBenefit(e.target.value)}
          placeholder="Describe the benefit of this milestone"
          required
          className="min-h-[100px]"
          data-testid="milestone-benefit-input"
        />
      </div>

      <div className="space-y-2">
        <Label>Due Date</Label>
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                "w-full justify-start text-left font-normal",
                !dueDate && "text-muted-foreground"
              )}
              data-testid="milestone-date-trigger"
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {dueDate ? format(dueDate, "PPP") : "Pick a date"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={dueDate}
              onSelect={(date) => {
                if (date) setDueDate(date);
                setCalendarOpen(false);
              }}
              initialFocus
              data-testid="milestone-date-calendar"
            />
          </PopoverContent>
        </Popover>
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
                ✅ Looks Good!
              </h4>
            )}
          </div>
          <div
            className={`text-sm max-h-[100px] overflow-y-auto prose prose-sm ${
              reviewResult.hasIssues ? "text-yellow-700" : "text-green-700"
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
          onClick={onCancel}
          data-testid="milestone-cancel-edit-button"
        >
          Cancel
        </Button>

        <Button
          type="button"
          variant={reviewResult ? "outline" : "default"}
          onClick={handleReview}
          disabled={!isFormComplete || isReviewing}
          data-testid="milestone-review-edit-button"
          className={`${
            reviewResult
              ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 hover:text-amber-800"
              : "bg-blue-600 hover:bg-blue-700 text-white"
          } disabled:opacity-50`}
        >
          {isReviewing
            ? "Reviewing..."
            : reviewResult
              ? "Review Again"
              : "Review"}
        </Button>

        <Button
          type="submit"
          disabled={isSubmitting || !reviewResult}
          data-testid="milestone-submit-edit-button"
          variant={reviewResult?.hasIssues ? "destructive" : "default"}
          className={!reviewResult ? "opacity-50 cursor-not-allowed" : ""}
        >
          {isSubmitting
            ? "Updating..."
            : !reviewResult
              ? "Review Required First"
              : reviewResult?.hasIssues
                ? "Override Review & Update"
                : "Update Milestone"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function MilestoneModal({
  trilovationId,
  trigger,
  onSuccess,
}: MilestoneModalProps) {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showAddNew, setShowAddNew] = useState(false);
  const [open, setOpen] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [canCreate, setCanCreate] = useState(false);
  const { showToast } = useToast();
  const { dbUser } = useProfile();
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(
    null
  );

  useEffect(() => {
    const initializeAuth = async () => {
      const checkAuthorization = async () => {
        if (!dbUser) return { isAuthorized: false, canCreate: false };

        // Check if user is admin - admins have full access
        if (dbUser.role === "admin") {
          return { isAuthorized: true, canCreate: true };
        }

        // Check if user is a TiCoon for this trilovation
        const { data: ticoonTrilovation } = await fetchTicoonTrilovation(
          trilovationId,
          dbUser.id
        );

        // Check if user is an investor for this trilovation
        const { data: investments } = await supabase
          .from("investments")
          .select("*")
          .eq("trilovation_id", trilovationId)
          .eq("investor_id", dbUser.id);

        // User is authorized if they are either a TiCoon or an investor
        const isAuthorized = Boolean(
          ticoonTrilovation || (investments && investments.length > 0)
        );

        // User can create only if they are a TiCoon
        const canCreate = Boolean(ticoonTrilovation);

        return { isAuthorized, canCreate };
      };

      const { isAuthorized, canCreate } = await checkAuthorization();
      setIsAuthorized(isAuthorized);
      setCanCreate(canCreate);
    };
    initializeAuth();
  }, [trilovationId, dbUser]);

  const fetchMilestones = async () => {
    try {
      const { data, error } = await supabase
        .from("milestones")
        .select("*")
        .eq("trilovation_id", trilovationId)
        .order("due_date", { ascending: false })
        .returns<Database["public"]["Tables"]["milestones"]["Row"][]>();

      if (error) throw error;
      setMilestones(data || []);
    } catch (error) {
      console.error("Error fetching milestones:", error);
      showToast(handleError(error));
    } finally {
      setLoading(false);
    }
  };

  const handleMarkComplete = async (milestoneId: string) => {
    try {
      setUpdatingId(milestoneId);
      const { error } = await supabase
        .from("milestones")
        .update({ completed: true } satisfies Partial<
          Database["public"]["Tables"]["milestones"]["Update"]
        >)
        .eq("id", milestoneId);

      if (error) throw error;

      // Update local state directly since we know the change
      setMilestones((prev) =>
        prev.map((m) => (m.id === milestoneId ? { ...m, completed: true } : m))
      );

      showToast({
        title: "Success",
        description: "Milestone marked as complete",
        variant: "default",
      });

      onSuccess?.();
    } catch (error) {
      console.error("Error marking milestone complete:", error);
      showToast(handleError(error));
      // Refresh milestones to ensure we're in sync
      fetchMilestones();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleReopen = async (milestoneId: string) => {
    try {
      setUpdatingId(milestoneId);
      const { error } = await supabase
        .from("milestones")
        .update({ completed: false } satisfies Partial<
          Database["public"]["Tables"]["milestones"]["Update"]
        >)
        .eq("id", milestoneId);

      if (error) throw error;

      // Update local state directly since we know the change
      setMilestones((prev) =>
        prev.map((m) => (m.id === milestoneId ? { ...m, completed: false } : m))
      );

      showToast({
        title: "Success",
        description: "Milestone reopened",
        variant: "default",
      });

      onSuccess?.();
    } catch (error) {
      console.error("Error reopening milestone:", error);
      showToast(handleError(error));
      // Refresh milestones to ensure we're in sync
      fetchMilestones();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAddMilestoneSuccess = async () => {
    // First set loading to true to show loading state
    setLoading(true);
    // Close the form view but keep the modal open
    setShowAddNew(false);
    // Refresh the milestones list
    await fetchMilestones();
    // Don't call onSuccess here as it might close the modal
  };

  useEffect(() => {
    const handleDoubleClick = (e: MouseEvent) => {
      if (open) {
        e.stopPropagation();
      }
    };

    // Add global event listener when modal is open
    if (open) {
      document.addEventListener("dblclick", handleDoubleClick, true);
    }

    // Cleanup
    return () => {
      document.removeEventListener("dblclick", handleDoubleClick, true);
    };
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={(newOpen) => {
        setOpen(newOpen);
        if (newOpen) {
          setLoading(true);
          fetchMilestones();
        } else {
          // Reset state when closing
          setShowAddNew(false);
          setEditingMilestone(null);
        }
      }}
    >
      <DialogTrigger
        asChild
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
          setLoading(true);
          fetchMilestones();
        }}
      >
        {trigger}
      </DialogTrigger>
      <DialogContent
        className={
          showAddNew || editingMilestone
            ? "sm:max-w-[700px]"
            : "sm:max-w-[1400px]"
        }
        data-testid="milestone-modal-content"
        onPointerDownCapture={(e) => {
          if (e.currentTarget === e.target) {
            e.stopPropagation();
          }
        }}
        onPointerUpCapture={(e) => {
          if (e.currentTarget === e.target) {
            e.stopPropagation();
          }
        }}
        onClickCapture={(e) => {
          if (e.currentTarget === e.target) {
            e.stopPropagation();
          }
        }}
        onMouseDownCapture={(e) => {
          if (e.currentTarget === e.target) {
            e.stopPropagation();
          }
        }}
        onMouseUpCapture={(e) => {
          if (e.currentTarget === e.target) {
            e.stopPropagation();
          }
        }}
        onDoubleClickCapture={(e) => {
          e.stopPropagation();
        }}
      >
        <DialogHeader className="flex flex-row items-center justify-between">
          <DialogTitle>
            {editingMilestone
              ? "Edit Milestone"
              : showAddNew
                ? "Add New Milestone"
                : "Milestones"}
          </DialogTitle>
        </DialogHeader>

        {showAddNew ? (
          <div>
            <AddMilestoneForm
              trilovationId={trilovationId}
              onSuccess={handleAddMilestoneSuccess}
              onCancel={() => setShowAddNew(false)}
            />
          </div>
        ) : editingMilestone ? (
          <div>
            <EditMilestoneForm
              milestone={editingMilestone}
              onSuccess={() => {
                setEditingMilestone(null);
                fetchMilestones();
              }}
              onCancel={() => setEditingMilestone(null)}
            />
          </div>
        ) : (
          <div className="min-h-[300px] max-h-[600px] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                {loading ? "Loading..." : `${milestones.length} Milestones`}
              </h3>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setShowAddNew(true);
                        }}
                        disabled={!canCreate}
                        className={!canCreate ? "cursor-not-allowed" : ""}
                      >
                        {canCreate ? (
                          <Plus className="h-4 w-4 mr-2" />
                        ) : (
                          <Lock className="h-4 w-4 mr-2" />
                        )}
                        Add New
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {!canCreate && (
                    <TooltipContent>
                      <p>Only TiCoons can create new milestones</p>
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
            </div>

            {loading ? (
              <div className="flex items-center justify-center h-32">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" />
              </div>
            ) : milestones.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p>No milestones found</p>
                <p className="text-sm">
                  Add your first milestone to track progress
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Beneficiary</TableHead>
                    <TableHead>Benefit</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {milestones.map((milestone) => (
                    <MilestoneRow
                      key={milestone.id}
                      milestone={milestone}
                      isAuthorized={isAuthorized}
                      updatingId={updatingId}
                      onComplete={handleMarkComplete}
                      onReopen={handleReopen}
                      onEdit={setEditingMilestone}
                    />
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
