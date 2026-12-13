'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, ApiResponse } from '@/types';
import { api } from '@/lib/api';
import { hashPasswordClient } from '@/lib/crypto';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY, withBasePath } from '@/lib/env';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; message?: string }>;
  register: (fullName: string, email: string, password: string, role?: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  updateProfile: (data: { fullName?: string; avatar?: string }) => Promise<{ success: boolean; message?: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const initAuth = async () => {
      try {
        const storedToken = localStorage.getItem(AUTH_TOKEN_KEY);
        const storedUser = localStorage.getItem(AUTH_USER_KEY);

        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(JSON.parse(storedUser));

          // Verify with server
          const res = await api.get<ApiResponse<User>>('/auth/me');
          if (res.data && res.data.user) {
            setUser(res.data.user);
            localStorage.setItem(AUTH_USER_KEY, JSON.stringify(res.data.user));
          }
        }
      } catch (err) {
        console.warn('[Auth] Session validation failed:', err);
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(AUTH_USER_KEY);
        setUser(null);
        setToken(null);
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const cleanEmail = email.toLowerCase().trim();
      // Băm mật khẩu phía Client trước khi gửi ra mạng
      const clientHash = await hashPasswordClient(password, cleanEmail);

      const res = await api.post<ApiResponse>('/auth/login', {
        email: cleanEmail,
        password: clientHash,
      });

      if (res.data.success && res.data.token && res.data.user) {
        localStorage.setItem(AUTH_TOKEN_KEY, res.data.token);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(res.data.user));
        setToken(res.data.token);
        setUser(res.data.user);
        return { success: true };
      }
      return { success: false, message: res.data.message || 'Đăng nhập không thành công' };
    } catch (err: any) {
      return {
        success: false,
        message: err.response?.data?.message || 'Email hoặc mật khẩu không chính xác',
      };
    }
  };

  const register = async (fullName: string, email: string, password: string, role?: string) => {
    try {
      const cleanEmail = email.toLowerCase().trim();
      const clientHash = await hashPasswordClient(password, cleanEmail);
      const res = await api.post<ApiResponse>('/auth/register', {
        fullName,
        email: cleanEmail,
        password: clientHash,
        role: role || 'student',
      });
      if (res.data.success && res.data.token && res.data.user) {
        localStorage.setItem(AUTH_TOKEN_KEY, res.data.token);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(res.data.user));
        setToken(res.data.token);
        setUser(res.data.user);
        return { success: true };
      }
      return { success: false, message: res.data.message || 'Đăng ký không thành công' };
    } catch (err: any) {
      return {
        success: false,
        message: err.response?.data?.message || 'Đăng ký không thành công',
      };
    }
  };

  const logout = () => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
    setUser(null);
    setToken(null);
    window.location.href = withBasePath('/dang-nhap');
  };

  const refreshProfile = async () => {
    try {
      const res = await api.get<ApiResponse<User>>('/auth/me');
      if (res.data && res.data.user) {
        setUser(res.data.user);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(res.data.user));
      }
    } catch (err) {
      console.error('Failed to refresh profile:', err);
    }
  };

  const updateProfile = async (data: { fullName?: string; avatar?: string }) => {
    try {
      const res = await api.put<ApiResponse>('/auth/profile', data);
      if (res.data.success && res.data.user) {
        setUser(res.data.user);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(res.data.user));
        return { success: true, message: res.data.message };
      }
      return { success: false, message: res.data.message || 'Cập nhật không thành công' };
    } catch (err: any) {
      return { success: false, message: err.response?.data?.message || 'Cập nhật không thành công' };
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    try {
      if (!user?.email) {
        return { success: false, message: 'Chưa xác định thông tin tài khoản' };
      }
      const cleanEmail = user.email.toLowerCase().trim();
      const currentHash = await hashPasswordClient(currentPassword, cleanEmail);
      const newHash = await hashPasswordClient(newPassword, cleanEmail);

      const res = await api.put<ApiResponse>('/auth/change-password', {
        currentPassword: currentHash,
        newPassword: newHash,
      });

      if (res.data.success) {
        return { success: true, message: res.data.message };
      }
      return { success: false, message: res.data.message || 'Đổi mật khẩu không thành công' };
    } catch (err: any) {
      return {
        success: false,
        message: err.response?.data?.message || 'Có lỗi xảy ra khi đổi mật khẩu',
      };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        logout,
        refreshProfile,
        updateProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
