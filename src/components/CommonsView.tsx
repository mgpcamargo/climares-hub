import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Database,
  Filter,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { AXES, AXIS_MAP } from '../data/axes';
import { COMMONS_ITEMS } from '../data/commonsData';
import { IndexedPublication } from '../engine/bridgeEngine';
import { UI } from '../i18n';
import { AxisId, Lang, Researcher } from '../types';
import { ResearcherAvatar } from './ResearcherAvatar';

interface CommonsViewProps {
  researchers: Researcher[];
  masterPapers: IndexedPublication[];
  lang: Lang;
  initialAxisFilter?: AxisId | 'all';
  onSelectResearcher: (id: string) => void;
}

export const CommonsView: React.FC<CommonsViewProps> = ({
  researchers,
  masterPapers,
  lang,
  initialAxisFilter = 'all',
  onSelectResearcher,
}) => {
  const t = UI[lang].commons;
  const [subTab, setSubTab] = useState<'papers' | 'tools'>('papers');
  const [query, setQuery] = useState('');
  const [axisFilter, setAxisFilter] = useState<AxisId | 'all'>(initialAxisFilter);
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
  const [crossOnly, setCrossOnly] = useState(false);

  useEffect(() => {
    setAxisFilter(initialAxisFilter);
  }, [initialAxisFilter]);

  const rById = useMemo(() => new Map(researchers.map((r) => [r.id, r])), [researchers]);

  const yearCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of masterPapers) {
      if (p.year >= 2020 && p.year <= 2026) {
        map.set(p.year, (map.get(p.year) || 0) + 1);
      }
    }
    return [2020, 2021, 2022, 2023, 2024, 2025, 2026].map((yr) => ({
      year: yr,
      count: map.get(yr) || 0,
    }));
  }, [masterPapers]);

  const maxYearCount = useMemo(
    () => Math.max(1, ...yearCounts.map((y) => y.count)),
    [yearCounts]
  );

  const filteredPapers = useMemo(() => {
    const q = query
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    return masterPapers.filter((p) => {
      if (axisFilter !== 'all' && !p.axes.includes(axisFilter)) return false;
      if (yearFilter !== 'all' && p.year !== yearFilter) return false;
      if (crossOnly && !p.crossAxis) return false;
      if (q) {
        const hay = `${p.title} ${p.journal} ${p.doi || ''} ${p.authors
          .map((a) => a.name)
          .join(' ')}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [masterPapers, axisFilter, yearFilter, crossOnly, query]);

  const filteredTools = useMemo(() => {
    return COMMONS_ITEMS.filter((item) => {
      if (
        axisFilter !== 'all' &&
        item.axisId !== axisFilter &&
        !item.relatedAxes.includes(axisFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [axisFilter]);

  return (
    <div className="space-y-4">
      {/* Sub-navigation + Axis Filter */}
      <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#060A0F] p-1 border border-slate-900/[0.06] dark:border-white/[0.06]">
            <button
              onClick={() => setSubTab('papers')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                subTab === 'papers'
                  ? 'bg-white dark:bg-[#141E2B] text-slate-950 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-teal-500" />
              {t.tabPapers}
              <span className="font-mono-code text-[10px] opacity-75">{masterPapers.length}</span>
            </button>
            <button
              onClick={() => setSubTab('tools')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                subTab === 'tools'
                  ? 'bg-white dark:bg-[#141E2B] text-slate-950 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 text-amber-500" />
              {t.tabTools}
              <span className="font-mono-code text-[10px] opacity-75">{COMMONS_ITEMS.length}</span>
            </button>
          </div>

          {subTab === 'papers' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setCrossOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  crossOnly
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'border-slate-900/15 dark:border-white/15 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                {t.onlyCrossAxis}
              </button>

              <select
                value={yearFilter}
                onChange={(e) =>
                  setYearFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="text-xs font-mono-code font-semibold bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">{t.allYears}</option>
                {[2026, 2025, 2024, 2023, 2022, 2021, 2020].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 11-Axis Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <button
            onClick={() => setAxisFilter('all')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
              axisFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent'
                : 'border-slate-900/[0.08] dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
            }`}
          >
            {UI[lang].people.allAxes}
          </button>
          {AXES.map((ax) => {
            const active = axisFilter === ax.id;
            return (
              <button
                key={ax.id}
                onClick={() => setAxisFilter(active ? 'all' : ax.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'border-slate-900/[0.08] dark:border-white/[0.08] text-slate-600 dark:text-slate-300'
                }`}
                style={active ? { backgroundColor: ax.color, borderColor: ax.color } : undefined}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: active ? '#fff' : ax.color }}
                />
                <span className="font-mono-code font-bold">{ax.code}</span>
                <span>{ax.shortName[lang]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {subTab === 'papers' ? (
        <div className="space-y-4">
          {/* Search + Temporal Histogram Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 flex items-center gap-3">
              <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPapers}
                className="flex-1 bg-transparent text-xs sm:text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <span className="text-xs font-mono-code text-slate-400 shrink-0 pr-1">
                {filteredPapers.length} {lang === 'pt' ? 'artigos' : 'papers'}
              </span>
            </div>

            {/* Interactive Year Sparkbars */}
            <div className="lg:col-span-4 bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] px-4 py-2.5 flex items-end justify-between gap-1.5">
              {yearCounts.map((yc) => {
                const isSel = yearFilter === yc.year;
                const hPct = Math.max(16, Math.round((yc.count / maxYearCount) * 34));
                return (
                  <button
                    key={yc.year}
                    onClick={() => setYearFilter(isSel ? 'all' : yc.year)}
                    className="flex-1 flex flex-col items-center gap-1 group cursor-pointer"
                    title={`${yc.year}: ${yc.count} obras`}
                  >
                    <div
                      className={`w-full rounded-t transition-all ${
                        isSel
                          ? 'bg-teal-500'
                          : 'bg-slate-300 dark:bg-slate-700 group-hover:bg-teal-500/70'
                      }`}
                      style={{ height: `${hPct}px` }}
                    />
                    <span className="text-[9px] font-mono-code text-slate-500 dark:text-slate-400">
                      ’{String(yc.year).slice(2)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bibliography List */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredPapers.slice(0, 80).map((p) => (
              <article
                key={p.id}
                className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] hover:border-teal-500/50 transition p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {p.axes.map((axId) => (
                        <span
                          key={axId}
                          className="px-1.5 py-0.2 rounded text-[10px] font-mono-code font-bold text-white"
                          style={{ backgroundColor: AXIS_MAP[axId].color }}
                        >
                          {AXIS_MAP[axId].code}
                        </span>
                      ))}
                      {p.crossAxis && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-mono-code font-semibold bg-teal-500/12 text-teal-700 dark:text-teal-300">
                          Inter-Eixos
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono-code text-slate-400 shrink-0">
                      {p.year}
                    </span>
                  </div>

                  <h3 className="font-display font-bold text-xs sm:text-sm text-slate-950 dark:text-white leading-snug">
                    {p.doi ? (
                      <a
                        href={p.doi}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-teal-500 inline-flex items-start gap-1"
                      >
                        <span>{p.title}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                      </a>
                    ) : (
                      p.title
                    )}
                  </h3>

                  <div className="text-[11px] font-mono-code text-slate-500 dark:text-slate-400 truncate">
                    {p.journal}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center gap-1.5">
                  {p.authors.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => onSelectResearcher(a.id)}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-900/[0.03] dark:bg-white/[0.04] hover:bg-teal-500/15 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: AXIS_MAP[a.primaryAxis].color }}
                      />
                      {a.name}
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : (
        /* COMMONS TOOLS, MODELS & DATASETS CATALOG */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredTools.map((item) => {
            const ax = AXIS_MAP[item.axisId];
            const stewards = item.stewardIds
              .map((id) => rById.get(id))
              .filter((x): x is Researcher => Boolean(x));

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] hover:border-teal-500/50 transition p-5 flex flex-col justify-between gap-4 relative overflow-hidden"
              >
                <div
                  className="absolute top-0 left-0 right-0 h-1"
                  style={{ backgroundColor: ax.color }}
                />

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-mono-code font-bold text-white"
                        style={{ backgroundColor: ax.color }}
                      >
                        {ax.code}
                      </span>
                      <span className="text-[10px] font-mono-code uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300">
                        {item.kind}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono-code text-slate-400">{item.unit}</span>
                  </div>

                  <h3 className="font-display font-bold text-sm sm:text-base text-slate-950 dark:text-white leading-snug">
                    {item.title[lang]}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.summary[lang]}
                  </p>

                  <div className="flex flex-wrap gap-1 pt-1">
                    {item.tags.map((tg) => (
                      <span
                        key={tg}
                        className="text-[10px] font-mono-code px-2 py-0.5 rounded bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
                      >
                        {tg.trim()}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-900/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="flex -space-x-1.5 shrink-0">
                      {stewards.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => onSelectResearcher(s.id)}
                          title={s.name}
                          className="cursor-pointer hover:z-10"
                        >
                          <ResearcherAvatar researcher={s} size="xs" />
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {stewards.map((s) => s.name.split(' ')[0]).join(', ')}
                    </span>
                  </div>

                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 shrink-0"
                    >
                      {lang === 'pt' ? 'Acessar' : 'Open'} <ArrowUpRight className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono-code text-slate-400 shrink-0">
                      <Database className="w-3 h-3" />
                      {item.format?.trim()}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
