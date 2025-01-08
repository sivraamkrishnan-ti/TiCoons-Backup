'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Database } from './supabase';

type DBUser = Database['public']['Tables']['users']['Row'];

type AuthContextType = {
  user: User | null;
  dbUser: DBUser | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [dbUser, setDBUser] = useState<DBUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);

  const fetchDBUser = async (userId: string) => {
    console.log('AuthProvider: Fetching DB user for:', userId);
    try {
      const { data: dbUser, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();
      
      if (error) {
        console.error('AuthProvider: Error fetching DB user:', error);
        return null;
      }
      
      console.log('AuthProvider: Successfully fetched DB user:', dbUser);
      setDBUser(dbUser);
      return dbUser;
    } catch (error) {
      console.error('AuthProvider: Unexpected error fetching DB user:', error);
      return null;
    }
  };

  useEffect(() => {
    let mounted = true;
    console.log('AuthProvider: Starting initialization');

    const initialize = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        console.log('AuthProvider: Got session:', session, 'Error:', error);

        if (!mounted) return;

        if (session?.user) {
          console.log('AuthProvider: Found user in session:', session.user);
          setUser(session.user);
          await fetchDBUser(session.user.id);
        } else {
          console.log('AuthProvider: No user in session');
          setUser(null);
          setDBUser(null);
        }
      } catch (error) {
        console.error('AuthProvider: Error during initialization:', error);
      } finally {
        if (mounted) {
          setLoading(false);
          setInitialized(true);
          console.log('AuthProvider: Initialization complete');
        }
      }
    };

    initialize();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('AuthProvider: Auth state changed:', event, session);
        
        if (!mounted) return;

        if (session?.user) {
          setUser(session.user);
          await fetchDBUser(session.user.id);
        } else {
          setUser(null);
          setDBUser(null);
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        queryParams: {
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    });
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const value = {
    user,
    dbUser,
    loading: loading || !initialized,
    signInWithGoogle,
    signOut
  };

  console.log('AuthProvider: Rendering with state:', { user, dbUser, loading, initialized });

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
