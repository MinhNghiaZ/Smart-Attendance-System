'use client';

import { useMemo } from 'react';
import { PiClock, PiCaretDown } from 'react-icons/pi';

export const STANDARD_TIME_OPTIONS: string[] = (() => {
  const list: string[] = [];
  for (let h = 6; h <= 22; h++) {
    for (let m = 0; m < 60; m += 15) {
      if (h === 22 && m > 0) break;
      const hh = String(h).padStart(2, '0');
      const mm = String(m).padStart(2, '0');
      list.push(`${hh}:${mm}`);
    }
  }
  return list;
})();

interface TimeSelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  showClock?: boolean;
  disabled?: boolean;
  required?: boolean;
}

export default function TimeSelect({
  value,
  onChange,
  placeholder = '--:--',
  className = '',
  showClock = true,
  disabled = false,
  required = false,
}: TimeSelectProps) {
  const options = useMemo(() => {
    if (value && !STANDARD_TIME_OPTIONS.includes(value)) {
      return [...STANDARD_TIME_OPTIONS, value].sort();
    }
    return STANDARD_TIME_OPTIONS;
  }, [value]);

  return (
    <div className="relative w-full">
      {showClock && (
        <PiClock
          size={18}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
        />
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        required={required}
        className={`w-full bg-surface-input border border-surface-border rounded-xl py-3 text-sm font-mono font-bold text-text-primary outline-none focus:border-accent trans-all appearance-none cursor-pointer ${
          showClock ? 'pl-11 pr-10' : 'pl-3 pr-8'
        } ${!value ? 'text-text-muted' : ''} ${className}`}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((t) => (
          <option key={t} value={t} className="bg-surface-card text-text-primary font-mono py-1">
            {t}
          </option>
        ))}
      </select>
      <PiCaretDown
        size={14}
        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
      />
    </div>
  );
}
