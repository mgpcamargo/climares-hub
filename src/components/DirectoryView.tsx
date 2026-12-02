import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  LayoutGrid,
  List,
  Network,
  Search,
  X,
} from 'lucide-react';
import { AXES, AXIS_MAP } from '../data/axes';
import { REGION_MAP } from '../data/regionsAndHazards';
import { ROLE_LABELS, UI } from '../i18n';
import { AxisId, CollaborationEdge, Lang, Researcher } from '../types';
import { ResearcherAvatar } from './ResearcherAvatar';

interface DirectoryViewProps {
  researchers: Researcher[];
  edges: CollaborationEdge[];
  lang: Lang;
  initialAxisFilter?: AxisId | 'all';
  onSelectResearcher: (id: string) => void;
}

type RoleGroup = 'all' | 'leads' | 'associates' | 'fellows';
type SortBy = 'lead' | 'impact' | 'bridges' | 'name';

function formatCompact(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  researchers,
  edges,
  lang,
  initialAxisFilter = 'all',
  onSelectResearcher,
}) => {
  const t = UI[lang].people;
  const [query, setQuery] = useState('');
  const [axisFilter, setAxisFilter] = useState<AxisId | 'all'>(initialAxisFilter);
  const [roleGroup, setRoleGroup] = useState<RoleGroup>('all');
  const [instFilter, setInstFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortBy>('lead');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  useEffect(() => {
    setAxisFilter(initialAxisFilter);
  }, [initialAxisFilter]);

  const degreeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of edges) {
      map.set(e.source, (map.get(e.source) || 0) + 1);
      map.set(e.target, (map.get(e.target) || 0) + 1);
    }
    return map;
  }, [edges]);

  const axisCounts = useMemo(() => {
    const counts = {} as Record<AxisId, number>;
    for (const a of AXES) counts[a.id] = 0;
    for (const r of researchers) {
      counts[r.primaryAxis] = (counts[r.primaryAxis] || 0) + 1;
    }
    return counts;
  }, [researchers]);

  const institutions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of researchers) {
      counts.set(r.institution, (counts.get(r.institution) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, cnt]) => ({ name, cnt }));
  }, [researchers]);

  const filteredPeople = useMemo(() => {
    const q = query
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    const matches = researchers.filter((r) => {
      if (
        axisFilter !== 'all' &&
        r.primaryAxis !== axisFilter &&
        !r.secondaryAxes.includes(axisFilter)
      ) {
        return false;
      }
      if (instFilter !== 'all' && r.institution !== instFilter) return false;
      if (roleGroup === 'leads' && r.role !== 'coordinator' && r.role !== 'pi') return false;
      if (roleGroup === 'associates' && r.role !== 'associate') return false;
      if (
        roleGroup === 'fellows' &&
        !['postdoc', 'phd', 'msc', 'ic', 'tech'].includes(r.role)
      ) {
        return false;
      }

      if (q) {
        const hay = [
          r.name,
          r.institution,
          r.unit,
          r.city,
          ...(r.empiricalTopics || []),
          ...r.methods,
          ...r.publications.map((p) => p.title),
          ...r.regions.map((id) => REGION_MAP[id]?.shortName[lang] || id),
        ]
          .join(' ')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const roleRank = (role: Researcher['role']) =>
      role === 'coordinator' ? 4 : role === 'pi' ? 3 : role === 'associate' ? 2 : 1;

    return matches.sort((a, b) => {
      if (sortBy === 'impact') {
        return (b.citedByCount || 0) - (a.citedByCount || 0) || (b.worksCount || 0) - (a.worksCount || 0);
      }
      if (sortBy === 'bridges') {
        return (degreeMap.get(b.id) || 0) - (degreeMap.get(a.id) || 0) || (b.citedByCount || 0) - (a.citedByCount || 0);
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name, 'pt-BR');
      }
      // Default 'lead': primary match first if filtered by axis, then role rank, portrait, citations
      if (axisFilter !== 'all') {
        const aPri = a.primaryAxis === axisFilter ? 1 : 0;
        const bPri = b.primaryAxis === axisFilter ? 1 : 0;
        if (aPri !== bPri) return bPri - aPri;
      }
      return (
        roleRank(b.role) - roleRank(a.role) ||
        (b.photoUrl ? 1 : 0) - (a.photoUrl ? 1 : 0) ||
        a.primaryAxis - b.primaryAxis ||
        (b.citedByCount || 0) - (a.citedByCount || 0)
      );
    });
  }, [researchers, query, axisFilter, instFilter, roleGroup, sortBy, lang, degreeMap]);

  return (
    <div className="space-y-4">
      {/* 11-Axis Selector Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setAxisFilter('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
            axisFilter === 'all'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent shadow-2xs'
              : 'bg-white dark:bg-[#0B1118] text-slate-700 dark:text-slate-300 border-slate-900/[0.08] dark:border-white/[0.08] hover:border-slate-400'
          }`}
        >
          {t.allAxes} ({researchers.length})
        </button>
        {AXES.map((ax) => {
          const active = axisFilter === ax.id;
          return (
            <button
              key={ax.id}
              onClick={() => setAxisFilter(active ? 'all' : ax.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                active
                  ? 'text-white shadow-2xs'
                  : 'bg-white dark:bg-[#0B1118] text-slate-700 dark:text-slate-300 border-slate-900/[0.08] dark:border-white/[0.08] hover:border-slate-400'
              }`}
              style={active ? { backgroundColor: ax.color, borderColor: ax.color } : undefined}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: active ? '#fff' : ax.color }}
              />
              <span className="font-mono-code font-bold">{ax.code}</span>
              <span>{ax.shortName[lang]}</span>
              <span
                className={`text-[10px] font-mono-code px-1 rounded ${
                  active
                    ? 'bg-black/20 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
                }`}
              >
                {axisCounts[ax.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter, Sort & View Mode Toolbar */}
      <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[230px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-[#060A0F] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-500"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#060A0F] p-1 text-xs font-semibold">
            {(
              [
                { id: 'all', label: t.allRoles },
                { id: 'leads', label: t.leadsOnly },
                { id: 'associates', label: t.associatesOnly },
                { id: 'fellows', label: t.fellowsOnly },
              ] as const
            ).map((rg) => (
              <button
                key={rg.id}
                onClick={() => setRoleGroup(rg.id)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  roleGroup === rg.id
                    ? 'bg-white dark:bg-[#141E2B] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {rg.label}
              </button>
            ))}
          </div>

          <select
            value={instFilter}
            onChange={(e) => setInstFilter(e.target.value)}
            className="text-xs font-semibold bg-slate-50 dark:bg-[#060A0F] border border-slate-900/[0.08] dark:border-white/[0.08] rounded-xl px-2.5 py-2 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">{t.allInst}</option>
            {institutions.map((i) => (
              <option key={i.name} value={i.name}>
                {i.name} ({i.cnt})
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="text-xs font-semibold bg-slate-50 dark:bg-[#060A0F] border border-slate-900/[0.08] dark:border-white/[0.08] rounded-xl px-2.5 py-2 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="lead">{t.sortLead}</option>
            <option value="impact">{t.sortImpact}</option>
            <option value="bridges">{t.sortBridges}</option>
            <option value="name">{t.sortName}</option>
          </select>

          <div className="inline-flex rounded-xl border border-slate-900/[0.08] dark:border-white/[0.08] p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-400'
              }`}
              title="Cards"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-400'
              }`}
              title="Tabela"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'grid' ? (
        /* Editorial Card Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filteredPeople.map((r) => {
            const ax = AXIS_MAP[r.primaryAxis];
            const isLead = r.role === 'coordinator' || r.role === 'pi';
            const deg = degreeMap.get(r.id) || 0;
            const displayTopics =
              r.empiricalTopics && r.empiricalTopics.length > 0
                ? r.empiricalTopics.slice(0, 2)
                : r.methods.slice(0, 2);

            return (
              <div
                key={r.id}
                onClick={() => onSelectResearcher(r.id)}
                className="group bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] hover:border-teal-500/60 transition-all p-4 cursor-pointer flex flex-col justify-between relative overflow-hidden"
              >
                <div
                  className="absolute top-0 left-0 right-0 h-[3px]"
                  style={{ backgroundColor: ax.color }}
                />

                <div>
                  <div className="flex items-start gap-3 pt-1">
                    <ResearcherAvatar researcher={r} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1 mb-1">
                        <span
                          className="px-1.5 py-0.2 rounded text-[10px] font-mono-code font-bold text-white"
                          style={{ backgroundColor: ax.color }}
                        >
                          {ax.code}
                        </span>
                        {r.secondaryAxes.slice(0, 2).map((sec) => (
                          <span
                            key={sec}
                            className="px-1 py-0.2 rounded text-[9px] font-mono-code font-semibold border border-slate-900/10 dark:border-white/15 text-slate-500 dark:text-slate-400"
                          >
                            +{AXIS_MAP[sec].code}
                          </span>
                        ))}
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                            isLead
                              ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {ROLE_LABELS[r.role][lang === 'pt' ? 'shortPt' : 'shortEn']}
                        </span>
                        {r.openalexId && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-teal-500 shrink-0"
                            aria-label={t.verifiedBadge}
                          />
                        )}
                      </div>
                      <h3 className="font-display font-bold text-sm text-slate-950 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 leading-snug truncate">
                        {r.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate mt-0.5">
                        <Building2 className="w-3 h-3 shrink-0" />
                        {r.unit}
                      </p>
                    </div>
                  </div>

                  {/* Research Lines & Territory */}
                  <div className="flex flex-wrap gap-1 mt-3">
                    {displayTopics.map((tp) => (
                      <span
                        key={tp}
                        className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 truncate max-w-[210px]"
                      >
                        {tp}
                      </span>
                    ))}
                    {r.regions.slice(0, 1).map((rid) => {
                      const reg = REGION_MAP[rid];
                      if (!reg) return null;
                      return (
                        <span
                          key={rid}
                          className="text-[10px] font-medium px-2 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300"
                        >
                          {reg.shortName[lang]}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Telemetry Footer */}
                <div className="mt-3.5 pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.06] flex items-center justify-between text-[10px] font-mono-code text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    {deg > 0 ? (
                      <>
                        <Network className="w-3 h-3 text-teal-500" />
                        {deg} coaut.
                      </>
                    ) : (
                      <span style={{ color: ax.color }} className="font-sans font-semibold">
                        {ax.shortName[lang]}
                      </span>
                    )}
                  </span>

                  {r.worksCount ? (
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="w-3 h-3 text-slate-400" />
                      <strong>{formatCompact(r.worksCount)}</strong> {t.worksLabel}
                      {r.citedByCount ? ` · ${formatCompact(r.citedByCount)} cit.` : ''}
                    </span>
                  ) : (
                    <span className="font-sans font-semibold group-hover:text-teal-500">
                      {lang === 'pt' ? 'Abrir perfil →' : 'Open profile →'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* High-Density Academic Table View */
        <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-900/[0.08] dark:border-white/[0.08] text-[10px] font-mono-code uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">{lang === 'pt' ? 'Pesquisador' : 'Researcher'}</th>
                <th className="py-3 px-3">{lang === 'pt' ? 'Eixos' : 'Axes'}</th>
                <th className="py-3 px-3">{lang === 'pt' ? 'Vínculo' : 'Affiliation'}</th>
                <th className="py-3 px-3 text-right">{lang === 'pt' ? 'Obras' : 'Works'}</th>
                <th className="py-3 px-3 text-right">{lang === 'pt' ? 'Citações' : 'Citations'}</th>
                <th className="py-3 px-4 text-right">{lang === 'pt' ? 'Coautores' : 'Co-authors'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.05] dark:divide-white/[0.05]">
              {filteredPeople.map((r) => {
                const ax = AXIS_MAP[r.primaryAxis];
                return (
                  <tr
                    key={r.id}
                    onClick={() => onSelectResearcher(r.id)}
                    className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03] cursor-pointer transition"
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <ResearcherAvatar researcher={r} size="xs" />
                        <div>
                          <div className="font-display font-bold text-slate-900 dark:text-white">
                            {r.name}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {ROLE_LABELS[r.role][lang]}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono-code">
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                        style={{ backgroundColor: ax.color }}
                      >
                        {ax.code}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                      {r.unit} ({r.institution})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-code">
                      {r.worksCount ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-code">
                      {r.citedByCount != null ? formatCompact(r.citedByCount) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-code text-teal-600 dark:text-teal-400 font-bold">
                      {degreeMap.get(r.id) || 0}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
