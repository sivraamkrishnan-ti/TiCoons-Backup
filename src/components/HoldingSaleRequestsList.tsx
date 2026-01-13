"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Database } from "@/lib/database.types";

type HoldingSaleRequest = Database["public"]["Tables"]["holding_sale_requests"]["Row"] & {
  seller: Database["public"]["Tables"]["users"]["Row"];
  buyer: Database["public"]["Tables"]["users"]["Row"];
  trilovation: Database["public"]["Tables"]["trilovations"]["Row"];
};

interface HoldingSaleRequestsListProps {
  userId: string;
}

export function HoldingSaleRequestsList({
  userId,
}: HoldingSaleRequestsListProps) {
  const [requests, setRequests] = useState<HoldingSaleRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const { showToast } = useToast();

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("No authentication token available");
      }

      const params = new URLSearchParams();
      if (statusFilter !== "all") {
        params.append("status", statusFilter);
      }
      if (roleFilter !== "all") {
        params.append("role", roleFilter);
      }

      const response = await fetch(
        `/api/holding-sale-requests?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        if (contentType?.includes("application/json")) {
          const result = await response.json();
          throw new Error(result.error || "Failed to fetch sale requests");
        } else {
          const text = await response.text();
          throw new Error(
            `Failed to fetch sale requests: ${response.status} ${response.statusText}`
          );
        }
      }

      const contentType = response.headers.get("content-type");
      if (!contentType?.includes("application/json")) {
        throw new Error("Response is not JSON");
      }

      const result = await response.json();
      setRequests(result || []);
    } catch (error) {
      console.error("Error fetching sale requests:", error);
      showToast(handleError(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [statusFilter, roleFilter]);

  const handleAction = async (
    requestId: string,
    action: "approve" | "reject" | "cancel"
  ) => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("No authentication token available");
      }

      const response = await fetch(`/api/holding-sale-requests/${requestId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action }),
      });

      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        if (contentType?.includes("application/json")) {
          const result = await response.json();
          throw new Error(result.error || `Failed to ${action} request`);
        } else {
          const text = await response.text();
          throw new Error(
            `Failed to ${action} request: ${response.status} ${response.statusText}`
          );
        }
      }

      const contentType = response.headers.get("content-type");
      if (!contentType?.includes("application/json")) {
        throw new Error("Response is not JSON");
      }

      const result = await response.json();

      showToast({
        title: "Success",
        description: `Request ${action}d successfully`,
        variant: "default",
      });

      // Refresh the list
      fetchRequests();
    } catch (error) {
      console.error(`Error ${action}ing request:`, error);
      showToast(handleError(error));
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "PENDING":
        return "bg-yellow-100 text-yellow-800";
      case "APPROVED":
        return "bg-green-100 text-green-800";
      case "REJECTED":
        return "bg-red-100 text-red-800";
      case "CANCELLED":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  if (loading) {
    return <div className="p-4">Loading sale requests...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-4 items-center">
        <div className="flex-1">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1">
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filter by role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Requests</SelectItem>
              <SelectItem value="seller">As Seller</SelectItem>
              <SelectItem value="buyer">As Buyer</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {requests.length === 0 ? (
        <div className="p-4 text-center text-muted-foreground">
          No sale requests found
        </div>
      ) : (
        <div className="space-y-2">
          {requests.map((request) => {
            const isSeller = request.seller_id === userId;
            const isBuyer = request.buyer_id === userId;
            const canApprove = isBuyer && request.status === "PENDING";
            const canReject = isBuyer && request.status === "PENDING";
            const canCancel = isSeller && request.status === "PENDING";

            return (
              <div
                key={request.id}
                className="border rounded-lg p-4 space-y-2"
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold">
                        {request.trilovation?.name || "Unknown Trilovation"}
                      </h3>
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${getStatusColor(
                          request.status
                        )}`}
                      >
                        {request.status}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {isSeller
                        ? `To: ${request.buyer?.full_name || "Unknown"}`
                        : `From: ${request.seller?.full_name || "Unknown"}`}
                    </p>
                    <p className="text-sm font-medium">
                      Amount: ${request.amount.toLocaleString()}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Created: {new Date(request.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
                {request.status === "PENDING" && (
                  <div className="flex gap-2 pt-2">
                    {canApprove && (
                      <Button
                        size="sm"
                        onClick={() => handleAction(request.id, "approve")}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        Approve
                      </Button>
                    )}
                    {canReject && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleAction(request.id, "reject")}
                      >
                        Reject
                      </Button>
                    )}
                    {canCancel && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleAction(request.id, "cancel")}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
