"use client";
import { useState } from 'react';
import { PiX, PiUserPlus, PiFloppyDisk, PiUser, PiEnvelopeSimple, PiIdentificationBadge, PiCopy, PiCheckCircle, PiCheck } from 'react-icons/pi';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { useCreateUser } from '@/lib/api/hooks/users';
import toast from 'react-hot-toast';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function AddUserModal({ isOpen, onClose }: Props) {
  const tAdmin = useTranslations('Admin');
  const t = useTranslations('Admin.AddUserModal');
  const [role, setRole] = useState<'student' | 'lecturer'>('student');
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [createdPassword, setCreatedPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { mutateAsync: createUser, isPending } = useCreateUser();

  if (!isOpen) return null;

  const handleClose = () => {
    // Reset state on close so next time it's fresh
    setFullName("");
    setUsername("");
    setEmail("");
    setCreatedPassword(null);
    setCopied(false);
    onClose();
  };

  const handleSubmit = async () => {
    if (!fullName || !username || !email) {
       toast.error(t('fillAllFields'));
       return;
    }
    try {
      const res = await createUser({
         fullName,
         username,
         email,
         roleName: role
      } as any);
      
      if (res && res.temporaryPassword) {
        setCreatedPassword(res.temporaryPassword);
      } else {
        toast.success(t('createUserSuccess'));
        handleClose();
      }
    } catch (err: any) {
      toast.error(err?.message || t('createUserError'));
    }
  };

  const handleCopy = async () => {
    if (createdPassword) {
      await navigator.clipboard.writeText(createdPassword);
      setCopied(true);
      toast.success(t('copied'));
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={handleClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[500px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col overflow-hidden max-h-[90vh]">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className={clsx("w-10 h-10 rounded-xl flex items-center justify-center", createdPassword ? "bg-emerald-500/10" : "bg-accent/10")}>
                {createdPassword ? (
                  <PiCheckCircle size={20} className="text-emerald-500" />
                ) : (
                  <PiUserPlus size={20} className="text-accent" />
                )}
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">
                {createdPassword ? t('userCreated') : t('addUser')}
              </h2>
            </div>
            <button onClick={handleClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          {createdPassword ? (
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
              <div className="text-center space-y-2">
                <p className="text-text-secondary text-sm">{t('passwordNote')}</p>
              </div>
              
              <div className="bg-surface-input border border-surface-border rounded-2xl p-5 space-y-3">
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider text-center">
                  {t('temporaryPassword')}
                </label>
                <div className="flex items-center justify-center gap-3">
                  <code className="text-2xl font-mono font-bold text-accent tracking-widest bg-accent/10 px-4 py-2 rounded-xl select-all">
                    {createdPassword}
                  </code>
                  <button 
                    onClick={handleCopy}
                    className="w-12 h-12 flex items-center justify-center rounded-xl bg-surface-card border border-surface-border text-text-secondary hover:text-accent hover:border-accent/30 trans-all group"
                    title={t('copyPassword')}
                  >
                    {copied ? <PiCheck size={24} className="text-emerald-500" /> : <PiCopy size={24} className="group-hover:scale-110 trans-all" />}
                  </button>
                </div>
              </div>
              
              <div className="flex justify-center pt-2">
                <button 
                  onClick={handleClose}
                  className="px-8 py-3 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover"
                >
                  {t('done')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {t('role')}
                  </label>
                  <div className="flex gap-3">
                    <button 
                      onClick={() => setRole('student')}
                      className={clsx("flex-1 py-2.5 rounded-xl text-sm font-semibold border trans-all", role === 'student' ? "bg-accent/10 border-accent/20 text-accent" : "border-surface-border text-text-secondary hover:bg-surface-input")}
                    >
                      {tAdmin('student')}
                    </button>
                    <button 
                      onClick={() => setRole('lecturer')}
                      className={clsx("flex-1 py-2.5 rounded-xl text-sm font-semibold border trans-all", role === 'lecturer' ? "bg-accent/10 border-accent/20 text-accent" : "border-surface-border text-text-secondary hover:bg-surface-input")}
                    >
                      {tAdmin('lecturer')}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {tAdmin('fullName')}
                  </label>
                  <div className="relative">
                    <PiUser className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} placeholder={t('fullNamePlaceholder')} className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {role === 'lecturer' ? t('lecturerId') : t('studentId')}
                  </label>
                  <div className="relative">
                    <PiIdentificationBadge className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder={t('idPlaceholder')} className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    Email
                  </label>
                  <div className="relative">
                    <PiEnvelopeSimple className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email@eiu.edu.vn" className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0">
                <button onClick={handleClose} disabled={isPending} className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all disabled:opacity-50">
                  {t('cancel')}
                </button>
                <button onClick={handleSubmit} disabled={isPending} className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 disabled:opacity-50" style={{ background: "linear-gradient(135deg, #10b981, #059669)", boxShadow: "0 4px 15px rgba(16, 185, 129, 0.3)" }}>
                  <PiFloppyDisk size={18} />
                  {isPending ? t('adding') : t('add')}
                </button>
              </div>
            </>
          )}
          
        </div>
      </div>
    </>
  );
}
