import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Globe2,
  Layers,
  Search,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { AXES, AXIS_MAP } from '../data/axes';
import { COMMONS_ITEMS } from '../data/commonsData';
import { STUDY_REGIONS } from '../data/regionsAndHazards';
import { IndexedPublication } from '../engine/bridgeEngine';
import { AxisId, HubView, Lang, Researcher } from '../types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  researchers: Researcher[];
  masterPapers: IndexedPublication[];
  lang: Lang;
  onSelectResearcher: (id: string) => void;
  onJumpToAxis: (axisId: AxisId) => void;
  onJumpToRegion: (regionId: string) => void;
  onChangeView: (v: HubView) => void;
}

interface PaletteResult {
  id: string;
  kind: 'axis' | 'person' | 'region' | 'tool' | 'paper';
  title: string;
  subtitle: string;
  badge?: string;
  badgeColor?: string;
  action: () => void;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  researchers,
  masterPapers,
  lang,
  onSelectResearcher,
  onJumpToAxis,
  onJumpToRegion,
  onChangeView,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const results = useMemo<PaletteResult[]>(() => {
    const q = norm(query.trim());
    const out: PaletteResult[] = [];

    // 1. Axes
    for (const ax of AXES) {
      const hay = norm(`${ax.code} ${ax.name.pt} ${ax.name.en} ${ax.leadPIs.join(' ')}`);
      if (!q || hay.includes(q)) {
        out.push({
          id: `ax-${ax.id}`,
          kind: 'axis',
          title: `${ax.code} — ${ax.name[lang]}`,
          subtitle: `${ax.leadPIs.join(' · ')} (${ax.hostUnits.join(', ')})`,
          badge: ax.code,
          badgeColor: ax.color,
          action: () => {
            onJumpToAxis(ax.id);
            onClose();
          },
        });
      }
    }

    // 2. Researchers
    for (const r of researchers) {
      const hay = norm(
        `${r.name} ${r.unit} ${r.institution} ${(r.empiricalTopics || []).join(' ')} ${r.methods.join(' ')}`
      );
      if (q ? hay.includes(q) : r.role === 'coordinator' || r.role === 'pi') {
        const ax = AXIS_MAP[r.primaryAxis];
        out.push({
          id: `r-${r.id}`,
          kind: 'person',
          title: r.name,
          subtitle: `${r.unit} (${r.institution})`,
          badge: ax.code,
          badgeColor: ax.color,
          action: () => {
            onSelectResearcher(r.id);
            onClose();
          },
        });
      }
    }

    // 3. Territories
    if (q) {
      for (const reg of STUDY_REGIONS) {
        const hay = norm(`${reg.name.pt} ${reg.name.en} ${reg.state} ${reg.biome.pt}`);
        if (hay.includes(q)) {
          out.push({
            id: `reg-${reg.id}`,
            kind: 'region',
            title: reg.name[lang],
            subtitle: `${reg.state} · ${reg.biome[lang]}`,
            badge: reg.state,
            badgeColor: '#0D9488',
            action: () => {
              onJumpToRegion(reg.id);
              onClose();
            },
          });
        }
      }

      // 4. Commons Tools
      for (const item of COMMONS_ITEMS) {
        const hay = norm(`${item.title.pt} ${item.title.en} ${item.tags.join(' ')} ${item.unit}`);
        if (hay.includes(q)) {
          out.push({
            id: `tool-${item.id}`,
            kind: 'tool',
            title: item.title[lang],
            subtitle: `${item.unit} · ${item.tags.join(', ')}`,
            badge: AXIS_MAP[item.axisId].code,
            badgeColor: AXIS_MAP[item.axisId].color,
            action: () => {
              onChangeView('commons');
              onClose();
            },
          });
        }
      }

      // 5. Verified Papers
      for (const p of masterPapers) {
        if (out.length >= 26) break;
        const hay = norm(`${p.title} ${p.journal} ${p.authors.map((a) => a.name).join(' ')}`);
        if (hay.includes(q)) {
          out.push({
            id: `pub-${p.id}`,
            kind: 'paper',
            title: p.title,
            subtitle: `${p.year} · ${p.journal} · ${p.authors.map((a) => a.name).join(', ')}`,
            badge: String(p.year),
            badgeColor: '#475569',
            action: () => {
              if (p.doi) window.open(p.doi, '_blank', 'noopener,noreferrer');
              else onChangeView('commons');
              onClose();
            },
          });
        }
      }
    }

    return out.slice(0, 18);
  }, [query, researchers, masterPapers, lang, onJumpToAxis, onSelectResearcher, onJumpToRegion, onChangeView, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (results.length ? (i + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        results[activeIndex].action();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, results, activeIndex, onClose]);

  if (!isOpen) return null;

  const iconFor = (k: PaletteResult['kind']) => {
    if (k === 'axis') return <Layers className="w-3.5 h-3.5 text-teal-500" />;
    if (k === 'person') return <User className="w-3.5 h-3.5 text-sky-500" />;
    if (k === 'region') return <Globe2 className="w-3.5 h-3.5 text-emerald-500" />;
    if (k === 'tool') return <Wrench className="w-3.5 h-3.5 text-amber-500" />;
    return <BookOpen className="w-3.5 h-3.5 text-slate-400" />;
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] p-4 bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-modal w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0B1118] border border-slate-900/15 dark:border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-900/[0.08] dark:border-white/[0.08]">
          <Search className="w-4 h-4 text-teal-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'pt'
                ? 'Buscar pesquisador, eixo (E01–E11), artigo, território ou ferramenta...'
                : 'Search researcher, axis (E01–E11), paper, territory, or tool...'
            }
            className="flex-1 bg-transparent text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 font-mono-code text-[10px] text-slate-500 dark:text-slate-300">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {lang === 'pt' ? 'Nenhum resultado encontrado.' : 'No matching items found.'}
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.action}
                  className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition cursor-pointer ${
                    active
                      ? 'bg-slate-900/[0.06] dark:bg-white/[0.08]'
                      : 'hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="shrink-0">{iconFor(item.kind)}</div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.badge && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono-code font-bold text-white"
                        style={{ backgroundColor: item.badgeColor || '#334155' }}
                      >
                        {item.badge}
                      </span>
                    )}
                    {item.kind === 'paper' && (
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
