import { useState, useEffect } from "react";

interface FilterPanelProps {
  onStatusChange: (status: string | null) => void;
}

export function FilterPanel({ onStatusChange }: FilterPanelProps) {
  const [selectedStatus, setSelectedStatus] = useState<string>("ACTIVE");

  // Ensure these match exactly with the database enum values
  const statuses = [
    "ALL",
    "ACTIVE",
    "INBACKLOG",
    "PAUSED",
    "ABANDONED",
    "SOLD",
  ] as const;

  // Set initial filter on mount
  useEffect(() => {
    onStatusChange("ACTIVE");
  }, [onStatusChange]);

  const handleStatusChange = (status: string) => {
    const newStatus = status === "ALL" ? null : status;
    console.log("Setting status filter to:", newStatus);
    setSelectedStatus(status);
    onStatusChange(newStatus);
  };

  return (
    <div className="flex items-center gap-4 p-4 bg-white/5 backdrop-blur-sm rounded-lg mb-4">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-gray-200">Status:</span>
        <div className="flex gap-2">
          {statuses.map((status) => (
            <button
              key={status}
              onClick={() => handleStatusChange(status)}
              className={`px-3 py-1 text-sm rounded-full transition-colors ${
                (status === "ALL" && selectedStatus === null) ||
                status === selectedStatus
                  ? "bg-blue-500 text-white"
                  : "bg-gray-700 text-gray-300 hover:bg-gray-600"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
