import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState(null);
  const generation = useRef(0);
  const account = useRef(null);

  // Load profile from public.profiles and auto-provision if missing
  const loadProfile = useCallback(async (authUser, version) => {
    if (!authUser) return null;
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      if (generation.current !== version) return null;
      if (error || (profile && profile.id !== authUser.id)) {
        throw new Error('Could not confirm the current profile');
      }
      if (profile) {
        return {
          id: authUser.id,
          email: authUser.email,
          full_name: profile.full_name || authUser.user_metadata?.full_name || authUser.user_metadata?.name || '',
          role: profile.role || 'user',
          preferences: profile.preferences || {},
          welcome_email_sent: profile.welcome_email_sent || false,
          admin_trusted_devices: profile.admin_trusted_devices || [],
          ...profile,
        };
      }

      // Auto-provision profile record for new OAuth or email sign-ups
      const newProfile = {
        id: authUser.id,
        full_name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || '',
        role: 'user',
      };

      await supabase.from('profiles').upsert(newProfile).catch(() => {});

      return {
        id: authUser.id,
        email: authUser.email,
        full_name: newProfile.full_name,
        role: 'user',
        preferences: {},
        welcome_email_sent: false,
        admin_trusted_devices: [],
        ...newProfile,
      };
    } catch (err) {
      console.warn('loadProfile error fallback:', err);
      return {
        id: authUser.id,
        email: authUser.email,
        full_name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || '',
        role: 'user',
        preferences: {},
        welcome_email_sent: false,
        admin_trusted_devices: [],
      };
    }
  }, []);

  // Clear the old account before awaiting its replacement. Late responses,
  // including A -> B -> A switches, must never restore a previous role.
  const applySession = useCallback(async (session, version, pendingOAuth = false) => {
    if (generation.current !== version) return;
    const id = session?.user?.id;
    if (!id || id !== account.current) {
      account.current = id ?? null;
      setUser(null);
      setIsAuthenticated(false);
      if (id) setIsLoadingAuth(true);
    }
    if (id) {
      const profile = await loadProfile(session.user, version);
      if (generation.current !== version) return;
      setUser(profile);
      setIsAuthenticated(true);
      setAuthError(null);
    } else if (pendingOAuth) {
      return;
    }
    setIsLoadingAuth(false);
    setAuthChecked(true);
  }, [loadProfile]);

  const checkUserAuth = useCallback(async () => {
    const version = ++generation.current;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      await applySession(data.session, version);
    } catch (error) {
      if (generation.current !== version) return;
      await applySession(null, version);
      if (generation.current === version) setAuthError({ type: 'unknown', message: error.message || 'Auth check failed' });
    }
  }, [applySession]);

  // Bound both the initial wait and later account switches. A timeout
  // cannot confer access while the new profile is still missing.
  useEffect(() => {
    if (!isLoadingAuth) return;
    const timer = setTimeout(() => {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }, 3500);
    return () => clearTimeout(timer);
  }, [isLoadingAuth]);

  // Subscribe to Supabase auth state changes (handles OAuth callbacks, signOut, token refresh)
  useEffect(() => {
    let mounted = true;

    // Detect if OAuth callback parameters are present in URL
    const hasAuthParams =
      typeof window !== 'undefined' &&
      (window.location.hash.includes('access_token=') ||
        window.location.hash.includes('error=') ||
        window.location.search.includes('code='));

    if (hasAuthParams) {
      setIsLoadingAuth(true);
    }

    // Reserve the initial read first so it cannot supersede an auth event.
    const initial = ++generation.current;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      const signedOut = event === 'SIGNED_OUT';
      void applySession(signedOut ? null : session, ++generation.current, hasAuthParams && !signedOut);
    });

    supabase.auth.getSession().then(
      ({ data, error }) => applySession(error ? null : data?.session, initial, hasAuthParams),
      () => applySession(null, initial, hasAuthParams),
    );

    return () => {
      mounted = false;
      generation.current++;
      subscription.unsubscribe();
    };
  }, [applySession]);

  const logout = useCallback(async (shouldRedirect = true) => {
    generation.current++;
    account.current = null;
    setUser(null);
    setIsAuthenticated(false);
    await supabase.auth.signOut();
    if (shouldRedirect && typeof window !== 'undefined') {
      window.location.href = '/';
    }
  }, []);

  const navigateToLogin = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }, []);

  const isStaff = Boolean(isAuthenticated && authChecked && !isLoadingAuth && !authError &&
    user?.id && user.id === account.current && ['admin', 'super_admin'].includes(user.role));

  return (
    <AuthContext.Provider value={{
      user,
      isStaff,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings: isLoadingAuth,
      authError,
      appPublicSettings: null,
      authChecked,
      logout,
      navigateToLogin,
      checkUserAuth,
      checkAppState: checkUserAuth,
      refreshUser: checkUserAuth,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
