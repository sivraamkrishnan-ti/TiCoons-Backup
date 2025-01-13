import { useEffect, useState, useRef } from 'react';
import { supabase } from '../supabase';
import { useAuth } from '../auth-context';
import type { Database } from '../supabase';

type DBUser = Database['public']['Tables']['users']['Row'];

// Cache profiles across hook instances
const profileCache = new Map<string, DBUser>();

export function useProfile() {
  const { user } = useAuth();
  const [dbUser, setDBUser] = useState<DBUser | null>(() => user ? profileCache.get(user.id) || null : null);
  const [loading, setLoading] = useState(!dbUser);
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      setDBUser(null);
      setLoading(false);
      lastUserIdRef.current = null;
      return;
    }

    // Skip if we're already fetching for this user or have cached data
    if (lastUserIdRef.current === user.id || profileCache.has(user.id)) {
      setLoading(false);
      return;
    }

    const fetchProfile = async () => {
      setLoading(true);
      console.log('Fetching profile for user:', user.id);
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .single();
      
      console.log('Profile data:', data);
      
      if (!error && data) {
        profileCache.set(user.id, data);
      }
      
      setDBUser(error ? null : data);
      setLoading(false);
      lastUserIdRef.current = user.id;
    };

    fetchProfile();
  }, [user]);

  return { dbUser, loading };
} 