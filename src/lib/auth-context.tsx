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
        setDBUser(null);
        return null;
      }
      
      console.log('AuthProvider: Successfully fetched DB user:', dbUser);
      setDBUser(dbUser);
      return dbUser;
    } catch (error) {
      console.error('AuthProvider: Unexpected error fetching DB user:', error);
      setDBUser(null);
      return null;
    }
  };

  useEffect(() => {
    let mounted = true;
    console.log('AuthProvider: Starting initialization');

    const initializeAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        console.log('AuthProvider: Got session:', session, 'Error:', error);

        if (!mounted) return;

        if (error) {
          console.error('AuthProvider: Error getting session:', error);
          setUser(null);
          setDBUser(null);
          setLoading(false);
          return;
        }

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
        console.error('AuthProvider: Unexpected error during initialization:', error);
        setUser(null);
        setDBUser(null);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    initializeAuth();

    // Subscribe to auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('AuthProvider: Auth state changed:', event, session);
        
        if (!mounted) return;

        setLoading(true);
        
        try {
          if (session?.user) {
            setUser(session.user);
            await fetchDBUser(session.user.id);
          } else {
            setUser(null);
            setDBUser(null);
          }
        } catch (error) {
          console.error('AuthProvider: Error handling auth state change:', error);
          setUser(null);
          setDBUser(null);
        } finally {
          if (mounted) {
            setLoading(false);
          }
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`
      }
    });
    if (error) throw error;
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  console.log('AuthProvider: Rendering with state:', { user, dbUser, loading });

  return (
    <AuthContext.Provider
      value={{
        user,
        dbUser,
        loading,
        signInWithGoogle,
        signOut,
      }}
    >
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
