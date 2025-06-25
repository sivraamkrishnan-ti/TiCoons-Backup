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

interface AddTrilovationModalProps {
  trigger: React.ReactNode;
  onSuccess?: () => void;
}

type TrilovationStatus = Database["public"]["Enums"]["trilovation_status"];

interface TiCoonOption {
  id: string;
  name: string;
}

export function AddTrilovationModal({
  trigger,
  onSuccess,
}: AddTrilovationModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TrilovationStatus>("INBACKLOG");
  const [ceoId, setCeoId] = useState<string>("");
  const [ticoons, setTicoons] = useState<TiCoonOption[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [open, setOpen] = useState(false);
  const { showToast } = useToast();

  // Fetch available TiCoons when modal opens
  useEffect(() => {
    const fetchTicoons = async () => {
      if (!open) return;

      try {
        const { data, error } = await supabase
          .from("users")
          .select("id, full_name")
          .in("role", ["ticoon", "both"])
          .order("full_name");

        if (error) throw error;

        setTicoons(data.map((user) => ({ id: user.id, name: user.full_name })));
      } catch (error) {
        console.error("Error fetching TiCoons:", error);
        showToast(handleError(error));
      }
    };

    fetchTicoons();
  }, [open, showToast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Validate CEO selection for ACTIVE trilovations
      if (status === "ACTIVE" && !ceoId) {
        throw new Error("CEO must be selected for ACTIVE trilovations");
      }

      // Use the database function to create trilovation with CEO if status is ACTIVE
      if (status === "ACTIVE" && ceoId) {
        const { error } = await supabase.rpc("create_trilovation_with_ceo", {
          p_name: name,
          p_description: description,
          p_status: status,
          p_ceo_user_id: ceoId,
          p_daily_cost: 0,
          p_current_funds: 0,
        });

        if (error) throw error;
      } else {
        // For non-ACTIVE trilovations, create normally without CEO
        const { error } = await supabase.from("trilovations").insert({
          name,
          description,
          status,
          current_funds: 0,
          daily_cost: 0,
          total_revenue: 0,
        } satisfies Database["public"]["Tables"]["trilovations"]["Insert"]);

        if (error) throw error;
      }

      showToast({
        title: "Success",
        description: "Trilovation created successfully",
        variant: "default",
      });

      // Reset form and close modal
      setName("");
      setDescription("");
      setStatus("INBACKLOG");
      setCeoId("");
      setOpen(false);
      onSuccess?.();
    } catch (error) {
      console.error("Error creating trilovation:", error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Create New Trilovation</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter trilovation name"
              required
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
              data-testid="trilovation-description-input"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <Select
              value={status}
              onValueChange={(value: TrilovationStatus) => setStatus(value)}
              data-testid="trilovation-status-select"
            >
              <SelectTrigger>
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INBACKLOG">In Backlog</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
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
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                isSubmitting || !name || (status === "ACTIVE" && !ceoId)
              }
              data-testid="trilovation-submit-button"
            >
              {isSubmitting ? "Creating..." : "Create Trilovation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
