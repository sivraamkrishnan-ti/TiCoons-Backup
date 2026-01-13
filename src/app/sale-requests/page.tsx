"use client";

import { useAuth } from "@/lib/auth-context";
import { useProfile } from "@/lib/hooks/useProfile";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Header } from "@/components/Header";
import { HoldingSaleRequestsList } from "@/components/HoldingSaleRequestsList";
import { SellHoldingsModal } from "@/components/SellHoldingsModal";
import { Button } from "@/components/ui/button";
import { useState } from "react";

export default function SaleRequestsPage() {
  const { user } = useAuth();
  const { dbUser } = useProfile();
  const [sellModalOpen, setSellModalOpen] = useState(false);

  if (!user || !dbUser) {
    return null;
  }

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-900 text-white flex flex-col">
        {dbUser && <Header user={dbUser} />}
        <div className="flex-1 p-6 pt-20">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-6">
              <h1 className="text-3xl font-bold">Holding Sale Requests</h1>
              <Button onClick={() => setSellModalOpen(true)}>
                Sell Holdings
              </Button>
            </div>
            <HoldingSaleRequestsList userId={user.id} />
          </div>
        </div>
        <SellHoldingsModal
          userId={user.id}
          open={sellModalOpen}
          onOpenChange={setSellModalOpen}
          onSuccess={() => {
            // Refresh the list will be handled by the component
            setSellModalOpen(false);
          }}
        />
      </div>
    </ProtectedRoute>
  );
}
