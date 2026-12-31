import { useState, useMemo, useRef, useEffect, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ArrowRight } from 'lucide-react';
import { tools } from '../../data/tools';
import { getStudioCategoryForTool } from '../../data/sonupixCategories';
import { prefetchToolChunk } from '../../utils/toolPrefetch';

export interface SonuPixSearchProps {
  placeholder?: string;
  size?: 'sm' | 'lg';
  autoFocus?: boolean;
  onSelectTool?: (toolId: string) => void;
  className?: string;
  value?: string;
  onChange?: (val: string) => void;
}

export default function SonuPixSearch({
  placeholder = `Search ${tools.length} photo, PDF & creative tools...`,
  size = 'lg',
  autoFocus = false,
  onSelectTool,
  className = '',
  value: controlledValue,
  onChange: controlledOnChange,
}: SonuPixSearchProps) {
  const [internalQuery, setInternalQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const query = controlledValue !== undefined ? controlledValue : internalQuery;
  const setQuery = (val: string) => {
    if (controlledOnChange) controlledOnChange(val);
    else setInternalQuery(val);
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return tools
      .filter((t) => {
        const studioCat = getStudioCategoryForTool(t);
        const hay = `${t.n} ${t.d} ${t.c} ${studioCat.name} ${t.id.replace(/-/g, ' ')}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      })
      .slice(0, 12);
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [results.length]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const handleSelect = (toolId: string) => {
    setIsOpen(false);
    setQuery('');
    if (onSelectTool) {
      onSelectTool(toolId);
    } else {
      navigate(`/${toolId}`);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSelect(results[activeIndex].id);
    }
  };

  return (
    <div ref={wrapperRef} className={`relative w-full ${className}`}>
      <div className="relative">
        <Search
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-text-muted ${
            size === 'lg' ? 'left-4 w-4.5 h-4.5' : 'left-3 w-4 h-4'
          }`}
        />
        <input
          type="text"
          value={query}
          autoFocus={autoFocus}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Search SonuPix tools"
          role="combobox"
          aria-expanded={isOpen && query.trim().length > 0}
          aria-autocomplete="list"
          className={`w-full bg-surface border border-border hover:border-border-hover focus:border-accent text-text-primary placeholder:text-text-muted transition-colors focus:outline-none focus:ring-2 focus:ring-accent/30 ${
            size === 'lg'
              ? 'h-12 sm:h-13 pl-11 pr-10 rounded-xl text-sm sm:text-[15px] shadow-sm'
              : 'h-9.5 pl-9 pr-8 rounded-lg text-xs sm:text-sm'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setIsOpen(false);
            }}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-secondary cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen && query.trim().length > 0 && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-2 bg-surface border border-border rounded-2xl shadow-2xl shadow-black/40 max-h-[380px] overflow-y-auto z-[120] p-1.5"
        >
          {results.length > 0 ? (
            results.map((tool, idx) => {
              const studioCat = getStudioCategoryForTool(tool);
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={tool.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => {
                    setActiveIndex(idx);
                    prefetchToolChunk(tool.id, tool.c);
                  }}
                  onClick={() => handleSelect(tool.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-accent/15 text-text-primary' : 'hover:bg-bg-secondary text-text-primary'
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg bg-bg-secondary border border-border/70 flex items-center justify-center text-base shrink-0">
                    {tool.i}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{tool.n}</div>
                    <div className="text-xs text-text-muted truncate">{tool.d}</div>
                  </div>
                  <div className="hidden sm:flex items-center gap-2 shrink-0 text-[11px] font-medium text-text-muted">
                    <span>{studioCat.shortName}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-text-muted" />
                  </div>
                </button>
              );
            })
          ) : (
            <div className="py-6 px-4 text-center text-sm text-text-muted">
              No tools matched &ldquo;{query.trim()}&rdquo;.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
