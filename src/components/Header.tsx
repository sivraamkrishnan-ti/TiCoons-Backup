import type { Database } from "@/lib/database.types";
import { useAuth } from "@/lib/auth-context";

type User = Database["public"]["Tables"]["users"]["Row"];

interface HeaderProps {
  user: User;
}

export function Header({ user }: HeaderProps) {
  const { signOut } = useAuth();

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-14 bg-[#f5f3f5] border-b border-[#302b27]">
      <div className="h-full px-4 mx-auto max-w-7xl flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold text-[#1b264f]">TiCoons</h1>
          <span className="text-sm text-[#302b27]">
            Welcome, {user.full_name}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-sm">
            <span className="text-[#302b27]">Capital:</span>{" "}
            <span className="font-medium text-[#274690]">
              ${user.capital.toLocaleString()}
            </span>
          </div>
          <button
            onClick={signOut}
            className="px-4 py-1 text-sm font-medium text-[#1b264f] hover:text-[#274690] transition-colors"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
