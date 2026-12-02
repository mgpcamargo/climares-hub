import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Building2,
  CheckCircle2,
  GitBranch,
  Mail,
  MapPin,
  Network,
  UserCheck,
  X,
} from 'lucide-react';
import { AXIS_MAP } from '../data/axes';
import { REGION_MAP } from '../data/regionsAndHazards';
import {
  getBridgesForResearcher,
  getCoauthorsForResearcher,
} from '../engine/bridgeEngine';
import { buildProfileClaimUrls } from '../engine/liveBackend';
import { AVAILABILITY_LABELS, ROLE_LABELS, tText, UI } from '../i18n';
import { CollaborationEdge, Lang, LatentBridge, Researcher } from '../types';
import { ResearcherAvatar } from './ResearcherAvatar';

interface ResearcherDrawerProps {
  researcher: Researcher | null;
  allResearchers: Researcher[];
  edges: CollaborationEdge[];
  bridges: LatentBridge[];
  lang: Lang;
  onClose: () => void;
  onSelectResearcher: (id: string) => void;
  onCenterInGraph: (id: string) => void;
  onOpenWarmIntro: (target: Researcher, bridge: LatentBridge | null) => void;
}

export const ResearcherDrawer: React.FC<ResearcherDrawerProps> = ({
  researcher,
  allResearchers,
  edges,
  bridges,
  lang,
  onClose,
  onSelectResearcher,
  onCenterInGraph,
  onOpenWarmIntro,
}) => {
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimPhoto, setClaimPhoto] = useState('');
  const [claimLattes, setClaimLattes] = useState('');
  const [claimOrcid, setClaimOrcid] = useState('');
  const [claimOffer, setClaimOffer] = useState('');
  const [claimNeed, setClaimNeed] = useState('');

  const t = UI[lang].drawer;

  useEffect(() => {
    setClaimOpen(false);
    setClaimPhoto(researcher?.photoUrl || '');
    setClaimLattes(researcher?.lattesUrl || '');
    setClaimOrcid(researcher?.orcid || '');
    setClaimOffer('');
    setClaimNeed('');
  }, [researcher?.id, researcher?.photoUrl, researcher?.lattesUrl, researcher?.orcid]);

  useEffect(() => {
    if (!researcher) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [researcher, onClose]);

  const byId = useMemo(
    () => new Map(allResearchers.map((r) => [r.id, r])),
    [allResearchers]
  );

  const coauthors = useMemo(() => {
    if (!researcher) return [];
    return getCoauthorsForResearcher(researcher.id, edges);
  }, [researcher, edges]);

  const topBridges = useMemo(() => {
    if (!researcher) return [];
    return getBridgesForResearcher(researcher.id, bridges, 6);
  }, [researcher, bridges]);

  if (!researcher) return null;

  const axis = AXIS_MAP[researcher.primaryAxis];
  const roleLabel = ROLE_LABELS[researcher.role][lang];
  const searchName = encodeURIComponent(`"${researcher.name}"`);
  const topics =
    researcher.empiricalTopics && researcher.empiricalTopics.length > 0
      ? researcher.empiricalTopics
      : researcher.methods;

  const crossAxisCount = coauthors.filter(
    ({ partnerId }) => byId.get(partnerId)?.primaryAxis !== researcher.primaryAxis
  ).length;

  const claimUrls = buildProfileClaimUrls({
    researcherId: researcher.id,
    researcherName: researcher.name,
    photoUrl: claimPhoto,
    lattesUrl: claimLattes,
    orcid: claimOrcid,
    offerText: claimOffer,
    needText: claimNeed,
  });

  const bioText = tText(researcher.bio, lang);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="flex-1" onClick={onClose} />
      <aside className="animate-drawer relative w-full max-w-2xl bg-white dark:bg-[#0B1118] text-slate-900 dark:text-slate-100 h-full shadow-2xl border-l border-slate-900/10 dark:border-white/10 flex flex-col overflow-hidden">
        {/* Top Accent Hairline */}
        <div className="h-1 w-full shrink-0" style={{ backgroundColor: axis.color }} />

        {/* Profile Masthead */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.015]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <ResearcherAvatar researcher={researcher} size="xl" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-mono-code font-bold text-white"
                    style={{ backgroundColor: axis.color }}
                  >
                    {axis.code} · {axis.shortName[lang]}
                  </span>
                  {researcher.secondaryAxes.map((secId) => {
                    const sec = AXIS_MAP[secId];
                    return (
                      <span
                        key={secId}
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono-code font-semibold border"
                        style={{
                          borderColor: `${sec.color}55`,
                          color: sec.color,
                        }}
                        title={sec.name[lang]}
                      >
                        +{sec.code}
                      </span>
                    );
                  })}
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-700 dark:text-slate-300">
                    {roleLabel}
                  </span>
                  {researcher.openalexId && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono-code font-medium bg-teal-500/12 text-teal-700 dark:text-teal-300">
                      <CheckCircle2 className="w-3 h-3" /> OpenAlex
                    </span>
                  )}
                </div>

                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-950 dark:text-white leading-tight">
                  {researcher.name}
                </h2>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400 mt-1">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    {researcher.unit} ({researcher.institution})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {researcher.city}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Bio */}
          {bioText && (
            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed mt-3">
              {bioText}
            </p>
          )}

          {/* Quantitative Telemetry Strip */}
          <div className="grid grid-cols-4 gap-2 mt-4 pt-3 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
            <div>
              <div className="text-[10px] font-mono-code uppercase text-slate-400">
                {lang === 'pt' ? 'Obras (OA)' : 'Works (OA)'}
              </div>
              <div className="text-sm font-mono-code font-bold text-slate-900 dark:text-white">
                {researcher.worksCount ?? researcher.publications.length}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono-code uppercase text-slate-400">
                {lang === 'pt' ? 'Citações' : 'Citations'}
              </div>
              <div className="text-sm font-mono-code font-bold text-slate-900 dark:text-white">
                {researcher.citedByCount != null
                  ? researcher.citedByCount.toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US')
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono-code uppercase text-slate-400">
                {lang === 'pt' ? 'Coautores Rede' : 'Hub Co-authors'}
              </div>
              <div className="text-sm font-mono-code font-bold text-slate-900 dark:text-white">
                {coauthors.length}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono-code uppercase text-slate-400">
                {lang === 'pt' ? 'Pontes Eixos' : 'Cross-Axis'}
              </div>
              <div className="text-sm font-mono-code font-bold text-teal-600 dark:text-teal-400">
                {crossAxisCount} {lang === 'pt' ? 'ativas' : 'active'} · {topBridges.length} pot.
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2 mt-3.5">
            <button
              onClick={() => onCenterInGraph(researcher.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 transition cursor-pointer"
            >
              <Network className="w-3.5 h-3.5" />
              {t.focusGraph}
            </button>
            <button
              onClick={() => onOpenWarmIntro(researcher, null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500 transition cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              {t.warmIntro}
            </button>
            <button
              onClick={() => setClaimOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-900/15 dark:border-white/15 text-slate-700 dark:text-slate-300 hover:border-teal-500/60 transition cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-teal-500" />
              {t.claimBtn}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Profile Claim / Update Drawer Panel */}
          {claimOpen && (
            <div className="rounded-xl border border-teal-500/35 bg-teal-500/[0.05] p-4 space-y-3 text-xs">
              <div>
                <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  {t.claimModalTitle}
                </h4>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">{t.claimModalSub}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="url"
                  value={claimPhoto}
                  onChange={(e) => setClaimPhoto(e.target.value)}
                  placeholder="URL da foto institucional (opcional)"
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10"
                />
                <input
                  type="url"
                  value={claimLattes}
                  onChange={(e) => setClaimLattes(e.target.value)}
                  placeholder="Link direto do Lattes (http://lattes.cnpq.br/...)"
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10"
                />
              </div>
              <input
                type="text"
                value={claimOffer}
                onChange={(e) => setClaimOffer(e.target.value)}
                placeholder="O que seu grupo disponibiliza a outros eixos? (dados, modelos, laboratório)"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10"
              />
              <input
                type="text"
                value={claimNeed}
                onChange={(e) => setClaimNeed(e.target.value)}
                placeholder="Que dados, variáveis ou parcerias você busca nos demais eixos?"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#060A0F] border border-slate-900/10 dark:border-white/10"
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <a
                  href={claimUrls.mailtoUrl}
                  className="px-3 py-1.5 rounded-lg font-semibold border border-slate-900/15 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Enviar por E-mail
                </a>
                <a
                  href={claimUrls.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg font-semibold bg-teal-600 text-white hover:bg-teal-500"
                >
                  Submeter via GitHub <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* External Academic Identifiers */}
          <div>
            <h3 className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 mb-2">
              {t.linksTitle}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {researcher.openalexId && (
                <a
                  href={`https://openalex.org/${researcher.openalexId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-teal-500/10 text-teal-800 dark:text-teal-300 border border-teal-500/25 hover:border-teal-500 transition"
                >
                  OpenAlex <ArrowUpRight className="w-3 h-3" />
                </a>
              )}
              {researcher.orcid && (
                <a
                  href={`https://orcid.org/${researcher.orcid}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono-code font-medium bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 hover:border-emerald-500 transition"
                >
                  ORCID {researcher.orcid} <ArrowUpRight className="w-3 h-3" />
                </a>
              )}
              <a
                href={
                  researcher.bvFapespUrl ||
                  `https://bv.fapesp.br/pt/pesquisa/buscador/?q=${encodeURIComponent(researcher.name)}`
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 border border-slate-900/10 dark:border-white/10 hover:border-teal-500/50 transition"
              >
                BV FAPESP <ArrowUpRight className="w-3 h-3" />
              </a>
              <a
                href={
                  researcher.lattesUrl ||
                  `https://buscatextual.cnpq.br/buscatextual/busca.do?metodo=apresentar`
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 border border-slate-900/10 dark:border-white/10 hover:border-teal-500/50 transition"
              >
                Currículo Lattes <ArrowUpRight className="w-3 h-3" />
              </a>
              <a
                href={`https://scholar.google.com.br/scholar?q=${searchName}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 border border-slate-900/10 dark:border-white/10 hover:border-teal-500/50 transition"
              >
                Google Scholar <ArrowUpRight className="w-3 h-3" />
              </a>
              {researcher.githubUrl && (
                <a
                  href={researcher.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 border border-slate-900/10 dark:border-white/10 hover:border-teal-500/50 transition"
                >
                  GitHub <ArrowUpRight className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {/* Topics, Methods, Territories & Availability */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.07] dark:border-white/[0.07] p-3.5">
              <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 mb-2">
                {t.topicsTitle}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {topics.map((tp) => (
                  <span
                    key={tp}
                    className="text-[11px] font-medium px-2 py-0.5 rounded bg-white dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 border border-slate-900/[0.08] dark:border-white/[0.08]"
                  >
                    {tp}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.07] dark:border-white/[0.07] p-3.5 space-y-2.5">
              <div>
                <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 mb-2">
                  {t.regionsTitle}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {researcher.regions.map((rid) => {
                    const reg = REGION_MAP[rid];
                    return (
                      <span
                        key={rid}
                        className="text-[11px] font-medium px-2 py-0.5 rounded bg-white dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 border border-slate-900/[0.08] dark:border-white/[0.08]"
                      >
                        {reg ? reg.shortName[lang] : rid}
                      </span>
                    );
                  })}
                </div>
              </div>
              {researcher.availability.length > 0 && (
                <div className="pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.06] flex flex-wrap gap-1">
                  {researcher.availability.map((av) => (
                    <span
                      key={av}
                      className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300"
                    >
                      {AVAILABILITY_LABELS[av][lang]}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Self-Declared Offers / Needs */}
          {researcher.profileClaimed &&
            (researcher.offers.length > 0 || researcher.needs.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {researcher.offers.length > 0 && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5">
                    <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-300 mb-1">
                      {t.claimedOffersTitle}
                    </div>
                    {researcher.offers.map((o) => (
                      <p key={o.id} className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                        {tText(o.label, lang)}
                      </p>
                    ))}
                  </div>
                )}
                {researcher.needs.length > 0 && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5">
                    <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-amber-700 dark:text-amber-300 mb-1">
                      {t.claimedNeedsTitle}
                    </div>
                    {researcher.needs.map((n) => (
                      <p key={n.id} className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                        {tText(n.label, lang)}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

          {/* Verified Co-authors inside CLIMARES */}
          {coauthors.length > 0 && (
            <div>
              <h3 className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 mb-2.5">
                {t.coauthorsTitle} ({coauthors.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {coauthors.slice(0, 8).map(({ edge, partnerId }) => {
                  const partner = byId.get(partnerId);
                  if (!partner) return null;
                  const pAx = AXIS_MAP[partner.primaryAxis];
                  const isCross = partner.primaryAxis !== researcher.primaryAxis;
                  return (
                    <button
                      key={edge.id}
                      onClick={() => onSelectResearcher(partner.id)}
                      className="text-left rounded-xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-900/[0.015] dark:bg-white/[0.02] p-2.5 flex items-center justify-between gap-2 hover:border-teal-500/60 transition cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ResearcherAvatar researcher={partner} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="px-1.5 py-0.2 rounded text-[9px] font-mono-code font-bold text-white shrink-0"
                              style={{ backgroundColor: pAx.color }}
                            >
                              {pAx.code}
                            </span>
                            <span className="font-display font-bold text-xs text-slate-900 dark:text-white group-hover:text-teal-500 truncate">
                              {partner.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {isCross
                              ? lang === 'pt'
                                ? 'Ponte Inter-Eixos'
                                : 'Cross-Axis Link'
                              : partner.unit}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-code font-bold text-teal-600 dark:text-teal-400 shrink-0">
                        {edge.paperCount || 1}p
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Verified Publications */}
          {researcher.publications.length > 0 && (
            <div>
              <h3 className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5 mb-2.5">
                <BookOpen className="w-3.5 h-3.5 text-teal-500" />
                {t.pubsTitle} ({researcher.publications.length})
              </h3>
              <div className="space-y-2">
                {researcher.publications.map((pub, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-900/[0.015] dark:bg-white/[0.02] p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono-code text-slate-500 dark:text-slate-400 mb-1">
                      <span className="truncate">
                        {pub.year} · {pub.journal}
                      </span>
                      {pub.crossAxis && (
                        <span className="px-1.5 py-0.2 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold shrink-0">
                          Inter-Eixos
                        </span>
                      )}
                    </div>
                    {pub.doi ? (
                      <a
                        href={pub.doi}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-teal-500 leading-snug inline-flex items-start gap-1.5"
                      >
                        <span>{pub.title}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                      </a>
                    ) : (
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {pub.title}
                      </div>
                    )}
                    {pub.coAuthorIds && pub.coAuthorIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 mt-2">
                        {pub.coAuthorIds.map((cid) => {
                          const ca = byId.get(cid);
                          if (!ca) return null;
                          return (
                            <button
                              key={cid}
                              onClick={() => onSelectResearcher(ca.id)}
                              className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:text-teal-400 cursor-pointer"
                            >
                              {ca.name} ({AXIS_MAP[ca.primaryAxis].code})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Potential Cross-Axis Synergies */}
          {topBridges.length > 0 && (
            <div>
              <h3 className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mb-2.5">
                <GitBranch className="w-3.5 h-3.5" />
                {t.bridgesTitle}
              </h3>
              <div className="space-y-2">
                {topBridges.map(({ bridge, partnerId }) => {
                  const partner = byId.get(partnerId);
                  if (!partner) return null;
                  const pAx = AXIS_MAP[partner.primaryAxis];
                  return (
                    <div
                      key={bridge.id}
                      className="rounded-xl border border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-900/[0.015] dark:bg-white/[0.02] p-3 flex items-center justify-between gap-3"
                    >
                      <button
                        onClick={() => onSelectResearcher(partner.id)}
                        className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <ResearcherAvatar researcher={partner} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="px-1.5 py-0.2 rounded text-[9px] font-mono-code font-bold text-white shrink-0"
                              style={{ backgroundColor: pAx.color }}
                            >
                              {pAx.code}
                            </span>
                            <span className="font-display font-bold text-xs text-slate-900 dark:text-white group-hover:text-teal-500 truncate">
                              {partner.name}
                            </span>
                            <span className="text-[10px] font-mono-code text-slate-400">
                              {bridge.score}%
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {bridge.reasons.slice(0, 2).map((r, i) => (
                              <span
                                key={i}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 truncate max-w-[220px]"
                              >
                                {r.shortTag[lang]}
                              </span>
                            ))}
                          </div>
                        </div>
                      </button>
                      <button
                        onClick={() => onOpenWarmIntro(partner, bridge)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 shrink-0 cursor-pointer"
                      >
                        {t.warmIntro}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
