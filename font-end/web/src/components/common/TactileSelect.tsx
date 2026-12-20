import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface TactileSelectOption<T extends string | number> {
  value: T;
  label: string;
}

export interface TactileSelectProps<T extends string | number> {
  value: T;
  options: ReadonlyArray<TactileSelectOption<T>>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
}

export function TactileSelect<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'md',
  align = 'left',
  className = '',
}: TactileSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const isSmall = size === 'sm';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 border-2 font-extrabold transition ${
          isSmall
            ? 'rounded-xl px-3 py-1.5 text-xs'
            : 'rounded-2xl px-3.5 py-2.5 text-sm'
        } ${
          open
            ? 'border-[#1CB0F6] bg-white text-[#0284C7] ring-4 ring-sky-100'
            : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-white'
        }`}
      >
        <span className="truncate">{selected?.label ?? String(value)}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#0284C7]' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className={`sidebar-scroll absolute top-full z-50 mt-1.5 max-h-60 min-w-full overflow-y-auto rounded-2xl border-2 border-[#E5E5E5] border-b-4 bg-white p-1.5 shadow-xl ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={String(opt.value)} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-left font-extrabold transition ${
                    isSmall ? 'text-xs' : 'text-sm'
                  } ${
                    active
                      ? 'bg-[#DDF4FF] text-[#0284C7]'
                      : 'text-slate-700 hover:bg-[#DDF4FF]/60 hover:text-[#0284C7]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#0284C7]" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
