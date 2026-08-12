"use client";
import { useState, useCallback, useEffect } from 'react';
import type { User } from '@/lib/types/api';
import { useUsers } from '@/lib/api/hooks/users';

export function useUserPanel() {
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editSubjects, setEditSubjects] = useState<string[]>([]);

  const openPanel = useCallback((user: User) => {
    setSelectedUser(user);
    setEditName(user.fullName);
    setEditSubjects([]); // Mocks removed, subject assignment will be handled later
    setPanelOpen(true);
  }, []);

  const closePanel = useCallback(() => {
    setPanelOpen(false);
    setTimeout(() => setSelectedUser(null), 300);
  }, []);

  const addSubject = useCallback((code: string) => {
    setEditSubjects(prev => prev.includes(code) ? prev : [...prev, code]);
  }, []);

  const removeSubject = useCallback((code: string) => {
    setEditSubjects(prev => prev.filter(s => s !== code));
  }, []);

  return {
    selectedUser, panelOpen, editName, setEditName, editSubjects,
    openPanel, closePanel, addSubject, removeSubject,
  };
}

export function useUserFilter() {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'lecturer'>('all');
  const [page, setPage] = useState(1);
  const limit = 10;
  
  // Custom debounce implementation
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1); // Reset page on new search
    }, 500);
    return () => clearTimeout(handler);
  }, [search]);

  // Reset page when role changes
  useEffect(() => {
    setPage(1);
  }, [roleFilter]);

  const { data, isLoading, isError } = useUsers(page, limit, roleFilter, debouncedSearch);

  return { 
    search, setSearch, 
    roleFilter, setRoleFilter, 
    page, setPage,
    limit,
    users: data?.data || [], 
    total: data?.meta.total || 0,
    totalPages: data?.meta.totalPages || 1,
    isLoading,
    isError
  };
}
