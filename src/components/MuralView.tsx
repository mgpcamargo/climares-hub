import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Folder,
  GitBranch,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Wifi,
  X,
} from 'lucide-react';
import { AXES, AXIS_MAP } from '../data/axes';
import {
  buildNewMuralIssueUrl,
  fetchLiveMuralPosts,
  fetchLiveReplies,
} from '../engine/liveBackend';
import { POST_KIND_META, UI } from '../i18n';
import {
  AxisId,
  Lang,
  LatentBridge,
  MuralFolderId,
  MuralPost,
  MuralPostKind,
  MuralReply,
  Researcher,
} from '../types';
import { ResearcherAvatar } from './ResearcherAvatar';

interface MuralViewProps {
  researchers: Researcher[];
  bridges: LatentBridge[];
  lang: Lang;
  onSelectResearcher: (id: string) => void;
  onOpenWarmIntro: (target: Researcher, bridge: LatentBridge | null, fromId?: string) => void;
  onPostsLoaded?: (count: number) => void;
}

const FALLBACK_POSTS: MuralPost[] = [
  {
    id: 'sys-welcome',
    folderId: 'general',
    kind: 'discussion',
    title: 'Mural & Fórum Científico CLIMARES (Sincronizado via GitHub Issues)',
    authorName: 'Coordenação Digital CLIMARES',
    authorUnit: 'IEE-USP',
    isSystemSeed: true,
    createdAt: 'Nov 2026',
    body: 'Este canal centraliza ofertas de bases de dados, demandas de variáveis entre os 11 Eixos Temáticos, chamadas para artigos conjuntos e avisos administrativos FAPESP.\n\nToda publicação submetida via GitHub Issues fica imediatamente disponível online para todos os pesquisadores do Centro.',
    tags: ['Governança', '11 Eixos'],
    pinned: true,
    repliesCount: 0,
  },
  {
    id: 'offer-cmip7',
    folderId: 'axis-1',
    kind: 'offer',
    title: 'CMIP7 Area Explorer — Recortes espaciais e scripts ESGF-NG para bacias brasileiras',
    authorName: 'Marcelo Camargo',
    authorResearcherId: 'marcelo-camargo',
    authorUnit: 'IAG-USP',
    authorAxis: 1,
    createdAt: 'Nov 2026',
    body: 'Disponibilizo a aplicação web CMIP7 Area Explorer (https://mgpcamargo.github.io/cmip7-area-explorer/) para seleção interativa de recortes espaciais sobre bacias sul-americanas, inspeção de variáveis MIP-DRS7 e geração automatizada de scripts de download CMIP7 para uso nos demais eixos.',
    tags: ['CMIP7', 'ESGF-NG', 'Projeções Climáticas'],
    repliesCount: 0,
  },
];

export const MuralView: React.FC<MuralViewProps> = ({
  researchers,
  bridges,
  lang,
  onSelectResearcher,
  onOpenWarmIntro,
  onPostsLoaded,
}) => {
  const t = UI[lang].mural;
  const [subTab, setSubTab] = useState<'matchmaker' | 'board'>('matchmaker');

  // Matchmaker state
  const [myAxis, setMyAxis] = useState<AxisId | 'all'>('all');
  const [myResearcherId, setMyResearcherId] = useState<string>('all');

  // Board state
  const [posts, setPosts] = useState<MuralPost[]>(FALLBACK_POSTS);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeFolder, setActiveFolder] = useState<MuralFolderId>('all');
  const [kindFilter, setKindFilter] = useState<MuralPostKind | 'all'>('all');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [repliesMap, setRepliesMap] = useState<Record<string, MuralReply[]>>({});
  const [loadingReplies, setLoadingReplies] = useState(false);

  // New Post Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [newKind, setNewKind] = useState<MuralPostKind>('offer');
  const [newFolder, setNewFolder] = useState<Exclude<MuralFolderId, 'all'>>('general');
  const [newAuthorName, setNewAuthorName] = useState('');
  const [newAuthorUnit, setNewAuthorUnit] = useState('');
  const [newAuthorAxis, setNewAuthorAxis] = useState<AxisId>(1);
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');

  const rById = useMemo(() => new Map(researchers.map((r) => [r.id, r])), [researchers]);

  const loadPosts = async () => {
    setLoading(true);
    try {
      const live = await fetchLiveMuralPosts();
      if (live.length > 0) {
        setPosts(live);
        onPostsLoaded?.(live.length);
      } else {
        setPosts(FALLBACK_POSTS);
        onPostsLoaded?.(FALLBACK_POSTS.length);
      }
    } catch {
      setPosts(FALLBACK_POSTS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, []);

  // Matchmaker filtered bridges
  const matchedBridges = useMemo(() => {
    return bridges
      .filter((b) => {
        if (myResearcherId !== 'all') {
          return b.sourceId === myResearcherId || b.targetId === myResearcherId;
        }
        if (myAxis !== 'all') {
          return b.sourceAxis === myAxis || b.targetAxis === myAxis;
        }
        return true;
      })
      .slice(0, 48);
  }, [bridges, myAxis, myResearcherId]);

  const folders = useMemo(() => {
    return [
      { id: 'all' as MuralFolderId, label: t.allFolders, code: 'TUDO', color: '#0D9488' },
      { id: 'general' as MuralFolderId, label: t.generalFolder, code: 'GERAL', color: '#14B8A6' },
      { id: 'admin' as MuralFolderId, label: t.adminFolder, code: 'FAPESP', color: '#F59E0B' },
      ...AXES.map((ax) => ({
        id: `axis-${ax.id}` as MuralFolderId,
        label: ax.shortName[lang],
        code: ax.code,
        color: ax.color,
      })),
    ];
  }, [lang, t.allFolders, t.generalFolder, t.adminFolder]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = { all: posts.length };
    for (const p of posts) {
      counts[p.folderId] = (counts[p.folderId] || 0) + 1;
    }
    return counts;
  }, [posts]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (activeFolder !== 'all' && p.folderId !== activeFolder) return false;
      if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
      return true;
    });
  }, [posts, activeFolder, kindFilter]);

  const activePost = useMemo(
    () => filteredPosts.find((p) => p.id === selectedPostId) || filteredPosts[0] || null,
    [filteredPosts, selectedPostId]
  );

  useEffect(() => {
    if (!activePost?.issueNumber || repliesMap[activePost.id]) return;
    let cancelled = false;
    setLoadingReplies(true);
    fetchLiveReplies(activePost.issueNumber)
      .then((reps) => {
        if (!cancelled) {
          setRepliesMap((prev) => ({ ...prev, [activePost.id]: reps }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingReplies(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activePost?.id, activePost?.issueNumber]);

  const newIssueUrl = buildNewMuralIssueUrl({
    folderId: newFolder,
    kind: newKind,
    title: newTitle || 'Nova publicação CLIMARES',
    body: newBody,
    authorName: newAuthorName || 'Pesquisador CLIMARES',
    authorUnit: newAuthorUnit || undefined,
    authorAxis: newAuthorAxis,
  });

  const mailtoPostUrl = `mailto:climares@iee.usp.br?subject=${encodeURIComponent(
    `[Mural CLIMARES - ${newFolder.toUpperCase()}] ${newTitle}`
  )}&body=${encodeURIComponent(
    `Autor: ${newAuthorName} (${newAuthorUnit}, Eixo ${newAuthorAxis})\nTipo: ${POST_KIND_META[newKind].pt}\n\n${newBody}`
  )}`;

  const sortedPeople = useMemo(
    () => [...researchers].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [researchers]
  );

  return (
    <div className="space-y-4">
      {/* Mode Switcher Bar */}
      <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#060A0F] p-1 border border-slate-900/[0.06] dark:border-white/[0.06]">
          <button
            onClick={() => setSubTab('matchmaker')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subTab === 'matchmaker'
                ? 'bg-white dark:bg-[#141E2B] text-slate-950 dark:text-white shadow-2xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5 text-amber-500" />
            {t.tabMatchmaker}
            <span className="font-mono-code text-[10px] opacity-75">{bridges.length}</span>
          </button>
          <button
            onClick={() => setSubTab('board')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subTab === 'board'
                ? 'bg-white dark:bg-[#141E2B] text-slate-950 dark:text-white shadow-2xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-teal-500" />
            {t.tabBoard}
            <span className="font-mono-code text-[10px] opacity-75">{posts.length}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'board' && (
            <>
              <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-mono-code text-emerald-600 dark:text-emerald-400">
                <Wifi className="w-3.5 h-3.5" />
                {t.liveSynced}
              </span>
              <button
                onClick={loadPosts}
                className="p-2 rounded-lg border border-slate-900/10 dark:border-white/10 text-slate-500 hover:text-teal-500 cursor-pointer"
                title="Sincronizar"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </>
          )}
          <button
            onClick={() => {
              if (activeFolder !== 'all') setNewFolder(activeFolder);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.newPost}
          </button>
        </div>
      </div>

      {subTab === 'matchmaker' ? (
        /* TAB 1: CROSS-AXIS MATCHMAKER */
        <div className="space-y-4">
          {/* Personalization Bar ("Quem é você?" / "Qual o seu Eixo?") */}
          <div className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5 max-w-xl">
              <h3 className="font-display font-bold text-sm sm:text-base text-slate-950 dark:text-white">
                {lang === 'pt'
                  ? 'Pareamento Científico Empírico entre os 11 Eixos'
                  : 'Empirical Cross-Axis Collaborator Matchmaking'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'pt'
                  ? 'Pares de pesquisadores de eixos distintos que publicam sobre os mesmos tópicos OpenAlex ou atuam nos mesmos territórios, mas ainda não possuem artigos juntos.'
                  : 'Researcher pairs from distinct axes sharing empirical OpenAlex topics or study territories with zero joint papers so far.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={myAxis}
                onChange={(e) => {
                  setMyAxis(e.target.value === 'all' ? 'all' : (Number(e.target.value) as AxisId));
                  setMyResearcherId('all');
                }}
                className="text-xs font-semibold bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">
                  {lang === 'pt' ? 'Filtrar por Eixo (Todos)' : 'Filter by Axis (All)'}
                </option>
                {AXES.map((ax) => (
                  <option key={ax.id} value={ax.id}>
                    {ax.code} — {ax.shortName[lang]}
                  </option>
                ))}
              </select>

              <select
                value={myResearcherId}
                onChange={(e) => setMyResearcherId(e.target.value)}
                className="text-xs font-semibold bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 max-w-[260px] cursor-pointer"
              >
                <option value="all">
                  {lang === 'pt' ? 'Filtrar por Pesquisador (Todos)' : 'Filter by Researcher (All)'}
                </option>
                {sortedPeople.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({AXIS_MAP[r.primaryAxis].code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Matchmaker Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {matchedBridges.map((br) => {
              const rA = rById.get(br.sourceId);
              const rB = rById.get(br.targetId);
              if (!rA || !rB) return null;
              const axA = AXIS_MAP[rA.primaryAxis];
              const axB = AXIS_MAP[rB.primaryAxis];
              const senderId =
                myResearcherId !== 'all'
                  ? myResearcherId
                  : myAxis !== 'all'
                  ? rA.primaryAxis === myAxis
                    ? rA.id
                    : rB.id
                  : rA.id;
              const targetPerson = senderId === rA.id ? rB : rA;

              return (
                <div
                  key={br.id}
                  className="bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] hover:border-teal-500/50 transition p-4 flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono-code font-bold text-white"
                          style={{ backgroundColor: axA.color }}
                        >
                          {axA.code}
                        </span>
                        <span className="text-xs font-mono-code text-slate-400">↔</span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono-code font-bold text-white"
                          style={{ backgroundColor: axB.color }}
                        >
                          {axB.code}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono-code font-bold text-amber-600 dark:text-amber-400">
                        {br.score}% {lang === 'pt' ? 'sinergia' : 'synergy'}
                      </span>
                    </div>

                    {/* Paired Researchers */}
                    <div className="grid grid-cols-2 gap-2">
                      {[rA, rB].map((person) => (
                        <button
                          key={person.id}
                          onClick={() => onSelectResearcher(person.id)}
                          className="text-left p-2 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] hover:bg-teal-500/10 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <ResearcherAvatar researcher={person} size="xs" />
                            <span className="font-display font-bold text-xs text-slate-900 dark:text-white truncate">
                              {person.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-1">
                            {person.unit}
                          </div>
                        </button>
                      ))}
                    </div>

                    {/* Empirical Convergence Reasons */}
                    <div className="space-y-1">
                      {br.reasons.map((reason, idx) => (
                        <p
                          key={idx}
                          className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug"
                        >
                          · {reason.text[lang]}
                        </p>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono-code text-slate-400 truncate">
                      {br.reasons[0]?.shortTag[lang]}
                    </span>
                    <button
                      onClick={() => onOpenWarmIntro(targetPerson, br, senderId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500 shrink-0 cursor-pointer"
                    >
                      <Mail className="w-3 h-3" />
                      {lang === 'pt' ? 'Apresentar Par' : 'Connect Pair'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* TAB 2: LIVE SHARED MURAL & FORUM */
        <div className="space-y-3">
          {/* Post Kind Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setKindFilter('all')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                kindFilter === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'bg-white dark:bg-[#0B1118] border border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.allKinds}
            </button>
            {(['offer', 'need', 'paper', 'discussion'] as MuralPostKind[]).map((k) => {
              const meta = POST_KIND_META[k];
              const active = kindFilter === k;
              return (
                <button
                  key={k}
                  onClick={() => setKindFilter(active ? 'all' : k)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-white dark:bg-[#0B1118] text-slate-600 dark:text-slate-300 border-slate-900/10 dark:border-white/10'
                  }`}
                >
                  {meta[lang]}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Channels Sidebar */}
            <aside className="lg:col-span-3 bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-3 space-y-1 max-h-[640px] overflow-y-auto">
              <div className="px-2 py-1 text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 text-teal-500" />
                {lang === 'pt' ? 'Canais' : 'Channels'}
              </div>
              {folders.map((f) => {
                const active = f.id === activeFolder;
                const cnt = folderCounts[f.id] || 0;
                return (
                  <button
                    key={f.id}
                    onClick={() => setActiveFolder(f.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-mono-code font-bold text-white shrink-0"
                        style={{ backgroundColor: f.color }}
                      >
                        {f.code}
                      </span>
                      <span className="truncate">{f.label}</span>
                    </div>
                    {cnt > 0 && (
                      <span className="text-[10px] font-mono-code px-1.5 py-0.2 rounded bg-teal-500/15 text-teal-600 dark:text-teal-300 font-bold">
                        {cnt}
                      </span>
                    )}
                  </button>
                );
              })}
            </aside>

            {/* Feed List */}
            <section className="lg:col-span-4 bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-4 space-y-2.5 max-h-[640px] overflow-y-auto">
              {filteredPosts.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'pt'
                      ? 'Nenhuma publicação neste canal ainda.'
                      : 'No posts in this channel yet.'}
                  </p>
                  <button
                    onClick={() => {
                      if (activeFolder !== 'all') setNewFolder(activeFolder);
                      setModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-600 text-white cursor-pointer"
                  >
                    {t.newPost}
                  </button>
                </div>
              ) : (
                filteredPosts.map((p) => {
                  const kMeta = POST_KIND_META[p.kind];
                  const linkedMember = p.authorResearcherId
                    ? rById.get(p.authorResearcherId)
                    : undefined;
                  const isSel = activePost?.id === p.id;

                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPostId(p.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                        isSel
                          ? 'bg-teal-500/[0.08] border-teal-500/50'
                          : 'bg-slate-900/[0.015] dark:bg-white/[0.015] border-slate-900/[0.07] dark:border-white/[0.07] hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span
                          className={`text-[10px] font-mono-code font-bold px-2 py-0.5 rounded border ${kMeta.badgeCls}`}
                        >
                          {lang === 'pt' ? kMeta.codePt : kMeta.codeEn}
                        </span>
                        <span className="text-[10px] font-mono-code text-slate-400">
                          {p.createdAt}
                        </span>
                      </div>

                      <h3 className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white leading-snug">
                        {p.title}
                      </h3>

                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {linkedMember && (
                            <ResearcherAvatar researcher={linkedMember} size="xs" />
                          )}
                          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                            {p.authorName}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono-code text-teal-600 dark:text-teal-400 font-semibold shrink-0">
                          {p.repliesCount} {t.replies}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </section>

            {/* Active Thread Reader */}
            <section className="lg:col-span-5 bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.08] p-5 flex flex-col justify-between max-h-[640px]">
              {activePost ? (
                <>
                  <div className="overflow-y-auto space-y-4 pr-1">
                    <div className="pb-4 border-b border-slate-900/[0.08] dark:border-white/[0.08]">
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span
                          className={`text-[10px] font-mono-code font-bold px-2 py-0.5 rounded border ${
                            POST_KIND_META[activePost.kind].badgeCls
                          }`}
                        >
                          {POST_KIND_META[activePost.kind][lang]}
                        </span>
                        <span className="text-xs font-mono-code text-slate-400">
                          {activePost.createdAt}
                        </span>
                      </div>

                      <h2 className="font-display font-extrabold text-base sm:text-lg text-slate-950 dark:text-white leading-snug">
                        {activePost.title}
                      </h2>

                      <div className="flex items-center gap-2.5 mt-3">
                        {activePost.authorResearcherId &&
                        rById.get(activePost.authorResearcherId) ? (
                          <button
                            onClick={() => onSelectResearcher(activePost.authorResearcherId!)}
                            className="flex items-center gap-2.5 cursor-pointer group"
                          >
                            <ResearcherAvatar
                              researcher={rById.get(activePost.authorResearcherId)!}
                              size="sm"
                            />
                            <div className="text-left">
                              <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-teal-500">
                                {activePost.authorName}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {activePost.authorUnit}
                                {activePost.authorAxis
                                  ? ` · ${AXIS_MAP[activePost.authorAxis].code}`
                                  : ''}
                              </div>
                            </div>
                          </button>
                        ) : (
                          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            {activePost.authorName}
                            {activePost.authorUnit ? ` (${activePost.authorUnit})` : ''}
                          </div>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 mt-3.5 leading-relaxed whitespace-pre-line">
                        {activePost.body}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {loadingReplies && (
                        <p className="text-xs text-slate-400">Carregando respostas...</p>
                      )}
                      {(repliesMap[activePost.id] || []).map((rep) => (
                        <div
                          key={rep.id}
                          className="p-3 rounded-xl bg-slate-900/[0.02] dark:bg-white/[0.025] border border-slate-900/[0.07] dark:border-white/[0.07]"
                        >
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <strong className="text-slate-900 dark:text-white">
                              {rep.authorName}
                            </strong>
                            <span className="font-mono-code text-slate-400">
                              {rep.createdAt}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                            {rep.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 mt-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      {lang === 'pt'
                        ? 'Visível em tempo real para todos os 11 Eixos.'
                        : 'Visible live across all 11 Axes.'}
                    </span>
                    {activePost.issueUrl ? (
                      <a
                        href={`${activePost.issueUrl}#issuecomment-new`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500 shrink-0"
                      >
                        {t.replyBtn} <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <button
                        onClick={() => setModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500 shrink-0 cursor-pointer"
                      >
                        {t.newPost}
                      </button>
                    )}
                  </div>
                </>
              ) : null}
            </section>
          </div>
        </div>
      )}

      {/* Publish Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="animate-modal w-full max-w-lg bg-white dark:bg-[#0B1118] rounded-2xl border border-slate-900/15 dark:border-white/15 overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-900/[0.08] dark:border-white/[0.08] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                {t.modalTitle}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                {(['offer', 'need', 'paper', 'discussion'] as MuralPostKind[]).map((k) => {
                  const meta = POST_KIND_META[k];
                  const active = newKind === k;
                  return (
                    <button
                      type="button"
                      key={k}
                      onClick={() => setNewKind(k)}
                      className={`p-2.5 rounded-xl font-semibold border text-left transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent'
                          : 'border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {meta[lang]}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-mono-code text-[10px] uppercase text-slate-400 mb-1">
                    {t.folderLabel}
                  </label>
                  <select
                    value={newFolder}
                    onChange={(e) =>
                      setNewFolder(e.target.value as Exclude<MuralFolderId, 'all'>)
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-slate-900 dark:text-white"
                  >
                    {folders
                      .filter((f) => f.id !== 'all')
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          [{f.code}] {f.label}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono-code text-[10px] uppercase text-slate-400 mb-1">
                    Seu Eixo
                  </label>
                  <select
                    value={newAuthorAxis}
                    onChange={(e) => setNewAuthorAxis(Number(e.target.value) as AxisId)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-slate-900 dark:text-white"
                  >
                    {AXES.map((ax) => (
                      <option key={ax.id} value={ax.id}>
                        {ax.code} — {ax.shortName[lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newAuthorName}
                  onChange={(e) => setNewAuthorName(e.target.value)}
                  placeholder="Seu nome"
                  className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newAuthorUnit}
                  onChange={(e) => setNewAuthorUnit(e.target.value)}
                  placeholder="Unidade (ex.: IAG-USP, CEMADEN)"
                  className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-slate-900 dark:text-white"
                />
              </div>

              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t.titleLabel}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-slate-900 dark:text-white"
              />

              <textarea
                rows={4}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder={t.bodyLabel}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10 text-slate-900 dark:text-white"
              />

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <a
                  href={mailtoPostUrl}
                  className="px-3 py-2 rounded-lg font-semibold border border-slate-900/15 dark:border-white/15 text-slate-700 dark:text-slate-300"
                >
                  {t.submitEmail}
                </a>
                <a
                  href={newIssueUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold bg-teal-600 text-white hover:bg-teal-500"
                >
                  {t.submitGithub} <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
