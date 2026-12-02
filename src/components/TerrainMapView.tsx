import React, { useEffect, useMemo, useRef, useState } from 'react';
import { geoGraticule10, geoMercator, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, ZoomTransform } from 'd3-zoom';
import { ArrowUpRight, BookOpen, GitBranch, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import brazilStatesRaw from '../data/brazilStates.json';
import { AXES, AXIS_MAP } from '../data/axes';
import { BRAZIL_STATE_NAMES, STUDY_REGIONS } from '../data/regionsAndHazards';
import { UI } from '../i18n';
import { AxisId, Lang, LatentBridge, Publication, Researcher } from '../types';
import { ResearcherAvatar } from './ResearcherAvatar';

type MapTheme = 'all' | 'rain' | 'heat' | 'water' | 'amazon' | 'social';
type CameraPreset = 'brazil' | 'sp_macro' | 'amazon' | 'south' | 'semiarid';

interface TerrainMapViewProps {
  researchers: Researcher[];
  bridges: LatentBridge[];
  lang: Lang;
  selectedRegionId: string;
  onChangeRegion: (id: string) => void;
  onSelectResearcher: (id: string) => void;
  onOpenWarmIntro: (target: Researcher, bridge: LatentBridge | null) => void;
}

/**
 * Generates SVG arc path for multi-axis radial target glyph
 */
function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = {
    x: cx + r * Math.cos(startAngle),
    y: cy + r * Math.sin(startAngle),
  };
  const end = {
    x: cx + r * Math.cos(endAngle),
    y: cy + r * Math.sin(endAngle),
  };
  const largeArcFlag = endAngle - startAngle <= Math.PI ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(
    2
  )} ${end.y.toFixed(2)}`;
}

// Gentle screen-space offsets (at 1x scale) for tightly clustered SP basins so markers never collide
const PIN_PIXEL_OFFSETS: Record<string, [number, number]> = {
  'cantareira-pcj': [-10, -8],
  'paraiba-sul': [11, -5],
  'rmsp': [-2, 1],
  'litoral-norte-sp': [12, 6],
  'vale-ribeira': [-11, 10],
};

export const TerrainMapView: React.FC<TerrainMapViewProps> = ({
  researchers,
  bridges,
  lang,
  selectedRegionId,
  onChangeRegion,
  onSelectResearcher,
  onOpenWarmIntro,
}) => {
  const t = UI[lang].map;
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomBehaviorRef = useRef<ReturnType<typeof zoom<SVGSVGElement, unknown>> | null>(null);

  const [theme, setTheme] = useState<MapTheme>('all');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('brazil');
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);

  const width = 620;
  const height = 600;

  const { pathGen, projection, features, graticulePath } = useMemo(() => {
    const fc = brazilStatesRaw as unknown as GeoJSON.FeatureCollection;
    const proj = geoMercator().fitExtent(
      [
        [24, 24],
        [width - 24, height - 24],
      ],
      fc
    );
    const pg = geoPath(proj);
    return {
      pathGen: pg,
      projection: proj,
      features: fc.features,
      graticulePath: pg(geoGraticule10()) || '',
    };
  }, []);

  // Setup D3 Zoom on SVG
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const zb = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 7])
      .on('zoom', (event) => {
        setTransform(event.transform);
      });
    zoomBehaviorRef.current = zb;
    select(svgEl).call(zb);
    return () => {
      select(svgEl).on('.zoom', null);
    };
  }, []);

  const applyCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const svgEl = svgRef.current;
    const zb = zoomBehaviorRef.current;
    if (!svgEl || !zb) return;

    const presets: Record<CameraPreset, { lng: number; lat: number; k: number }> = {
      brazil: { lng: -53, lat: -14.5, k: 1 },
      sp_macro: { lng: -46.5, lat: -23.4, k: 4.5 },
      amazon: { lng: -58.5, lat: -6.5, k: 2.15 },
      south: { lng: -51.5, lat: -28.0, k: 2.9 },
      semiarid: { lng: -41.5, lat: -9.5, k: 2.35 },
    };

    if (preset === 'brazil') {
      select(svgEl).call(zb.transform, zoomIdentity);
      return;
    }

    const cfg = presets[preset];
    const pt = projection([cfg.lng, cfg.lat]);
    if (!pt) return;
    const tx = width / 2 - pt[0] * cfg.k;
    const ty = height / 2 - pt[1] * cfg.k;
    select(svgEl).call(zb.transform, zoomIdentity.translate(tx, ty).scale(cfg.k));
  };

  const matchesTheme = (r: Researcher): boolean => {
    if (theme === 'all') return true;
    if (theme === 'rain') {
      return r.hazards.includes('extreme-rain-landslides') || r.hazards.includes('floods');
    }
    if (theme === 'heat') {
      return r.hazards.includes('heatwaves') || r.primaryAxis === 6;
    }
    if (theme === 'water') {
      return (
        r.primaryAxis === 5 ||
        r.hazards.includes('compound-drought') ||
        r.hazards.includes('floods')
      );
    }
    if (theme === 'amazon') {
      return (
        r.primaryAxis === 11 ||
        r.regions.includes('xingu') ||
        r.regions.includes('sul-amazonia') ||
        (r.studiedStates || []).some((s) => ['AM', 'PA', 'AC', 'RO', 'RR', 'AP'].includes(s))
      );
    }
    if (theme === 'social') {
      return [7, 9, 10].includes(r.primaryAxis);
    }
    return true;
  };

  const stateMemberCounts = useMemo(() => {
    const map: Record<string, Researcher[]> = {};
    for (const code of Object.keys(BRAZIL_STATE_NAMES)) map[code] = [];
    for (const r of researchers) {
      if (!matchesTheme(r)) continue;
      const stSet = new Set<string>(r.studiedStates || []);
      if (r.homeState) stSet.add(r.homeState);
      for (const rid of r.regions) {
        const reg = STUDY_REGIONS.find((x) => x.id === rid);
        reg?.states.forEach((s) => stSet.add(s));
      }
      for (const s of stSet) {
        if (map[s]) map[s].push(r);
      }
    }
    return map;
  }, [researchers, theme]);

  const regionPins = useMemo(() => {
    return STUDY_REGIONS.map((reg) => {
      const members = researchers.filter((r) => r.regions.includes(reg.id) && matchesTheme(r));
      const axes = Array.from(new Set(members.map((m) => m.primaryAxis))).sort(
        (a, b) => a - b
      ) as AxisId[];
      const coords = projection([reg.lng, reg.lat]) || [width / 2, height / 2];
      return { region: reg, count: members.length, axes, rawX: coords[0], rawY: coords[1] };
    });
  }, [researchers, projection, theme]);

  const activePanel = useMemo(() => {
    if (selectedState && BRAZIL_STATE_NAMES[selectedState]) {
      const meta = BRAZIL_STATE_NAMES[selectedState];
      const members = [...(stateMemberCounts[selectedState] || [])].sort(
        (a, b) => (b.photoUrl ? 1 : 0) - (a.photoUrl ? 1 : 0)
      );
      const memberIds = new Set(members.map((m) => m.id));
      const distinctAxes = Array.from(new Set(members.map((m) => m.primaryAxis))).sort(
        (a, b) => a - b
      ) as AxisId[];
      const missingAxes = AXES.map((a) => a.id).filter((id) => !distinctAxes.includes(id));

      const stLower = meta.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const papers: { pub: Publication; author: Researcher }[] = [];
      const seenTitles = new Set<string>();
      for (const m of members) {
        for (const p of m.publications) {
          const tNorm = p.title
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          if (
            (tNorm.includes(stLower) ||
              (selectedState === 'PA' && (tNorm.includes('xingu') || tNorm.includes('amazon'))) ||
              (selectedState === 'AM' && tNorm.includes('amazon'))) &&
            !seenTitles.has(p.title)
          ) {
            seenTitles.add(p.title);
            papers.push({ pub: p, author: m });
          }
        }
      }

      const relBridges = bridges
        .filter((b) => memberIds.has(b.sourceId) && memberIds.has(b.targetId))
        .slice(0, 4);

      return {
        code: selectedState,
        title: `${meta.name} (${selectedState})`,
        subtitle: lang === 'pt' ? meta.biomePt : meta.biomeEn,
        members,
        distinctAxes,
        missingAxes,
        papers: papers.slice(0, 4),
        bridges: relBridges,
      };
    }

    const reg = STUDY_REGIONS.find((r) => r.id === selectedRegionId) || STUDY_REGIONS[0];
    const members = researchers
      .filter((r) => r.regions.includes(reg.id) && matchesTheme(r))
      .sort((a, b) => (b.photoUrl ? 1 : 0) - (a.photoUrl ? 1 : 0));
    const distinctAxes = Array.from(new Set(members.map((m) => m.primaryAxis))).sort(
      (a, b) => a - b
    ) as AxisId[];
    const missingAxes = AXES.map((a) => a.id).filter((id) => !distinctAxes.includes(id));

    const papers: { pub: Publication; author: Researcher }[] = [];
    const seenTitles = new Set<string>();
    for (const m of members) {
      for (const p of m.publications) {
        if (!seenTitles.has(p.title) && papers.length < 4) {
          seenTitles.add(p.title);
          papers.push({ pub: p, author: m });
        }
      }
    }

    const relBridges = bridges.filter((b) => b.sharedRegions.includes(reg.id)).slice(0, 4);

    return {
      code: reg.state,
      title: reg.name[lang],
      subtitle: `${reg.biome[lang]} — ${reg.summary[lang]}`,
      members,
      distinctAxes,
      missingAxes,
      papers,
      bridges: relBridges,
    };
  }, [selectedState, selectedRegionId, stateMemberCounts, researchers, bridges, lang, theme]);

  const rById = useMemo(() => new Map(researchers.map((r) => [r.id, r])), [researchers]);

  // Counter-scale pin radii so zooming into São Paulo separates pins instead of inflating them!
  const invScale = 1 / Math.pow(transform.k, 0.72);
  const spreadDamping = transform.k > 2 ? 0.18 : 1;

  return (
    <div className="space-y-4">
      {/* Thematic Lens + Regional Camera Bar */}
      <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] font-mono-code uppercase tracking-widest text-slate-400 px-2">
            {t.filterTheme}
          </span>
          {(['all', 'rain', 'heat', 'water', 'amazon', 'social'] as MapTheme[]).map((th) => {
            const active = theme === th;
            return (
              <button
                key={th}
                onClick={() => setTheme(th)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                }`}
              >
                {t.themes[th]}
              </button>
            );
          })}
        </div>

        {/* Regional Zoom Presets */}
        <div className="flex flex-wrap items-center gap-1 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-900/[0.06] dark:border-white/[0.06]">
          {(
            [
              { id: 'brazil', pt: 'Brasil (27 UFs)', en: 'Brazil (27 States)' },
              { id: 'sp_macro', pt: 'Zoom Sudeste / SP', en: 'Zoom SP Basins' },
              { id: 'amazon', pt: 'Amazônia', en: 'Amazon' },
              { id: 'south', pt: 'Sul', en: 'South' },
              { id: 'semiarid', pt: 'Semiárido', en: 'Semi-Arid' },
            ] as const
          ).map((cam) => (
            <button
              key={cam.id}
              onClick={() => applyCamera(cam.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-code font-semibold border transition cursor-pointer ${
                cameraPreset === cam.id
                  ? 'border-teal-500 bg-teal-500/12 text-teal-700 dark:text-teal-300'
                  : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cam[lang]}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Cartographic Canvas | Territory Dossier */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 observatory-bg rounded-2xl border border-slate-800/90 p-4 shadow-xl flex flex-col justify-between relative overflow-hidden">
          {/* Territory Quick Selector Strip */}
          <div className="flex flex-wrap gap-1 z-10 mb-2">
            {regionPins.map((st) => {
              const active = !selectedState && st.region.id === selectedRegionId;
              return (
                <button
                  key={st.region.id}
                  onClick={() => {
                    setSelectedState(null);
                    onChangeRegion(st.region.id);
                    if (
                      ['rmsp', 'litoral-norte-sp', 'cantareira-pcj', 'paraiba-sul', 'vale-ribeira'].includes(
                        st.region.id
                      ) &&
                      transform.k < 2
                    ) {
                      applyCamera('sp_macro');
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-teal-400 text-slate-950'
                      : 'bg-slate-950/80 text-slate-300 border border-slate-800 hover:border-teal-500/50'
                  }`}
                >
                  <span>{st.region.shortName[lang]}</span>
                  <span className="font-mono-code text-[10px] opacity-75">{st.count}</span>
                </button>
              );
            })}
          </div>

          {/* Interactive Pan/Zoom SVG Atlas */}
          <div className="relative flex-1 flex items-center justify-center">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              className="w-full max-w-[580px] h-auto select-none cursor-grab active:cursor-grabbing"
            >
              <g transform={transform.toString()}>
                {/* Lat/Lon Graticule */}
                <path
                  d={graticulePath}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.08)"
                  strokeWidth={0.6 / transform.k}
                />

                {/* 27 Brazilian States Choropleth */}
                <g>
                  {features.map((feat, idx) => {
                    const sigla = (feat.properties as { sigla?: string })?.sigla || '';
                    const cnt = stateMemberCounts[sigla]?.length || 0;
                    const isSelState = selectedState === sigla;

                    const intensity = Math.min(0.56, 0.07 + Math.log2(cnt + 1) * 0.085);
                    const fill = isSelState
                      ? 'rgba(20, 184, 166, 0.45)'
                      : cnt > 0
                      ? `rgba(14, 165, 233, ${intensity})`
                      : 'rgba(15, 23, 42, 0.72)';

                    return (
                      <path
                        key={sigla || idx}
                        d={pathGen(feat) || ''}
                        fill={fill}
                        stroke={isSelState ? '#5EEAD4' : 'rgba(148, 163, 184, 0.34)'}
                        strokeWidth={(isSelState ? 1.8 : 0.75) / Math.pow(transform.k, 0.65)}
                        className="cursor-pointer transition-colors hover:opacity-90"
                        onMouseEnter={() =>
                          setHoveredLabel(
                            `${BRAZIL_STATE_NAMES[sigla]?.name || sigla} (${sigla}) — ${cnt} ${
                              lang === 'pt' ? 'pesquisadores' : 'researchers'
                            }`
                          )
                        }
                        onMouseLeave={() => setHoveredLabel(null)}
                        onClick={() => setSelectedState(sigla)}
                      />
                    );
                  })}
                </g>

                {/* Multi-Axis Radial Ring Markers */}
                {regionPins.map((st) => {
                  const isSelected = !selectedState && st.region.id === selectedRegionId;
                  const off = PIN_PIXEL_OFFSETS[st.region.id] || [0, 0];
                  const px = st.rawX + off[0] * spreadDamping;
                  const py = st.rawY + off[1] * spreadDamping;
                  const rOuter = (isSelected ? 13.5 : 10) * invScale;
                  const rInner = rOuter * 0.66;
                  const axes = st.axes.length > 0 ? st.axes : ([1] as AxisId[]);
                  const slice = (Math.PI * 2) / axes.length;

                  return (
                    <g
                      key={st.region.id}
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        setHoveredLabel(
                          `${st.region.name[lang]} · ${st.count} ${
                            lang === 'pt' ? 'membros' : 'members'
                          } (${st.axes.length} eixos)`
                        )
                      }
                      onMouseLeave={() => setHoveredLabel(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedState(null);
                        onChangeRegion(st.region.id);
                      }}
                    >
                      {/* Leader Line if displaced */}
                      {(off[0] !== 0 || off[1] !== 0) && transform.k < 2 && (
                        <line
                          x1={st.rawX}
                          y1={st.rawY}
                          x2={px}
                          y2={py}
                          stroke="rgba(94, 234, 212, 0.45)"
                          strokeWidth={0.8 * invScale}
                        />
                      )}

                      {isSelected && (
                        <circle
                          cx={px}
                          cy={py}
                          r={rOuter * 1.48}
                          fill="rgba(45, 212, 191, 0.16)"
                          stroke="#2DD4BF"
                          strokeWidth={1.1 * invScale}
                        />
                      )}

                      {/* Core Dark Disc */}
                      <circle
                        cx={px}
                        cy={py}
                        r={rOuter}
                        fill="#060B11"
                        stroke="rgba(15, 23, 42, 0.9)"
                        strokeWidth={0.8 * invScale}
                      />

                      {/* Segmented Axis Color Ring */}
                      {axes.map((axId, idx) => {
                        const a0 = idx * slice - Math.PI / 2 + 0.04;
                        const a1 = (idx + 1) * slice - Math.PI / 2 - 0.04;
                        if (axes.length === 1) {
                          return (
                            <circle
                              key={axId}
                              cx={px}
                              cy={py}
                              r={(rOuter + rInner) / 2}
                              fill="none"
                              stroke={AXIS_MAP[axId].color}
                              strokeWidth={(rOuter - rInner) * 0.95}
                            />
                          );
                        }
                        return (
                          <path
                            key={axId}
                            d={describeArc(px, py, (rOuter + rInner) / 2, a0, a1)}
                            fill="none"
                            stroke={AXIS_MAP[axId].color}
                            strokeWidth={(rOuter - rInner) * 0.95}
                          />
                        );
                      })}

                      {/* Researcher Count at Center */}
                      <text
                        x={px}
                        y={py + 3 * invScale}
                        textAnchor="middle"
                        fill="#F8FAFC"
                        fontSize={8.2 * invScale}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="700"
                      >
                        {st.count}
                      </text>

                      {/* Clean Label when Zoomed In or Selected */}
                      {(isSelected || transform.k >= 2.2) && (
                        <text
                          x={px}
                          y={
                            ['cantareira-pcj', 'paraiba-sul'].includes(st.region.id)
                              ? py - rOuter - 5.5 * invScale
                              : py + rOuter + 9.5 * invScale
                          }
                          textAnchor="middle"
                          fill={isSelected ? '#5EEAD4' : '#E2E8F0'}
                          fontSize={8.5 * invScale}
                          fontFamily="Plus Jakarta Sans, sans-serif"
                          fontWeight="700"
                          style={{
                            paintOrder: 'stroke',
                            stroke: '#05090E',
                            strokeWidth: `${2.4 * invScale}px`,
                          }}
                        >
                          {st.region.shortName[lang]}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Floating Zoom Controls */}
            <div className="absolute bottom-2 right-2 flex flex-col gap-1 bg-slate-950/88 border border-slate-800 rounded-xl p-1">
              <button
                onClick={() => {
                  if (svgRef.current && zoomBehaviorRef.current) {
                    select(svgRef.current).call(zoomBehaviorRef.current.scaleBy, 1.4);
                  }
                }}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                title="Zoom +"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  if (svgRef.current && zoomBehaviorRef.current) {
                    select(svgRef.current).call(zoomBehaviorRef.current.scaleBy, 0.72);
                  }
                }}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                title="Zoom -"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => applyCamera('brazil')}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                title="Visão Nacional"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Bottom Telemetry Status Line */}
          <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2 text-[11px] font-mono-code text-slate-400">
            <span className="truncate text-teal-300">
              {hoveredLabel ||
                (lang === 'pt'
                  ? 'Clique em um Estado ou Alvo Multi-Eixos · Arraste ou use o scroll para zoom'
                  : 'Click any State or Multi-Axis Target · Drag or scroll to zoom')}
            </span>
            <span className="shrink-0">{transform.k.toFixed(1)}×</span>
          </div>
        </div>

        {/* Right Panel: Territory Dossier */}
        <div className="xl:col-span-6 space-y-4">
          {/* Territory Masthead & 11-Axis Coverage Bar */}
          <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono-code font-bold bg-teal-500/12 text-teal-700 dark:text-teal-300 uppercase">
                  {activePanel.code} · {activePanel.distinctAxes.length}/11{' '}
                  {lang === 'pt' ? 'Eixos Ativos' : 'Active Axes'}
                </span>
                <h2 className="font-display font-extrabold text-xl text-slate-950 dark:text-white mt-1.5">
                  {activePanel.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {activePanel.subtitle}
                </p>
              </div>
            </div>

            {/* 11-Slot Axis Coverage Telemetry */}
            <div className="space-y-2 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
              <div className="flex flex-wrap gap-1.5">
                {AXES.map((ax) => {
                  const present = activePanel.distinctAxes.includes(ax.id);
                  return (
                    <span
                      key={ax.id}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono-code font-bold transition ${
                        present
                          ? 'text-white'
                          : 'bg-slate-100 dark:bg-white/[0.04] text-slate-400 dark:text-slate-600 line-through'
                      }`}
                      style={present ? { backgroundColor: ax.color } : undefined}
                      title={`${ax.code} — ${ax.name[lang]}`}
                    >
                      {ax.code}
                    </span>
                  );
                })}
              </div>
              {activePanel.missingAxes.length > 0 && activePanel.missingAxes.length <= 7 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  <strong className="text-amber-600 dark:text-amber-400">
                    {t.missingAxes}:
                  </strong>{' '}
                  {activePanel.missingAxes
                    .map((id) => `${AXIS_MAP[id].code} (${AXIS_MAP[id].shortName[lang]})`)
                    .join(' · ')}
                </p>
              )}
            </div>
          </div>

          {/* Researchers in Territory */}
          <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5">
            <h3 className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 mb-3">
              {t.whoWorksHere} ({activePanel.members.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[230px] overflow-y-auto pr-1">
              {activePanel.members.map((m) => {
                const ax = AXIS_MAP[m.primaryAxis];
                return (
                  <button
                    key={m.id}
                    onClick={() => onSelectResearcher(m.id)}
                    className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-900/[0.06] dark:border-white/[0.06] bg-slate-900/[0.015] dark:bg-white/[0.015] hover:border-teal-500/60 text-left transition cursor-pointer group"
                  >
                    <ResearcherAvatar researcher={m} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="px-1.5 py-0.2 rounded text-[9px] font-mono-code font-bold text-white"
                          style={{ backgroundColor: ax.color }}
                        >
                          {ax.code}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {m.unit}
                        </span>
                      </div>
                      <div className="font-display font-bold text-xs text-slate-900 dark:text-white group-hover:text-teal-500 truncate mt-0.5">
                        {m.name}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Territory Publications */}
          {activePanel.papers.length > 0 && (
            <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5">
              <h3 className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-teal-600 dark:text-teal-400 flex items-center gap-1.5 mb-2.5">
                <BookOpen className="w-3.5 h-3.5" />
                {t.papersHere}
              </h3>
              <div className="space-y-2">
                {activePanel.papers.map(({ pub, author }, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-xl border border-slate-900/[0.06] dark:border-white/[0.06] bg-slate-900/[0.015] dark:bg-white/[0.015] text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono-code text-slate-500 dark:text-slate-400 mb-0.5">
                      <span className="truncate">
                        {pub.year} · {author.name} ({AXIS_MAP[author.primaryAxis].code})
                      </span>
                      {pub.doi && (
                        <a
                          href={pub.doi}
                          target="_blank"
                          rel="noreferrer"
                          className="text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-0.5 shrink-0"
                        >
                          DOI <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                      {pub.title}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cross-Axis Synergies in Territory */}
          {activePanel.bridges.length > 0 && (
            <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5">
              <h3 className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mb-2.5">
                <GitBranch className="w-3.5 h-3.5" />
                {t.bridgesHere}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activePanel.bridges.map((b) => {
                  const rA = rById.get(b.sourceId);
                  const rB = rById.get(b.targetId);
                  if (!rA || !rB) return null;
                  return (
                    <div
                      key={b.id}
                      className="p-2.5 rounded-xl border border-slate-900/[0.06] dark:border-white/[0.06] bg-slate-900/[0.015] dark:bg-white/[0.015] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex -space-x-2 shrink-0">
                          <ResearcherAvatar researcher={rA} size="xs" />
                          <ResearcherAvatar researcher={rB} size="xs" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {rA.name.split(' ')[0]} ({AXIS_MAP[rA.primaryAxis].code}) ↔{' '}
                            {rB.name.split(' ')[0]} ({AXIS_MAP[rB.primaryAxis].code})
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {b.reasons[0]?.shortTag[lang]}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => onOpenWarmIntro(rB, b)}
                        className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 shrink-0 cursor-pointer"
                      >
                        {t.connectBtn}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
