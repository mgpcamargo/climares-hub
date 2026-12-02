import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  Simulation,
  SimulationLinkDatum,
  SimulationNodeDatum,
} from 'd3-force';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, ZoomTransform } from 'd3-zoom';
import {
  Download,
  FileSpreadsheet,
  Maximize2,
  Network,
  RotateCcw,
  Search,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AXES, AXIS_MAP } from '../data/axes';
import {
  generateFapespReportMarkdown,
  generateMatrixCsv,
} from '../engine/bridgeEngine';
import { ROLE_LABELS, UI } from '../i18n';
import {
  AxisId,
  AxisMatrixCell,
  CollaborationEdge,
  Lang,
  LatentBridge,
  Researcher,
} from '../types';
import { ResearcherAvatar } from './ResearcherAvatar';

export type EdgeMode = 'all' | 'coauthor' | 'topic';
export type GraphLens = 'constellation' | 'orbital' | 'matrix';

interface GraphNode extends SimulationNodeDatum {
  id: string;
  kind: 'axis_bubble' | 'researcher';
  label: string;
  sublabel: string;
  countLabel?: string;
  color: string;
  radius: number;
  axisId: AxisId;
  isBridgeBroker?: boolean;
  researcher?: Researcher;
}

interface GraphLink extends SimulationLinkDatum<GraphNode> {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  kind: 'coauthor' | 'topic';
  isCrossAxis: boolean;
  weight: number;
  tag: string;
  detail?: string;
  color: string;
}

interface NetworkGraphViewProps {
  researchers: Researcher[];
  edges: CollaborationEdge[];
  bridges: LatentBridge[];
  matrix: AxisMatrixCell[][];
  lang: Lang;
  initialAxes?: AxisId[];
  focusedResearcherId: string | null;
  onClearFocusedResearcher: () => void;
  onSelectResearcher: (id: string) => void;
  onOpenWarmIntro: (target: Researcher, bridge: LatentBridge | null) => void;
}

function getAxisCenter(axisId: AxisId, w: number, h: number, scale = 0.34): { x: number; y: number; angle: number } {
  const cx = w / 2;
  const cy = h / 2;
  const rx = w * scale;
  const ry = h * scale;
  const angle = ((axisId - 1) / 11) * Math.PI * 2 - Math.PI / 2;
  return {
    x: cx + Math.cos(angle) * rx,
    y: cy + Math.sin(angle) * ry,
    angle,
  };
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const NetworkGraphView: React.FC<NetworkGraphViewProps> = ({
  researchers,
  edges,
  bridges,
  matrix,
  lang,
  initialAxes,
  focusedResearcherId,
  onClearFocusedResearcher,
  onSelectResearcher,
  onOpenWarmIntro,
}) => {
  const t = UI[lang].graph;
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [lens, setLens] = useState<GraphLens>('constellation');
  const [dimensions, setDimensions] = useState({ width: 960, height: 640 });
  const [selectedAxes, setSelectedAxes] = useState<AxisId[]>(initialAxes || []);
  const [egoId, setEgoId] = useState<string | null>(focusedResearcherId);
  const [edgeMode, setEdgeMode] = useState<EdgeMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMatrixPair, setSelectedMatrixPair] = useState<[AxisId, AxisId]>([1, 2]);

  const [hoveredInfo, setHoveredInfo] = useState<{
    title: string;
    subtitle: string;
    extra?: string;
    color: string;
    sx: number;
    sy: number;
  } | null>(null);

  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const zoomBehaviorRef = useRef<ReturnType<typeof zoom<HTMLCanvasElement, unknown>> | null>(null);
  const simRef = useRef<Simulation<GraphNode, GraphLink> | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const dragNodeRef = useRef<GraphNode | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  useEffect(() => {
    if (initialAxes && initialAxes.length > 0) {
      setSelectedAxes(initialAxes);
      setLens('constellation');
      if (initialAxes.length === 2) {
        setSelectedMatrixPair([initialAxes[0], initialAxes[1]]);
      }
    }
  }, [initialAxes]);

  useEffect(() => {
    if (focusedResearcherId) {
      setEgoId(focusedResearcherId);
      setLens('constellation');
    }
  }, [focusedResearcherId]);

  useEffect(() => {
    for (const r of researchers) {
      if (r.photoUrl && !imageCacheRef.current.has(r.id)) {
        const img = new Image();
        img.src = r.photoUrl;
        imageCacheRef.current.set(r.id, img);
      }
    }
  }, [researchers]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setDimensions({
          width: Math.max(320, Math.floor(entry.contentRect.width)),
          height: Math.max(540, Math.floor(entry.contentRect.height)),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [lens]);

  const rById = useMemo(() => new Map(researchers.map((r) => [r.id, r])), [researchers]);

  // Degree & Cross-axis broker detection
  const degreeMap = useMemo(() => {
    const deg = new Map<string, { total: number; cross: number }>();
    for (const r of researchers) deg.set(r.id, { total: 0, cross: 0 });
    for (const e of edges) {
      const a = rById.get(e.source);
      const b = rById.get(e.target);
      if (!a || !b) continue;
      const isCross = a.primaryAxis !== b.primaryAxis;
      const da = deg.get(a.id)!;
      const db = deg.get(b.id)!;
      da.total++;
      db.total++;
      if (isCross) {
        da.cross++;
        db.cross++;
      }
    }
    return deg;
  }, [researchers, edges, rById]);

  // Build Graph Nodes & Links for 'orbital' or 'constellation'
  const graphData = useMemo(() => {
    if (lens === 'orbital') {
      const counts = new Map<AxisId, number>();
      for (const ax of AXES) counts.set(ax.id, 0);
      for (const r of researchers) counts.set(r.primaryAxis, (counts.get(r.primaryAxis) || 0) + 1);

      const nodes: GraphNode[] = AXES.map((ax) => {
        const cnt = counts.get(ax.id) || 0;
        return {
          id: `ax-${ax.id}`,
          kind: 'axis_bubble',
          label: ax.code,
          sublabel: ax.shortName[lang],
          countLabel: `${cnt}`,
          color: ax.color,
          radius: 24 + Math.min(18, Math.sqrt(cnt) * 2.8),
          axisId: ax.id,
        };
      });

      const links: GraphLink[] = [];
      for (let i = 0; i < 11; i++) {
        for (let j = i + 1; j < 11; j++) {
          const cell = matrix[i][j];
          if ((edgeMode === 'all' || edgeMode === 'coauthor') && cell.jointPapers > 0) {
            links.push({
              id: `orb-co-${cell.axisA}-${cell.axisB}`,
              source: `ax-${cell.axisA}`,
              target: `ax-${cell.axisB}`,
              kind: 'coauthor',
              isCrossAxis: true,
              weight: Math.min(6, 1.4 + Math.log2(cell.jointPapers + 1) * 1.25),
              tag: `${cell.jointPapers}p`,
              color: '#2DD4BF',
            });
          } else if (
            (edgeMode === 'all' || edgeMode === 'topic') &&
            cell.jointPapers === 0 &&
            cell.latentBridges >= 2
          ) {
            links.push({
              id: `orb-lat-${cell.axisA}-${cell.axisB}`,
              source: `ax-${cell.axisA}`,
              target: `ax-${cell.axisB}`,
              kind: 'topic',
              isCrossAxis: true,
              weight: Math.min(2.8, 0.9 + cell.latentBridges * 0.16),
              tag: `${cell.latentBridges} pot.`,
              detail: cell.sampleTopic,
              color: '#F59E0B',
            });
          }
        }
      }
      return { nodes, links };
    }

    // CONSTELLATION LENS (All 173 researchers, or filtered by selectedAxes / egoId)
    const includeIds = new Set<string>();
    if (egoId && rById.has(egoId)) {
      includeIds.add(egoId);
      for (const e of edges) {
        if (e.source === egoId) includeIds.add(e.target);
        if (e.target === egoId) includeIds.add(e.source);
      }
      for (const b of bridges
        .filter((x) => x.sourceId === egoId || x.targetId === egoId)
        .slice(0, 10)) {
        includeIds.add(b.sourceId);
        includeIds.add(b.targetId);
      }
    } else if (selectedAxes.length > 0) {
      for (const r of researchers) {
        if (selectedAxes.includes(r.primaryAxis)) includeIds.add(r.id);
      }
      if (selectedAxes.length === 1) {
        for (const e of edges) {
          const a = rById.get(e.source);
          const b = rById.get(e.target);
          if (!a || !b) continue;
          if (a.primaryAxis === selectedAxes[0]) includeIds.add(b.id);
          if (b.primaryAxis === selectedAxes[0]) includeIds.add(a.id);
        }
      }
    } else {
      // Full 173-member constellation!
      for (const r of researchers) includeIds.add(r.id);
    }

    const visibleResearchers = researchers.filter((r) => includeIds.has(r.id));
    const isFullGalaxy = selectedAxes.length === 0 && !egoId;

    const nodes: GraphNode[] = visibleResearchers.map((r) => {
      const ax = AXIS_MAP[r.primaryAxis];
      const d = degreeMap.get(r.id) || { total: 0, cross: 0 };
      const isLead = r.role === 'coordinator' || r.role === 'pi';
      const isEgoCenter = egoId === r.id;
      const baseR = isFullGalaxy
        ? isLead
          ? 10.5
          : 5.2 + Math.min(4.2, d.total * 0.65)
        : isEgoCenter
        ? 18
        : isLead
        ? 14
        : 9.5 + Math.min(4, d.total * 0.5);

      return {
        id: r.id,
        kind: 'researcher',
        label: r.name,
        sublabel: `${ax.code} · ${r.unit}`,
        countLabel: r.worksCount ? `${r.worksCount} obras` : undefined,
        color: ax.color,
        radius: baseR,
        axisId: r.primaryAxis,
        isBridgeBroker: d.cross > 0,
        researcher: r,
      };
    });

    const links: GraphLink[] = [];
    if (edgeMode === 'all' || edgeMode === 'coauthor') {
      for (const e of edges) {
        if (!includeIds.has(e.source) || !includeIds.has(e.target)) continue;
        const a = rById.get(e.source)!;
        const b = rById.get(e.target)!;
        const isCross = a.primaryAxis !== b.primaryAxis;
        links.push({
          id: e.id,
          source: e.source,
          target: e.target,
          kind: 'coauthor',
          isCrossAxis: isCross,
          weight: isCross ? 2.2 : 1.15,
          tag: `${e.paperCount || 1}p`,
          detail: e.samplePaperTitle,
          color: isCross ? '#2DD4BF' : 'rgba(148, 163, 184, 0.36)',
        });
      }
    }

    if (edgeMode === 'all' || edgeMode === 'topic') {
      const maxBridges = egoId ? 10 : selectedAxes.length > 0 ? 26 : edgeMode === 'topic' ? 65 : 32;
      const relBridges = bridges
        .filter((b) => includeIds.has(b.sourceId) && includeIds.has(b.targetId))
        .slice(0, maxBridges);

      for (const b of relBridges) {
        links.push({
          id: b.id,
          source: b.sourceId,
          target: b.targetId,
          kind: 'topic',
          isCrossAxis: true,
          weight: 1.25,
          tag: `${b.score}%`,
          detail: b.reasons[0]?.shortTag[lang],
          color: '#F59E0B',
        });
      }
    }

    return { nodes, links };
  }, [lens, researchers, edges, bridges, matrix, selectedAxes, egoId, edgeMode, lang, rById, degreeMap]);

  // Canvas Rendering & D3 Force Simulation
  useEffect(() => {
    if (lens === 'matrix') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = dimensions;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const isOrbital = lens === 'orbital';
    const isFullGalaxy = lens === 'constellation' && selectedAxes.length === 0 && !egoId;

    // Deterministic spiral seed positions around axis centers (zero random jitter!)
    const simNodes: GraphNode[] = graphData.nodes.map((n, idx) => {
      if (n.kind === 'axis_bubble') {
        const pos = getAxisCenter(n.axisId, width, height, 0.34);
        return { ...n, x: pos.x, y: pos.y, fx: pos.x, fy: pos.y };
      }
      if (egoId && n.id === egoId) {
        return { ...n, x: width / 2, y: height / 2, fx: width / 2, fy: height / 2 };
      }
      if (selectedAxes.length === 2) {
        const targetX = n.axisId === selectedAxes[0] ? width * 0.28 : width * 0.72;
        const offsetAngle = (idx * 2.39996) % (Math.PI * 2);
        return {
          ...n,
          x: targetX + Math.cos(offsetAngle) * 55,
          y: height / 2 + Math.sin(offsetAngle) * 120,
        };
      }
      const center = getAxisCenter(n.axisId, width, height, isFullGalaxy ? 0.295 : 0.08);
      const golden = idx * 2.399963;
      const rad = 14 + (idx % 9) * 5;
      return {
        ...n,
        x: center.x + Math.cos(golden) * rad,
        y: center.y + Math.sin(golden) * rad,
      };
    });

    const simLinks: GraphLink[] = graphData.links.map((l) => ({ ...l }));

    const draw = () => {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const tr = transformRef.current;
      ctx.translate(tr.x, tr.y);
      ctx.scale(tr.k, tr.k);

      const cx = width / 2;
      const cy = height / 2;
      const hoverId = hoveredIdRef.current;

      // Draw Axis Cluster Halos in Full 173-Node Constellation
      if (isFullGalaxy) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, width * 0.295, height * 0.295, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.setLineDash([3, 6]);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const ax of AXES) {
          const pos = getAxisCenter(ax.id, width, height, 0.295);
          const grad = ctx.createRadialGradient(pos.x, pos.y, 4, pos.x, pos.y, 64);
          grad.addColorStop(0, `${ax.color}1E`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 64, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }
        ctx.restore();
      } else if (isOrbital) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, width * 0.34, height * 0.34, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (selectedAxes.length === 2) {
        // Bipartite column headers
        for (const [idx, axId] of selectedAxes.entries()) {
          const ax = AXIS_MAP[axId];
          const hx = idx === 0 ? width * 0.27 : width * 0.73;
          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.fillStyle = ax.color;
          ctx.textAlign = 'center';
          ctx.fillText(`${ax.code} — ${ax.shortName[lang]}`, hx, 38);
        }
      }

      // Draw Links
      for (const l of simLinks) {
        const s = l.source as GraphNode;
        const tg = l.target as GraphNode;
        if (s.x == null || s.y == null || tg.x == null || tg.y == null) continue;

        const touchesHover = hoverId && (s.id === hoverId || tg.id === hoverId);
        const dimmed = Boolean(hoverId && !touchesHover);

        ctx.save();
        ctx.beginPath();
        const mx = (s.x + tg.x) / 2;
        const my = (s.y + tg.y) / 2;
        const pull = l.isCrossAxis ? 0.16 : 0.04;
        const ctrlX = mx + (cx - mx) * pull;
        const ctrlY = my + (cy - my) * pull;
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, tg.x, tg.y);

        ctx.strokeStyle = l.color;
        ctx.globalAlpha = dimmed
          ? 0.05
          : touchesHover
          ? 0.95
          : isFullGalaxy
          ? l.isCrossAxis
            ? 0.55
            : 0.28
          : 0.68;
        ctx.lineWidth = touchesHover ? l.weight + 1 : l.weight;
        if (l.kind === 'topic') {
          ctx.setLineDash([4, 4]);
        }
        ctx.stroke();

        if (touchesHover && l.tag) {
          const bx = (s.x + tg.x) / 2 + (cx - mx) * (pull * 0.5);
          const by = (s.y + tg.y) / 2 + (cy - my) * (pull * 0.5);
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(l.tag).width;
          ctx.globalAlpha = 0.95;
          ctx.fillStyle = '#070D14';
          ctx.strokeStyle = l.color;
          ctx.lineWidth = 1;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.roundRect(bx - tw / 2 - 4, by - 7.5, tw + 8, 15, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#F8FAFC';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(l.tag, bx, by);
        }
        ctx.restore();
      }

      // PASS 1: Draw Node Circles & Portraits
      const pendingLabels: {
        n: GraphNode;
        shortName: string;
        priority: number;
        isHovered: boolean;
        isLead: boolean;
      }[] = [];

      for (const n of simNodes) {
        if (n.x == null || n.y == null) continue;
        const isHovered = hoverId === n.id;

        if (n.kind === 'axis_bubble') {
          ctx.save();
          if (isHovered) {
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.radius + 8, 0, Math.PI * 2);
            ctx.fillStyle = `${n.color}33`;
            ctx.fill();
          }

          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
          ctx.fillStyle = '#0B131C';
          ctx.fill();
          ctx.strokeStyle = n.color;
          ctx.lineWidth = isHovered ? 3.2 : 2.2;
          ctx.stroke();

          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(n.label, n.x, n.y - 5);

          ctx.font = '500 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = '#94A3B8';
          ctx.fillText(`${n.countLabel}m`, n.x, n.y + 9);

          const pos = getAxisCenter(n.axisId, width, height, 0.34);
          const lx = Math.max(76, Math.min(width - 76, n.x + Math.cos(pos.angle) * (n.radius + 24)));
          const ly = Math.max(24, Math.min(height - 56, n.y + Math.sin(pos.angle) * (n.radius + 18)));
          ctx.font = '600 11px Inter, sans-serif';
          ctx.fillStyle = isHovered ? '#5EEAD4' : '#E2E8F0';
          ctx.fillText(n.sublabel, lx, ly);
          ctx.restore();
          continue;
        }

        const connectedToHover =
          !hoverId ||
          hoverId === n.id ||
          simLinks.some((l) => {
            const s = (l.source as GraphNode).id;
            const tg = (l.target as GraphNode).id;
            return (s === hoverId && tg === n.id) || (tg === hoverId && s === n.id);
          });

        ctx.save();
        ctx.globalAlpha = connectedToHover ? 1 : 0.14;

        if (isHovered || egoId === n.id || (n.isBridgeBroker && !isFullGalaxy)) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 4.5, 0, Math.PI * 2);
          ctx.fillStyle = isHovered || egoId === n.id ? `${n.color}55` : 'rgba(45, 212, 191, 0.18)';
          ctx.fill();
        }

        const cachedImg = imageCacheRef.current.get(n.id);
        if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0 && n.radius >= 8) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(
            cachedImg,
            n.x - n.radius,
            n.y - n.radius,
            n.radius * 2,
            n.radius * 2
          );
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
          ctx.fillStyle = n.color;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.strokeStyle = isHovered
          ? '#FFFFFF'
          : n.isBridgeBroker
          ? '#5EEAD4'
          : 'rgba(15, 23, 42, 0.8)';
        ctx.lineWidth = isHovered ? 2.4 : n.isBridgeBroker ? 1.6 : 1.1;
        ctx.stroke();
        ctx.restore();

        const isLead = n.researcher?.role === 'coordinator' || n.researcher?.role === 'pi';
        const showLabel =
          !isFullGalaxy ||
          isHovered ||
          (hoverId && connectedToHover) ||
          (isLead && n.researcher?.role === 'coordinator') ||
          tr.k >= 1.38;

        if (showLabel && connectedToHover) {
          const parts = n.label.split(' ');
          const shortName =
            parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : n.label;
          pendingLabels.push({
            n,
            shortName,
            priority: isHovered ? 100 : egoId === n.id ? 90 : isLead ? 60 : 20,
            isHovered,
            isLead: Boolean(isLead),
          });
        }
      }

      // PASS 2: Draw Clamped Sector Pill Headers + Collision-Culled Researcher Labels ON TOP
      const placedBoxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
      const overlapsPlaced = (x0: number, y0: number, x1: number, y1: number) =>
        placedBoxes.some((b) => x0 < b.x1 && x1 > b.x0 && y0 < b.y1 && y1 > b.y0);

      if (isFullGalaxy) {
        ctx.save();
        for (const ax of AXES) {
          const rawPos = getAxisCenter(ax.id, width, height, 0.415);
          const text = `${ax.code} · ${ax.shortName[lang]}`;
          ctx.font = '700 10px "JetBrains Mono", monospace';
          const tw = ctx.measureText(text).width;
          const lx = Math.max(tw / 2 + 16, Math.min(width - tw / 2 - 16, rawPos.x));
          const ly = Math.max(22, Math.min(height - 58, rawPos.y));

          ctx.fillStyle = 'rgba(5, 9, 14, 0.88)';
          ctx.strokeStyle = `${ax.color}70`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(lx - tw / 2 - 6, ly - 9, tw + 12, 18, 5);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = ax.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, lx, ly + 0.5);
          placedBoxes.push({ x0: lx - tw / 2 - 8, y0: ly - 11, x1: lx + tw / 2 + 8, y1: ly + 11 });
        }
        ctx.restore();
      }

      pendingLabels.sort((a, b) => b.priority - a.priority);
      for (const item of pendingLabels) {
        const { n, shortName, isHovered, isLead } = item;
        if (n.x == null || n.y == null) continue;
        ctx.save();
        ctx.font = `${isHovered || isLead ? '600' : '500'} ${
          isFullGalaxy ? 9.5 : 10.5
        }px Inter, sans-serif`;
        const tw = ctx.measureText(shortName).width;
        const x0 = n.x - tw / 2 - 4;
        const y0 = n.y + n.radius + 3;
        const x1 = x0 + tw + 8;
        const y1 = y0 + 14;

        if (!isHovered && overlapsPlaced(x0 - 2, y0 - 1, x1 + 2, y1 + 1)) {
          ctx.restore();
          continue;
        }
        placedBoxes.push({ x0, y0, x1, y1 });

        ctx.fillStyle = 'rgba(5, 9, 14, 0.88)';
        ctx.beginPath();
        ctx.roundRect(x0, y0, tw + 8, 14, 3.5);
        ctx.fill();
        ctx.fillStyle = isHovered ? '#5EEAD4' : '#F1F5F9';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(shortName, n.x, y0 + 2);
        ctx.restore();
      }

      ctx.restore();
    };

    const sim = forceSimulation<GraphNode>(simNodes)
      .force(
        'link',
        forceLink<GraphNode, GraphLink>(simLinks)
          .id((d) => d.id)
          .distance((l) => (isOrbital ? 210 : l.isCrossAxis ? 145 : 46))
          .strength((l) =>
            isOrbital
              ? 0
              : isFullGalaxy
              ? l.kind === 'coauthor'
                ? l.isCrossAxis
                  ? 0.08
                  : 0.35
                : 0.02
              : l.kind === 'coauthor'
              ? 0.32
              : 0.08
          )
      )
      .force(
        'charge',
        forceManyBody<GraphNode>().strength(isOrbital ? 0 : isFullGalaxy ? -38 : -210)
      )
      .force(
        'collide',
        forceCollide<GraphNode>()
          .radius((d) => d.radius + (isFullGalaxy ? 5.5 : 16))
          .iterations(2)
      );

    if (!isOrbital) {
      if (selectedAxes.length === 2) {
        sim
          .force(
            'x',
            forceX<GraphNode>((d) =>
              d.axisId === selectedAxes[0] ? width * 0.27 : width * 0.73
            ).strength(0.32)
          )
          .force('y', forceY<GraphNode>(height / 2).strength(0.11));
      } else if (isFullGalaxy) {
        sim
          .force(
            'x',
            forceX<GraphNode>((d) => getAxisCenter(d.axisId, width, height, 0.295).x).strength(0.38)
          )
          .force(
            'y',
            forceY<GraphNode>((d) => getAxisCenter(d.axisId, width, height, 0.295).y).strength(0.38)
          );
      } else {
        sim
          .force('x', forceX<GraphNode>(width / 2).strength(0.1))
          .force('y', forceY<GraphNode>(height / 2).strength(0.1));
      }
    }

    sim.on('tick', draw);
    simRef.current = sim;
    draw();

    const findNodeAt = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const tr = transformRef.current;
      const gx = (sx - tr.x) / tr.k;
      const gy = (sy - tr.y) / tr.k;

      for (let i = simNodes.length - 1; i >= 0; i--) {
        const n = simNodes[i];
        if (n.x == null || n.y == null) continue;
        const hitR = Math.max(10, n.radius + 5);
        if ((gx - n.x) ** 2 + (gy - n.y) ** 2 <= hitR * hitR) {
          return { node: n, sx, sy };
        }
      }
      return null;
    };

    const zoomBehavior = zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.45, 3.5])
      .filter((event) => {
        if (event.type === 'mousedown' || event.type === 'pointerdown') {
          if (findNodeAt(event.clientX, event.clientY)) return false;
        }
        return !event.button;
      })
      .on('zoom', (event) => {
        transformRef.current = event.transform;
        draw();
      });

    zoomBehaviorRef.current = zoomBehavior;
    const d3Canvas = select(canvas);
    d3Canvas.call(zoomBehavior);
    d3Canvas.call(zoomBehavior.transform, zoomIdentity);

    let pointerDownPos: { x: number; y: number } | null = null;
    let moved = false;

    const onPointerDown = (e: PointerEvent) => {
      const hit = findNodeAt(e.clientX, e.clientY);
      if (hit) {
        dragNodeRef.current = hit.node;
        pointerDownPos = { x: e.clientX, y: e.clientY };
        moved = false;
        if (hit.node.kind === 'researcher') {
          hit.node.fx = hit.node.x;
          hit.node.fy = hit.node.y;
          sim.alphaTarget(0.25).restart();
        }
        canvas.setPointerCapture(e.pointerId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragNodeRef.current) {
        if (
          pointerDownPos &&
          Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 4
        ) {
          moved = true;
        }
        if (dragNodeRef.current.kind === 'researcher') {
          const rect = canvas.getBoundingClientRect();
          const tr = transformRef.current;
          dragNodeRef.current.fx = (e.clientX - rect.left - tr.x) / tr.k;
          dragNodeRef.current.fy = (e.clientY - rect.top - tr.y) / tr.k;
          draw();
        }
        return;
      }

      const hit = findNodeAt(e.clientX, e.clientY);
      const nextId = hit ? hit.node.id : null;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (hoveredIdRef.current !== nextId) {
        hoveredIdRef.current = nextId;
        draw();
      }
      if (hit) {
        const n = hit.node;
        const deg = n.researcher ? degreeMap.get(n.researcher.id) : undefined;
        setHoveredInfo({
          title: n.kind === 'axis_bubble' ? `${n.label} — ${n.sublabel}` : n.label,
          subtitle:
            n.kind === 'axis_bubble'
              ? `${n.countLabel} ${lang === 'pt' ? 'pesquisadores' : 'researchers'}`
              : `${n.sublabel} · ${
                  n.researcher
                    ? ROLE_LABELS[n.researcher.role][lang === 'pt' ? 'shortPt' : 'shortEn']
                    : ''
                }`,
          extra:
            n.kind === 'axis_bubble'
              ? lang === 'pt'
                ? 'Clique para filtrar este eixo'
                : 'Click to focus axis'
              : deg
              ? `${deg.total} coautores (${deg.cross} inter-eixos)`
              : undefined,
          color: n.color,
          sx: hit.sx,
          sy: hit.sy,
        });
      } else {
        setHoveredInfo(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragNodeRef.current) {
        const clicked = dragNodeRef.current;
        if (clicked.kind === 'researcher' && clicked.id !== egoId) {
          clicked.fx = null;
          clicked.fy = null;
        }
        dragNodeRef.current = null;
        sim.alphaTarget(0);
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {}

        if (!moved) {
          if (clicked.kind === 'axis_bubble') {
            setHoveredInfo(null);
            hoveredIdRef.current = null;
            setLens('constellation');
            setSelectedAxes([clicked.axisId]);
          } else if (clicked.researcher) {
            onSelectResearcher(clicked.researcher.id);
          }
        }
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);

    return () => {
      sim.stop();
      d3Canvas.on('.zoom', null);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
    };
  }, [graphData, dimensions, lens, selectedAxes, egoId, lang, onSelectResearcher, degreeMap]);

  const handleZoomStep = (factor: number) => {
    const canvas = canvasRef.current;
    const zb = zoomBehaviorRef.current;
    if (!canvas || !zb) return;
    select(canvas).call(zb.scaleBy, factor);
  };

  const handleResetZoom = () => {
    const canvas = canvasRef.current;
    const zb = zoomBehaviorRef.current;
    if (!canvas || !zb) return;
    select(canvas).call(zb.transform, zoomIdentity);
  };

  const toggleAxisPill = (axId: AxisId) => {
    setEgoId(null);
    onClearFocusedResearcher();
    if (lens === 'orbital') setLens('constellation');
    setSelectedAxes((prev) => {
      const next = prev.includes(axId)
        ? prev.filter((x) => x !== axId)
        : prev.length >= 2
        ? [prev[1], axId]
        : [...prev, axId];
      if (next.length === 2) setSelectedMatrixPair([next[0], next[1]]);
      return next;
    });
  };

  const searchedResearchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return researchers
      .filter((r) => r.name.toLowerCase().includes(q) || r.unit.toLowerCase().includes(q))
      .slice(0, 6);
  }, [researchers, searchQuery]);

  // Matrix Pair Inspector Data
  const activePairInfo = useMemo(() => {
    const [a, b] = selectedMatrixPair;
    const cell = matrix[a - 1][b - 1];
    const pairEdges = edges.filter((e) => {
      const ra = rById.get(e.source);
      const rb = rById.get(e.target);
      if (!ra || !rb) return false;
      if (a === b) return ra.primaryAxis === a && rb.primaryAxis === b;
      return (
        (ra.primaryAxis === a && rb.primaryAxis === b) ||
        (ra.primaryAxis === b && rb.primaryAxis === a)
      );
    });
    const pairBridges =
      a === b
        ? []
        : bridges
            .filter(
              (br) =>
                (br.sourceAxis === a && br.targetAxis === b) ||
                (br.sourceAxis === b && br.targetAxis === a)
            )
            .slice(0, 6);
    return { a, b, cell, pairEdges, pairBridges };
  }, [selectedMatrixPair, matrix, edges, bridges, rById]);

  return (
    <div className="space-y-4">
      {/* Control Bar */}
      <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 3 Analytical Lenses */}
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#060A0F] p-1 border border-slate-900/[0.06] dark:border-white/[0.06]">
            {(
              [
                { id: 'constellation', label: t.lensConstellation },
                { id: 'orbital', label: t.lensOrbital },
                { id: 'matrix', label: t.lensMatrix },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setLens(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  lens === item.id
                    ? 'bg-white dark:bg-[#141E2B] text-slate-950 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Right Controls: Edge Layer OR FAPESP Exports + Node Search */}
          <div className="flex flex-wrap items-center gap-2">
            {lens !== 'matrix' ? (
              <>
                {(selectedAxes.length > 0 || egoId) && (
                  <button
                    onClick={() => {
                      setSelectedAxes([]);
                      setEgoId(null);
                      onClearFocusedResearcher();
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t.backToMacro}
                  </button>
                )}

                <div className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'all', label: t.modes.all },
                      { id: 'coauthor', label: t.modes.coauthor },
                      { id: 'topic', label: t.modes.topic },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setEdgeMode(m.id)}
                      className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                        edgeMode === m.id
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Search Researcher */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchNode}
                    className="pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-xs text-slate-900 dark:text-white w-48 focus:outline-none focus:border-teal-500"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}

                  {searchedResearchers.length > 0 && (
                    <div className="absolute right-0 mt-1 w-64 rounded-xl bg-white dark:bg-[#0B1118] border border-slate-900/15 dark:border-white/15 shadow-2xl z-30 py-1">
                      {searchedResearchers.map((r) => (
                        <button
                          key={r.id}
                          onClick={() => {
                            setEgoId(r.id);
                            setLens('constellation');
                            setSearchQuery('');
                          }}
                          className="w-full px-3 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-white/5 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {r.name}
                          </span>
                          <span
                            className="px-1.5 py-0.2 rounded text-[10px] font-mono-code font-bold text-white shrink-0"
                            style={{ backgroundColor: AXIS_MAP[r.primaryAxis].color }}
                          >
                            {AXIS_MAP[r.primaryAxis].code}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    triggerDownload(
                      'climares_relatorio_integracao_fapesp.md',
                      generateFapespReportMarkdown(researchers, edges, bridges, matrix, lang),
                      'text/markdown;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.exportReport}
                </button>
                <button
                  onClick={() =>
                    triggerDownload(
                      'climares_matriz_11x11.csv',
                      generateMatrixCsv(matrix),
                      'text/csv;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-900/15 dark:border-white/15 hover:border-teal-500/50 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-teal-500" />
                  {t.exportCsv}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 11-Axis Filter / Bipartite Comparator Strip */}
        {lens !== 'matrix' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[10px] font-mono-code uppercase tracking-widest text-slate-400 pr-1 shrink-0">
              {lang === 'pt' ? 'Filtrar / Comparar (até 2):' : 'Filter / Compare (up to 2):'}
            </span>
            {AXES.map((ax) => {
              const active = selectedAxes.includes(ax.id);
              return (
                <button
                  key={ax.id}
                  onClick={() => toggleAxisPill(ax.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition cursor-pointer ${
                    active
                      ? 'text-white shadow-2xs'
                      : 'bg-slate-50 dark:bg-[#060A0F] text-slate-600 dark:text-slate-300 border-slate-900/[0.08] dark:border-white/[0.08] hover:border-slate-400'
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
        )}
      </div>

      {/* VIEWPORT: EITHER 60FPS CANVAS OBSERVATORY OR 11x11 SILO MATRIX */}
      {lens !== 'matrix' ? (
        <div
          ref={containerRef}
          className="relative w-full h-[640px] lg:h-[700px] rounded-2xl overflow-hidden observatory-bg border border-slate-800/90 shadow-xl"
        >
          <canvas ref={canvasRef} className="block w-full h-full touch-none" />

          {/* Ego Banner */}
          {egoId && rById.get(egoId) && (
            <div className="absolute top-3.5 left-3.5 flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-950/90 backdrop-blur-md border border-slate-700 text-xs text-white">
              <User className="w-3.5 h-3.5 text-teal-400" />
              <span>
                {lang === 'pt' ? 'Vizinhança Ego:' : 'Ego Network:'}{' '}
                <strong>{rById.get(egoId)!.name}</strong>
              </span>
              <button
                onClick={() => {
                  setEgoId(null);
                  onClearFocusedResearcher();
                }}
                className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Camera Zoom Controls */}
          <div className="absolute top-3.5 right-3.5 flex flex-col gap-1 bg-slate-950/85 backdrop-blur-md border border-slate-800 rounded-xl p-1">
            <button
              onClick={() => handleZoomStep(1.28)}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              title="Zoom +"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleZoomStep(0.78)}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              title="Zoom -"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={handleResetZoom}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              title="Centralizar"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom Legend */}
          <div className="absolute bottom-3.5 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="px-3.5 py-2 rounded-xl bg-slate-950/88 backdrop-blur-md border border-slate-800/90 text-[11px] text-slate-300 flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-2">
                <span className="w-4 h-0.5 bg-[#2DD4BF] inline-block" />
                {lang === 'pt' ? 'Coautoria inter-eixos' : 'Cross-axis co-authorship'}
              </span>
              <span className="flex items-center gap-2">
                <span className="w-4 h-0.5 bg-slate-400/60 inline-block" />
                {lang === 'pt' ? 'Coautoria interna' : 'Intra-axis co-authorship'}
              </span>
              <span className="flex items-center gap-2">
                <span className="w-4 h-0 border-t-2 border-dashed border-[#F59E0B] inline-block" />
                {lang === 'pt' ? 'Sinergia temática (0 artigos)' : 'Latent topic synergy'}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full border border-[#5EEAD4] inline-block" />
                {lang === 'pt' ? 'Articulador inter-eixos' : 'Cross-axis broker'}
              </span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-950/85 border border-slate-800 text-[11px] font-mono-code text-slate-400 hidden lg:block">
              {graphData.nodes.length} {lang === 'pt' ? 'nós' : 'nodes'} · {graphData.links.length}{' '}
              {lang === 'pt' ? 'arestas' : 'edges'}
            </div>
          </div>

          {/* Hover Tooltip */}
          {hoveredInfo && !dragNodeRef.current && (
            <div
              className="pointer-events-none absolute z-20 max-w-xs px-3 py-2 rounded-xl bg-slate-950/95 border border-slate-700/90 shadow-2xl text-xs text-white"
              style={{
                left: Math.min(dimensions.width - 250, Math.max(12, hoveredInfo.sx + 14)),
                top: Math.min(dimensions.height - 95, Math.max(12, hoveredInfo.sy - 10)),
              }}
            >
              <div className="font-display font-bold text-xs" style={{ color: hoveredInfo.color }}>
                {hoveredInfo.title}
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">{hoveredInfo.subtitle}</div>
              {hoveredInfo.extra && (
                <div className="text-[10px] font-mono-code text-teal-400 mt-1">
                  {hoveredInfo.extra}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* LENS 3: INTERACTIVE 11x11 COUPLING & SILO MATRIX */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5 overflow-x-auto">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display font-bold text-sm sm:text-base text-slate-950 dark:text-white">
                  {lang === 'pt'
                    ? 'Matriz de Acoplamento Empírico & Silos (11 × 11)'
                    : 'Empirical Coupling & Silo Matrix (11 × 11)'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'pt'
                    ? 'Clique em qualquer célula para inspecionar artigos conjuntos ou pares recomendados.'
                    : 'Click any cell to inspect joint papers or recommended cross-axis pairs.'}
                </p>
              </div>
            </div>

            <table className="w-full border-collapse select-none text-center">
              <thead>
                <tr>
                  <th className="p-1 text-[10px] font-mono-code text-slate-400" />
                  {AXES.map((ax) => (
                    <th
                      key={ax.id}
                      className="p-1 text-[10px] font-mono-code font-bold"
                      style={{ color: ax.color }}
                      title={ax.name[lang]}
                    >
                      {ax.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.map((row, i) => {
                  const rowAx = AXES[i];
                  return (
                    <tr key={rowAx.id}>
                      <th
                        className="p-1 pr-2 text-right text-[10px] font-mono-code font-bold whitespace-nowrap"
                        style={{ color: rowAx.color }}
                        title={rowAx.name[lang]}
                      >
                        {rowAx.code}
                      </th>
                      {row.map((cell) => {
                        const isDiag = cell.axisA === cell.axisB;
                        const isSelected =
                          (selectedMatrixPair[0] === cell.axisA &&
                            selectedMatrixPair[1] === cell.axisB) ||
                          (selectedMatrixPair[0] === cell.axisB &&
                            selectedMatrixPair[1] === cell.axisA);

                        let bg = 'bg-slate-100/70 dark:bg-white/[0.025] text-slate-400';
                        if (isDiag) {
                          bg = 'bg-slate-900/[0.07] dark:bg-white/[0.07] text-slate-700 dark:text-slate-200';
                        } else if (cell.status === 'strong') {
                          bg = 'bg-teal-500/25 dark:bg-teal-500/30 text-teal-900 dark:text-teal-200 font-bold';
                        } else if (cell.status === 'emerging') {
                          bg = 'bg-teal-500/12 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300';
                        } else if (cell.status === 'silo_opportunity') {
                          bg =
                            'bg-amber-500/18 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-500/40';
                        }

                        return (
                          <td key={`${cell.axisA}-${cell.axisB}`} className="p-0.5">
                            <button
                              onClick={() => setSelectedMatrixPair([cell.axisA, cell.axisB])}
                              className={`w-full h-9 rounded-md text-[10px] font-mono-code transition flex flex-col items-center justify-center cursor-pointer ${bg} ${
                                isSelected ? 'ring-2 ring-slate-950 dark:ring-white' : ''
                              }`}
                            >
                              {cell.jointPapers > 0 ? (
                                <span>{cell.jointPapers}p</span>
                              ) : !isDiag && cell.latentBridges > 0 ? (
                                <span className="opacity-85">·{cell.latentBridges}</span>
                              ) : (
                                <span className="opacity-30">—</span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Matrix Legend */}
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 mt-4 pt-3 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-teal-500/30 inline-block" />
                {lang === 'pt' ? 'Coautoria consolidada (Np)' : 'Active co-authorship (Np)'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-amber-500/25 ring-1 ring-amber-500/50 inline-block" />
                {lang === 'pt'
                  ? 'Silo prioritário (0 artigos, ·N pontes)'
                  : 'Silo opportunity (0 papers, ·N bridges)'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-slate-900/10 dark:bg-white/10 inline-block" />
                {lang === 'pt' ? 'Diagonal intra-eixo' : 'Intra-axis diagonal'}
              </span>
            </div>
          </div>

          {/* Right 5 Cols: Selected Cell Inspector */}
          <div className="xl:col-span-5 bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/[0.08] dark:border-white/[0.08]">
              <div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="px-2 py-0.5 rounded text-xs font-mono-code font-bold text-white"
                    style={{ backgroundColor: AXIS_MAP[activePairInfo.a].color }}
                  >
                    {AXIS_MAP[activePairInfo.a].code}
                  </span>
                  <span className="text-slate-400 font-mono-code">↔</span>
                  <span
                    className="px-2 py-0.5 rounded text-xs font-mono-code font-bold text-white"
                    style={{ backgroundColor: AXIS_MAP[activePairInfo.b].color }}
                  >
                    {AXIS_MAP[activePairInfo.b].code}
                  </span>
                </div>
                <h4 className="font-display font-bold text-sm sm:text-base text-slate-950 dark:text-white mt-1.5">
                  {AXIS_MAP[activePairInfo.a].shortName[lang]} ×{' '}
                  {AXIS_MAP[activePairInfo.b].shortName[lang]}
                </h4>
              </div>

              {activePairInfo.a !== activePairInfo.b && (
                <button
                  onClick={() => {
                    setSelectedAxes([activePairInfo.a, activePairInfo.b]);
                    setLens('constellation');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 cursor-pointer shrink-0"
                >
                  <Network className="w-3.5 h-3.5" />
                  {lang === 'pt' ? 'Comparar Grafo' : 'Compare Graph'}
                </button>
              )}
            </div>

            {/* Active Co-Authorships */}
            {activePairInfo.pairEdges.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-teal-600 dark:text-teal-400">
                  {lang === 'pt'
                    ? `Vínculos Verificados (${activePairInfo.pairEdges.length})`
                    : `Verified Co-Authorships (${activePairInfo.pairEdges.length})`}
                </div>
                <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                  {activePairInfo.pairEdges.map((e) => {
                    const ra = rById.get(e.source);
                    const rb = rById.get(e.target);
                    if (!ra || !rb) return null;
                    return (
                      <div
                        key={e.id}
                        className="p-2.5 rounded-xl border border-slate-900/[0.07] dark:border-white/[0.07] bg-slate-900/[0.015] dark:bg-white/[0.015] text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              onClick={() => onSelectResearcher(ra.id)}
                              className="font-semibold hover:text-teal-500 truncate cursor-pointer"
                            >
                              {ra.name}
                            </button>
                            <span className="text-slate-400">·</span>
                            <button
                              onClick={() => onSelectResearcher(rb.id)}
                              className="font-semibold hover:text-teal-500 truncate cursor-pointer"
                            >
                              {rb.name}
                            </button>
                          </div>
                          <span className="font-mono-code text-[10px] font-bold text-teal-600 dark:text-teal-400 shrink-0">
                            {e.paperCount || 1}p
                          </span>
                        </div>
                        {e.samplePaperTitle && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">
                            {e.samplePaperTitle}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recommended Untapped Bridges */}
            {activePairInfo.pairBridges.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                  {lang === 'pt'
                    ? `Pontes Recomendadas (${activePairInfo.pairBridges.length})`
                    : `Recommended Bridges (${activePairInfo.pairBridges.length})`}
                </div>
                <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                  {activePairInfo.pairBridges.map((br) => {
                    const ra = rById.get(br.sourceId);
                    const rb = rById.get(br.targetId);
                    if (!ra || !rb) return null;
                    return (
                      <div
                        key={br.id}
                        className="p-2.5 rounded-xl border border-slate-900/[0.07] dark:border-white/[0.07] bg-slate-900/[0.015] dark:bg-white/[0.015] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex -space-x-2 shrink-0">
                            <ResearcherAvatar researcher={ra} size="xs" />
                            <ResearcherAvatar researcher={rb} size="xs" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {ra.name.split(' ')[0]} ↔ {rb.name.split(' ')[0]}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {br.reasons[0]?.shortTag[lang]}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => onOpenWarmIntro(rb, br)}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-teal-600 text-white hover:bg-teal-500 shrink-0 cursor-pointer"
                        >
                          {lang === 'pt' ? 'Conectar' : 'Connect'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activePairInfo.pairEdges.length === 0 && activePairInfo.pairBridges.length === 0 && (
              <p className="text-xs text-slate-500 py-8 text-center">
                {lang === 'pt'
                  ? 'Nenhuma coautoria ou ponte direta acima do limiar para este par.'
                  : 'No direct co-authorships or high-scoring bridges for this pair yet.'}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
