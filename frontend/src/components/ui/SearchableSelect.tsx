'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { PiCaretDown, PiMagnifyingGlass, PiSpinner, PiCheck } from 'react-icons/pi';

export interface SelectOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  onSearchChange?: (searchValue: string) => void;
  isLoading?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  className?: string;
  icon?: React.ReactNode;
}

export default function SearchableSelect({
  options,
  value,
  onChange,
  onSearchChange,
  isLoading = false,
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  className = '',
  icon,
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    width: 0,
    placeAbove: false,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updateCoords = useCallback(() => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const dropdownHeight = 280;
      const spaceBelow = window.innerHeight - rect.bottom;
      const placeAbove = spaceBelow < dropdownHeight && rect.top > dropdownHeight;

      setCoords({
        top: placeAbove ? rect.top - 6 : rect.bottom + 6,
        left: rect.left,
        width: rect.width,
        placeAbove,
      });
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      updateCoords();
      window.addEventListener('resize', updateCoords);
      window.addEventListener('scroll', updateCoords, true);
      return () => {
        window.removeEventListener('resize', updateCoords);
        window.removeEventListener('scroll', updateCoords, true);
      };
    }
  }, [isOpen, updateCoords]);

  // Debounce search internally before calling API
  useEffect(() => {
    if (onSearchChange) {
      const timeoutId = setTimeout(() => {
        onSearchChange(searchTerm);
      }, 300);
      return () => clearTimeout(timeoutId);
    }
  }, [searchTerm, onSearchChange]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  const currentTheme = typeof document !== 'undefined'
    ? document.documentElement.getAttribute('data-theme') || document.querySelector('[data-theme]')?.getAttribute('data-theme') || 'light'
    : 'light';

  const dropdownMenu = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={dropdownRef}
          data-theme={currentTheme}
          initial={{ opacity: 0, y: coords.placeAbove ? 8 : -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: coords.placeAbove ? 8 : -8, scale: 0.98 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            top: coords.placeAbove ? 'auto' : `${coords.top}px`,
            bottom: coords.placeAbove ? `${window.innerHeight - coords.top}px` : 'auto',
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            zIndex: 9999,
          }}
          className={`rounded-xl bg-surface-card p-2 shadow-2xl shadow-black/40 border border-surface-border max-h-72 overflow-hidden flex flex-col backdrop-blur-md ${currentTheme === 'dark' ? 'dark-theme' : ''}`}
        >
          {/* Search Input */}
          <div className="relative mb-2 shrink-0">
            <PiMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={16} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-surface-input border border-surface-border rounded-lg pl-9 pr-3 py-2 text-sm text-text-primary outline-none focus:border-accent"
              autoFocus
            />
          </div>

          {/* Options List */}
          <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-1">
            {isLoading ? (
              <div className="p-3 text-center text-sm text-text-muted flex items-center justify-center gap-2">
                <PiSpinner className="animate-spin" />
                Loading...
              </div>
            ) : options.length === 0 ? (
              <div className="p-3 text-center text-sm text-text-muted">
                No results found.
              </div>
            ) : (
              options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                    setSearchTerm('');
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-[14px] font-medium rounded-lg transition-colors ${
                    value === option.value
                      ? 'bg-accent/10 text-accent font-semibold'
                      : 'text-text-primary hover:bg-surface-input'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {value === option.value && <PiCheck size={16} className="shrink-0" />}
                </button>
              ))
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          updateCoords();
          setIsOpen(!isOpen);
        }}
        className={`flex w-full h-[46px] items-center justify-between gap-2 appearance-none bg-surface-input border border-surface-border rounded-xl ${icon ? 'pl-11 pr-4' : 'px-4'} text-[14px] text-text-primary outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-all shadow-sm`}
      >
        {icon && (
          <div className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted">
            {icon}
          </div>
        )}
        <span className={`truncate ${!selectedOption ? 'text-text-muted' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          className="ml-auto flex items-center"
        >
          {isLoading && !isOpen ? (
            <PiSpinner className="w-4 h-4 text-text-muted animate-spin shrink-0 mr-2" />
          ) : null}
          <PiCaretDown className="w-4 h-4 text-text-muted shrink-0" />
        </motion.div>
      </button>

      {mounted && typeof document !== 'undefined' ? createPortal(dropdownMenu, document.body) : null}
    </div>
  );
}
