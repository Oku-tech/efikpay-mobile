import React, { createContext, useContext, useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { api } from "../services/api";

interface AuthContextType {
  token: string | null;
  dashboard: any | null;
  loading: boolean;
  refreshDashboard: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshDashboard = async () => {
    try {
      const data = await api.getDashboard();
      setDashboard(data);
    } catch {
      // Token may have expired
    }
  };

  useEffect(() => {
    (async () => {
      const stored = await SecureStore.getItemAsync("efikpay_token");
      if (stored) {
        setToken(stored);
        await refreshDashboard();
      }
      setLoading(false);
    })();
  }, []);

  const signIn = async (newToken: string) => {
    await SecureStore.setItemAsync("efikpay_token", newToken);
    setToken(newToken);
    await refreshDashboard();
  };

  const signOut = async () => {
    await SecureStore.deleteItemAsync("efikpay_token");
    setToken(null);
    setDashboard(null);
  };

  return (
    <AuthContext.Provider value={{ token, dashboard, loading, refreshDashboard, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
