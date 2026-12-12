# Mémo d'Architecture — Composant `mutli onglet excel` (Import / Affichage par onglets / Menu contextuel / Export Excel multi-onglets & Persistance SQLite)

**Projet source (`[Projet annexe]`)** : `E-audit Workflow` (workspace disque `(H:)`)  
**Projet cible (`[Projet principal]`)** : `AIONUI_CLIENT` (workspace disque `(G:)`)  
**Composant cible** : Affichage multi-onglets Excel + actions du menu contextuel associées (`Importer étape mission` / `Exporter étape mission` en modes Standard et `[Modélisation design]`, gestion dynamique des onglets et persistance SQLite v17).

---

## 1. Inventaire des Fichiers Copiés dans ce Dossier

```text
Doc Migration - Composant mutli onglet excel/
├── Memo_archirecture_composant_mutli onglet excel.md   <-- Ce document (Architecture, langages, pièges, résolutions)
├── Integration_memo_progressif.md                      <-- Suivi incrémental type Pull/Push Request entre (H:) et (G:)
│
├── composant_principal/
│   ├── MissionStepTableViewer.tsx                      <-- [COMPOSANT PRINCIPAL] Visualiseur multi-onglets Excel, barre role="tablist",
│   │                                                       Menu & Recherche, édition inline, menu contextuel cellule/ligne, [Modélisation design]
│   └── RightSlidingMenu.tsx                            <-- [HÔTE MENU CONTEXTUEL TREEVIEW] Clic droit arborescence ("Mission d'audit"),
│                                                           Import/Export Excel multi-onglets, export batch multi-nœuds / dossier
│
├── top_3_scripts_lies/                                 <-- [TOP 3 DES SCRIPTS LIÉS AU FONCTIONNEMENT]
│   ├── 1. excelMissionStepParser.ts                    <-- Parser serveur Excel (.xlsx/.xls/.ods/.csv) multi-onglets & multi-tables,
│   │                                                       fusions d'en-têtes/corps, fiches A1:B1+C1:M1, couleurs ARGB
│   ├── 2. missionStepExcelExporter.ts                  <-- Exporteur client ExcelJS multi-onglets + export multi-étapes/dossier (exportMultiNodesToMultiSheetExcel)
│   └── 3. eAuditSqliteStore.ts                         <-- Orchestrateur client SQLite v17 (importMissionStepFromExcelFile, getDistinctSheetNames,
│                                                           hydrateClientSqliteFromServer, updateStepTablesInSqlite, localStorage + sync serveur)
│
└── composants_accessoires/                             <-- [COMPOSANTS & SCRIPTS ACCESSOIRES INDISPENSABLES]
    ├── backend/
    │   ├── server_routes_mission_steps.ts              <-- Routes Express /api/mission-steps/import-excel, /sqlite, /import-doc*
    │   ├── sqliteMissionStore.ts                       <-- Persistance SQLite serveur (aionui.db via node:sqlite DatabaseSync)
    │   └── tableSpanExtractor.ts                       <-- Normalisation couleurs hex (#RRGGBB) et extraction grilles/spans
    ├── data_et_types/
    │   ├── missionStepsFormatData.ts                   <-- ParsedBaseTable (avec sheetName & sheetIndex), normalizeWorkflowBaseTables par onglet
    │   ├── feuilleCouvertureTemplates.ts               <-- Dépendance de missionStepsFormatData.ts
    │   ├── tableDesign.ts                              <-- Types TableHeaderCell, TableBodyMerge, TableCellStyle, N8nDesignBlock
    │   ├── workflow.ts                                 <-- Types WorkflowTreeNode, ClientSessionConfig, MissionStepFormatType
    │   └── missionStepDocument.ts                      <-- Types MissionStepDocumentData (vue Document Word liée)
    ├── utils/
    │   ├── tableDesignModeling.ts                      <-- Résolution design/standard, fusions automatiques, criticités ARGB/CSS
    │   ├── missionStepDocumentModel.ts                 <-- Synchronisation Document Word <-> Tables (syncDocumentWithTables)
    │   ├── workflowTheme.ts                            <-- Thèmes CSS/Couleurs (Blanc, Rouge, Bordeaux, Marron, Rose, Orange)
    │   ├── etatExportEngine.ts                         <-- downloadBlob & sanitizeFilenameSegment
    │   ├── n8nDesignModeling.ts                        <-- Modélisation design n8n
    │   ├── missionStepDocExporter.ts                   <-- Export Word Tables (.doc)
    │   └── missionStepDocReportExporter.ts             <-- Export Word Rapport (.doc)
    └── ui_associes/
        ├── ModelisationDesignPanel.tsx                 <-- Panneau latéral droit [Modélisation design] dans MissionStepTableViewer
        └── ChatLateralDocViewer.tsx                    <-- Panneau latéral du Chat qui embarque <MissionStepTableViewer>
```

---

## 2. Langage et Librairies Utilisées (Instruction 4)

### 2.1 Langage & Runtime
- **Frontend** : TypeScript `~7.0.2` (`.tsx` / `.ts` strict), React `19.0.1`, Vite `8.3.0`.
- **Styling** : Tailwind CSS `^4.3.3` (`@tailwindcss/vite`), classes utilitaires sans CSS inline lourd.
- **Backend (Projet annexe)** : Node.js (`>= 22.5` pour `node:sqlite`), Express `^4.21.2`, exécuté via `tsx` `^4.21.0`. *(Voir section 5 pour l'adaptation vers `better-sqlite3` + IPC Bridge dans `AIONUI_CLIENT` Electron)*.

### 2.2 Librairies du composant Excel Multi-Onglets (`package.json`)
| Package | Version | Rôle exact dans le composant |
|---|---|---|
| `exceljs` | `^4.4.0` | **Cœur Excel** : lecture haute fidélité des classeurs `.xlsx` (fusions `worksheet.model.merges`, `cell.master`, styles ARGB, texte riche, multi-onglets) et écriture `.xlsx` multi-onglets (`workbook.addWorksheet`, `worksheet.mergeCells`, bordures, largeurs auto). |
| `xlsx` (SheetJS) | `^0.18.5` | Fallback de lecture pour `.xls`, `.ods`, `.csv` ou `.xlsx` atypiques via `XLSX.read(..., { cellDates: true, cellStyles: true })`, décodage A1 `XLSX.utils.decode_range`, support des `!merges` par feuille. |
| `lucide-react` | `^0.546.0` | Icônes UI : `FileSpreadsheet`, `Table2`, `Menu`, `Search`, `FileUp`, `FileDown`, `Plus`, `Layers`, `Pencil`, `Trash2`, `X`, etc. |
| `node:sqlite` | natif Node | Stockage SQLite serveur (`aionui.db` en mode `WAL`) dans `sqliteMissionStore.ts` (équivalent de `better-sqlite3` dans `AIONUI_CLIENT`). |

*(Dépendances annexes importées par les sous-menus Word de `MissionStepTableViewer` : `jszip ^3.10.2`, `mammoth ^1.13.0`, `word-extractor ^1.0.4`, `cfb ^1.2.2`, `docx ^9.15.4`, `jspdf ^4.2.1` via `etatExportEngine.ts`)*

---

## 3. Fonctionnement Détaillé dans le Projet Source (`[Projet annexe]`)

### 3.1 Modèle de données pivot : `ParsedBaseTable`
Tout classeur Excel multi-onglets est stocké sous la forme d'un tableau plat ordonné de `ParsedBaseTable` (`missionStepsFormatData.ts`), où chaque table porte les métadonnées de sa feuille d'origine :
```ts
export interface ParsedBaseTable {
  id: string;
  title: string;
  headers: string[];                   // En-têtes feuilles (1 niveau = colonne réelle de data)
  rows: string[][];                    // Lignes alignées sur headers.length
  headerRows?: TableHeaderCell[][];    // En-têtes multi-niveaux (colSpan / rowSpan + bgColor)
  bodyMerges?: TableBodyMerge[];       // Fusions de cellules dans le corps (rowSpan / colSpan)
  cellStyles?: Record<string, TableCellStyle>; // Styles par cellule (`${rIdx}:${cIdx}`)
  designMode?: 'none' | 'with-design';
  appliedDesigns?: string[];
  sheetName?: string;                  // Nom de l'onglet Excel (ex: "Cartographie des risques", "Programme de travail", "FRAP")
  sheetIndex?: number;                 // Index 0-based de l'onglet
}
```
- **Pourquoi un tableau plat annoté par `sheetName`/`sheetIndex` ?**  
  1. Backward compatibility totale avec `tables_json` dans SQLite (`mission_step_tables`), avec le système de partage collaboratif (`SharedGuestWorkspace`), et avec la génération Markdown (`tablesToMarkdown`).
  2. Chaque onglet peut contenir **1 à 15 tables** (par exemple : Table 1 = fiche verticale d'identification `Rubrique | Description`, Table 2 = matrice opérationnelle fusionnée ou non, Table 3 = synthèse/plan d'action).

### 3.2 Flux d'IMPORT Excel Multi-Onglets (`UI -> API -> Parser -> SQLite -> UI Tabs`)
1. **Déclenchement depuis 3 points d'entrée UI** :
   - **Bouton `Menu & Recherche` dans `MissionStepTableViewer.tsx`** -> `Importer étape mission` -> `Excel · Multi-onglets (.xlsx / .xls)` (`without-design`) ou `Excel · Multi-onglets + Design (.xlsx)` (`with-design`).
   - **Menu contextuel clic droit / `⋮` sur une cellule/ligne dans `MissionStepTableViewer.tsx`** (même sous-menu, actif si `!isLocked`).
   - **Menu contextuel clic droit sur le TreeView dans `RightSlidingMenu.tsx`** -> section accordéon **`Mission d'audit`** -> `Importer étape mission` -> `Excel · Multi-onglets (.xlsx / .xls)` ou `Excel · Multi-onglets + Design`.
   - Tous utilisent un `<input type="file" hidden accept=".xlsx,.xls,.xlsm,.ods,.csv,..." />`, stockent le mode choisi (`designMode`, `designPreset`) dans une ref (`pendingImportOptionsRef` / `stepDocTargetOptionsRef`), et réinitialisent `e.target.value = ''` immédiatement au `onChange`.

2. **Envoi client -> serveur (`eAuditSqliteStore.ts` -> `importMissionStepFromExcelFile`)** :
   - Convertit le `File` en Base64 (`readFileAsBase64`), appelle `POST /api/mission-steps/import-excel` avec `{ fileName, fileBase64, nodeId, stepLabel, conversationId, messageId, updatedBy, designMode, designPreset }`.

3. **Parsing serveur (`server/excelMissionStepParser.ts` -> `parseExcelFileToMissionTables`)** :
   - **Moteur primaire `ExcelJS`** (pour `.xlsx` / `.xlsm`) :
     - Itère sur chaque `worksheet` du classeur (`workbook.worksheets`).
     - Détecte les fusions via `(worksheet.model as { merges?: string[] }).merges` converties en `MergedRangeRect` 1-based.
     - Lit chaque cellule via `cell.master` pour ne pas perdre la valeur/couleur des zones fusionnées.
     - Découpe chaque feuille en **blocs de tables** via `splitRowRangesIntoBlocks` : toute ligne entièrement vide **qui ne traverse pas une fusion verticale (`rowHasMergeContinuation`)** sépare deux tables sur le même onglet.
     - Pour chaque bloc, `finalizeExcelBlockWithMerges` :
       - Vérifie d'abord `tryExtractMergedKeyValueMetaTable` : si le bloc est une fiche d'identification 2 colonnes même étalée horizontalement par fusion (ex. `A1:B1 = "Client / Exercice"` et `C1:M1 = "Africa Financial Bank..."`), il est normalisé proprement en table `['Rubrique', 'Description']` !
       - Détecte le nombre de lignes d'en-tête (`headerRowCount` de 1 à 4) grâce aux fusions d'en-têtes et à la luminance de couleur de fond (`isDarkHeaderBg`).
       - Construit `headerRows` (fusions hiérarchiques), `leafHeaders`, `bodyMerges` (fusions verticales/horizontales du corps), et `cellStyles` (aplats de couleur criticité/statut).
       - Annote chaque table avec `sheetName: worksheet.name` et `sheetIndex: wsIdx`.
   - **Moteur Fallback `SheetJS` (`XLSX.read`)** pour `.xls`, `.ods`, `.csv`, avec récupération des `sheet['!merges']`.
   - Passe enfin le résultat à `resolveTablesForDesignMode(tables, mode, preset)`.
   - Retourne `{ tables, sheets, parserEngine, detectedFormat, warnings }`.

4. **Persistance double couche (`sqliteMissionStore.ts` + `eAuditSqliteStore.ts`)** :
   - Côté serveur : `saveStepTablesToServerSqlite` enregistre dans `mission_step_tables` (`tables_json`, `markdown`, `source_file`, `parser_engine`), met à jour `messages`, et insère une trace dans `audit_log`. **`preserveExistingDocument = true`** empêche d'écraser un rapport Word (`document_json`) existant.
   - Côté client : `importMissionStepFromExcelFile` appelle `normalizeWorkflowBaseTables(payload.tables)`, sauvegarde dans `localStorage` (`eaudit_aionui_sqlite_v17_v1`) via `updateStepTablesInSqlite` et enregistre le détail dans `audit_log` client (`Import étape Excel (fichier · X table(s) · Y onglet(s))`).
   - Dans `RightSlidingMenu.tsx`, `handleContextMenuStepExcelChange` marque `sqliteHasData: true` sur le nœud et ouvre immédiatement `openMissionStepPanel(updatedNode, 'tables')` sur le premier onglet importé.

### 3.3 Affichage Multi-Onglets & Édition (`MissionStepTableViewer.tsx`)
1. **Détection & regroupement des onglets** :
   - `hasNamedSheets = tables.some((t) => Boolean(t.sheetName?.trim()))`
   - `sheetTabs` préserve l'**ordre exact des feuilles Excel** et associe à chaque onglet la liste des **indices globaux** dans `tables` (`indices: number[]`).
   - `visibleTableEntries` projette l'onglet actif `resolvedActiveSheetName` vers `{ table: tables[tIdx], tIdx }`, **en conservant toujours le `tIdx` global** !
   - `searchMatchCountByTab` compte les correspondances de la barre de recherche `stepSearchQuery` sur chaque onglet et affiche un badge compteur jaune sur les onglets inactifs qui contiennent des résultats.

2. **Barre d'onglets Excel (`role="tablist"`, style classeur)** :
   - Affichée lorsque `viewMode === 'tables' && (hasNamedSheets || sheetTabs.length > 1)`.
   - Chaque onglet affiche l'icône `FileSpreadsheet`, son nom, un badge du nombre de tables, et :
     - **Clic** -> bascule `activeSheetName` ;
     - **Double-clic** (si `!isLocked`) -> champ de renommage inline (`handleCommitRenameSheetTab`, vérifie l'unicité insensible à la casse) ;
     - **Bouton `×` au survol** -> supprime l'onglet et toutes ses tables (`handleDeleteSheetTab`, empêché s'il ne reste qu'un onglet) ;
     - **Boutons `+ Onglet` et `+ Table`** à droite de la barre (plus bouton `+ Onglet Excel` dans `Menu & Recherche`) :
       - `handleAddExcelSheetTab()` crée un nouvel onglet doté d'une fiche d'identification `table 1 · Identification` et d'une matrice `table 2 · Données` ; si l'étape n'avait pas encore d'onglets nommés, les tables existantes sont d'abord rattachées à `'Onglet 1'`.
       - `handleAddTableToActiveSheet()` ajoute une nouvelle table directement dans `resolvedActiveSheetName`.

3. **Menu contextuel sur chaque cellule / ligne + Mode Split `[Modélisation design]`** :
   - Dans chaque onglet, chaque table dispose de son édition inline (double-clic ou mode `Éditer cellules`), du bouton `+ Ligne` / menu `⋮`, du clic droit contextuel (modifier cellule, insérer dessus/dessous, dupliquer, vider, supprimer ligne, copier cellule/ligne/Markdown, `[Modélisation design]`, `Importer étape mission`, `Exporter étape mission`).
   - Toutes les mutations passent par `persistTables(nextTables, reason)`, qui met à jour React state, synchronise `docData`, sauvegarde en `localStorage` et réplique vers `PUT /api/mission-steps/sqlite/:nodeId`.

4. **Intégration transparente dans Chat et Partage** :
   - `ChatLateralDocViewer.tsx` monte `<MissionStepTableViewer embeddedInChat flushTop compactHeader ... />` : tout classeur multi-onglets envoyé ou ouvert sur le panneau latéral du Chat affiche exactement la même barre d'onglets, la même recherche, et le même menu contextuel avec persistance SQLite !
   - `RightSlidingMenu.tsx` (clic simple sur document dans l'arborescence) vérifie si un `document` non-étape possède des tables avec `sheetName` en SQLite (`hasImportedExcelSheets`) afin de l'ouvrir dans `MissionStepTableViewer` (plutôt que dans l'éditeur texte Word simple).

### 3.4 Flux d'EXPORT Excel Multi-Onglets (`missionStepExcelExporter.ts`)
Deux fonctions complémentaires :
1. `exportMissionStepToExcel` / `buildMissionStepExcelBuffer` :
   - Regroupe automatiquement `tables` par `table.sheetName` via `groupTablesIntoSheetInputs` (ou utilise `options.sheets` si fourni explicitement).
   - Crée **1 feuille Excel par groupe** via `workbook.addWorksheet(uniqueWorksheetName(...))`.
   - Écrit toutes les tables de la feuille verticalement, séparées par une ligne vierge (`spacerRow`), avec :
     - En-têtes simples ou multi-niveaux (`getEffectiveHeaderRows` + `worksheet.mergeCells`),
     - Fusions horizontales/verticales du corps (`buildBodyMergeLookup` + `worksheet.mergeCells`),
     - Couleurs de thème (`workflowTheme.ts`) et couleurs sémantiques ARGB (`#FF0000`, `#FFFF00`, `#00B050`),
     - Largeurs de colonnes et hauteurs de lignes calculées automatiquement.
2. `exportMultiNodesToMultiSheetExcel` (utilisée depuis le menu contextuel TreeView de `RightSlidingMenu.tsx`) :
   - Quand l'utilisateur clique droit sur un **dossier/phase/section/collection** OU a **coché `>= 2` nœuds** dans le TreeView puis choisit `Exporter étape mission -> Excel · Multi-onglets (.xlsx)` (ou `+ Design`) :
   - Collecte jusqu'à 30 nœuds documents/étapes, lit leurs tables SQLite, et génère **un unique classeur `.xlsx` regroupant toutes les étapes/onglets** (avec préfixe du nom d'étape si un document contient déjà plusieurs onglets).

---

## 4. Points Critiques du Dossier de Résolution Problèmes & Erreurs à Éviter (Instructions 3 & 5)

### 4.1 Dossiers de résolution / référence existants à la racine du projet annexe
Deux dossiers documentaires existaient déjà à la racine et contiennent des invariants critiques pour `AIONUI_CLIENT` :
1. **`/Doc dev projet source/`** (`01_STRUCTURE_DATABASE_SQLITE.md`, `02_SYSTEME_SAUVEGARDE_TABLES.md`, `03_ISOLATION_DONNEES_UTILISATEURS.md`, `04_STRUCTURE_MESSAGES_JSON.md`) :
   - Base `aionui.db` schéma **v17**, mode `WAL`, `PRAGMA foreign_keys = ON`.
   - Isolation stricte par `user_id` (`users -> conversations -> messages`) et traçabilité `audit_log`.
   - Dans `AIONUI_CLIENT` (architecture Electron main + renderer), la persistance passe par `src/process/database/` (`better-sqlite3`) et `ipcBridge` (au lieu d'Express + `node:sqlite` dans le projet annexe), et les tableaux générés dans les bulles de chat peuvent vivre dans un **Shadow DOM** (d'où la nécessité de traverser `shadowRoot.host` pour les tables Markdown du chat, tandis que `MissionStepTableViewer` utilise directement le state React + SQLite sans Shadow DOM).
2. **`/Doc import/export doc et excel/`** (`00_MEMO_ARCHITECTURE_ET_PERSISTANCE_SQL.md`, `01_GUIDE_IMPLEMENTATION_AGENT.md`, `02_PROMPT_AGENT_DE_CODE.md`) :
   - Règles `preserveExistingDocument` sur l'`UPSERT` SQLite, protection `e.target.value = ''`, limites `25mb`, et respect strict de `without-design` vs `with-design`.

### 4.2 Erreurs critiques spécifiques au Multi-Onglets Excel à éviter impérativement lors de l'intégration dans `AIONUI_CLIENT`

1. **BUG D'INDEXATION PAR ONGLET (`tIdx` global vs index filtré local)**
   - **Erreur** : Utiliser l'index du `.map((tbl, tIdx) => ...)` sur un tableau filtré par onglet. En multi-onglets, la 1re table de l'onglet 2 aurait `tIdx = 0`, ce qui modifierait/supprimerait la 1re table de l'onglet 1 !
   - **Règle obligatoire** : Toujours passer par `visibleTableEntries` qui retourne `{ table, tIdx }` où `tIdx` est l'**index réel dans le tableau global `tables[]`**, et transmettre ce `tIdx` global à `handleCommitCell`, `handleInsertRowAt`, `handleDuplicateRow`, `handleDeleteRow`, `openRowContextMenu`, etc.

2. **NORMALISATION `normalizeWorkflowBaseTables` SUR MULTI-ONGLETS**
   - **Erreur** : Normaliser uniquement selon `idx === 0` global. Si un classeur a 3 onglets ayant chacun sa fiche d'identification en haut de feuille, seuls les tableaux de l'onglet 1 seraient reconnus, et une mauvaise heuristique risquerait d'aplatir les matrices de données des onglets 2 et 3.
   - **Règle obligatoire** : Compter `sheetIdxInTab` **par `sheetName`** (`sheetTableCounts` Map) dans `normalizeWorkflowBaseTables`, toujours préserver `sheetName` et `sheetIndex` via `withSheetMeta`, et ne **jamais** transformer une table avec `headerRows.length > 1` ni une `table 2..N`.

3. **COULEUR ARGB TRANSPARENTE `'00xxxxxx'` D'EXCELJS**
   - **Erreur** : ExcelJS retourne parfois `argb: "00000000"` ou `"00FFFFFF"` pour des cellules sans fond visible. Si on se contente de `raw.slice(2)`, `#000000` est injecté comme couleur de fond noire opaque !
   - **Règle obligatoire** : Dans `extractArgbColor`, rejeter explicitement `if (raw.startsWith('00')) return undefined;`.

4. **LECTURE EXCELJS : `rowCount` vs `actualRowCount` & FUSIONS VERTICALES**
   - **Erreur** : Ignorer les fusions verticales qui traversent une ligne visuellement vide, ou appeler `XLSX.utils.sheet_to_json()` en premier choix (ce qui détruit toutes les fusions et couleurs).
   - **Règle obligatoire** : Utiliser `maxRow = Math.max(worksheet.rowCount, worksheet.actualRowCount)`, parser `worksheet.model.merges` en premier, conserver les lignes qui ont une continuation de fusion (`rowHasMergeContinuation`), lire via `cell.master`, et utiliser `tryExtractMergedKeyValueMetaTable` pour les fiches d'identification fusionnées (`A1:B1` + `C1:M1`).

5. **PLAFOND DU PARSER MULTI-ONGLETS / MULTI-TABLES**
   - **Erreur** : Laisser un plafond global à 10 tables pour tout le classeur : dès le 2e onglet, les tables suivantes sont silencieusement tronquées.
   - **Règle obligatoire** : Conserver `MAX_TABLES_PER_SHEET = 15` et `MAX_TOTAL_EXCEL_TABLES = 60`.

6. **NOMMAGE DES ONGLETS EXCEL À L'EXPORT (`<= 31` CARACTÈRES & UNICITÉ)**
   - **Erreur** : ExcelJS lève une exception si un nom d'onglet dépasse **31 caractères**, contient `: \ / ? * [ ]`, ou entre en collision (insensible à la casse) avec un onglet déjà créé dans le même classeur (très fréquent en export multi-nœuds `exportMultiNodesToMultiSheetExcel`).
   - **Règle obligatoire** : Toujours passer chaque nom d'onglet dans `sanitizeWorksheetName` + `uniqueWorksheetName`.

7. **OUVERTURE TREEVIEW DES DOCUMENTS IMPORTÉS EN MULTI-ONGLETS**
   - **Erreur** : Dans `RightSlidingMenu.tsx`, si un document ordinaire (qui n'a pas `isMissionStep: true`) reçoit un import Excel multi-onglets, un simple clic risque d'ouvrir l'éditeur Word texte au lieu du composant multi-onglets !
   - **Règle obligatoire** :
     - Dans le menu contextuel (`showMissionAuditWf`), autoriser `isMissionStepNode || ctxNode.nodeType === 'document' || hasDescendantStepDocs`.
     - Lors du clic sur un `document`, vérifier `hasImportedExcelSheets` en SQLite (`tables.some(t => Boolean(t.sheetName?.trim()))`) pour router vers `MissionStepTableViewer`.
     - Après import Excel depuis le menu contextuel (`handleContextMenuStepExcelChange`), appeler `openMissionStepPanel(updatedNode, 'tables')`.

8. **PERSISTANCE : ADAPTATION `AIONUI_CLIENT` (`node:sqlite` vs `better-sqlite3` & Express vs IPC)**
   - Dans le projet annexe (`[Projet annexe]`), l'UI communique par `fetch('/api/mission-steps/...')` vers Express (`server.ts`) + `node:sqlite`.
   - Dans `AIONUI_CLIENT` (application desktop Electron décrite dans `/Doc dev projet source/`), si l'architecture n'expose pas Express sur port 3000 :
     1. Brancher `excelMissionStepParser.ts` et `sqliteMissionStore.ts` côté **Main Process Electron** (`src/process/bridge/` + `better-sqlite3` au lieu de `DatabaseSync` si Electron embarque Node < 22.5), OU conserver le micro-routeur Express local selon l'architecture cible.
     2. Exposer exactement les mêmes signatures de retour `{ tables, sheets, parserEngine, detectedFormat, warnings }` et garantir la **réhydratation au démarrage** (`hydrateClientSqliteFromServer`) pour éviter toute perte après redémarrage.
     3. Penser à supprimer ou aligner `localStorage` si `AIONUI_CLIENT` centralise tout en base SQLite principale afin de conserver la cohérence multi-utilisateurs (`WHERE user_id = ?`).
