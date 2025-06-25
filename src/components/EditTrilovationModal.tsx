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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProfile } from "@/lib/hooks/useProfile";
import { fetchTicoonTrilovation } from "@/lib/supabase-helpers";
import { Lock } from "lucide-react";
import { TrilovationContributionsPieChart } from "./TrilovationContributionsPieChart";

interface EditTrilovationModalProps {
  trilovationId: string;
  trigger: React.ReactNode;
  onSuccess?: () => void;
}

type TrilovationStatus = Database["public"]["Enums"]["trilovation_status"];

interface TiCoonOption {
  id: string;
  name: string;
}

export function EditTrilovationModal({
  trilovationId,
  trigger,
  onSuccess,
}: EditTrilovationModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [primaryRepo, setPrimaryRepo] = useState("");
  const [status, setStatus] = useState<TrilovationStatus>("INBACKLOG");
  const [ceoId, setCeoId] = useState<string>("");
  const [ticoons, setTicoons] = useState<TiCoonOption[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [open, setOpen] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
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

  const fetchTrilovation = async () => {
    setIsLoading(true);
    try {
      const [trilovationResponse, ticoonsResponse] = await Promise.all([
        supabase
          .from("trilovations")
          .select("name, description, primary_repo, status, ceo_id")
          .eq("id", trilovationId)
          .single(),
        supabase
          .from("users")
          .select("id, full_name")
          .in("role", ["ticoon", "both"])
          .order("full_name"),
      ]);

      if (trilovationResponse.error) throw trilovationResponse.error;
      if (ticoonsResponse.error) throw ticoonsResponse.error;

      const trilovation = trilovationResponse.data;

      // Set the basic fields first
      setName(trilovation.name);
      setDescription(trilovation.description || "");
      setPrimaryRepo(trilovation.primary_repo || "");
      setStatus(trilovation.status);

      // Set ticoons list
      const ticoonsList = ticoonsResponse.data.map((user) => ({
        id: user.id,
        name: user.full_name,
      }));
      setTicoons(ticoonsList);

      // Get CEO user ID if there is one - this needs to happen after ticoons are set
      if (trilovation.ceo_id) {
        const { data: ceoRelationship } = await supabase
          .from("ticoon_trilovations")
          .select("ticoon_id")
          .eq("id", trilovation.ceo_id)
          .single();

        if (ceoRelationship) {
          setCeoId(ceoRelationship.ticoon_id);
        } else {
          setCeoId("");
        }
      } else {
        setCeoId("");
      }
    } catch (error) {
      console.error("Error fetching trilovation:", error);
      showToast(handleError(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Validate CEO selection for ACTIVE trilovations
      if (status === "ACTIVE" && !ceoId) {
        throw new Error("CEO must be selected for ACTIVE trilovations");
      }

      // Update basic trilovation info
      const { error: updateError } = await supabase
        .from("trilovations")
        .update({
          name,
          description,
          primary_repo: primaryRepo,
          status,
        } satisfies Partial<
          Database["public"]["Tables"]["trilovations"]["Update"]
        >)
        .eq("id", trilovationId);

      if (updateError) throw updateError;

      // Handle CEO assignment/transfer if status is ACTIVE
      if (status === "ACTIVE" && ceoId) {
        const { error: ceoError } = await supabase.rpc("transfer_ceo_role", {
          p_trilovation_id: trilovationId,
          p_new_ceo_ticoon_id: ceoId,
        });

        if (ceoError) throw ceoError;
      }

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
                <span>Only TiCoons and Admins can edit this trilovation</span>
              </div>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="mb-6">
          <TrilovationContributionsPieChart trilovationId={trilovationId} />
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" />
          </div>
        ) : (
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

            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select
                value={status}
                onValueChange={(value: TrilovationStatus) => setStatus(value)}
                disabled={!isAuthorized}
                data-testid="trilovation-status-select"
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INBACKLOG">In Backlog</SelectItem>
                  <SelectItem value="PAUSED">Paused</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="SOLD">Sold</SelectItem>
                  <SelectItem value="ABANDONED">Abandoned</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {status === "ACTIVE" && (
              <div className="space-y-2">
                <Label htmlFor="ceo">
                  CEO <span className="text-red-500">*</span>
                </Label>
                <Select
                  value={ceoId}
                  onValueChange={setCeoId}
                  disabled={!isAuthorized}
                  data-testid="trilovation-ceo-select"
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select CEO for this trilovation" />
                  </SelectTrigger>
                  <SelectContent>
                    {ticoons.map((ticoon) => (
                      <SelectItem key={ticoon.id} value={ticoon.id}>
                        {ticoon.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-sm text-gray-500">
                  ACTIVE trilovations must have a CEO assigned
                </p>
              </div>
            )}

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
                  disabled={
                    isSubmitting || !name || (status === "ACTIVE" && !ceoId)
                  }
                  data-testid="trilovation-submit-button"
                >
                  {isSubmitting ? "Saving..." : "Save Changes"}
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
