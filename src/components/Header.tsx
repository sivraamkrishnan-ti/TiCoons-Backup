import type { Database } from '@/lib/supabase';

type User = Database['public']['Tables']['users']['Row'];

interface HeaderProps {
  user: User;
}

export function Header({ user }: HeaderProps) {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-14 bg-white border-b border-[hsl(31,15%,90%)]">
      <div className="h-full px-4 mx-auto max-w-7xl flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold text-[hsl(31,65%,55%)]">TiCoons</h1>
          <span className="text-sm text-gray-500">
            Welcome, {user.full_name}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-sm">
            <span className="text-gray-500">Capital:</span>{' '}
            <span className="font-medium text-[hsl(351,55%,65%)]">
              ${user.capital.toLocaleString()}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
} 