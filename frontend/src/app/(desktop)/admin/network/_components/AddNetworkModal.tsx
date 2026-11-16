'use client';

import { useState } from 'react';
import { PiX, PiPlus, PiFloppyDisk, PiWifiHigh, PiGlobeHemisphereWest, PiSpinner } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useCreateNetwork } from '@/lib/api/hooks/network';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function AddNetworkModal({ isOpen, onClose }: Props) {
  const t = useTranslations('Admin.AddNetworkModal');
  const [networkName, setNetworkName] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [description, setDescription] = useState('');

  const createNetworkMutation = useCreateNetwork();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ipAddress.trim()) {
      toast.error(t('errorCidr'));
      return;
    }

    try {
      await createNetworkMutation.mutateAsync({
        networkName: networkName.trim() || undefined,
        ipAddress: ipAddress.trim(),
        description: description.trim() || undefined,
      });
      toast.success(t('createSuccess'));
      setNetworkName('');
      setIpAddress('');
      setDescription('');
      onClose();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string };
      toast.error(
        e.response?.data?.error?.message ||
        e.response?.data?.message ||
        e.message ||
        t('createError')
      );
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={onClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[500px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col overflow-hidden max-h-[90vh]">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiPlus size={20} className="text-accent" />
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{t('title')}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('networkName')}
                </label>
                <div className="relative">
                  <PiWifiHigh className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="text"
                    value={networkName}
                    onChange={e => setNetworkName(e.target.value)}
                    placeholder={t('networkNamePlaceholder')}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('ipAddress')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiGlobeHemisphereWest className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="text"
                    required
                    value={ipAddress}
                    onChange={e => setIpAddress(e.target.value)}
                    placeholder={t('ipAddressPlaceholder')}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all font-mono"
                  />
                </div>
                <p className="text-xs text-text-muted mt-1.5">{t('ipAddressHint')}</p>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('description')}
                </label>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder={t('descriptionPlaceholder')}
                  className="w-full bg-surface-input border border-surface-border rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all resize-none h-24"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={createNetworkMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {createNetworkMutation.isPending ? (
                  <PiSpinner className="animate-spin" size={18} />
                ) : (
                  <PiFloppyDisk size={18} />
                )}
                {t('save')}
              </button>
            </div>
          </form>
          
        </div>
      </div>
    </>
  );
}
