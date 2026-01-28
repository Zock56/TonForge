import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import WebApp from '@twa-dev/sdk';

const AuthContext = createContext(null);

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [initData, setInitData] = useState('');

  useEffect(() => {
    initializeTelegramWebApp();
  }, []);

  const initializeTelegramWebApp = async () => {
    try {
      WebApp.ready();
      WebApp.expand();
      
      const telegramInitData = WebApp.initData || '';
      setInitData(telegramInitData);

      if (!telegramInitData) {
        console.warn('No Telegram initData available. Using mock data for development.');
        // Use mock init_data for development and load real user data from backend
        const mockInitData = 'mock_data';
        setInitData(mockInitData);
        
        try {
          await register(mockInitData);
          await loadUser(mockInitData);
        } catch (error) {
          console.error('Failed to load user with mock data:', error);
          // Fallback to hardcoded mock user
          setUser({
            telegram_id: 123456789,
            first_name: 'Dev',
            username: 'developer',
            blocks: 10000,
            energy: 10000,
            energy_cap: 10000,
            inventory_slots: 2,
            has_completed_onboarding: true
          });
          setLoading(false);
        }
        return;
      }

      await register(telegramInitData);
      await loadUser(telegramInitData);
    } catch (error) {
      console.error('Failed to initialize Telegram WebApp:', error);
      setLoading(false);
    }
  };

  const register = async (data) => {
    try {
      const response = await axios.post(`${API}/auth/register`, {
        init_data: data
      });
      return response.data;
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  };

  const loadUser = async (data) => {
    try {
      const response = await axios.post(`${API}/auth/me`, {
        init_data: data
      });
      setUser(response.data);
      setLoading(false);
    } catch (error) {
      console.error('Failed to load user:', error);
      setLoading(false);
    }
  };

  const refreshUser = async () => {
    if (initData) {
      await loadUser(initData);
    }
  };

  const completeOnboarding = async () => {
    try {
      const response = await axios.post(`${API}/onboarding/complete`, {
        init_data: initData
      });
      await refreshUser();
      return response.data;
    } catch (error) {
      console.error('Onboarding error:', error);
      throw error;
    }
  };

  const collectBlocks = async () => {
    await refreshUser();
  };

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      initData,
      refreshUser,
      completeOnboarding,
      collectBlocks
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};