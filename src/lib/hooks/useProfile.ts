import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { useAuth } from '../auth-context';
import type { Database } from '../supabase';

type DBUser = Database['public']['Tables']['users']['Row'];

export function useProfile() {
  const { user } = useAuth();
  const [dbUser, setDBUser] = useState<DBUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setDBUser(null);
      setLoading(false);
      return;
    }

    const fetchProfile = async () => {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .single();
      
      setDBUser(error ? null : data);
      setLoading(false);
    };

    fetchProfile();
  }, [user]);

  return { dbUser, loading };
} 