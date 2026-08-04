"use client";
import { PiMagnifyingGlass, PiUserPlus } from 'react-icons/pi';
import clsx from 'clsx';

import { useEffect, useState } from 'react';
import { useUserFilter, useUserPanel } from './_hooks';
import UsersTable from './_components/UsersTable';
import UserDetailPanel from './_components/UserDetailPanel';
import { useLanguage } from '@/context/LanguageContext';
import { MOCK_USERS } from './_utils';
import AddUserModal from './_components/AddUserModal';

export default function UsersPage() {
  const { t } = useLanguage();
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const { search, setSearch, roleFilter, setRoleFilter, filtered } = useUserFilter();
  const {
    selectedUser, panelOpen, editName, setEditName, editSubjects,
    openPanel, closePanel, addSubject, removeSubject,
  } = useUserPanel();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const selectId = params.get('select');
      if (selectId) {
        const user = MOCK_USERS.find(u => u.id === selectId);
        if (user) {
          openPanel(user);
        }
      }
    }
  }, [openPanel]);

  return (
    <div className="h-full flex flex-col gap-6 relative">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 animate-fade-in-up">
        {/* Title */}
        <div>
          <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">{t("adminUsersTitle")}</h1>
          <p className="text-text-muted text-sm mt-1">{t("adminUsersSubtitle")}</p>
        </div>
        <div className="flex gap-3">
          <div className="flex items-center bg-surface-card rounded-2xl px-4 py-2.5 border border-surface-border trans-all focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/10 w-56">
            <PiMagnifyingGlass className="text-text-muted mr-2 flex-shrink-0" size={18} />
            <input type="text" placeholder={t("searchUserPlaceholder")}
              value={search} onChange={e => setSearch(e.target.value)}
              className="bg-transparent border-none outline-none text-sm text-text-primary placeholder-text-muted w-full" />
          </div>

          <div className="flex items-center bg-surface-card rounded-2xl border border-surface-border overflow-hidden">
            {([['all', t('all')], ['student', t('student')], ['lecturer', t('lecturer')]] as const).map(([val, label]) => (
              <button key={val} onClick={() => setRoleFilter(val)}
                className={clsx(
                  "px-4 py-2 text-xs font-semibold trans-all",
                  roleFilter === val ? "bg-accent text-white" : "text-text-secondary hover:bg-surface-card-hover"
                )}>{label}</button>
            ))}
          </div>

          <button 
            onClick={() => setIsAddUserOpen(true)}
            className="flex items-center gap-2 text-white px-4 py-2.5 rounded-2xl text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg"
            style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)', boxShadow: '0 4px 15px rgba(99, 102, 241, 0.3)' }}
          >
            <PiUserPlus size={18} />
            {t("addUser")}
          </button>
        </div>
      </div>

      {/* Table */}
      <UsersTable users={filtered} onSelectUser={openPanel} />

      {/* Slide-over Panel */}
      <UserDetailPanel
        user={selectedUser}
        isOpen={panelOpen}
        editName={editName}
        setEditName={setEditName}
        editSubjects={editSubjects}
        addSubject={addSubject}
        removeSubject={removeSubject}
        onClose={closePanel}
      />

      {/* Add User Modal */}
      <AddUserModal isOpen={isAddUserOpen} onClose={() => setIsAddUserOpen(false)} />
    </div>
  );
}
