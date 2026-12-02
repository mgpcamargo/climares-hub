#!/usr/bin/env node
/**
 * CLIMARES Hub — Rigorous Empirical Dataset Sanitizer & Enricher
 *
 * 1. Strips HTML tags & entities from all publication titles and journals.
 * 2. Purges homonym / off-domain papers injected by naive name-based Crossref lookups
 *    (e.g. theology, literary criticism, barbershop hair therapy, clinical pediatric case reports,
 *    combinatorial algebra, dating contracts, etc.) while preserving 100% of genuine climate,
 *    earth system, water, energy, agriculture, public health, urban, governance, and economic works.
 * 3. Resolves generic "Scientific Publication" venue strings via DOI prefix mapping.
 * 4. Fixes false OpenAlex homonym profiles and queries OpenAlex API (institution-verified)
 *    for key CLIMARES researchers whose real climate/environmental works were polluted.
 * 5. Normalizes fragmented `institution` strings (keeping full lab/collab detail in `unit`)
 *    and upgrades robotic "(a)" bios into natural academic Portuguese & English.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const SEED_PATH = path.resolve('src/data/seedData.ts');

function decodeHtml(str = '') {
  return str
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveVenue(journal, doi = '') {
  const cleanJ = decodeHtml(journal || '');
  if (cleanJ && cleanJ !== 'Scientific Publication' && cleanJ !== 'RC') {
    return cleanJ;
  }
  const d = (doi || '').toLowerCase();
  if (d.includes('10.5194/egusphere-egu')) return 'EGU General Assembly';
  if (d.includes('10.5194/egusphere-')) return 'EGUsphere';
  if (d.includes('10.5194/oos')) return 'One Ocean Science Congress';
  if (d.includes('10.5194/iahs')) return 'IAHS Scientific Assembly';
  if (d.includes('10.5194/wbf')) return 'World Biodiversity Forum';
  if (d.includes('10.5194/cp-')) return 'Climate of the Past';
  if (d.includes('10.5194/acp-')) return 'Atmospheric Chemistry and Physics';
  if (d.includes('10.5194/hess-')) return 'Hydrology and Earth System Sciences';
  if (d.includes('10.5194/nhess-')) return 'Natural Hazards and Earth System Sciences';
  if (d.includes('10.5194/bg-')) return 'Biogeosciences';
  if (d.includes('10.5194/gmd-')) return 'Geoscientific Model Development';
  if (d.includes('10.5194/essd-')) return 'Earth System Science Data';
  if (d.includes('10.2139/ssrn')) return 'SSRN Working Paper';
  if (d.includes('10.21203/rs.')) return 'Research Square';
  if (d.includes('essoar')) return 'ESS Open Archive';
  if (d.includes('scielopreprints')) return 'SciELO Preprints';
  if (d.includes('10.11606/')) return 'Portal de Livros Abertos da USP';
  if (d.includes('10.5151/')) return 'Editora Blucher';
  if (d.includes('10.18235/')) return 'Inter-American Development Bank (IDB)';
  if (d.includes('10.64628/')) return 'The Conversation Brasil';
  if (d.includes('10.31235/osf.io')) return 'SocArXiv';
  if (d.includes('10.32388/')) return 'Qeios';
  if (cleanJ === 'RC') return 'Revista Científica de Biogeografia';
  return cleanJ || 'Periódico Científico';
}

// Explicit homonym / off-domain patterns (only applied when coAuthorIds is empty)
const HOMONYM_BLOCK_RE = new RegExp(
  [
    // Theology / Religion / Biblical studies
    'teolog[ií]a', 'teol[oó]gic', 'eclesi[aá]stic', 'salva[cç][aã]o crist', 'catolicismo',
    'religare', 'salmanticensis', 'concilium', 'first letter of peter', 'primera carta de pedro',
    'k[oö]rpergesten jesu', '[eé]xodo 3,7', 'biblia y derechos', 'biblia como fuente',
    'dom helder c[aâ]mara', 'serva do senhor', 'teocomunica', 'pacto con el diablo',
    'comunidade salv[ií]fica no teatro',
    // Literary criticism / Fiction / Cinema / Music / Theater / Design homonyms
    'lygia fagundes telles', 'anne michaels', 'geopo[eé]tica em pe[cç]as', 'literacia digital em s[aã]o tom[eé]',
    'figurino transavesso', 'ensino de portugu[eê]s como segunda l[ií]ngua para surdos',
    'barbie \\(2023\\)', 'gino-mitos', 'livro-[aá]lbum', 'quitandinha palace',
    'art music activism', 'production credits', 'about the author', 'copyright page', 'keeping politics at bay', 'a leftist myth',
    'uncharted iv', 'relooted', 'intangible heritage', 'tourism gentrification in porto',
    'novelas sociales de la naciente clase media', 'clases medias en am[eé]rica latina',
    'hannah arendt', 'paul ricoeur', 'meinong.s theory of objects', 'russell.s theory of descriptions',
    'inimigo da janela e o amante da paisagem', 'hist[oó]ria sobre decad[eê]ncia',
    'cholitas e samb[oó]dromos', 'doca das frutas', 'morro do jurumenha',
    'guerra [ií]talo-et[ií]ope', 'horizonte democr[aá]tico no paraguai',
    'escuta psicanal[ií]tica', 'projeto v[eê]nus reais',
    'architectural.*sketch model experimentation', 'museologia ativa.*moscou',
    // Off-domain Clinical / Dental / Hair / Rare genetic case reports / Veterinary anatomy
    'terapia capilar na barbearia', 'transtorno do espectro autista', 'paralisia cerebral',
    'anatomy memorization process', 'glycogen storage disease', 'roberts syndrome',
    'pé de pessoas com diabetes', 'diabetes mellitus', 'immunofluorescence assay',
    'defici[eê]ncia de micronutrientes e transtornos neuropsiqui[aá]tricos',
    'skull of liolaemus', 'squamata, liolaemidae', 'anthocyanin profile.*paeonia',
    'suic[ií]dio e seus fatores psicossociais', 'parter[ií]a de gobierno',
    'rela[cç][oõ]es de g[eê]nero.*enfermagem',
    'úteros artificiais', 'reprodu[cç][aã]o sint[eé]tica de beb[eê]s',
    'fathers not wanted.*childcare benefit', 'unsicherheitsprobleme.*m[aä]rkten', 'erste orientierung',
    // Pure math / combinatorics / unrelated engineering / law homonyms
    'macmahon.s partition analysis', 'omega matrix calculus', 'omega calculus',
    'fractional linear differential equations', 'stop number minimization problem',
    'expansion engine', 'viscoelastic models',
    'seismic strengthening method for rc frames', 'indium oxide bilayer films',
    'contrato de namoro ou uni[aã]o est[aá]vel', 'casamento e capacidade civil',
    'informa[cç][oõ]es financeiras por gestores', 'direito tribut[aá]rio atual.*desigualdade racial',
    'imposto sobre grandes fortunas', 'constitui[cç][aã]o e espet[aá]culo',
    'lgpd e o tratamento de dados.*minist[eé]rio p[uú]blico', 'servi[cç]o social na era da lgpd',
    'portuguese armed forces performance', 'verantwortungsvolles management',
    'recalibrating moscow.s strategies', 'trans-pacific partnership',
    'deliberative democracy and law-making in the digital era',
    'migraci[oó]n femenina.*argentina y alemania', 'migration des femmes philippines',
    'avalia[cç][aã]o externa.*estranhamento do trabalho docente',
    'avalia[cç][aã]o externa.*repercuss[oõ]es no trabalho do docente',
    'manuten[cç][aã]o corretiva de colhedoras',
    'criatividade algor[ií]tmica da intelig[eê]ncia artificial',
    'generative ai, and the transformation of visual culture',
    'constitui[cç][oõ]es do brasil e os direitos das mulheres',
    'editorial: transi[cç][oõ]es - cen[aá]rios',
    'novo ensino m[eé]dio no brasil:$',
    'narrativas docentes: uma abordagem',
    'aprendizagem baseada em projetos.*matem[aá]tica',
    'identidade docente no ensino superior',
    'hist[oó]ria e did[aá]tica: di[aá]logos',
    'psicologia rural e quest[aã]o agr[aá]ria',
    'psicologia rural e emancipa[cç][aã]o',
    'rentismo global no pensamento de david harvey',
  ].join('|'),
  'i'
);

const METHOD_TRANSLATIONS = {
  'Paleoceanografia': 'Paleoceanography',
  'Isótopos': 'Isotope Geochemistry',
  'Paleoclima': 'Paleoclimatology',
  'Sedimentos Marinhos': 'Marine Sediments',
  'Geoquímica': 'Geochemistry',
  'Teleconexões': 'Teleconnections',
  'Extremos': 'Climate Extremes',
  'Modelagem Climática': 'Climate Modeling',
  'Sensoriamento Remoto': 'Remote Sensing',
  'Desastres Naturais': 'Natural Disasters',
  'Hidrologia': 'Hydrology',
  'Recursos Hídricos': 'Water Resources',
  'Energia Solar': 'Solar Energy',
  'Fotovoltaica': 'Photovoltaics',
  'Transição Energética': 'Energy Transition',
  'Governança Ambiental': 'Environmental Governance',
  'Justiça Climática': 'Climate Justice',
  'Políticas Públicas': 'Public Policy',
  'Saúde Ambiental': 'Environmental Health',
  'Epidemiologia': 'Epidemiology',
  'Educação Ambiental': 'Environmental Education',
  'Agroclimatologia': 'Agroclimatology',
  'Economia Regional': 'Regional Economics',
  'Bioeconomia': 'Bioeconomy',
};

function normalizeInstitution(rawInst = '', unit = '') {
  const s = `${rawInst} ${unit}`;
  if (/\bUSP\b|IEE|IAG|EESC|POLI|ESALQ|FSP|FEA|IGc|IO-USP|EACH|PROCAM|FM-USP|IEA/i.test(rawInst)) return 'USP';
  if (/CEMADEN/i.test(rawInst)) return 'CEMADEN';
  if (/UNICAMP/i.test(rawInst)) return 'UNICAMP';
  if (/\bINPE\b/i.test(rawInst)) return 'INPE';
  if (/UNIFESP/i.test(rawInst)) return 'UNIFESP';
  if (/UFABC/i.test(rawInst)) return 'UFABC';
  if (/UNESP/i.test(rawInst)) return 'UNESP';
  if (/\bUFF\b/i.test(rawInst)) return 'UFF';
  if (/EMBRAPA/i.test(rawInst)) return 'EMBRAPA';
  if (/FUNCEME/i.test(rawInst)) return 'FUNCEME';
  if (/FGV/i.test(rawInst)) return 'FGV';
  if (/UNIFEI/i.test(rawInst)) return 'UNIFEI';
  if (/IPT/i.test(rawInst)) return 'IPT';
  if (/SEMIL|IPA/i.test(rawInst)) return 'IPA / SEMIL-SP';
  if (/Amaz[oô]nia 4\.0/i.test(rawInst)) return 'Instituto Amazônia 4.0';
  if (/LSCE|Heidelberg|UCL|MARUM|UQAM|UBA|IRD|LOCEAN|Tübingen|ULB|UAM|BC3|SARAS/i.test(s)) {
    return 'Rede Internacional';
  }
  if (/^UF|^UFP|^UFR|^UFM|^UFC/i.test(rawInst)) {
    return rawInst.split('/')[0].trim();
  }
  return rawInst.trim();
}

function cleanBio(r) {
  if (!r.bio || typeof r.bio === 'string') return r.bio;
  let pt = r.bio.pt || '';
  let en = r.bio.en || '';

  pt = pt
    .replace(/Pesquisador\(a\) Associado\(a\)/g, 'Pesquisador Associado')
    .replace(/Pesquisador\(a\)/g, 'Pesquisador');

  // Fix English bios that left Portuguese method words untranslated
  for (const [kPt, kEn] of Object.entries(METHOD_TRANSLATIONS)) {
    en = en.replace(new RegExp(kPt, 'gi'), kEn);
  }
  return { pt, en };
}

// Fetch real OpenAlex profile + top climate works for key researchers whose profile was wrong/polluted
async function tryFixOpenAlexProfile(r, queryName, instHint) {
  try {
    const url = `https://api.openalex.org/authors?search=${encodeURIComponent(queryName)}&per-page=10&mailto=climares-hub@usp.br`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const match = (data.results || []).find((a) => {
      const affs = [
        ...(a.affiliations || []).map((x) => x.institution?.display_name || ''),
        ...(a.last_known_institutions || []).map((x) => x.display_name || ''),
      ].join(' ');
      return instHint.test(affs);
    });
    if (!match) return null;

    const oaId = match.id.replace('https://openalex.org/', '');
    const worksRes = await fetch(
      `https://api.openalex.org/works?filter=author.id:${oaId}&sort=cited_by_count:desc&per-page=8&mailto=climares-hub@usp.br`
    );
    const worksData = worksRes.ok ? await worksRes.json() : { results: [] };
    const topics = (match.topics || []).slice(0, 5).map((t) => t.display_name);
    return {
      openalexId: oaId,
      orcid: match.orcid ? match.orcid.replace('https://orcid.org/', '') : r.orcid,
      worksCount: match.works_count || r.worksCount,
      citedByCount: match.cited_by_count || r.citedByCount,
      empiricalTopics: topics.length > 0 ? topics : r.empiricalTopics,
      works: (worksData.results || []).map((w) => ({
        title: decodeHtml(w.display_name || w.title || ''),
        year: Math.min(2026, w.publication_year || 2024),
        journal: resolveVenue(w.primary_location?.source?.display_name || '', w.doi || ''),
        doi: w.doi || undefined,
        coAuthorIds: [],
        crossAxis: false,
      })),
    };
  } catch {
    return null;
  }
}

async function main() {
  const raw = await fs.readFile(SEED_PATH, 'utf8');
  const parts = raw.split('export const SEED_EDGES: CollaborationEdge[] = ');
  const researchers = JSON.parse(
    parts[0].replace(/^[\s\S]*?export const SEED_RESEARCHERS: Researcher\[\] = /, '').trim().replace(/;$/, '')
  );
  const edges = JSON.parse(parts[1].trim().replace(/;$/, ''));

  const byId = new Map(researchers.map((r) => [r.id, r]));

  // 1. Strip wrong OpenAlex homonyms first
  const wrongOpenAlexIds = new Set(['ana-maria-pereira-nunes', 'marcelo-pinho-almeida']);
  for (const id of wrongOpenAlexIds) {
    const r = byId.get(id);
    if (r) {
      delete r.openalexId;
      delete r.orcid;
      delete r.worksCount;
      delete r.citedByCount;
      delete r.empiricalTopics;
    }
  }

  // Try live OpenAlex institution-verified enrichment for key affected researchers
  const repairTargets = [
    { id: 'marcelo-pinho-almeida', q: 'Marcelo Pinho Almeida', inst: /Paulo|USP|Politécnica|Energia/i },
    { id: 'ana-maria-pereira-nunes', q: 'Ana Maria Pereira Nunes', inst: /Rio de Janeiro|UFRJ|Paulo|Meteorol/i },
    { id: 'chou-sin-chan', q: 'Chou Sin Chan', inst: /Espaciais|INPE/i },
    { id: 'jurandir-zullo', q: 'Jurandir Zullo', inst: /Campinas|UNICAMP/i },
    { id: 'ana-paula-martins-do-amaral-cunha', q: 'Ana Paula Martins do Amaral Cunha', inst: /CEMADEN|Monitoramento|Espaciais|INPE/i },
    { id: 'francisco-chiaravalloti-neto', q: 'Francisco Chiaravalloti Neto', inst: /Paulo|USP|Saúde Pública/i },
    { id: 'samia-nascimento-sulaiman', q: 'Samia Nascimento Sulaiman', inst: /Paulo|UFABC|ABC|USP/i },
    { id: 'jose-adolfo-de-almeida-schultz', q: 'José Adolfo de Almeida', inst: /Paulo|USP/i },
  ];

  for (const tgt of repairTargets) {
    const r = byId.get(tgt.id);
    if (!r) continue;
    const fixed = await tryFixOpenAlexProfile(r, tgt.q, tgt.inst);
    if (fixed) {
      r.openalexId = fixed.openalexId;
      if (fixed.orcid) r.orcid = fixed.orcid;
      r.worksCount = fixed.worksCount;
      r.citedByCount = fixed.citedByCount;
      r.empiricalTopics = fixed.empiricalTopics;
      // Merge verified works with any existing co-authored CLIMARES works
      const coAuthPubs = (r.publications || []).filter((p) => p.coAuthorIds && p.coAuthorIds.length > 0);
      r.publications = [...coAuthPubs, ...fixed.works];
      console.log(`[repaired OpenAlex] ${r.name} -> ${fixed.openalexId} (${fixed.worksCount} works, ${fixed.citedByCount} citations)`);
    }
  }

  // 2. Sanitize every researcher's publications, institutions, and bios
  let removedPapers = 0;
  let keptPapers = 0;

  for (const r of researchers) {
    // Preserve detail in unit if institution had extra context
    const origInst = r.institution;
    const normInst = normalizeInstitution(origInst, r.unit);
    if (origInst.includes('/') && !r.unit.includes(origInst.split('/')[0].trim())) {
      const prefix = origInst.split('/')[0].trim();
      if (prefix !== normInst && !r.unit.includes(prefix)) {
        r.unit = `${prefix} • ${r.unit}`;
      }
    }
    r.institution = normInst;
    r.bio = cleanBio(r);

    const seenTitles = new Set();
    const cleanPubs = [];

    for (const p of r.publications || []) {
      const cleanTitle = decodeHtml(p.title || '');
      const cleanJournal = resolveVenue(p.journal, p.doi);
      if (!cleanTitle || cleanTitle.length < 10) {
        removedPapers++;
        continue;
      }

      const hasClimaresCoauthor = Array.isArray(p.coAuthorIds) && p.coAuthorIds.length > 0;
      const hay = `${cleanTitle} :: ${cleanJournal}`;

      if (!hasClimaresCoauthor && HOMONYM_BLOCK_RE.test(hay)) {
        removedPapers++;
        continue;
      }

      const normTitleKey = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (seenTitles.has(normTitleKey)) {
        removedPapers++;
        continue;
      }
      seenTitles.add(normTitleKey);

      const validCoAuthors = (p.coAuthorIds || []).filter((cid) => byId.has(cid) && cid !== r.id);
      const crossAxis = validCoAuthors.some((cid) => byId.get(cid).primaryAxis !== r.primaryAxis);

      cleanPubs.push({
        title: cleanTitle,
        year: Math.min(2026, p.year || 2024),
        journal: cleanJournal,
        ...(p.doi ? { doi: p.doi } : {}),
        coAuthorIds: validCoAuthors,
        crossAxis,
      });
      keptPapers++;
    }

    // Sort: crossAxis first, then newest year
    cleanPubs.sort((a, b) => Number(b.crossAxis) - Number(a.crossAxis) || b.year - a.year);
    r.publications = cleanPubs.slice(0, 10);
  }

  // Clean HTML entities in edge samplePaperTitle as well
  const cleanEdges = edges
    .filter((e) => byId.has(e.source) && byId.has(e.target))
    .map((e) => ({
      ...e,
      ...(e.samplePaperTitle ? { samplePaperTitle: decodeHtml(e.samplePaperTitle) } : {}),
    }));

  const outTs = `import { CollaborationEdge, Researcher } from '../types';\n\nexport const SEED_RESEARCHERS: Researcher[] = ${JSON.stringify(
    researchers,
    null,
    2
  )};\n\nexport const SEED_EDGES: CollaborationEdge[] = ${JSON.stringify(cleanEdges, null, 2)};\n`;

  await fs.writeFile(SEED_PATH, outTs, 'utf8');
  console.log(`[curate-seed-data] Done! Kept ${keptPapers} clean papers, purged ${removedPapers} homonym/duplicate entries.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
