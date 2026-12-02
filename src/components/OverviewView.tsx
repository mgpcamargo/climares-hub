import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  GitBranch,
  Globe2,
  Layers,
  Network,
  Users,
} from 'lucide-react';
import { AXES, AXIS_MAP } from '../data/axes';
import {
  AxisMatrixCell,
  AxisCluster,
  AxisId,
  CollaborationEdge,
  HubView,
  Lang,
  LatentBridge,
  Researcher,
} from '../types';
import {
  BrokerSummary,
  IndexedPublication,
} from '../engine/bridgeEngine';
import { CLUSTER_LABELS, UI } from '../i18n';
import { ResearcherAvatar } from './ResearcherAvatar';

interface OverviewViewProps {
  researchers: Researcher[];
  edges: CollaborationEdge[];
  bridges: LatentBridge[];
  matrix: AxisMatrixCell[][];
  brokers: BrokerSummary[];
  masterPapers: IndexedPublication[];
  lang: Lang;
  onChangeView: (v: HubView) => void;
  onSelectResearcher: (id: string) => void;
  onJumpToAxisPeople: (axisId: AxisId) => void;
  onJumpToAxisGraph: (axisId: AxisId, secondAxisId?: AxisId) => void;
  onJumpToAxisPapers: (axisId: AxisId) => void;
}

const CLUSTER_ORDER: { id: AxisCluster; axes: AxisId[] }[] = [
  { id: 'physical', axes: [1, 2] },
  { id: 'systems', axes: [3, 4, 5, 6] },
  { id: 'society', axes: [8, 9, 10] },
  { id: 'crosscutting', axes: [7, 11] },
];

export const OverviewView: React.FC<OverviewViewProps> = ({
  researchers,
  edges,
  bridges,
  matrix,
  brokers,
  masterPapers,
  lang,
  onChangeView,
  onSelectResearcher,
  onJumpToAxisPeople,
  onJumpToAxisGraph,
  onJumpToAxisPapers,
}) => {
  const t = UI[lang].overview;
  const [selectedAxisId, setSelectedAxisId] = useState<AxisId>(1);
  const [hoveredWheelAxis, setHoveredWheelAxis] = useState<AxisId | null>(null);

  const activeAxisId = hoveredWheelAxis || selectedAxisId;
  const activeAxis = AXIS_MAP[activeAxisId];

  const axisCounts = useMemo(() => {
    const c = {} as Record<AxisId, number>;
    for (const a of AXES) c[a.id] = 0;
    for (const r of researchers) c[r.primaryAxis] = (c[r.primaryAxis] || 0) + 1;
    return c;
  }, [researchers]);

  const distinctInstitutions = useMemo(
    () => new Set(researchers.map((r) => r.institution)).size,
    [researchers]
  );

  const crossAxisEdgesCount = useMemo(() => {
    const byId = new Map(researchers.map((r) => [r.id, r]));
    return edges.filter(
      (e) => byId.get(e.source)?.primaryAxis !== byId.get(e.target)?.primaryAxis
    ).length;
  }, [researchers, edges]);

  // Radial Wheel Geometry (11 Axes)
  const wheelChords = useMemo(() => {
    const cx = 180;
    const cy = 180;
    const r = 128;
    const pos = new Map<AxisId, { x: number; y: number; angle: number }>();
    for (const ax of AXES) {
      const angle = ((ax.id - 1) / 11) * Math.PI * 2 - Math.PI / 2;
      pos.set(ax.id, {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
        angle,
      });
    }

    const chords: {
      key: string;
      a: AxisId;
      b: AxisId;
      d: string;
      papers: number;
      latent: number;
    }[] = [];

    for (let i = 0; i < 11; i++) {
      for (let j = i + 1; j < 11; j++) {
        const cell = matrix[i][j];
        if (cell.jointPapers > 0 || cell.status === 'silo_opportunity') {
          const pA = pos.get(cell.axisA)!;
          const pB = pos.get(cell.axisB)!;
          const d = `M ${pA.x.toFixed(1)} ${pA.y.toFixed(1)} Q ${cx} ${cy} ${pB.x.toFixed(
            1
          )} ${pB.y.toFixed(1)}`;
          chords.push({
            key: `${cell.axisA}-${cell.axisB}`,
            a: cell.axisA,
            b: cell.axisB,
            d,
            papers: cell.jointPapers,
            latent: cell.latentBridges,
          });
        }
      }
    }

    return { cx, cy, pos, chords };
  }, [matrix]);

  // Selected Axis Dossier data
  const axisMembers = useMemo(
    () =>
      researchers
        .filter((r) => r.primaryAxis === activeAxisId)
        .sort((a, b) => {
          const scoreRole = (role: string) =>
            role === 'coordinator' ? 4 : role === 'pi' ? 3 : role === 'associate' ? 2 : 1;
          return (
            scoreRole(b.role) - scoreRole(a.role) ||
            (b.photoUrl ? 1 : 0) - (a.photoUrl ? 1 : 0) ||
            (b.citedByCount || 0) - (a.citedByCount || 0)
          );
        }),
    [researchers, activeAxisId]
  );

  const axisCouplings = useMemo(() => {
    const row = matrix[activeAxisId - 1] || [];
    return row
      .filter((c) => c.axisB !== activeAxisId && (c.jointPapers > 0 || c.latentBridges > 0))
      .sort((a, b) => b.jointPapers - a.jointPapers || b.latentBridges - a.latentBridges)
      .slice(0, 5);
  }, [matrix, activeAxisId]);

  const crossAxisPapers = useMemo(
    () => masterPapers.filter((p) => p.axes.length >= 2).slice(0, 5),
    [masterPapers]
  );

  const topSiloPairs = useMemo(() => {
    const pairs: AxisMatrixCell[] = [];
    for (let i = 0; i < 11; i++) {
      for (let j = i + 1; j < 11; j++) {
        if (matrix[i][j].status === 'silo_opportunity') pairs.push(matrix[i][j]);
      }
    }
    return pairs
      .sort((a, b) => b.latentBridges - a.latentBridges || b.topBridgeScore - a.topBridgeScore)
      .slice(0, 5);
  }, [matrix]);

  const portraitLeads = useMemo(
    () => researchers.filter((r) => r.photoUrl).slice(0, 12),
    [researchers]
  );

  return (
    <div className="space-y-8">
      {/* HERO OBSERVATORY SECTION */}
      <section className="hero-mesh rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0B1118] p-6 lg:p-10 relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Editorial Copy & Telemetry */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-teal-500/10 border border-teal-500/20 text-[10px] font-mono-code font-semibold tracking-widest text-teal-800 dark:text-teal-300 uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
              {t.eyebrow}
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-display font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.08]">
              {t.headlineA}{' '}
              <span className="font-serif-editorial italic font-normal text-teal-700 dark:text-teal-300 text-[1.12em]">
                {t.headlineItalic}
              </span>{' '}
              {t.headlineB}
            </h1>

            <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              {t.subhead}
            </p>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={() => onChangeView('graph')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-950 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 transition cursor-pointer shadow-xs"
              >
                <Network className="w-4 h-4" />
                {t.exploreGraph}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeView('map')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-slate-900/15 dark:border-white/15 bg-slate-900/[0.02] dark:bg-white/[0.03] text-slate-900 dark:text-white hover:border-teal-500/60 transition cursor-pointer"
              >
                <Globe2 className="w-4 h-4 text-teal-500" />
                {t.exploreAtlas}
              </button>
              <button
                onClick={() => onChangeView('commons')}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-300 transition cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                {t.openCommons}
              </button>
            </div>

            {/* Key Quantitative Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
              <div>
                <div className="text-2xl sm:text-3xl font-mono-code font-bold text-slate-950 dark:text-white">
                  {researchers.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'pt'
                    ? `Pesquisadores (${distinctInstitutions} inst.)`
                    : `Researchers (${distinctInstitutions} inst.)`}
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-mono-code font-bold text-slate-950 dark:text-white">
                  {masterPapers.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'pt' ? 'Artigos únicos verificados' : 'Unique verified papers'}
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-mono-code font-bold text-teal-600 dark:text-teal-400">
                  {edges.length}
                  <span className="text-xs font-normal text-slate-400 ml-1">
                    ({crossAxisEdgesCount} inter)
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'pt' ? 'Vínculos de coautoria' : 'Co-authorship links'}
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-mono-code font-bold text-amber-600 dark:text-amber-400">
                  {bridges.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'pt' ? 'Pontes latentes mapeadas' : 'Latent bridges detected'}
                </div>
              </div>
            </div>

            {/* Portrait Strip of PIs & Researchers */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center -space-x-2 overflow-hidden">
                {portraitLeads.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => onSelectResearcher(r.id)}
                    className="relative hover:z-20 hover:scale-110 transition-transform cursor-pointer rounded-full"
                    title={`${r.name} (${AXIS_MAP[r.primaryAxis].code})`}
                  >
                    <ResearcherAvatar researcher={r} size="sm" />
                  </button>
                ))}
              </div>
              <button
                onClick={() => onChangeView('people')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline shrink-0 cursor-pointer"
              >
                {lang === 'pt' ? 'Ver corpo científico completo →' : 'Browse full scientific roster →'}
              </button>
            </div>
          </div>

          {/* Right Column: Interactive 11-Axis Radial Chord Emblem */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[380px] rounded-2xl observatory-bg border border-slate-800/90 p-4 shadow-xl">
              <div className="flex items-center justify-between text-[10px] font-mono-code text-slate-400 mb-1 px-1">
                <span>ACOPLAMENTO DOS 11 EIXOS</span>
                <span className="text-teal-400">
                  {activeAxis.code} · {axisCounts[activeAxisId]} {lang === 'pt' ? 'membros' : 'members'}
                </span>
              </div>

              <svg viewBox="0 0 360 360" className="w-full h-auto select-none">
                {/* Guide Orbit */}
                <circle
                  cx={wheelChords.cx}
                  cy={wheelChords.cy}
                  r={128}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.14)"
                  strokeDasharray="3 5"
                />

                {/* Chords */}
                {wheelChords.chords.map((ch) => {
                  const touchesActive = ch.a === activeAxisId || ch.b === activeAxisId;
                  const isReal = ch.papers > 0;
                  return (
                    <path
                      key={ch.key}
                      d={ch.d}
                      fill="none"
                      stroke={isReal ? '#2DD4BF' : '#F59E0B'}
                      strokeWidth={
                        touchesActive
                          ? isReal
                            ? Math.min(4.2, 1.8 + ch.papers * 0.35)
                            : 1.8
                          : isReal
                          ? 1.15
                          : 0.75
                      }
                      strokeDasharray={isReal ? undefined : '3 3'}
                      strokeOpacity={touchesActive ? 0.92 : 0.22}
                      className="transition-all duration-200"
                    />
                  );
                })}

                {/* 11 Axis Nodes */}
                {AXES.map((ax) => {
                  const p = wheelChords.pos.get(ax.id)!;
                  const isSel = ax.id === activeAxisId;
                  const cnt = axisCounts[ax.id];
                  const rNode = 15 + Math.sqrt(cnt) * 1.15;
                  return (
                    <g
                      key={ax.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredWheelAxis(ax.id)}
                      onMouseLeave={() => setHoveredWheelAxis(null)}
                      onClick={() => setSelectedAxisId(ax.id)}
                    >
                      {isSel && (
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={rNode + 6}
                          fill={`${ax.color}30`}
                          stroke={ax.color}
                          strokeWidth={1}
                        />
                      )}
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={rNode}
                        fill="#0B131C"
                        stroke={ax.color}
                        strokeWidth={isSel ? 2.6 : 1.7}
                      />
                      <text
                        x={p.x}
                        y={p.y + 3.5}
                        textAnchor="middle"
                        fill="#F8FAFC"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="700"
                      >
                        {ax.code}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="flex items-center justify-between gap-2 text-[10px] font-mono-code text-slate-400 pt-1 px-1 border-t border-white/[0.07]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-teal-400 inline-block" />
                  {lang === 'pt' ? 'Coautoria real' : 'Joint papers'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0 border-t border-dashed border-amber-400 inline-block" />
                  {lang === 'pt' ? 'Sinergia latente' : 'Latent synergy'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 MACRO-DOMAINS × 11 AXES ARCHITECTURE + DOSSIER */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-950 dark:text-white">
              {t.architectureTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {t.architectureSub}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left 7 Cols: 4 Macro-Cluster Matrix */}
          <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {CLUSTER_ORDER.map((cl) => {
              const meta = CLUSTER_LABELS[cl.id];
              return (
                <div
                  key={cl.id}
                  className="rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0B1118] p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                        <Layers className="w-3 h-3 text-teal-500" />
                        {meta[lang]}
                      </span>
                      <span className="text-[10px] font-mono-code text-slate-400">
                        {cl.axes.length} {lang === 'pt' ? 'eixos' : 'axes'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                      {lang === 'pt' ? meta.descPt : meta.descEn}
                    </p>

                    <div className="space-y-1.5">
                      {cl.axes.map((axId) => {
                        const ax = AXIS_MAP[axId];
                        const isSel = selectedAxisId === axId;
                        return (
                          <button
                            key={axId}
                            onClick={() => setSelectedAxisId(axId)}
                            className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                              isSel
                                ? 'bg-slate-900/[0.04] dark:bg-white/[0.06] border-slate-900/25 dark:border-white/25 shadow-2xs'
                                : 'border-slate-900/[0.06] dark:border-white/[0.06] hover:border-slate-900/20 dark:hover:border-white/15'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-mono-code font-bold text-white shrink-0"
                                style={{ backgroundColor: ax.color }}
                              >
                                {ax.code}
                              </span>
                              <div className="min-w-0">
                                <div className="font-display font-bold text-xs text-slate-900 dark:text-white truncate">
                                  {ax.shortName[lang]}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  {ax.leadPIs.join(' · ')}
                                </div>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono-code font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                              {axisCounts[axId]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right 5 Cols: Active Axis Dossier */}
          <div className="xl:col-span-5 rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0B1118] overflow-hidden flex flex-col justify-between">
            <div>
              <div className="h-1.5 w-full" style={{ backgroundColor: activeAxis.color }} />
              <div className="p-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="px-2 py-0.5 rounded text-[11px] font-mono-code font-bold text-white"
                      style={{ backgroundColor: activeAxis.color }}
                    >
                      {activeAxis.code}
                    </span>
                    <span className="text-xs font-mono-code text-slate-400">
                      {activeAxis.hostUnits.join(' · ')}
                    </span>
                  </div>
                  <h3 className="font-display font-extrabold text-lg sm:text-xl text-slate-950 dark:text-white mt-2">
                    {activeAxis.name[lang]}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed mt-1.5">
                    {activeAxis.description[lang]}
                  </p>
                </div>

                {/* Key Researchers in Selected Axis */}
                <div>
                  <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 mb-2">
                    {lang === 'pt'
                      ? `Lideranças & Pesquisadores (${axisMembers.length})`
                      : `Leads & Researchers (${axisMembers.length})`}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {axisMembers.slice(0, 6).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => onSelectResearcher(m.id)}
                        className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-900/[0.06] dark:border-white/[0.06] hover:border-teal-500/60 text-left transition cursor-pointer group"
                      >
                        <ResearcherAvatar researcher={m} size="sm" />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-xs text-slate-900 dark:text-white group-hover:text-teal-500 truncate">
                            {m.name}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {m.unit}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Inter-Axis Coupling Strip */}
                {axisCouplings.length > 0 && (
                  <div>
                    <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 mb-2">
                      {lang === 'pt'
                        ? 'Principais Interfaces com Outros Eixos'
                        : 'Strongest Cross-Axis Interfaces'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {axisCouplings.map((c) => {
                        const targetAx = AXIS_MAP[c.axisB];
                        return (
                          <button
                            key={c.axisB}
                            onClick={() => onJumpToAxisGraph(activeAxisId, c.axisB)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-slate-900/10 dark:border-white/10 hover:border-teal-500/60 transition cursor-pointer"
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: targetAx.color }}
                            />
                            <span className="font-mono-code font-bold">{targetAx.code}</span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {c.jointPapers > 0
                                ? `${c.jointPapers}p`
                                : `${c.latentBridges} pot.`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Dossier Footer Links */}
            <div className="px-5 py-3.5 border-t border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-900/[0.015] dark:bg-white/[0.015] flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => onJumpToAxisPeople(activeAxisId)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-teal-500 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-teal-500" />
                {lang === 'pt'
                  ? `Ver ${axisMembers.length} pesquisadores`
                  : `View ${axisMembers.length} researchers`}
              </button>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => onJumpToAxisPapers(activeAxisId)}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-500 cursor-pointer"
                >
                  {lang === 'pt' ? 'Artigos' : 'Papers'}
                </button>
                <button
                  onClick={() => onJumpToAxisGraph(activeAxisId)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 cursor-pointer"
                >
                  {lang === 'pt' ? 'Abrir na Rede' : 'Open in Network'}
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* DUAL SHOWCASE: VERIFIED CROSS-AXIS PAPERS + SILO ALERTS / BROKERS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Verified Cross-Axis Co-Authored Papers */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0B1118] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-slate-950 dark:text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-teal-500" />
              {t.crossPapersTitle}
            </h3>
            <button
              onClick={() => onChangeView('commons')}
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {lang === 'pt' ? 'Acervo completo →' : 'Full bibliography →'}
            </button>
          </div>

          <div className="space-y-2.5">
            {crossAxisPapers.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl border border-slate-900/[0.06] dark:border-white/[0.06] bg-slate-900/[0.015] dark:bg-white/[0.015] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                    <span className="text-[11px] font-mono-code text-slate-500 dark:text-slate-400 ml-1">
                      {p.year} · {p.journal}
                    </span>
                  </div>
                  {p.doi && (
                    <a
                      href={p.doi}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[11px] font-mono-code text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      DOI <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {p.title}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {p.authors.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => onSelectResearcher(a.id)}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-white/[0.05] border border-slate-900/[0.08] dark:border-white/[0.08] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500/60 cursor-pointer"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: AXIS_MAP[a.primaryAxis].color }}
                      />
                      {a.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right 5 Cols: Priority Anti-Silo Pairs + Top Connectors */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0B1118] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-slate-950 dark:text-white flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-amber-500" />
                {t.siloAlertsTitle}
              </h3>
            </div>

            <div className="space-y-2">
              {topSiloPairs.map((cell) => {
                const axA = AXIS_MAP[cell.axisA];
                const axB = AXIS_MAP[cell.axisB];
                return (
                  <button
                    key={`${cell.axisA}-${cell.axisB}`}
                    onClick={() => onJumpToAxisGraph(cell.axisA, cell.axisB)}
                    className="w-full text-left p-3 rounded-xl border border-slate-900/[0.06] dark:border-white/[0.06] hover:border-amber-500/50 bg-slate-900/[0.015] dark:bg-white/[0.015] flex items-center justify-between gap-3 transition cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                        <span
                          className="px-1.5 py-0.2 rounded text-[10px] font-mono-code text-white"
                          style={{ backgroundColor: axA.color }}
                        >
                          {axA.code}
                        </span>
                        <span className="text-slate-400">↔</span>
                        <span
                          className="px-1.5 py-0.2 rounded text-[10px] font-mono-code text-white"
                          style={{ backgroundColor: axB.color }}
                        >
                          {axB.code}
                        </span>
                        <span className="truncate text-slate-700 dark:text-slate-200 font-semibold">
                          {axA.shortName[lang]} · {axB.shortName[lang]}
                        </span>
                      </div>
                      {cell.sampleTopic && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">
                          {cell.sampleTopic}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] font-mono-code font-bold text-amber-600 dark:text-amber-400 shrink-0">
                      {cell.latentBridges} {lang === 'pt' ? 'pares' : 'pairs'} →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Top Transversal Brokers */}
          <div className="rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0B1118] p-5 space-y-3">
            <h3 className="text-[11px] font-mono-code font-bold uppercase tracking-widest text-slate-400">
              {lang === 'pt'
                ? 'Principais Articuladores Inter-Eixos'
                : 'Top Cross-Axis Connectors'}
            </h3>
            <div className="space-y-2">
              {brokers.slice(0, 4).map((b) => (
                <button
                  key={b.researcher.id}
                  onClick={() => onSelectResearcher(b.researcher.id)}
                  className="w-full flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04] text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ResearcherAvatar researcher={b.researcher} size="sm" />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xs text-slate-900 dark:text-white truncate">
                        {b.researcher.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {AXIS_MAP[b.researcher.primaryAxis].code} · {b.researcher.unit}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {b.distinctExternalAxes.map((axId) => (
                      <span
                        key={axId}
                        className="px-1 py-0.2 rounded text-[9px] font-mono-code font-bold text-white"
                        style={{ backgroundColor: AXIS_MAP[axId].color }}
                      >
                        {AXIS_MAP[axId].code}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
