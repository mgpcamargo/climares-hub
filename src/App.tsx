import { useEffect, useMemo, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { CommonsView } from './components/CommonsView';
import { DirectoryView } from './components/DirectoryView';
import { Header } from './components/Header';
import { MuralView } from './components/MuralView';
import { NetworkGraphView } from './components/NetworkGraphView';
import { OverviewView } from './components/OverviewView';
import { ResearcherDrawer } from './components/ResearcherDrawer';
import { TerrainMapView } from './components/TerrainMapView';
import { WarmIntroModal } from './components/WarmIntroModal';
import { REGION_MAP } from './data/regionsAndHazards';
import { SEED_EDGES, SEED_RESEARCHERS } from './data/seedData';
import {
  buildMasterPublications,
  computeAxisMatrix,
  computeLatentBridges,
  computeTransversalBrokers,
} from './engine/bridgeEngine';
import { fetchLiveMuralPosts } from './engine/liveBackend';
import {
  AxisId,
  CollaborationEdge,
  HubView,
  Lang,
  LatentBridge,
  Researcher,
} from './types';

const THEME_KEY = 'climares_hub_v3_dark';
const VALID_VIEWS: HubView[] = ['overview', 'graph', 'map', 'people', 'commons', 'mural'];

function loadInitialUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view');
  const mappedView =
    rawView === 'forum' || rawView === 'handshakes' ? 'mural' : (rawView as HubView | null);
  const view: HubView = mappedView && VALID_VIEWS.includes(mappedView) ? mappedView : 'overview';
  const lang: Lang = params.get('lang') === 'en' ? 'en' : 'pt';
  const member = params.get('member') || null;
  const rawRegion = params.get('region');
  const region = rawRegion && REGION_MAP[rawRegion] ? rawRegion : 'rmsp';
  const rawAxis = Number(params.get('axis'));
  const axis: AxisId | 'all' =
    rawAxis >= 1 && rawAxis <= 11 ? (rawAxis as AxisId) : 'all';
  return { view, lang, member, region, axis };
}

export default function App() {
  const initialUrl = useMemo(() => loadInitialUrlParams(), []);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });

  const [lang, setLang] = useState<Lang>(initialUrl.lang);
  const [activeView, setActiveView] = useState<HubView>(initialUrl.view);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [researchers] = useState<Researcher[]>(SEED_RESEARCHERS);
  const [edges] = useState<CollaborationEdge[]>(SEED_EDGES);
  const [muralCount, setMuralCount] = useState<number>(2);

  const [selectedResearcherId, setSelectedResearcherId] = useState<string | null>(
    initialUrl.member
  );
  const [focusedResearcherId, setFocusedResearcherId] = useState<string | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string>(initialUrl.region);
  const [axisFilter, setAxisFilter] = useState<AxisId | 'all'>(initialUrl.axis);
  const [graphInitialAxes, setGraphInitialAxes] = useState<AxisId[]>(
    initialUrl.axis !== 'all' ? [initialUrl.axis] : []
  );

  const [introModal, setIntroModal] = useState<{
    open: boolean;
    fromId?: string | null;
    target: Researcher | null;
    bridge: LatentBridge | null;
  }>({ open: false, target: null, bridge: null });

  // Global Cmd+K / Ctrl+K listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    fetchLiveMuralPosts()
      .then((posts) => {
        if (posts.length > 0) setMuralCount(posts.length);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, String(darkMode));
    } catch {}
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
  }, [lang]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (activeView !== 'overview') params.set('view', activeView);
    if (lang === 'en') params.set('lang', 'en');
    if (selectedResearcherId) params.set('member', selectedResearcherId);
    if (activeView === 'map' && selectedRegionId) params.set('region', selectedRegionId);
    const qs = params.toString();
    const newUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    window.history.replaceState({}, '', newUrl);
  }, [activeView, lang, selectedResearcherId, selectedRegionId]);

  const bridges = useMemo(
    () => computeLatentBridges(researchers, edges),
    [researchers, edges]
  );

  const matrix = useMemo(
    () => computeAxisMatrix(researchers, edges, bridges, lang),
    [researchers, edges, bridges, lang]
  );

  const brokers = useMemo(
    () => computeTransversalBrokers(researchers, edges),
    [researchers, edges]
  );

  const masterPapers = useMemo(
    () => buildMasterPublications(researchers),
    [researchers]
  );

  const selectedResearcher = useMemo(
    () => researchers.find((r) => r.id === selectedResearcherId) || null,
    [researchers, selectedResearcherId]
  );

  const handleCenterInGraph = (id: string) => {
    setSelectedResearcherId(null);
    setFocusedResearcherId(id);
    setActiveView('graph');
  };

  const handleOpenWarmIntro = (
    target: Researcher,
    bridge: LatentBridge | null,
    fromId?: string
  ) => {
    setIntroModal({ open: true, target, bridge, fromId });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F2] dark:bg-[#060A0F] text-slate-900 dark:text-slate-100 transition-colors">
      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        lang={lang}
        onChangeLang={setLang}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        memberCount={researchers.length}
        paperCount={masterPapers.length}
        muralCount={muralCount}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 lg:px-8 py-6">
        {activeView === 'overview' && (
          <OverviewView
            researchers={researchers}
            edges={edges}
            bridges={bridges}
            matrix={matrix}
            brokers={brokers}
            masterPapers={masterPapers}
            lang={lang}
            onChangeView={setActiveView}
            onSelectResearcher={setSelectedResearcherId}
            onJumpToAxisPeople={(axId) => {
              setAxisFilter(axId);
              setActiveView('people');
            }}
            onJumpToAxisGraph={(axA, axB) => {
              setFocusedResearcherId(null);
              setGraphInitialAxes(axB ? [axA, axB] : [axA]);
              setActiveView('graph');
            }}
            onJumpToAxisPapers={(axId) => {
              setAxisFilter(axId);
              setActiveView('commons');
            }}
          />
        )}

        {activeView === 'graph' && (
          <NetworkGraphView
            researchers={researchers}
            edges={edges}
            bridges={bridges}
            matrix={matrix}
            lang={lang}
            initialAxes={graphInitialAxes}
            focusedResearcherId={focusedResearcherId}
            onClearFocusedResearcher={() => setFocusedResearcherId(null)}
            onSelectResearcher={setSelectedResearcherId}
            onOpenWarmIntro={(target, bridge) => handleOpenWarmIntro(target, bridge)}
          />
        )}

        {activeView === 'map' && (
          <TerrainMapView
            researchers={researchers}
            bridges={bridges}
            lang={lang}
            selectedRegionId={selectedRegionId}
            onChangeRegion={setSelectedRegionId}
            onSelectResearcher={setSelectedResearcherId}
            onOpenWarmIntro={(target, bridge) => handleOpenWarmIntro(target, bridge)}
          />
        )}

        {activeView === 'people' && (
          <DirectoryView
            researchers={researchers}
            edges={edges}
            lang={lang}
            initialAxisFilter={axisFilter}
            onSelectResearcher={setSelectedResearcherId}
          />
        )}

        {activeView === 'commons' && (
          <CommonsView
            researchers={researchers}
            masterPapers={masterPapers}
            lang={lang}
            initialAxisFilter={axisFilter}
            onSelectResearcher={setSelectedResearcherId}
          />
        )}

        {activeView === 'mural' && (
          <MuralView
            researchers={researchers}
            bridges={bridges}
            lang={lang}
            onSelectResearcher={setSelectedResearcherId}
            onOpenWarmIntro={handleOpenWarmIntro}
            onPostsLoaded={setMuralCount}
          />
        )}
      </main>

      <footer className="border-t border-slate-900/[0.08] dark:border-white/[0.08] bg-white/60 dark:bg-[#090E15] mt-10">
        <div className="max-w-[1600px] mx-auto px-4 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <img
              src="./climares-logo-footer.png"
              alt="CLIMARES"
              className="h-7 w-auto object-contain hidden dark:block"
            />
            <img
              src="./climares-logo.png"
              alt="CLIMARES"
              className="h-7 w-7 object-contain dark:hidden"
            />
            <span className="font-mono-code text-[11px]">
              CEPID FAPESP 2024/00949-5 · Instituto de Energia e Ambiente da USP (IEE-USP)
            </span>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-mono-code">
            <a
              href="https://github.com/mgpcamargo/climares-hub"
              target="_blank"
              rel="noreferrer"
              className="hover:text-teal-500 transition"
            >
              GitHub Repository ↗
            </a>
            <a
              href="https://sites.google.com/usp.br/climares/"
              target="_blank"
              rel="noreferrer"
              className="text-teal-700 dark:text-teal-400 font-semibold hover:underline"
            >
              Portal Institucional CLIMARES ↗
            </a>
          </div>
        </div>
      </footer>

      <ResearcherDrawer
        researcher={selectedResearcher}
        allResearchers={researchers}
        edges={edges}
        bridges={bridges}
        lang={lang}
        onClose={() => setSelectedResearcherId(null)}
        onSelectResearcher={setSelectedResearcherId}
        onCenterInGraph={handleCenterInGraph}
        onOpenWarmIntro={(target, bridge) => handleOpenWarmIntro(target, bridge)}
      />

      <WarmIntroModal
        isOpen={introModal.open}
        researchers={researchers}
        initialFromId={introModal.fromId}
        to={introModal.target}
        bridge={introModal.bridge}
        defaultLang={lang}
        onClose={() => setIntroModal({ open: false, target: null, bridge: null })}
      />

      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        researchers={researchers}
        masterPapers={masterPapers}
        lang={lang}
        onSelectResearcher={setSelectedResearcherId}
        onJumpToAxis={(axId) => {
          setAxisFilter(axId);
          setActiveView('people');
        }}
        onJumpToRegion={(regId) => {
          setSelectedRegionId(regId);
          setActiveView('map');
        }}
        onChangeView={setActiveView}
      />
    </div>
  );
}
