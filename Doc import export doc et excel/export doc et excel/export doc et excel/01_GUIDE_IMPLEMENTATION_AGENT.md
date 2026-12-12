# Guide d'Implémentation — Transfert vers un Autre Projet (Pour Agent de Code)

Ce guide explique comment réimplémenter pas à pas les fonctionnalités **« Importer étape mission »** et **« Exporter étape mission »** (Word Tables, Word Rapport, Excel, avec et sans `[Modélisation design]`) à partir des fichiers copiés dans `./sources/`.

---

## Arborescence du dossier fourni

```text
Doc import/export doc et excel/
├── 00_MEMO_ARCHITECTURE_ET_PERSISTANCE_SQL.md   <-- Architecture complète, SQL & pièges à éviter
├── 01_GUIDE_IMPLEMENTATION_AGENT.md             <-- Ce guide d'intégration pas à pas
└── sources/
    ├── actions_export/
    │   ├── export_word_tables/
    │   │   └── missionStepDocExporter.ts
    │   ├── export_word_rapport/
    │   │   └── missionStepDocReportExporter.ts
    │   └── export_excel/
    │       └── missionStepExcelExporter.ts
    ├── actions_import/
    │   ├── import_word_tables/
    │   │   └── docMissionStepParser.ts
    │   ├── import_word_rapport/
    │   │   └── docReportMissionStepParser.ts
    │   └── import_excel/
    │       └── excelMissionStepParser.ts
    ├── persistance_sqlite_et_api/
    │   ├── server_routes_mission_steps.ts       <-- Routes Express /api/mission-steps/*
    │   ├── sqliteMissionStore.ts                <-- Persistance SQLite Node.js (aionui.db)
    │   └── eAuditSqliteStore.ts                 <-- Client SQLite localStorage + appels API + sync
    ├── shared/
    │   ├── tableDesign.ts                       <-- Types [Modélisation design]
    │   ├── missionStepDocument.ts               <-- Types Rapport Word (blocs H1/H2/H3/p/table/pb)
    │   ├── tableDesignModeling.ts               <-- Construction multi-niveaux + fusions + criticité
    │   ├── missionStepDocumentModel.ts          <-- Pagination A4 & synchro document <-> tables
    │   ├── tableSpanExtractor.ts                <-- Extracteur de grilles HTML / OOXML avec spans
    │   ├── workflowTheme.ts                     <-- Palettes thèmes (Blanc, Rouge, Bordeaux, etc.)
    │   └── exportHelpers.ts                     <-- downloadBlob & sanitizeFilenameSegment
    └── ui_menus/
        ├── MissionStepTableViewer.tsx           <-- Composant complet Viewer + Menus + Édition
        └── RightSlidingMenu_import_export_handlers.tsx <-- Branchement sur menu contextuel TreeView
```

---

## Étapes d'implémentation recommandées pour l'agent

### Étape 1 — Installer les librairies npm
```bash
npm install exceljs xlsx jszip mammoth word-extractor cfb lucide-react
```
*(Vérifier que Node.js est en version `>= 22.5` pour utiliser `node:sqlite` (`DatabaseSync`) sans compilation C++. Sinon, remplacer `DatabaseSync` dans `sqliteMissionStore.ts` par `better-sqlite3` avec exactement les mêmes requêtes SQL.)*

### Étape 2 — Copier les types et briques partagées
1. Copier `sources/shared/tableDesign.ts` et `sources/shared/missionStepDocument.ts` dans `src/types/`.
2. Copier `sources/shared/tableDesignModeling.ts`, `sources/shared/missionStepDocumentModel.ts`, `sources/shared/workflowTheme.ts` dans `src/utils/`.
3. Copier `sources/shared/exportHelpers.ts` (ou importer `downloadBlob` & `sanitizeFilenameSegment`).
4. Adapter l'import de `ParsedBaseTable`, `buildFormatageDataForNode` et `normalizeWorkflowBaseTables` vers le module métier équivalent du projet cible.

### Étape 3 — Mettre en place le Backend Express + SQLite + Parsers
1. Copier `sources/shared/tableSpanExtractor.ts` -> `server/tableSpanExtractor.ts`.
2. Copier les 3 parsers dans `server/` :
   - `docMissionStepParser.ts`
   - `docReportMissionStepParser.ts`
   - `excelMissionStepParser.ts`
3. Copier `sources/persistance_sqlite_et_api/sqliteMissionStore.ts` -> `server/sqliteMissionStore.ts`.
4. Dans le serveur Express principal (`server.ts`), ajouter :
   ```ts
   app.use(express.json({ limit: '25mb' }));
   registerMissionStepImportExportRoutes(app); // issu de server_routes_mission_steps.ts
   ```
   Cela expose les 5 endpoints :
   - `GET /api/mission-steps/sqlite`
   - `PUT /api/mission-steps/sqlite/:nodeId`
   - `POST /api/mission-steps/import-doc`
   - `POST /api/mission-steps/import-doc-report`
   - `POST /api/mission-steps/import-excel`

### Étape 4 — Brancher les Exporteurs & l'Orchestrateur Client SQLite
1. Copier dans `src/utils/` :
   - `missionStepDocExporter.ts`
   - `missionStepDocReportExporter.ts`
   - `missionStepExcelExporter.ts`
   - `eAuditSqliteStore.ts` (ou n'extraire que `importMissionStepFromDocFile`, `importMissionStepFromDocReportFile`, `importMissionStepFromExcelFile`, `updateStepTablesInSqlite`, `updateStepDocumentInSqlite`, `hydrateClientSqliteFromServer`, `getStepTablesFromSqlite`, `getStepDocumentFromSqlite`).
2. Appeler `hydrateClientSqliteFromServer()` au montage racine (`App.tsx`) pour recharger les données SQLite serveur après rafraîchissement du navigateur.

### Étape 5 — Intégrer les Menus & Composants UI
- Utiliser `sources/ui_menus/MissionStepTableViewer.tsx` comme référence complète pour :
  - le menu **« Importer étape mission »** (6 sous-actions : Standard + Avec `[Modélisation design]`),
  - le menu **« Exporter étape mission »** (6 sous-actions : Standard + Avec `[Modélisation design]`),
  - le basculement de vue `Tables` / `Document Word` (rendu page A4 éditable),
  - le menu contextuel sur les lignes de tableau.
- Utiliser `sources/ui_menus/RightSlidingMenu_import_export_handlers.tsx` si le projet possède également un TreeView latéral avec clic droit sur les nœuds d'étapes.

### Étape 6 — Checklist de tests de validation
1. **Test Export -> Import Round-Trip Word Tables** (`without-design` et `with-design`) : vérifier la conservation du nombre de tables, des colonnes, et des `headerRows`/`bodyMerges`/`cellStyles`.
2. **Test Export -> Import Round-Trip Word Rapport** : vérifier que titres (`H1`–`H3`), paragraphes, sauts de page et tableaux sont tous reconstruits dans `document.blocks` et `tables`.
3. **Test Export -> Import Round-Trip Excel `.xlsx`** : vérifier les en-têtes multi-niveaux fusionnés, les lignes de séparation entre tables et les styles de criticité.
4. **Test Persistance SQLite après F5 (Refresh)** : vérifier que `GET /api/mission-steps/sqlite` réhydrate l'étape importée sans perte ni écrasement par les données par défaut, et qu'une entrée est écrite dans `audit_log`.
