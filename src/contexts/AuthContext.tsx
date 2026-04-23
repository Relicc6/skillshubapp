import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { Profile } from '../types';
import {
  registerForPushNotifications,
  savePushToken,
} from '../lib/notifications';

// ─────────────────────────────────────────────────────────────────────────────
// AuthContext makes the logged-in user's information available to every screen
// in the app without having to pass it through props manually.
//
// Think of it like a "global variable" that all screens can read from.
// ─────────────────────────────────────────────────────────────────────────────

interface AuthContextType {
  session: Session | null;       // The raw Supabase session (null = logged out)
  user: User | null;             // The logged-in user object
  profile: Profile | null;       // Our extra profile data (name, push token, etc.)
  loading: boolean;              // True while we're checking if a session exists
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

// Create the context with undefined as the default (we'll always provide a value below)
const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Wrap your app in this provider so all screens can access auth state. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // When the app first opens, check if there's already a saved session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        loadProfile(session.user.id);
      }
      setLoading(false);
    });

    // Subscribe to auth state changes (login, logout, token refresh, etc.)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);

      if (session?.user) {
        await loadProfile(session.user.id);
        // Register this device for push notifications after login
        const token = await registerForPushNotifications();
        if (token) {
          await savePushToken(session.user.id, token);
        }
      } else {
        setProfile(null);
      }
    });

    // Clean up the subscription when the component unmounts
    return () => subscription.unsubscribe();
  }, []);

  async function loadProfile(userId: string) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (data) setProfile(data as Profile);
  }

  async function refreshProfile() {
    if (session?.user) {
      await loadProfile(session.user.id);
    }
  }

  /** Log in with email and password. Returns an error message if it fails. */
  async function signIn(
    email: string,
    password: string
  ): Promise<{ error: string | null }> {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }

  /**
   * Create a new account. Supabase will auto-create a profile row via a
   * database trigger (see supabase/schema.sql).
   */
  async function signUp(
    email: string,
    password: string,
    fullName: string
  ): Promise<{ error: string | null }> {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // This data is passed to our database trigger so it can save the name
        data: { full_name: fullName },
      },
    });
    return { error: error?.message ?? null };
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        signIn,
        signUp,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Call this hook inside any screen to get the current user's auth state.
 * Example: const { user, profile, signOut } = useAuth();
 */
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
