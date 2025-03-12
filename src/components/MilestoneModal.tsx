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
  const { showToast } = useToast();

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

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          data-testid="milestone-cancel-button"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          data-testid="milestone-submit-button"
        >
          {isSubmitting ? "Creating..." : "Create Milestone"}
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
  const { showToast } = useToast();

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

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          data-testid="milestone-cancel-edit-button"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          data-testid="milestone-submit-edit-button"
        >
          {isSubmitting ? "Updating..." : "Update Milestone"}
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
        if (!dbUser) return { canView: false, canCreate: false };

        // Check if user is connected to this trilovation using helper
        const { data: connection } = await fetchTicoonTrilovation(
          trilovationId,
          dbUser.id
        );

        // Check if user is an investor in this trilovation
        const { data: investments, error: investmentError } = await supabase
          .from("investments")
          .select()
          .eq("trilovation_id", trilovationId)
          .eq("investor_id", dbUser.id)
          .maybeSingle();

        if (investmentError) {
          console.error("Error checking investment status:", investmentError);
          return { canView: false, canCreate: false };
        }

        // Both ticoons and investors can view/update milestones
        const canView = Boolean(connection || investments);
        // Only ticoons can create milestones
        const canCreate = Boolean(connection);

        return { canView, canCreate };
      };

      const { canView, canCreate } = await checkAuthorization();
      setIsAuthorized(canView);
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
        onClick={() => {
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
            ? "sm:max-w-[500px]"
            : "sm:max-w-[1200px]"
        }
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
                    <TableRow key={milestone.id}>
                      <TableCell className="font-medium">
                        {milestone.title}
                      </TableCell>
                      <TableCell>{milestone.beneficiary}</TableCell>
                      <TableCell
                        className="max-w-md truncate"
                        title={milestone.benefit}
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
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (!isAuthorized) return;
                                        setEditingMilestone(milestone);
                                      }}
                                      disabled={!isAuthorized}
                                      className={`bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:text-blue-800 ${
                                        !isAuthorized
                                          ? "cursor-not-allowed opacity-50"
                                          : ""
                                      }`}
                                    >
                                      {isAuthorized ? (
                                        "Edit"
                                      ) : (
                                        <Lock className="h-4 w-4" />
                                      )}
                                    </Button>
                                  </span>
                                </TooltipTrigger>
                                {!isAuthorized && (
                                  <TooltipContent>
                                    <p>
                                      You are not authorized to edit milestones
                                      for this trilovation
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
                                        onClick={async (e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          if (!isAuthorized) return;
                                          await handleMarkComplete(
                                            milestone.id
                                          );
                                          e.stopPropagation();
                                        }}
                                        disabled={!isAuthorized}
                                        className={`bg-green-50 text-green-700 border-green-200 hover:bg-green-100 hover:text-green-800 ${
                                          !isAuthorized
                                            ? "cursor-not-allowed opacity-50"
                                            : ""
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
                                        onClick={async (e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          if (!isAuthorized) return;
                                          await handleReopen(milestone.id);
                                          e.stopPropagation();
                                        }}
                                        disabled={!isAuthorized}
                                        className={`bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 hover:text-amber-800 ${
                                          !isAuthorized
                                            ? "cursor-not-allowed opacity-50"
                                            : ""
                                        }`}
                                      >
                                        {isAuthorized ? (
                                          "Reopen"
                                        ) : (
                                          <Lock className="h-4 w-4" />
                                        )}
                                      </Button>
                                    )}
                                  </span>
                                </TooltipTrigger>
                                {!isAuthorized && (
                                  <TooltipContent>
                                    <p>
                                      You are not authorized to manage
                                      milestones for this trilovation
                                    </p>
                                  </TooltipContent>
                                )}
                              </Tooltip>
                            </TooltipProvider>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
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
