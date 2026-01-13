"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";
import { getUserHoldings } from "@/lib/supabase-helpers";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Database } from "@/lib/database.types";

type Trilovation = Database["public"]["Tables"]["trilovations"]["Row"];
type User = Database["public"]["Tables"]["users"]["Row"];

interface SellHoldingsModalProps {
  userId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function SellHoldingsModal({
  userId,
  open,
  onOpenChange,
  onSuccess,
}: SellHoldingsModalProps) {
  const [trilovations, setTrilovations] = useState<Trilovation[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [selectedTrilovationId, setSelectedTrilovationId] = useState<string>("");
  const [selectedBuyerId, setSelectedBuyerId] = useState<string>("");
  const [amount, setAmount] = useState("");
  const [currentHoldings, setCurrentHoldings] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();

  // Fetch trilovations and users on mount
  useEffect(() => {
    if (!open) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        const [trilovationsRes, usersRes] = await Promise.all([
          supabase.from("trilovations").select("*").order("name"),
          supabase
            .from("users")
            .select("*")
            .neq("id", userId)
            .order("full_name"),
        ]);

        if (trilovationsRes.error) throw trilovationsRes.error;
        if (usersRes.error) throw usersRes.error;

        setTrilovations(trilovationsRes.data || []);
        setUsers(usersRes.data || []);
      } catch (error) {
        console.error("Error fetching data:", error);
        showToast(handleError(error));
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [open, userId, showToast]);

  // Fetch holdings when trilovation is selected
  useEffect(() => {
    if (!selectedTrilovationId || !open) {
      setCurrentHoldings(0);
      return;
    }

    const fetchHoldings = async () => {
      try {
        const holdings = await getUserHoldings(userId, selectedTrilovationId);
        setCurrentHoldings(holdings);
      } catch (error) {
        console.error("Error fetching holdings:", error);
        showToast(handleError(error));
        setCurrentHoldings(0);
      }
    };

    fetchHoldings();
  }, [selectedTrilovationId, userId, open, showToast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const saleAmount = parseFloat(amount);

    if (saleAmount <= 0) {
      showToast({
        title: "Error",
        description: "Amount must be greater than 0",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    if (saleAmount > currentHoldings) {
      showToast({
        title: "Error",
        description: `Amount cannot exceed your holdings (${currentHoldings.toLocaleString()})`,
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    if (!selectedTrilovationId || !selectedBuyerId) {
      showToast({
        title: "Error",
        description: "Please select a trilovation and buyer",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    try {
      // Get the current session token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("No authentication token available");
      }

      // Create the sale request
      const response = await fetch("/api/holding-sale-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          trilovation_id: selectedTrilovationId,
          buyer_id: selectedBuyerId,
          amount: saleAmount,
        }),
      });

      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        if (contentType?.includes("application/json")) {
          const result = await response.json();
          throw new Error(result.error || "Failed to create sale request");
        } else {
          const text = await response.text();
          throw new Error(
            `Failed to create sale request: ${response.status} ${response.statusText}`
          );
        }
      }

      const contentType = response.headers.get("content-type");
      if (!contentType?.includes("application/json")) {
        throw new Error("Response is not JSON");
      }

      const result = await response.json();

      // Reset form
      setSelectedTrilovationId("");
      setSelectedBuyerId("");
      setAmount("");
      onOpenChange(false);
      onSuccess?.();

      showToast({
        title: "Success",
        description: "Sale request created successfully",
        variant: "default",
      });
    } catch (error) {
      console.error("Error creating sale request:", error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedTrilovation = trilovations.find(
    (t) => t.id === selectedTrilovationId
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Sell Holdings</DialogTitle>
          <DialogDescription>
            Create a sale request to transfer your holdings to another user
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="trilovation">Trilovation</Label>
            <Select
              value={selectedTrilovationId}
              onValueChange={setSelectedTrilovationId}
              disabled={loading || isSubmitting}
            >
              <SelectTrigger id="trilovation">
                <SelectValue placeholder="Select a trilovation" />
              </SelectTrigger>
              <SelectContent>
                {trilovations.map((trilovation) => (
                  <SelectItem key={trilovation.id} value={trilovation.id}>
                    {trilovation.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedTrilovationId && (
              <p className="text-sm text-muted-foreground">
                Current holdings: ${currentHoldings.toLocaleString()}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="buyer">Buyer</Label>
            <Select
              value={selectedBuyerId}
              onValueChange={setSelectedBuyerId}
              disabled={loading || isSubmitting}
            >
              <SelectTrigger id="buyer">
                <SelectValue placeholder="Select a buyer" />
              </SelectTrigger>
              <SelectContent>
                {users.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {user.full_name} ({user.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="amount">Amount ($)</Label>
            <Input
              id="amount"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              min="0"
              max={currentHoldings}
              step="0.01"
              disabled={loading || isSubmitting || !selectedTrilovationId}
              placeholder="Enter amount to sell"
            />
            {selectedTrilovationId && (
              <p className="text-sm text-muted-foreground">
                Maximum: ${currentHoldings.toLocaleString()}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                loading ||
                !amount ||
                !selectedTrilovationId ||
                !selectedBuyerId ||
                parseFloat(amount) <= 0 ||
                parseFloat(amount) > currentHoldings
              }
            >
              {isSubmitting ? "Creating..." : "Create Sale Request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
