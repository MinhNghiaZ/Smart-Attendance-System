import { useState } from 'react';
import type { LecturerStudent } from '../_types';

export function useStudentPanel() {
  const [selectedStudent, setSelectedStudent] = useState<LecturerStudent | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  const openPanel = (student: LecturerStudent) => {
    setSelectedStudent(student);
    setIsPanelOpen(true);
  };

  const closePanel = () => {
    setIsPanelOpen(false);
    setTimeout(() => setSelectedStudent(null), 300);
  };

  return { selectedStudent, isPanelOpen, openPanel, closePanel };
}

export function useCreateModal() {
  const [isOpen, setIsOpen] = useState(false);

  return { isModalOpen: isOpen, openModal: () => setIsOpen(true), closeModal: () => setIsOpen(false) };
}
