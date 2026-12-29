import type { Session } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as Linking from 'expo-linking';
import { readPersistedSession } from '@/src/lib/authSession';
import { bindCache, clearCache, hydrateCache } from '@/src/lib/localCache';
import { supabase } from '@/src/lib/supabase';

type AuthContextValue = {
  session: Session | null;
  loading: boolean;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signInWithMagicLink: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let signedOut = false;
    /* Abre pela sessão em disco, sem esperar a renovação do token pela rede: `fetchApi` renova antes
       da primeira chamada e, se o refresh token for inválido, o evento SIGNED_OUT leva ao login. */
    readPersistedSession()
      .then(async (persisted) => {
        if (!persisted?.user) return;
        await hydrateCache(persisted.user.id);
        if (mounted && !signedOut) setSession((current) => current ?? persisted);
      })
      .catch(() => {})
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (next) {
        bindCache(next.user.id);
        setSession(next);
      } else if (event === 'SIGNED_OUT') {
        signedOut = true;
        void clearCache();
        setSession(null);
      }
      /* INITIAL_SESSION nulo também ocorre sem rede com token vencido: não é logout. */
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
  }, []);

  const signInWithMagicLink = useCallback(async (email: string) => {
    const redirectTo = Linking.createURL('/');
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' });
    await clearCache();
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      loading,
      signInWithPassword,
      signUp,
      signInWithMagicLink,
      signOut,
    }),
    [session, loading, signInWithPassword, signUp, signInWithMagicLink, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
