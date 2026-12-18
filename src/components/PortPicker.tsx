import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MapPin, Search } from 'lucide-react';
import { MAJOR_PORTS } from '../data/ports';
import type { PortOption } from '../shared/types';

interface PortPickerProps {
  label: string;
  code: string;
  name: string;
  placeholder?: string;
  onSelect: (code: string, name: string) => void;
}

export const PortPicker: React.FC<PortPickerProps> = ({
  label,
  code,
  name,
  placeholder = 'Search port, city, or UN/LOCODE...',
  onSelect,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filtered = useMemo<PortOption[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return MAJOR_PORTS.slice(0, 40);
    return MAJOR_PORTS.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        (p.region ?? '').toLowerCase().includes(q)
    ).slice(0, 40);
  }, [search]);

  const customCodeCandidate = useMemo(() => {
    const upper = search.trim().toUpperCase();
    if (/^[A-Z]{5}$/.test(upper) && !filtered.some((p) => p.code === upper)) {
      return upper;
    }
    return null;
  }, [search, filtered]);

  const openDropdown = () => {
    setOpen(true);
    setSearch('');
    setHighlightIdx(0);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handlePick = (portCode: string, portLabel: string) => {
    onSelect(portCode, portLabel);
    setOpen(false);
    setSearch('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlightIdx]) {
        const p = filtered[highlightIdx];
        handlePick(p.code, `${p.name}, ${p.country}`);
      } else if (customCodeCandidate) {
        handlePick(customCodeCandidate, customCodeCandidate);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-xs font-medium text-slate-700 mb-1.5">
        {label}
      </label>

      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openDropdown())}
        aria-expanded={open}
        className={`w-full h-10 px-3 flex items-center justify-between gap-2 text-left bg-white border rounded-md transition-colors ${
          open
            ? 'border-sky-600 ring-2 ring-sky-600/20'
            : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="font-mono text-xs font-semibold text-sky-800 shrink-0">
            {code || '-----'}
          </span>
          <span className="text-slate-300 shrink-0">·</span>
          <span className="text-xs text-slate-700 truncate">
            {name || 'Select port'}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setHighlightIdx(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className="w-full text-xs bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100">
            {filtered.map((port, idx) => {
              const selected = port.code === code;
              const highlighted = idx === highlightIdx;
              return (
                <li key={port.code}>
                  <button
                    type="button"
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => handlePick(port.code, `${port.name}, ${port.country}`)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-3 text-left text-xs transition-colors ${
                      highlighted
                        ? 'bg-sky-50 text-slate-950'
                        : selected
                          ? 'bg-slate-50 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {port.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {port.country}
                        {port.region ? ` · ${port.region}` : ''}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-sky-800 shrink-0">
                      {port.code}
                    </span>
                  </button>
                </li>
              );
            })}

            {customCodeCandidate && (
              <li>
                <button
                  type="button"
                  onClick={() => handlePick(customCodeCandidate, customCodeCandidate)}
                  className="w-full px-3 py-2.5 flex items-center justify-between text-xs bg-sky-50 text-sky-900 hover:bg-sky-100"
                >
                  <span>Use custom UN/LOCODE</span>
                  <span className="font-mono font-semibold">{customCodeCandidate}</span>
                </button>
              </li>
            )}

            {filtered.length === 0 && !customCodeCandidate && (
              <li className="px-3 py-4 text-center text-xs text-slate-500">
                No matching port found. Enter any valid 5-letter UN/LOCODE (e.g., CNSHA).
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
