"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";
import type { Database } from "@/lib/database.types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/lib/hooks/useProfile";
import { fetchTicoonTrilovation } from "@/lib/supabase-helpers";
import { Lock } from "lucide-react";
import { TrilovationContributionsPieChart } from "./TrilovationContributionsPieChart";

interface EditTrilovationModalProps {
  trilovationId: string;
  trigger: React.ReactNode;
  onSuccess?: () => void;
}

export function EditTrilovationModal({
  trilovationId,
  trigger,
  onSuccess,
}: EditTrilovationModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [primaryRepo, setPrimaryRepo] = useState("");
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

      // Check if user is a TiCoon for this trilovation using helper
      const { data: connection } = await fetchTicoonTrilovation(
        trilovationId,
        dbUser.id
      );
      setIsAuthorized(Boolean(connection));
    };
    initializeAuth();
  }, [trilovationId, dbUser]);

  const fetchTrilovation = async () => {
    try {
      const { data, error } = await supabase
        .from("trilovations")
        .select("name, description, primary_repo")
        .eq("id", trilovationId)
        .single();

      if (error) throw error;

      setName(data.name);
      setDescription(data.description || "");
      setPrimaryRepo(data.primary_repo || "");
    } catch (error) {
      console.error("Error fetching trilovation:", error);
      showToast(handleError(error));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const { error } = await supabase
        .from("trilovations")
        .update({
          name,
          description,
          primary_repo: primaryRepo,
        } satisfies Partial<
          Database["public"]["Tables"]["trilovations"]["Update"]
        >)
        .eq("id", trilovationId);

      if (error) throw error;

      showToast({
        title: "Success",
        description: "Trilovation updated successfully",
        variant: "default",
      });

      setOpen(false);
      onSuccess?.();
    } catch (error) {
      console.error("Error updating trilovation:", error);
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
          fetchTrilovation();
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        className="sm:max-w-[500px] isolate"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onMouseUp={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>
            {isAuthorized ? "Edit Trilovation" : "Trilovation Details"}
            {!isAuthorized && (
              <div className="flex items-center gap-2 mt-2 text-sm font-normal text-gray-500">
                <Lock className="h-4 w-4" />
                <span>Only TiCoons can edit this trilovation</span>
              </div>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="mb-6">
          <TrilovationContributionsPieChart trilovationId={trilovationId} />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter trilovation name"
              required
              disabled={!isAuthorized}
              data-testid="trilovation-name-input"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your trilovation"
              className="min-h-[100px]"
              disabled={!isAuthorized}
              data-testid="trilovation-description-input"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="primaryRepo">Primary Repository URL</Label>
            <Input
              id="primaryRepo"
              value={primaryRepo}
              onChange={(e) => setPrimaryRepo(e.target.value)}
              placeholder="Enter primary repository URL"
              disabled={!isAuthorized}
              data-testid="trilovation-repo-input"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              data-testid="trilovation-cancel-button"
            >
              {isAuthorized ? "Cancel" : "Close"}
            </Button>
            {isAuthorized && (
              <Button
                type="submit"
                disabled={isSubmitting || !name}
                data-testid="trilovation-submit-button"
              >
                {isSubmitting ? "Saving..." : "Save Changes"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
