"use client";
import { useState, useCallback } from 'react';
import type { User } from '../_types';
import { MOCK_USERS } from '../_utils';

export function useUserPanel() {
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editSubjects, setEditSubjects] = useState<string[]>([]);

  const openPanel = useCallback((user: User) => {
    setSelectedUser(user);
    setEditName(user.name);
    // For lecturers use assignedSubjects, for students use enrolledSubjects
    setEditSubjects([...(user.role === 'lecturer' ? (user.assignedSubjects ?? user.enrolledSubjects) : user.enrolledSubjects)]);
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

  const filtered = MOCK_USERS.filter(u => {
    const q = search.toLowerCase();
    const matchSearch = u.name.toLowerCase().includes(q) || u.mssv.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  return { search, setSearch, roleFilter, setRoleFilter, filtered };
}
