import { AXES, AXIS_MAP } from '../data/axes';
import { REGION_MAP } from '../data/regionsAndHazards';
import {
  AxisId,
  AxisMatrixCell,
  BridgeReason,
  CollaborationEdge,
  Lang,
  LatentBridge,
  Publication,
  Researcher,
} from '../types';

function normTokens(items: string[]): Set<string> {
  const stop = new Set([
    'and', 'the', 'for', 'with', 'from', 'in', 'of', 'over', 'change', 'changes',
    'study', 'studies', 'analysis', 'science', 'sciences', 'research', 'based',
    'using', 'between', 'under', 'during', 'brazil', 'south', 'america', 'american',
    'brasil', 'estado', 'estudo', 'analise', 'sobre', 'entre', 'para', 'como',
  ]);
  const out = new Set<string>();
  for (const item of items) {
    for (const tok of item.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)) {
      if (tok.length >= 4 && !stop.has(tok)) out.add(tok);
    }
  }
  return out;
}

/**
 * Computes potential cross-axis bridges grounded in empirical OpenAlex topics,
 * publication titles, and verified territories (only for pairs NOT yet co-authoring).
 */
export function computeLatentBridges(
  researchers: Researcher[],
  edges: CollaborationEdge[]
): LatentBridge[] {
  const edgeSet = new Set<string>();
  for (const e of edges) {
    edgeSet.add(`${e.source}::${e.target}`);
    edgeSet.add(`${e.target}::${e.source}`);
  }

  const exactTopics = new Map<string, string[]>();
  const topicWords = new Map<string, Set<string>>();

  for (const r of researchers) {
    const tList =
      r.empiricalTopics && r.empiricalTopics.length > 0 ? r.empiricalTopics : r.methods;
    exactTopics.set(r.id, tList);
    const pubTitles = r.publications.map((p) => p.title);
    topicWords.set(r.id, normTokens([...tList, ...pubTitles]));
  }

  const bridges: LatentBridge[] = [];

  for (let i = 0; i < researchers.length; i++) {
    const a = researchers[i];
    if (a.role === 'tech' || a.role === 'ic') continue;

    for (let j = i + 1; j < researchers.length; j++) {
      const b = researchers[j];
      if (b.role === 'tech' || b.role === 'ic') continue;
      if (a.primaryAxis === b.primaryAxis) continue;

      const alreadyConnected = edgeSet.has(`${a.id}::${b.id}`);
      if (alreadyConnected) continue;

      const tA = exactTopics.get(a.id) || [];
      const tB = exactTopics.get(b.id) || [];
      const sharedExactTopics = tA.filter((x) =>
        tB.some((y) => y.toLowerCase() === x.toLowerCase())
      );

      const wA = topicWords.get(a.id)!;
      const wB = topicWords.get(b.id)!;
      let sharedWordCount = 0;
      const sampleWords: string[] = [];
      for (const w of wA) {
        if (wB.has(w)) {
          sharedWordCount++;
          if (sampleWords.length < 3) sampleWords.push(w);
        }
      }

      const sharedRegions = a.regions.filter((reg) => b.regions.includes(reg));
      const reasons: BridgeReason[] = [];
      let score = 0;

      if (sharedExactTopics.length > 0) {
        const pts = Math.min(54, 34 + (sharedExactTopics.length - 1) * 12);
        score += pts;
        const firstTopic = sharedExactTopics[0];
        reasons.push({
          type: 'topic',
          weight: pts,
          shortTag: {
            pt: firstTopic,
            en: firstTopic,
          },
          text: {
            pt: `Convergência temática OpenAlex: ${sharedExactTopics.slice(0, 2).join(', ')}`,
            en: `Shared OpenAlex research topic: ${sharedExactTopics.slice(0, 2).join(', ')}`,
          },
        });
      } else if (sharedWordCount >= 3) {
        const pts = Math.min(40, 18 + sharedWordCount * 4);
        score += pts;
        reasons.push({
          type: 'topic',
          weight: pts,
          shortTag: {
            pt: sampleWords.slice(0, 2).join(' · '),
            en: sampleWords.slice(0, 2).join(' · '),
          },
          text: {
            pt: `Vocabulário científico convergente (${sampleWords.join(', ')})`,
            en: `Convergent publication terms (${sampleWords.join(', ')})`,
          },
        });
      }

      if (sharedRegions.length > 0) {
        const pts = Math.min(26, sharedRegions.length * 13);
        score += pts;
        const reg = REGION_MAP[sharedRegions[0]];
        reasons.push({
          type: 'region',
          weight: pts,
          shortTag: {
            pt: reg?.shortName.pt || sharedRegions[0],
            en: reg?.shortName.en || sharedRegions[0],
          },
          text: {
            pt: `Atuação territorial compartilhada em ${sharedRegions
              .map((id) => REGION_MAP[id]?.shortName.pt || id)
              .slice(0, 2)
              .join(', ')}`,
            en: `Shared study territory in ${sharedRegions
              .map((id) => REGION_MAP[id]?.shortName.en || id)
              .slice(0, 2)
              .join(', ')}`,
          },
        });
      }

      if (score >= 46 && reasons.length > 0) {
        bridges.push({
          id: `br-${a.id}--${b.id}`,
          sourceId: a.id,
          targetId: b.id,
          sourceAxis: a.primaryAxis,
          targetAxis: b.primaryAxis,
          score: Math.min(98, score),
          reasons: reasons.sort((x, y) => y.weight - x.weight),
          sharedTopics: sharedExactTopics.length ? sharedExactTopics : sampleWords,
          sharedRegions,
          alreadyConnected: false,
        });
      }
    }
  }

  return bridges.sort((a, b) => b.score - a.score);
}

/**
 * Builds the 11x11 Coupling & Silo Matrix across all Thematic Axes.
 */
export function computeAxisMatrix(
  researchers: Researcher[],
  edges: CollaborationEdge[],
  bridges: LatentBridge[],
  lang: Lang = 'pt'
): AxisMatrixCell[][] {
  const byId = new Map(researchers.map((r) => [r.id, r]));
  const grid: AxisMatrixCell[][] = [];

  for (let i = 1; i <= 11; i++) {
    const row: AxisMatrixCell[] = [];
    for (let j = 1; j <= 11; j++) {
      const a = i as AxisId;
      const b = j as AxisId;
      let coauthorEdges = 0;
      let jointPapers = 0;

      for (const e of edges) {
        const ra = byId.get(e.source);
        const rb = byId.get(e.target);
        if (!ra || !rb) continue;
        const matchSame = a === b && ra.primaryAxis === a && rb.primaryAxis === b;
        const matchCross =
          a !== b &&
          ((ra.primaryAxis === a && rb.primaryAxis === b) ||
            (ra.primaryAxis === b && rb.primaryAxis === a));
        if (matchSame || matchCross) {
          coauthorEdges++;
          jointPapers += e.paperCount || 1;
        }
      }

      let latentCount = 0;
      let topScore = 0;
      let sampleTopic: string | undefined;

      if (a !== b) {
        for (const br of bridges) {
          if (
            (br.sourceAxis === a && br.targetAxis === b) ||
            (br.sourceAxis === b && br.targetAxis === a)
          ) {
            latentCount++;
            if (br.score > topScore) {
              topScore = br.score;
              sampleTopic = br.reasons[0]?.shortTag[lang];
            }
          }
        }
      }

      let status: AxisMatrixCell['status'] = 'low';
      if (jointPapers >= 4 || coauthorEdges >= 2) {
        status = 'strong';
      } else if (jointPapers >= 1) {
        status = 'emerging';
      } else if (a !== b && latentCount >= 3 && topScore >= 54) {
        status = 'silo_opportunity';
      }

      row.push({
        axisA: a,
        axisB: b,
        coauthorEdges,
        jointPapers,
        latentBridges: latentCount,
        topBridgeScore: topScore,
        sampleTopic,
        status,
      });
    }
    grid.push(row);
  }
  return grid;
}

export interface BrokerSummary {
  researcher: Researcher;
  totalPeers: number;
  crossAxisPeers: number;
  distinctExternalAxes: AxisId[];
  crossAxisPapers: number;
}

/**
 * Ranks top transversal connectors ("Articuladores Inter-Eixos") based on empirical co-authorships.
 */
export function computeTransversalBrokers(
  researchers: Researcher[],
  edges: CollaborationEdge[]
): BrokerSummary[] {
  const byId = new Map(researchers.map((r) => [r.id, r]));
  const out: BrokerSummary[] = [];

  for (const r of researchers) {
    const rel = edges.filter((e) => e.source === r.id || e.target === r.id);
    let crossAxisPeers = 0;
    let crossAxisPapers = 0;
    const extAxes = new Set<AxisId>();

    for (const e of rel) {
      const pid = e.source === r.id ? e.target : e.source;
      const partner = byId.get(pid);
      if (!partner) continue;
      if (partner.primaryAxis !== r.primaryAxis) {
        crossAxisPeers++;
        crossAxisPapers += e.paperCount || 1;
        extAxes.add(partner.primaryAxis);
      }
    }

    if (rel.length > 0) {
      out.push({
        researcher: r,
        totalPeers: rel.length,
        crossAxisPeers,
        distinctExternalAxes: Array.from(extAxes).sort((a, b) => a - b),
        crossAxisPapers,
      });
    }
  }

  return out.sort(
    (a, b) =>
      b.distinctExternalAxes.length - a.distinctExternalAxes.length ||
      b.crossAxisPeers - a.crossAxisPeers ||
      b.totalPeers - a.totalPeers
  );
}

export interface IndexedPublication {
  id: string;
  title: string;
  year: number;
  journal: string;
  doi?: string;
  authors: Researcher[];
  axes: AxisId[];
  crossAxis: boolean;
}

/**
 * Deduplicates all verified publications across the 173 researchers into a clean master bibliography.
 */
export function buildMasterPublications(researchers: Researcher[]): IndexedPublication[] {
  const byId = new Map(researchers.map((r) => [r.id, r]));
  const map = new Map<string, IndexedPublication>();

  for (const r of researchers) {
    for (const p of r.publications) {
      const key = (p.doi || p.title).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!key) continue;

      const existing = map.get(key);
      const coAuthors = (p.coAuthorIds || [])
        .map((cid) => byId.get(cid))
        .filter((x): x is Researcher => Boolean(x));

      if (!existing) {
        const authorMap = new Map<string, Researcher>();
        authorMap.set(r.id, r);
        for (const ca of coAuthors) authorMap.set(ca.id, ca);
        const authors = Array.from(authorMap.values());
        const axes = Array.from(new Set(authors.map((a) => a.primaryAxis))).sort(
          (a, b) => a - b
        ) as AxisId[];

        map.set(key, {
          id: key.slice(0, 40),
          title: p.title,
          year: p.year,
          journal: p.journal,
          doi: p.doi,
          authors,
          axes,
          crossAxis: axes.length > 1 || Boolean(p.crossAxis),
        });
      } else {
        if (!existing.authors.some((a) => a.id === r.id)) {
          existing.authors.push(r);
        }
        for (const ca of coAuthors) {
          if (!existing.authors.some((a) => a.id === ca.id)) {
            existing.authors.push(ca);
          }
        }
        existing.axes = Array.from(
          new Set(existing.authors.map((a) => a.primaryAxis))
        ).sort((a, b) => a - b) as AxisId[];
        existing.crossAxis = existing.axes.length > 1 || existing.crossAxis;
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.year - a.year ||
      Number(b.crossAxis) - Number(a.crossAxis) ||
      b.authors.length - a.authors.length
  );
}

export function generateFapespReportMarkdown(
  researchers: Researcher[],
  edges: CollaborationEdge[],
  bridges: LatentBridge[],
  matrix: AxisMatrixCell[][],
  lang: Lang
): string {
  const byId = new Map(researchers.map((r) => [r.id, r]));
  const crossEdges = edges.filter(
    (e) => byId.get(e.source)?.primaryAxis !== byId.get(e.target)?.primaryAxis
  );
  const brokers = computeTransversalBrokers(researchers, edges).slice(0, 10);
  const silos: AxisMatrixCell[] = [];
  for (let i = 0; i < 11; i++) {
    for (let j = i + 1; j < 11; j++) {
      if (matrix[i][j].status === 'silo_opportunity') silos.push(matrix[i][j]);
    }
  }
  silos.sort((a, b) => b.latentBridges - a.latentBridges || b.topBridgeScore - a.topBridgeScore);

  const lines: string[] = [
    `# Relatório de Integração Interdisciplinar — CEPID CLIMARES (FAPESP 2024/00949-5)`,
    ``,
    `- **Pesquisadores mapeados:** ${researchers.length}`,
    `- **Arestas empíricas de coautoria:** ${edges.length} (${crossEdges.length} inter-eixos)`,
    `- **Pontes científicas latentes detectadas:** ${bridges.length}`,
    ``,
    `## 1. Principais Articuladores Inter-Eixos`,
    ...brokers.map(
      (b, idx) =>
        `${idx + 1}. **${b.researcher.name}** (${AXIS_MAP[b.researcher.primaryAxis].code} • ${
          b.researcher.unit
        }) — conecta ${b.distinctExternalAxes.length} eixo(s) externo(s) (${b.distinctExternalAxes
          .map((x) => `E0${x}`.replace('E010', 'E10').replace('E011', 'E11'))
          .join(', ')}), ${b.crossAxisPapers} artigos inter-eixos.`
    ),
    ``,
    `## 2. Oportunidades Prioritárias Anti-Silo (Alta Sinergia Temática, 0 Coautorias)`,
    ...silos.slice(0, 12).map(
      (s) =>
        `- **${AXIS_MAP[s.axisA].code} (${AXIS_MAP[s.axisA].shortName[lang]}) ↔ ${
          AXIS_MAP[s.axisB].code
        } (${AXIS_MAP[s.axisB].shortName[lang]}):** ${
          s.latentBridges
        } pares convergentes (tópico líder: *${s.sampleTopic || 'Convergência territorial'}*)`
    ),
  ];
  return lines.join('\n');
}

export function generateMatrixCsv(matrix: AxisMatrixCell[][]): string {
  const header = ['Axis', ...AXES.map((a) => a.code)].join(',');
  const rows = matrix.map((row, idx) => {
    const vals = row.map((c) => `${c.jointPapers}p/${c.latentBridges}b`);
    return [AXES[idx].code, ...vals].join(',');
  });
  return [header, ...rows].join('\n');
}

export function getBridgesForResearcher(
  researcherId: string,
  bridges: LatentBridge[],
  limit = 6
): { bridge: LatentBridge; partnerId: string }[] {
  return bridges
    .filter((b) => b.sourceId === researcherId || b.targetId === researcherId)
    .slice(0, limit)
    .map((bridge) => ({
      bridge,
      partnerId: bridge.sourceId === researcherId ? bridge.targetId : bridge.sourceId,
    }));
}

export function getCoauthorsForResearcher(
  researcherId: string,
  edges: CollaborationEdge[]
): { edge: CollaborationEdge; partnerId: string }[] {
  return edges
    .filter((e) => e.source === researcherId || e.target === researcherId)
    .sort((a, b) => (b.paperCount || b.weight) - (a.paperCount || a.weight))
    .map((edge) => ({
      edge,
      partnerId: edge.source === researcherId ? edge.target : edge.source,
    }));
}

export function generateWarmIntro(
  from: Researcher | null,
  to: Researcher,
  bridge: LatentBridge | null,
  lang: Lang,
  allResearchers?: Researcher[]
): { subject: string; body: string } {
  const toAxis = AXIS_MAP[to.primaryAxis];
  const fromAxis = from ? AXIS_MAP[from.primaryAxis] : null;
  const firstNameTo = to.name.split(' ')[0];
  const senderName = from ? from.name : lang === 'pt' ? '[Seu Nome]' : '[Your Name]';
  const senderUnit = from
    ? `${from.unit} (${AXIS_MAP[from.primaryAxis].code} — ${AXIS_MAP[from.primaryAxis].shortName[lang]})`
    : 'CEPID CLIMARES';

  // If both `from` and `to` are known and no explicit bridge was passed, check shared topics/regions dynamically
  const overlapLines: string[] = [];
  if (bridge) {
    for (const r of bridge.reasons.slice(0, 2)) {
      overlapLines.push(`• ${r.text[lang].trim()}`);
    }
  } else if (from && from.id !== to.id) {
    const sharedRegs = from.regions.filter((rg) => to.regions.includes(rg));
    if (sharedRegs.length > 0) {
      const regNames = sharedRegs
        .slice(0, 2)
        .map((id) => REGION_MAP[id]?.shortName[lang] || id)
        .join(', ');
      overlapLines.push(
        lang === 'pt'
          ? `• Atuação territorial convergente em ${regNames}`
          : `• Shared territorial focus in ${regNames}`
      );
    }
    const toTopics = (to.empiricalTopics?.length ? to.empiricalTopics : to.methods).slice(0, 2);
    if (toTopics.length > 0) {
      overlapLines.push(
        lang === 'pt'
          ? `• Interface direta com suas pesquisas em ${toTopics.join(' e ')}`
          : `• Direct interface with your work on ${toTopics.join(' and ')}`
      );
    }
  } else if (to.empiricalTopics && to.empiricalTopics.length > 0) {
    overlapLines.push(
      lang === 'pt'
        ? `• Interesse convergente em ${to.empiricalTopics.slice(0, 2).join(' e ')}`
        : `• Convergent interest in ${to.empiricalTopics.slice(0, 2).join(' and ')}`
    );
  }

  void allResearchers;

  if (lang === 'pt') {
    const subject = fromAxis
      ? `[CLIMARES] Sinergia ${fromAxis.code} ↔ ${toAxis.code} — ${from?.name.split(' ')[0]} & ${firstNameTo}`
      : `[CLIMARES] Colaboração Interdisciplinar — ${toAxis.code} (${toAxis.shortName.pt})`;
    const body = `Olá ${firstNameTo}, tudo bem?

Sou ${senderName}, pesquisador(a) vinculado(a) ao ${senderUnit} no CEPID CLIMARES. Acompanhando sua produção no Observatório CLIMARES, identifiquei pontos claros de articulação com o ${toAxis.code} (${toAxis.shortName.pt}):

${overlapLines.length ? overlapLines.join('\n') : '• Integração de dados e métodos entre nossos eixos temáticos no CLIMARES'}

Você teria disponibilidade para uma conversa breve nos próximos dias sobre compartilhamento de recortes/dados ou potencial artigo conjunto?

Um abraço,
${senderName}`;
    return { subject, body };
  }

  const subject = fromAxis
    ? `[CLIMARES] ${fromAxis.code} ↔ ${toAxis.code} Synergy — ${from?.name.split(' ')[0]} & ${firstNameTo}`
    : `[CLIMARES] Interdisciplinary Collaboration — ${toAxis.code} (${toAxis.shortName.en})`;
  const body = `Hi ${firstNameTo},

I'm ${senderName} from ${senderUnit} at CEPID CLIMARES. Reviewing your recent work on the CLIMARES Observatory, I noticed strong complementarity with ${toAxis.code} (${toAxis.shortName.en}):

${overlapLines.length ? overlapLines.join('\n') : '• Data and methodological integration across our CLIMARES thematic axes'}

Would you have 15 minutes in the coming days to discuss sharing datasets or exploring a joint study?

Best regards,
${senderName}`;
  return { subject, body };
}

export function resolvePublicationForDisplay(p: Publication): Publication {
  return p;
}
