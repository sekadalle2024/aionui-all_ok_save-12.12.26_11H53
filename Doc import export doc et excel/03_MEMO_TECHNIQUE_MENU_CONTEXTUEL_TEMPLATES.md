# Mémo Technique Exhaustif — Menu Contextuel (`menu.js`), Section « Templates », Import / Export Word & Excel et Persistance Multi-Couches

**Date de rédaction** : 28 novembre 2026  
**Statut** : Implémenté, compilé (`vite build`), linté (`eslint`) et validé par tests aller-retour bout-en-bout sur le serveur local.  
**Public cible** : Tout agent de développement ou ingénieur chargé de maintenir, corriger, déboguer ou faire évoluer le menu contextuel des tableaux (`public/scripts/menu.js`) et le pipeline Import / Export / Persistance des étapes de mission dans ce projet (`E-audit` / `AionUi`).

---

## 1. Vue d'ensemble et Objectif

Le projet repose sur une interface conversationnelle React (`src/client/`) couplée au menu contextuel historique en JavaScript pur (`public/scripts/menu.js`) déclenché au clic droit sur n'importe quel tableau du chat (`.message-item table`).

Les travaux décrits dans ce mémo ont consisté à :
1. Ajouter une **section dédiée « Templates »** dans `#contextual-table-menu-advanced` (`public/scripts/menu.js`) exposant **deux sous-menus accordéons exclusifs** : **« Importer étape mission »** et **« Exporter étape mission »**, chacun décliné en 6 actions réparties en deux groupes (**Standard** `without-design` vs **Avec `[Modélisation design]`** `with-design`) pour les formats **Word · Tables**, **Word · Rapport** et **Excel**.
2. Construire la **passerelle React ↔ Vanilla JS** (`window.eauditMissionTemplatesAPI` dans `src/client/utils/missionTemplatesBridge.ts`) pour extraire les tableaux live du DOM, déclencher les parseurs backend ou exportateurs client, re-rendre immédiatement les tableaux/rapports dans le chat et persister les modifications.
3. Déployer le **socle complet d'export client** (Word Tables `.doc`, Word Rapport A4 `.doc`, Excel `.xlsx` via `ExcelJS`) et **d'import serveur** (`server/*.ts` : détection par magic bytes, fusion `colspan`/`rowspan`, couleurs, fallback `mammoth`/`word-extractor`/`cfb`/`xlsx`).
4. Assurer une **triple persistance cohérente et isolée par utilisateur** :
   - Messages du chat (`.eaudit-store.json` ou Netlify Blobs via `PATCH /api/conversations/:id/messages/:messageId`),
   - Base SQLite serveur (`aionui.db` ou `/tmp/aionui.db` en serverless via `node:sqlite`),
   - Cache SQLite client (`localStorage['eaudit_aionui_sqlite_v17_v1']`).

---

## 2. Cartographie Complète des Fichiers

> **Règle absolue** : Ne pas modifier les dossiers documentaires de référence (`Doc import export doc et excel/export doc et excel/` et `Migration AIONUI/`) lors des interventions applicatives.

### 2.1 Couche UI & Passerelle Client
| Fichier | Rôle exact |
|---|---|
| `public/scripts/menu.js` | Script global `ContextualMenuManager`. Contient la section **« Templates »**, les deux panneaux exclusifs `import`/`export`, les 3 `<input type="file" hidden />`, la détection de verrouillage (`locked`), le toast de chargement et les notifications non-bloquantes. |
| `src/client/utils/missionTemplatesBridge.ts` | Passerelle exposant `window.eauditMissionTemplatesAPI` (`isStepLocked`, `exportFromTable`, `importToTable`). Fait le lien entre `HTMLTableElement` dans le DOM, `StoredMessage`, `chatApi.patchMessage` et les modules `eAuditSqliteStore` / exportateurs. |
| `src/client/App.tsx` | Monte `registerMissionTemplatesBridge(...)` avec refs fraîches (`activeConvIdRef`, `messagesRef`, `conversationsRef`, `userRef`), hydrate la base SQLite client à la connexion (`hydrateClientSqliteFromServer`), et fournit `replaceTemplateMessageContent` (qui supprime `_domSyncedAt` pour forcer le re-rendu React). |
| `src/client/components/MessageRenderer.tsx` | Rendu Markdown + HTML brut (`ReactMarkdown` + `remarkGfm` + `remarkBreaks` + `rehypeRaw`). **Point critique** : son `React.memo` ignore les re-rendus si `_domSyncedAt` change. |
| `src/client/styles.css` | Feuille de style globale Tailwind v4. Contient les règles `.prose table th` et `.prose table td` adaptées avec `:not([style*='...'])` pour ne jamais écraser les couleurs `#RRGGBB` et alignements des tableaux `[Modélisation design]`. |

### 2.2 Modèles, Formatage, Design & Export Client
| Fichier | Rôle exact |
|---|---|
| `src/client/types/tableDesign.ts` | Types `TableHeaderCell`, `TableBodyMerge`, `TableCellStyle`, `TableDesignMode` (`'none' \| 'with-design'`), `DesignModelingPresetId`. |
| `src/client/types/missionStepDocument.ts` | Types `MissionStepDocumentBlock` (`heading`, `paragraph`, `table`, `page-break`) et `MissionStepDocumentData`. |
| `src/client/types/workflow.ts` | Types `WorkflowTreeNode` (avec `locked?: boolean`, `sqliteMessageId`, `sqliteConversationId`), `ClientSessionConfig`, `MissionStepFormatType`. |
| `src/client/utils/exportHelpers.ts` | Utilitaires `downloadBlob(blob, filename)` et `sanitizeFilenameSegment(...)`. |
| `src/client/utils/workflowTheme.ts` | Palettes de thèmes (`WORKFLOW_THEMES`, `getWorkflowTheme`, `loadSavedWorkflowTheme`, `saveWorkflowTheme`). |
| `src/client/utils/missionStepsFormatData.ts` | Normalisation `normalizeWorkflowBaseTables`, extraction DOM fidèle `extractParsedTableFromDomElement` / `extractParsedTablesFromMessageElement` (gère `<select>`, `<br>`, `colspan`, `rowspan`, `eaudit-cell-risk-*`), et sérialisation chat `renderParsedTablesToMessageContent` / `renderParsedDocumentToMessageContent`. |
| `src/client/utils/tableDesignModeling.ts` | Moteur `[Modélisation design]` : `applyDesignModelingToTables`, `stripDesignModelingFromTables`, `resolveTablesForDesignMode`, `getEffectiveHeaderRows`, `buildBodyMergeLookup`, `resolveCellVisualStyle`, `hasActiveDesignModeling`. |
| `src/client/utils/missionStepDocumentModel.ts` | Génération du rapport Word par défaut (`buildDefaultMissionStepReportDocument`), synchronisation document/tables (`syncDocumentWithTables`), comptage de mots. |
| `src/client/utils/missionStepDocExporter.ts` | Export `Word · Tables (.doc)` via `buildMissionStepDocHtml` et `exportMissionStepToDoc` (BOM `\uFEFF`, orientation auto portrait/paysage selon `maxCols >= 5`, séparateur `eaudit-table-spacer`). |
| `src/client/utils/missionStepDocReportExporter.ts` | Export `Word · Rapport (.doc)` A4 paginé via `buildMissionStepDocReportHtml` et `exportMissionStepReportToDoc` (`@page Section1`, `mso-element:header`, `mso-element:footer`, `PAGE`/`NUMPAGES`). |
| `src/client/utils/missionStepExcelExporter.ts` | Export `Excel (.xlsx)` natif via `ExcelJS` (`buildMissionStepExcelBuffer`, `exportMissionStepToExcel`), avec `mergeCells`, couleurs ARGB, hauteurs/largeurs calculées et lignes d'espacement inter-tables. |
| `src/client/utils/eAuditSqliteStore.ts` | Base SQLite simulée client (`localStorage` schéma v17), fonctions `importMissionStepFromDocFile`, `importMissionStepFromDocReportFile`, `importMissionStepFromExcelFile`, `updateStepTablesInSqlite`, `updateStepDocumentInSqlite`, `hydrateClientSqliteFromServer`. Envoie systématiquement `Authorization: Bearer <token>` + `credentials: 'include'`. |

### 2.3 Backend Express, Parseurs & Persistance SQLite
| Fichier | Rôle exact |
|---|---|
| `server.ts` | App Express principale (`createApiApp`). Limite JSON portée à **`25mb`** (`express.json({ limit: '25mb' })`). Monte `registerMissionStepImportExportRoutes(app, authenticateMiddleware)`. |
| `server/missionStepRoutes.ts` | Définit les 5 routes protégées par `authenticateMiddleware`, contrôle la taille décodée (`MAX_DECODED_BYTES = 20 Mo`), isole `nodeId` par `userId` pour les comptes non-admin, et orchestre parsing + SQLite. |
| `server/tableSpanExtractor.ts` | Parseur de grilles HTML (`extractStructuredHtmlTables`) et Word OOXML (`extractStructuredDocxTablesFromXml`) avec reconstruction complète des matrices 2D (`colSpan`, `rowSpan`, `w:gridSpan`, `w:vMerge`, `w:shd`, couleurs CSS `#RRGGBB`, criticité). |
| `server/docMissionStepParser.ts` | Parseur `Word · Tables` (`parseDocFileToMissionTables`). Détection multi-formats par magic bytes (ZIP `.docx`, HTML/MHTML, XML Word 2003, OLE2 `.doc` via `word-extractor` + `cfb`, RTF) + fallback `mammoth`. |
| `server/docReportMissionStepParser.ts` | Parseur `Word · Rapport` (`parseDocReportFileToMissionStep`). Extrait l'ordre exact des blocs (`heading` H1–H3, `paragraph`, `bullet`, `page-break`, `table` liés par `tableId` et `tableIndex`) depuis `.docx`, HTML/MHTML, XML Word 2003, OLE2 `.doc` ou RTF. |
| `server/excelMissionStepParser.ts` | Parseur `Excel` (`parseExcelFileToMissionTables`). Priorise **ExcelJS** ligne par ligne (`1..worksheet.rowCount`), résout `worksheet.model.merges` et `cell.master`, sépare plusieurs tables empilées par lignes vides, détecte les en-têtes multi-niveaux, et utilise **SheetJS (`xlsx`)** en fallback pour `.xls` / `.ods` / `.csv`. |
| `server/sqliteMissionStore.ts` | Base SQLite serveur via `node:sqlite` (`DatabaseSync`, Node ≥ 22). WAL activé, `user_version = 17`, migration sûre `ALTER TABLE` pour `document_json`, règle critique `preserveExistingDocument`. |
| `tsconfig.json` & `package.json` | Incluent `server/` dans TypeScript (`"include": ["src/client", "server", ...]`) et dans ESLint (`npm run lint`). |

---

## 3. Architecture & Flux Détaillés

### 3.1 Flux d'Import (« Importer étape mission »)
```text
Clic droit sur <table> dans le chat
  └─> ContextualMenuManager.showMenu() [menu.js]
        ├─ Réinitialise activeTemplateSubMenu = null
        └─ Vérifie isStepLockedForTemplates() via window.eauditMissionTemplatesAPI.isStepLocked(table)
             │
             ▼ (Clic sur une des 6 options d'import)
triggerTemplateImportPicker(format, designMode) [menu.js]
  ├─ Stocke { format, designMode, targetTable } dans this.pendingTemplateImportOptions
  ├─ Ferme le menu contextuel (hideMenu())
  └─ Ouvre l'un des 3 <input type="file" hidden /> (Word Tables | Word Rapport | Excel)
             │
             ▼ (Événement change sur l'<input>)
e.target.value = "" immédiatement (autorise la ré-importation d'un même fichier modifié)
  └─> executeTemplateImport(file, pending) [menu.js]
        ├─ Affiche toast de chargement (showTemplateLoadingToast)
        └─ Appelle window.eauditMissionTemplatesAPI.importToTable(targetTable, file, format, designMode)
             │
             ▼ [missionTemplatesBridge.ts]
resolveTargetContext() identifie message, conversationId, node, locked
  └─> eAuditSqliteStore.ts (importMissionStepFromDocFile / DocReportFile / ExcelFile)
        ├─ Lit FileReader -> base64
        └─ POST /api/mission-steps/import-doc | import-doc-report | import-excel (+ Bearer JWT)
             │
             ▼ [server/missionStepRoutes.ts]
authenticateMiddleware -> decodeBase64Upload (max 20 Mo) -> Parser multi-formats -> resolveTablesForDesignMode
  └─> saveStepTablesToServerSqlite() [aionui.db] -> Réponse JSON { tables, document?, parserEngine, record }
             │
             ▼ [Retours client]
eAuditSqliteStore met à jour localStorage['eaudit_aionui_sqlite_v17_v1'] (syncServer = false)
  └─> missionTemplatesBridge.ts génère nextContent :
        ├─ word-report -> renderParsedDocumentToMessageContent(result.document, result.tables)
        └─ word-tables / excel -> renderParsedTablesToMessageContent(result.tables)
             ├─ Appelle replaceMessageContent(msg.id, nextContent, metadataPatch) (supprime _domSyncedAt !)
             ├─ Appelle chatApi.patchMessage(convId, msg.id, { content, metadataPatch }) (.eaudit-store.json)
             └─ Dispatche 'claraverse:sync:ready' & 'claraverse:request:rescan'
```

### 3.2 Flux d'Export (« Exporter étape mission »)
```text
Clic sur une des 6 options sous « Exporter étape mission » [menu.js]
  └─> executeTemplateExport(format, designMode)
        ├─ Ferme le menu (hideMenu) + affiche toast de chargement
        └─> window.eauditMissionTemplatesAPI.exportFromTable(targetTable, format, designMode)
              ├─ extractParsedTablesFromMessageElement(container, targetTable)
              │    └─ Reconstruit colSpan, rowSpan, couleurs CSS / eaudit-cell-risk-*, <select> actifs
              ├─ word-tables -> exportMissionStepToDoc({ node, tables, session, designMode }) -> .doc
              ├─ word-report -> getStepDocumentFromSqlite(db, node) puis exportMissionStepReportToDoc(...) -> .doc A4
              └─ excel -> await exportMissionStepToExcel({ node, tables, session, designMode }) -> .xlsx
                    └─ Téléchargement direct via downloadBlob(blob, filename)
```

---

## 4. Spécification Exacte de `public/scripts/menu.js`

### 4.1 Structure DOM de la section « Templates »
Injectée à la suite des sections accordéons classiques dans `createMenuElement()`, à l'intérieur de `.menu-sections-container` (hauteur portée à `max-height: min(560px, 80vh)` pour éviter la troncature lors de l'ouverture d'un sous-menu) :

1. **Séparateur + en-tête** : bordure supérieure `1px solid #e5e7eb`, libellé `TEMPLATES` en majuscules `#6b1102`, suivi d'un badge `.templates-lock-badge` (`🔒 Verrouillé`, masqué par défaut).
2. **Bouton 1 : `📥 Importer étape mission`** (`data-template-trigger="import"`, panneau `.templates-dropdown-import` fond `#0f172a`) :
   - Groupe `SANS [MODÉLISATION DESIGN] (STANDARD)` (`designMode: 'without-design'`) :
     - `Word · Tables (.doc / .docx)` (`format: 'word-tables'`)
     - `Word · Rapport (.doc / .docx)` (`format: 'word-report'`)
     - `Excel (.xlsx / .xls)` (`format: 'excel'`)
   - Séparateur horizontal (`rgba(148, 163, 184, 0.22)`)
   - Groupe `AVEC [MODÉLISATION DESIGN] (MULTI-NIVEAUX)` (`designMode: 'with-design'`) :
     - `Word · Tables + Design (.doc / .docx)` (`format: 'word-tables'`)
     - `Word · Rapport + Design (.doc / .docx)` (`format: 'word-report'`)
     - `Excel + Design (.xlsx / .xls)` (`format: 'excel'`)
3. **Bouton 2 : `📤 Exporter étape mission`** (`data-template-trigger="export"`, panneau `.templates-dropdown-export` fond `#0f172a`) :
   - Groupe `SANS [MODÉLISATION DESIGN] (STANDARD)` (`designMode: 'without-design'`) :
     - `Word · Tables (.doc)` (`format: 'word-tables'`)
     - `Word · Rapport (.doc)` (`format: 'word-report'`)
     - `Excel (.xlsx)` (`format: 'excel'`)
   - Séparateur horizontal
   - Groupe `AVEC [MODÉLISATION DESIGN] (MULTI-NIVEAUX)` (`designMode: 'with-design'`) :
     - `Word · Tables + Design (.doc)` (`format: 'word-tables'`)
     - `Word · Rapport + Design (.doc)` (`format: 'word-report'`)
     - `Excel + Design (.xlsx)` (`format: 'excel'`)

### 4.2 Contraintes UI & Cycle de Vie Respectés
- **Exclusivité stricte** : `setTemplateSubMenu(next)` maintient `this.activeTemplateSubMenu ∈ {'import', 'export', null}`. Ouvrir `import` ferme `export` et inversement. Si le panneau ouvert déborde du bas du viewport, `top` est recalculé automatiquement.
- **Réinitialisation ouverture/fermeture** : `showMenu()` et `hideMenu()` appellent tous deux `this.setTemplateSubMenu(null)`.
- **3 `<input type="file" hidden />` distincts** créés par `createHiddenTemplateFileInputs()` et attachés à `document.body` (détruits dans `cleanup()`):
  - `this.templateWordTablesInput` (`.doc,.docx,...`)
  - `this.templateWordReportInput` (`.doc,.docx,...`)
  - `this.templateExcelInput` (`.xlsx,.xls,.xlsm,.ods,.csv,...`)
  - Chaque listener `change` capture `files[0]` puis exécute **immédiatement** `target.value = ""` avant de lancer `executeTemplateImport(...)`.
- **Verrouillage (`locked`)** : `refreshTemplatesLockState()` interroge `window.eauditMissionTemplatesAPI.isStepLocked(this.targetTable)` (ou `[data-step-locked="true"]` / `document.body.dataset.stepLocked === "true"`). Si verrouillé : badge visible, bouton Import grisé (`opacity: 0.45`, `cursor: not-allowed`), boutons enfants `disabled = true`, et clic bloqué avec notification non-bloquante.
- **Interdiction d'appels bloquants iframe** : aucun `window.alert`, `window.confirm`, `window.prompt` ou `window.open`. Utilisation exclusive de `showTemplateLoadingToast`, `showQuickNotification` et `showAlert` (toast rouge).

---

## 5. Points Critiques & Pièges Techniques à Connaître

### 5.1 Le piège `_domSyncedAt` dans `MessageRenderer.tsx`
Dans `src/client/components/MessageRenderer.tsx` (lignes 120–132), le comparateur `React.memo` retourne `true` (empêchant le re-rendu) lorsque `next.message.metadata._domSyncedAt` change, car l'édition de cellules en direct depuis `menu.js` ne doit pas détruire le DOM en cours d'édition.
- **Conséquence pour les imports Templates** : Lorsqu'un import remplace le contenu d'un message, `replaceTemplateMessageContent()` dans `src/client/App.tsx` **supprime explicitement `_domSyncedAt`** (`delete nextMeta._domSyncedAt;`) afin que `ReactMarkdown` remonte immédiatement le nouveau contenu (Markdown ou HTML `<table>`) dans le DOM !
- **Ne jamais appeler `applyLocalSyncedMessageContent` pour un import** : cette fonction injecterait `_domSyncedAt` et bloquerait l'affichage des tableaux importés jusqu'au rafraîchissement de la page.

### 5.2 Minification HTML mono-ligne pour `remark-breaks`
`MessageRenderer.tsx` utilise `remark-breaks`. Si un bloc HTML `<table>...</table>` injecté dans `message.content` contient des sauts de ligne entre balises (`<thead>\n<tr>`), `remark-breaks` insère des `<br>` parasites à l'intérieur ou casse le tableau Markdown.
- `renderParsedTableToChatHtml()` (`src/client/utils/missionStepsFormatData.ts`) produit **impérativement** chaque `<table>...</table>` sur une **seule ligne compacte** sans retour à la ligne entre balises (les retours à la ligne *à l'intérieur* d'une cellule sont convertis en `<br/>`).

### 5.3 Spécificité CSS dans `src/client/styles.css`
Auparavant, `.prose table th` forçait `background-color: #6b1102 !important; color: #ffffff !important; text-align: left !important;`, écrasant tous les styles inline des tableaux `[Modélisation design]` importés ou générés.
- Les règles ont été corrigées avec des gardes CSS (`:not([style*='background'])`, `:not([style*='color'])`, `:not([style*='text-align'])`) et équivalent sur `.prose table td` et `.dark .prose table td`.
- Les classes de criticité (`.eaudit-cell-risk-high`, `.eaudit-cell-risk-med`, `.eaudit-cell-risk-low`) restent prioritaires et reconnues à l'extraction DOM par `extractParsedTableFromDomElement()`.

### 5.4 Règle `preserveExistingDocument` dans SQLite
Dans `server/sqliteMissionStore.ts` (`saveStepTablesToServerSqlite`), le paramètre SQL `preserveExistingDocument` vaut `true` par défaut (`WHEN ? = 1 THEN COALESCE(excluded.document_json, mission_step_tables.document_json)`).
- Si l'utilisateur importe un **Word · Rapport** (`import-doc-report`, qui passe `preserveExistingDocument: false` et stocke `document_json`), puis importe ensuite **Word · Tables** (`import-doc`) ou **Excel** (`import-excel`) sur la même étape, les tableaux sont mis à jour **sans effacer** le document narratif `document_json` existant.

### 5.5 Isolation Multi-Utilisateurs sur `/api/mission-steps/*`
Dans `server/missionStepRoutes.ts` :
- Toutes les routes sont protégées par `authenticateMiddleware`. Un appel non authentifié renvoie `401`.
- Pour un utilisateur non-admin (`req.user?.role !== 'admin'`), `nodeId` est automatiquement préfixé par `${userId}:` lors de l'écriture et `GET /api/mission-steps/sqlite` filtre par `WHERE updated_by = ?`.
- Si le client passe des appels depuis `eAuditSqliteStore.ts`, `buildAuthHeaders()` ajoute toujours `Authorization: Bearer <token>` (en plus de `credentials: 'include'`).

### 5.6 Environnements Dual-Runtime (`server.ts` local vs Netlify Serverless)
- `server/sqliteMissionStore.ts` sélectionne automatiquement `process.cwd()/aionui.db` en local et `/tmp/aionui.db` si `IS_SERVERLESS_RUNTIME` est détecté (`__EAUDIT_SERVERLESS__`, `NETLIFY`, `AWS_LAMBDA_FUNCTION_NAME`, `VERCEL`).
- Rappel architecture : en serverless pur (Netlify), `/tmp/aionui.db` est éphémère entre cold starts ; la persistance durable des messages du chat reste assurée côté `server.ts` via `.eaudit-store.json` / Netlify Blobs (`chatApi.patchMessage`).

---

## 6. Référence des API & Contrats de Données

### 6.1 Endpoints Express (`server/missionStepRoutes.ts`)
| Méthode & Route | Corps / Paramètres | Réponse | Codes erreur |
|---|---|---|---|
| `GET /api/mission-steps/sqlite` | Auth requise (admin voit tout, user voit ses lignes) | `{ records: PersistedMissionStepRecord[] }` | `401`, `500` |
| `PUT /api/mission-steps/sqlite/:nodeId` | `{ stepLabel, conversationId, messageId, tables, document?, sourceFile?, parserEngine?, action? }` | `{ record }` | `400`, `401`, `500` |
| `POST /api/mission-steps/import-doc` | `{ fileName, fileBase64, nodeId, stepLabel?, conversationId?, messageId?, designMode?, designPreset? }` | `{ tables, parserEngine, detectedFormat, warnings, record }` | `400`, `401`, `422` |
| `POST /api/mission-steps/import-doc-report` | Identique | `{ document, tables, parserEngine, detectedFormat, warnings, record }` | `400`, `401`, `422` |
| `POST /api/mission-steps/import-excel` | Identique | `{ tables, parserEngine, detectedFormat, warnings, record }` | `400`, `401`, `422` |

### 6.2 Interface Globale `window.eauditMissionTemplatesAPI`
```ts
export interface EAuditMissionTemplatesAPI {
  isStepLocked: (targetTable?: HTMLTableElement | null) => boolean;
  exportFromTable: (
    targetTable: HTMLTableElement | null,
    format: 'word-tables' | 'word-report' | 'excel',
    designMode: 'with-design' | 'without-design'
  ) => Promise<{ filename: string; tableCount: number; blockCount?: number }>;
  importToTable: (
    targetTable: HTMLTableElement | null,
    file: File,
    format: 'word-tables' | 'word-report' | 'excel',
    designMode: 'with-design' | 'without-design'
  ) => Promise<{ fileName: string; tableCount: number; blockCount?: number; messageId?: string }>;
}
```

### 6.3 Stratégie de Parsing Backend (Détection par Magic Bytes)
- **`docMissionStepParser.ts` & `docReportMissionStepParser.ts`** :
  1. `PK\x03\x04` (+ absence de `[Content_Types].xml` Excel) -> `.docx` : lecture ZIP via `JSZip` de `word/document.xml` (+ `word/styles.xml` pour niveaux `Heading1..3`), extraction exacte des `w:gridSpan`, `w:vMerge`, `w:shd`. Fallback via `mammoth` si aucune table XML standard n'est trouvée.
  2. Signatures HTML / MHTML (`<html`, `<table`, `MIME-Version:`, `Content-Type: text/html`) -> décodage UTF-8 / Latin-1 / Quoted-Printable, puis extraction DOM-like via `extractStructuredHtmlTables`.
  3. Signature Word 2003 XML (`<w:wordDocument`, `progid="Word.Document"`) -> parser XML avec fusions.
  4. Signature OLE2 (`D0 CF 11 E0 A1 B1 1A E1`) -> extraction via `word-extractor` + `cfb`.
  5. Signature RTF (`{\rtf`) -> décodage de texte et séparation tabulaire.
- **`excelMissionStepParser.ts`** :
  1. Si magic bytes `PK\x03\x04` ou extension `.xlsx` / `.xlsm` -> **ExcelJS en priorité** (`1..worksheet.rowCount`, résolution `worksheet.model.merges` et `cell.master`, détection automatique des en-têtes multi-niveaux et couleurs ARGB, découpage multi-tables par ligne vide).
  2. Fallback automatique via **SheetJS (`XLSX.read`)** pour `.xls`, `.ods`, `.csv` ou classeurs atypiques.

---

## 7. Comment Reprendre les Travaux (Guide Rapide pour Corrections / Évolutions)

### Scénario A — Ajouter ou modifier une option dans « Templates » (`menu.js`)
1. Éditer `createTemplatesSection()` dans `public/scripts/menu.js` (vers les lignes 265–410).
2. Si un nouveau format nécessite un sélecteur de fichier, déclarer son `<input type="file" hidden />` dans `createHiddenTemplateFileInputs()` avec réinitialisation `target.value = ""`.
3. Ajouter le cas correspondant dans `src/client/utils/missionTemplatesBridge.ts` (`exportFromTable` / `importToTable`).
4. Vérifier la syntaxe JS via `node --check public/scripts/menu.js` (`menu.js` étant dans `public/scripts/`, il n'est pas compilé par Vite/ESLint TS).

### Scénario B — Ajuster le rendu ou le style d'un tableau importé dans le chat
1. Pour le marquage HTML / Markdown généré après import : modifier `renderParsedTableToChatHtml()` ou `renderParsedTablesToMessageContent()` dans `src/client/utils/missionStepsFormatData.ts`. Toujours conserver une sortie **mono-ligne** par `<table>`.
2. Pour le style visuel dans les bulles de chat : modifier `src/client/styles.css` en veillant à ne jamais réintroduire de règle `!important` sans `:not([style*=...])` sur `th` / `td`.
3. Pour le comportement de verrouillage (`locked`) : définir `data-step-locked="true"` sur le conteneur du message ou `metadata.locked = true` sur le `StoredMessage`.

### Scénario C — Corriger l'extraction ou l'application `[Modélisation design]`
1. Règles automatiques (en-têtes 2–3 niveaux, `Cadrage` / `Logique de contrôle` / `Exécution du test`, criticité Rouge/Jaune/Vert) : `src/client/utils/tableDesignModeling.ts`.
2. Extraction HTML / OOXML : `server/tableSpanExtractor.ts`.
3. Extraction Excel : `server/excelMissionStepParser.ts`. Note : vérifier que `normalizeCssColorToHex` / `argbToHex` ignore bien les couleurs neutres (`#FFFFFF`, `#F8FAFC`, `#111827`, etc.) afin de ne pas marquer de fausses cellules colorées.

### Scénario D — Déboguer la persistance après rafraîchissement (F5)
Vérifier dans l'ordre :
1. La requête `POST /api/mission-steps/import-*` retourne-t-elle `200` avec `tables.length > 0` ?
2. `GET /api/mission-steps/sqlite` (avec `Authorization: Bearer ...`) retourne-t-il l'enregistrement pour le `nodeId` de l'utilisateur connecté ?
3. `PATCH /api/conversations/:convId/messages/:msgId` persiste-t-il `content` dans `.eaudit-store.json` ?
4. Dans `App.tsx`, `replaceTemplateMessageContent` supprime-t-il bien `metadata._domSyncedAt` ?

---

## 8. Commandes de Validation Obligatoires Avant Livraison

Après toute modification :
```bash
# 1. Vérification syntaxe menu.js + typage TypeScript strict (client + server)
node --check public/scripts/menu.js && npx tsc --noEmit

# 2. Formatage Prettier & Linting ESLint (inclut server/, server.ts, netlify/functions, src/client)
npx prettier --write <fichiers_modifiés>
npm run lint

# 3. Build production Vite
npm run build
```

### Checklist de Non-Régression Validée (28/11/2026)
- [x] `GET /api/mission-steps/sqlite` sans jeton -> `401 Unauthorized`.
- [x] Authentification JWT (`OHADA` / `LEADER00`) -> `200 OK`.
- [x] Export Word Tables `.doc` (`without-design` & `with-design`) -> BOM `\uFEFF`, `<meta charset="utf-8" />`, échappement HTML, `eaudit-table-spacer`.
- [x] Export Word Rapport `.doc` A4 -> `@page Section1`, `mso-element:header`, `mso-element:footer`.
- [x] Export Excel `.xlsx` -> Archive `PK`, fusions multi-niveaux `ExcelJS`, couleurs ARGB.
- [x] Import aller-retour sur `/import-doc-report`, `/import-doc`, `/import-excel` -> `200 OK`, extraction fidèle des tables et blocs, préservation `preserveExistingDocument` dans `aionui.db`.
- [x] Diffusion de `/scripts/menu.js` (`200 OK`) contenant les sections et libellés exacts **« Templates »**, **« Importer étape mission »** et **« Exporter étape mission »**.
