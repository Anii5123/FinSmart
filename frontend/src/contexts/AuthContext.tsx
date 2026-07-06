import React, { createContext, useState, useEffect, useContext } from 'react';
import axios from 'axios';

// Set default axios configuration
axios.defaults.baseURL = 'http://localhost:5000/api/v1';
axios.defaults.withCredentials = true;

interface UserProfile {
  id: string;
  name: string;
  email: string;
  preferences: {
    currency: string;
    theme: 'light' | 'dark' | 'system';
    language: string;
  };
}

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  accessToken: string | null;
  login: (email: string, password: string) => Promise<{ require2FA: boolean; email?: string }>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  verify2FA: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Set up token refreshes on application mount
  useEffect(() => {
    const checkSession = async () => {
      try {
        const response = await axios.post('/auth/refresh');
        setAccessToken(response.data.accessToken);
        
        // Grab user profile using token (mock profile load or load default template payload)
        // In this phase, auth token contains the details. For simplicity, set user template info or load user info
        // Let's set a placeholder or verify. We'll set a standard profile decoded from token or loaded.
        // For phase 1, we can store user profile in state upon successful login
        const savedUser = localStorage.getItem('finsmart_user');
        if (savedUser) {
          setUser(JSON.parse(savedUser));
        }
      } catch (err) {
        // Ignored, user must log in
      } finally {
        setLoading(false);
      }
    };

    checkSession();
  }, []);

  // Update Axios Authorization headers whenever accessToken updates
  useEffect(() => {
    if (accessToken) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
    } else {
      delete axios.defaults.headers.common['Authorization'];
    }
  }, [accessToken]);

  const login = async (email: string, password: string) => {
    // Collect simulated device fingerprints for risk audits
    const deviceInfo = {
      deviceId: 'device-fingerprint-uuid-web',
      os: navigator.platform,
      browser: navigator.userAgent
    };

    const response = await axios.post('/auth/login', {
      email,
      password,
      ...deviceInfo
    });

    if (response.data.require2FA) {
      return { require2FA: true, email: response.data.email };
    }

    setAccessToken(response.data.accessToken);
    setUser(response.data.user);
    localStorage.setItem('finsmart_user', JSON.stringify(response.data.user));
    return { require2FA: false };
  };

  const signup = async (name: string, email: string, password: string) => {
    await axios.post('/auth/register', { name, email, password });
  };

  const verify2FA = async (email: string, code: string) => {
    const deviceInfo = {
      deviceId: 'device-fingerprint-uuid-web',
      os: navigator.platform,
      browser: navigator.userAgent
    };

    const response = await axios.post('/auth/verify-2fa', {
      email,
      code,
      ...deviceInfo
    });

    setAccessToken(response.data.accessToken);
    setUser(response.data.user);
    localStorage.setItem('finsmart_user', JSON.stringify(response.data.user));
  };

  const logout = async () => {
    try {
      await axios.post('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
      localStorage.removeItem('finsmart_user');
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, accessToken, login, signup, verify2FA, logout }}>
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
