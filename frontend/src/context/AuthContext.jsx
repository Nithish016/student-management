import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useDispatch } from 'react-redux';
import api, { setAccessToken } from '@/services/api';
import { setCredentials, clearCredentials } from '@/store/slices/authSlice';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const dispatch = useDispatch();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const restoreSession = useCallback(async () => {
    try {
      // Uses HttpOnly refresh cookie; short-lived access token stays only in memory
      const { data } = await api.post('/auth/refresh');
      const { accessToken, user: currentUser, profile: userProfile } = data.data;
      setAccessToken(accessToken);
      setUser(currentUser);
      setProfile(userProfile);
      dispatch(setCredentials({ user: currentUser, profile: userProfile }));
    } catch {
      setAccessToken(null);
      setUser(null);
      setProfile(null);
      dispatch(clearCredentials());
    } finally {
      setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    const { accessToken, user: loggedUser, profile: userProfile } = data.data;
    setAccessToken(accessToken);
    setUser(loggedUser);
    setProfile(userProfile);
    dispatch(setCredentials({ user: loggedUser, profile: userProfile }));
    return loggedUser;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Clear local memory session regardless
    } finally {
      setAccessToken(null);
      setUser(null);
      setProfile(null);
      dispatch(clearCredentials());
    }
  };

  const refreshProfile = async () => {
    const { data } = await api.get('/auth/me');
    setUser(data.data.user);
    setProfile(data.data.profile);
    dispatch(setCredentials({ user: data.data.user, profile: data.data.profile }));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isAuthenticated: !!user,
        login,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
