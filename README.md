# CLIMARES — Observatório Científico Interdisciplinar (v3.0)

**Live:** [https://mgpcamargo.github.io/climares-hub/](https://mgpcamargo.github.io/climares-hub/)  
**Centro:** CEPID CLIMARES — *Centro de Pesquisa em Resiliência Climática e Sustentabilidade* (FAPESP `2024/00949-5` · Sede IEE-USP)

Observatório interdisciplinar concebido para mapear empiricamente a colaboração científica, combater silos temáticos e articular os **11 Eixos de Pesquisa** do CEPID CLIMARES em torno de dados, modelos, territórios críticos e produção verificada (`PT-BR` / `EN`).

---

## Arquitetura de Módulos (v3.0)

1. **Síntese (`Overview`)**
   - Painel editorial com diagrama radial vivo de acoplamento entre os 11 Eixos, telemetria consolidada (173 pesquisadores, 24 instituições normalizadas, bibliografia única higienizada, coautorias intra e inter-eixos e pontes latentes).
   - Arquitetura estruturada em **4 Macro-Domínios** (*Base Física & Riscos*, *Sistemas Críticos & Nexo*, *Sociedade, Economia & Carbono* e *Âncoras Transversais*) com dossiê interativo de cada eixo.
2. **Rede & Matriz (`Network & 11×11 Silo Matrix`)**
   - **Constelação Completa (173 Pesquisadores):** Grafo de forças em Canvas HiDPI (60fps) agrupando todos os membros em torno dos centros gravitacionais dos 11 Eixos, com destaque para articuladores transversais, modo Ego e comparador bipartite (`Eixo A ↔ Eixo B`).
   - **Órbita dos 11 Eixos:** Fluxos agregados de coautoria real vs. sinergia temática latente.
   - **Matriz de Acoplamento & Silos 11×11:** Mapa de calor empírico identificando pares consolidados e oportunidades prioritárias anti-silo (*alta convergência temática/territorial e zero artigos conjuntos*), com exportação instantânea de **Relatório FAPESP (`.md`)** e **Matriz (`.csv`)**.
3. **Atlas Territorial (`Cartographic Atlas`)**
   - Cartografia interativa dos 27 Estados brasileiros (`d3-geo` + `d3-zoom`) com malha de coordenadas, câmeras regionais de 1 clique (*Brasil*, *Zoom Sudeste / Bacias SP*, *Amazônia*, *Sul*, *Semiárido*) e **Alvos Radiais Multi-Eixos** sem sobreposição visual.
   - Diagnóstico automático de cobertura dos 11 Eixos por território (destacando eixos presentes e lacunas de integração).
4. **Pesquisadores (`Scientific Roster`)**
   - Diretório dos 173 membros com filtros por eixo (primário e secundário), faixa de carreira, instituição normalizada, ordenação por impacto/centralidade e alternância entre grade de cartões e tabela acadêmica densa.
   - Gaveta detalhada de perfil com bio, identificadores verificados (OpenAlex, ORCID, Lattes, BV FAPESP, Scholar, GitHub), coautores na rede, publicações e recomendações em outros eixos.
5. **Produção & Acervo (`Papers & CLIMARES Commons`)**
   - **Bibliografia Verificada:** Busca transversal em centenas de artigos únicos com histograma anual interativo (`2020–2026`), filtro de coautoria inter-eixos e links DOI.
   - **CLIMARES Commons:** Catálogo de ferramentas abertas, modelos regionais e bases observacionais do Centro (incluindo *CMIP7 Area Explorer*, *RegCM5/Eta*, *Rede CEMADEN*, *Matrizes NEREUS*, *LSF-IEE*, *Amazônia 4.0*, entre outros).
6. **Conexões & Mural (`Matchmaker & Live Board`)**
   - **Matchmaker Inter-Eixos:** Pareamento personalizado por eixo ou pesquisador com gerador de apresentação científica para E-mail e WhatsApp (remetente persistente).
   - **Mural & Fórum Ao Vivo:** Sincronizado em tempo real via API pública de GitHub Issues.
7. **Paleta Global de Busca Rápida (`⌘K` / `Ctrl+K`)**
   - Navegação instantânea por teclado entre pesquisadores, eixos, territórios, ferramentas e artigos.

---

## Desenvolvimento Local & Curadoria de Dados

```bash
npm install
npm run dev
```

- **Curadoria e higienização empírica (OpenAlex / Crossref / DOI):**
  ```bash
  npm run curate:data
  ```
- **Build de produção:**
  ```bash
  npm run build
  ```

## Publicação Contínua

Todo `push` na branch `main` aciona o workflow [`.github/workflows/sync-and-deploy.yml`](.github/workflows/sync-and-deploy.yml), publicando automaticamente em `https://mgpcamargo.github.io/climares-hub/`.
