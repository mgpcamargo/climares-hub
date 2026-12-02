import React from 'react';
import {
  BookOpen,
  Compass,
  Globe2,
  MessageSquare,
  Moon,
  Network,
  Search,
  Sun,
  Users,
} from 'lucide-react';
import { UI } from '../i18n';
import { HubView, Lang } from '../types';

interface HeaderProps {
  activeView: HubView;
  onChangeView: (v: HubView) => void;
  lang: Lang;
  onChangeLang: (l: Lang) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  memberCount: number;
  paperCount: number;
  muralCount: number;
  onOpenCommandPalette: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onChangeView,
  lang,
  onChangeLang,
  darkMode,
  onToggleDark,
  memberCount,
  paperCount,
  muralCount,
  onOpenCommandPalette,
}) => {
  const t = UI[lang];

  const navItems: {
    id: HubView;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { id: 'overview', label: t.nav.overview, icon: <Compass className="w-3.5 h-3.5" /> },
    { id: 'graph', label: t.nav.graph, icon: <Network className="w-3.5 h-3.5" /> },
    { id: 'map', label: t.nav.map, icon: <Globe2 className="w-3.5 h-3.5" /> },
    { id: 'people', label: t.nav.people, icon: <Users className="w-3.5 h-3.5" />, badge: memberCount },
    { id: 'commons', label: t.nav.commons, icon: <BookOpen className="w-3.5 h-3.5" />, badge: paperCount },
    { id: 'mural', label: t.nav.mural, icon: <MessageSquare className="w-3.5 h-3.5" />, badge: muralCount },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F6F6F2]/90 dark:bg-[#060A0F]/90 backdrop-blur-xl border-b border-slate-900/[0.08] dark:border-white/[0.08] transition-colors">
      <div className="max-w-[1600px] mx-auto px-4 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-y-2 gap-x-3">
        {/* Brand Masthead */}
        <button
          onClick={() => onChangeView('overview')}
          className="flex items-center gap-2.5 group text-left cursor-pointer shrink-0"
        >
          <div className="relative w-9 h-9 rounded-full bg-white dark:bg-slate-900 p-0.5 ring-1 ring-slate-900/10 dark:ring-white/15 shadow-xs overflow-hidden group-hover:ring-teal-500/60 transition">
            <img
              src="./climares-logo.png"
              alt="CLIMARES"
              className="w-full h-full rounded-full object-contain"
            />
          </div>
          <div className="leading-none">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display font-extrabold text-[15px] tracking-tight text-slate-950 dark:text-white">
                CLIMARES
              </span>
              <span className="text-[10px] font-mono-code uppercase tracking-widest text-teal-700 dark:text-teal-400 font-semibold">
                Observatório
              </span>
            </div>
            <p className="text-[10px] font-mono-code text-slate-500 dark:text-slate-400 mt-1 hidden 2xl:block">
              {t.brandSubtitle}
            </p>
          </div>
        </button>

        {/* Primary Navigation — Full-width wrapped row on mobile/tablet, centered inline on lg+ */}
        <nav className="order-3 lg:order-2 w-full lg:w-auto flex flex-wrap items-center gap-1 pt-1.5 lg:pt-0 border-t lg:border-t-0 border-slate-900/[0.06] dark:border-white/[0.06]">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeView(item.id)}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`text-[10px] font-mono-code px-1.5 py-0.2 rounded ${
                      active
                        ? 'bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-900'
                        : 'bg-slate-900/[0.06] dark:bg-white/[0.07] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Command Palette Trigger + Theme + Language */}
        <div className="order-2 lg:order-3 flex items-center gap-2 shrink-0">
          <button
            onClick={onOpenCommandPalette}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] hover:border-teal-500/50 text-xs text-slate-500 dark:text-slate-400 transition cursor-pointer"
            title={`${t.searchShortcut} (⌘K / Ctrl+K)`}
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden xl:inline text-[11px]">{t.searchShortcut}</span>
            <kbd className="hidden sm:inline-block px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 font-mono-code text-[10px] text-slate-500 dark:text-slate-300">
              ⌘K
            </kbd>
          </button>

          <button
            onClick={onToggleDark}
            className="p-1.5 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition cursor-pointer"
            title={darkMode ? 'Modo Claro / Light' : 'Modo Escuro / Dark'}
            aria-label="Alternar tema"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <div
            className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] p-0.5 text-[10px] font-mono-code font-bold"
            role="group"
          >
            <button
              onClick={() => onChangeLang('pt')}
              className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                lang === 'pt'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              PT
            </button>
            <button
              onClick={() => onChangeLang('en')}
              className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                lang === 'en'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
