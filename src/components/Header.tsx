import type { Database } from "@/lib/database.types";
import { useAuth } from "@/lib/auth-context";
import Link from "next/link";
import { usePathname } from "next/navigation";

type User = Database["public"]["Tables"]["users"]["Row"];

interface HeaderProps {
  user: User;
}

export function Header({ user }: HeaderProps) {
  const { signOut } = useAuth();
  const pathname = usePathname();

  const isActive = (path: string) => pathname === path;

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-14 bg-[#f5f3f5] border-b border-[#302b27]">
      <div className="h-full px-4 mx-auto max-w-7xl flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="text-xl font-bold text-[#1b264f] hover:text-[#274690] transition-colors"
          >
            TiCoons
          </Link>
          <nav className="flex items-center gap-4 border-l border-[#302b27]/20 pl-6">
            <Link
              href="/"
              className={`text-sm font-medium transition-colors ${
                isActive("/")
                  ? "text-[#274690] border-b-2 border-[#274690] pb-0.5"
                  : "text-[#302b27] hover:text-[#274690]"
              }`}
            >
              Dashboard
            </Link>
            <Link
              href="/leaderboard"
              className={`text-sm font-medium transition-colors ${
                isActive("/leaderboard")
                  ? "text-[#274690] border-b-2 border-[#274690] pb-0.5"
                  : "text-[#302b27] hover:text-[#274690]"
              }`}
            >
              Leaderboard
            </Link>
            <Link
              href="/sale-requests"
              className={`text-sm font-medium transition-colors ${
                isActive("/sale-requests")
                  ? "text-[#274690] border-b-2 border-[#274690] pb-0.5"
                  : "text-[#302b27] hover:text-[#274690]"
              }`}
            >
              Sale Requests
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-6">
          <span className="text-sm text-[#302b27] border-r border-[#302b27]/20 pr-6">
            Welcome, {user.full_name}
          </span>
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
