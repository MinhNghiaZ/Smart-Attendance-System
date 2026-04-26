'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User, UserRole } from '@/types/auth';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, role: UserRole) => Promise<boolean>;
  logout: () => void;
  role: UserRole | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Mock users for development
const MOCK_USERS: Record<UserRole, User> = {
  admin: {
    id: '1',
    name: 'Admin Nguyễn',
    email: 'admin@eiu.edu.vn',
    role: 'admin',
    avatar: '',
  },
  teacher: {
    id: '2',
    name: 'GV. Trần Văn A',
    email: 'teacher@eiu.edu.vn',
    role: 'teacher',
    avatar: '',
    department: 'Khoa CNTT',
  },
  student: {
    id: '3',
    name: 'SV. Lê Minh B',
    email: 'student@eiu.edu.vn',
    role: 'student',
    avatar: '',
    studentId: 'SV001',
    class: 'CNTT-K20',
  },
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check for stored session
    const storedUser = localStorage.getItem('auth_user');
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        localStorage.removeItem('auth_user');
      }
    }
    setIsLoading(false);
  }, []);

  const login = async (
    email: string,
    _password: string,
    role: UserRole
  ): Promise<boolean> => {
    // Mock login — always succeeds with the selected role
    const mockUser = MOCK_USERS[role];
    setUser({ ...mockUser, email });
    localStorage.setItem('auth_user', JSON.stringify({ ...mockUser, email }));
    return true;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('auth_user');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        role: user?.role ?? null,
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
