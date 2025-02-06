"use client";

import { useState } from "react";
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

export function AddTrilovationModal({ trigger, onSuccess }: AddTrilovationModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TrilovationStatus>("INBACKLOG");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [open, setOpen] = useState(false);
  const { showToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const { error } = await supabase
        .from("trilovations")
        .insert({
          name,
          description,
          status,
          current_funds: 0,
          daily_cost: 0,
          total_revenue: 0
        } satisfies Database["public"]["Tables"]["trilovations"]["Insert"]);

      if (error) throw error;

      showToast({
        title: "Success",
        description: "Trilovation created successfully",
        variant: "default",
      });

      // Reset form and close modal
      setName("");
      setDescription("");
      setStatus("INBACKLOG");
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
              disabled={isSubmitting || !name}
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