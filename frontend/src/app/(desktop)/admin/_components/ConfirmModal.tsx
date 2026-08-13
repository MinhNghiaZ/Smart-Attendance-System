"use client";
import { PiWarningCircle, PiTrash, PiShieldSlash, PiX } from 'react-icons/pi';
import { useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';

export type ConfirmActionType = 'delete' | 'lock' | 'warning';

interface Props {
  isOpen: boolean;
  title: string;
  message: string;
  type?: ConfirmActionType;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
}

export default function ConfirmModal({
  isOpen, title, message, type = 'warning',
  onConfirm, onCancel, confirmText, cancelText
}: Props) {
  const tCommon = useTranslations('Common');
  const [isPending, setIsPending] = useState(false);

  if (!isOpen) return null;

  const handleConfirmClick = async () => {
    setIsPending(true);
    try {
      await onConfirm();
    } finally {
      setIsPending(false);
    }
  };

  const Icon = type === 'delete' ? PiTrash : type === 'lock' ? PiShieldSlash : PiWarningCircle;
  const colorClass = type === 'delete' || type === 'lock' ? 'text-red-500' : 'text-amber-500';
  const bgClass = type === 'delete' || type === 'lock' ? 'bg-red-500/10' : 'bg-amber-500/10';
  const btnClass = type === 'delete' || type === 'lock' 
    ? 'bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/30'
    : 'bg-amber-500 hover:bg-amber-600 text-white shadow-lg shadow-amber-500/30';

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[110] animate-fade-in" onClick={onCancel} />
      
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[400px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in overflow-hidden">
          <div className="p-6">
            <div className="flex gap-4">
              <div className={clsx("w-12 h-12 rounded-2xl flex items-center justify-center shrink-0", bgClass)}>
                <Icon size={24} className={colorClass} />
              </div>
              <div className="pt-1">
                <h3 className="font-heading text-lg font-bold text-text-primary">{title}</h3>
                <p className="text-sm text-text-secondary mt-1">{message}</p>
              </div>
            </div>
          </div>
          
          <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border">
            <button 
              onClick={onCancel}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all"
            >
              {cancelText || tCommon("cancel")}
            </button>
            <button 
              onClick={handleConfirmClick}
              disabled={isPending}
              className={clsx("px-5 py-2 rounded-xl text-sm font-semibold trans-all hover:-translate-y-0.5 active:translate-y-0", btnClass, isPending && "opacity-50 cursor-not-allowed")}
            >
              {isPending ? tCommon("loading", { defaultValue: "Loading..." }) : (confirmText || tCommon("confirm"))}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
