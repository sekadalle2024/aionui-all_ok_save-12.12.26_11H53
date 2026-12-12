# Prompt Prêt à Envoyer à l'Agent de Code

```text
Tu es chargé d'implémenter à l'identique les fonctionnalités « Importer étape mission » et « Exporter étape mission » (formats Word Tables, Word Rapport A4 et Excel, en modes Standard et Avec [Modélisation design]) dans ce projet, en t'appuyant strictement sur le dossier de référence `Doc import/export doc et excel/` fourni en pièce jointe/dans le workspace.

Commence par lire intégralement :
1. `Doc import/export doc et excel/00_MEMO_ARCHITECTURE_ET_PERSISTANCE_SQL.md`
2. `Doc import/export doc et excel/01_GUIDE_IMPLEMENTATION_AGENT.md`
3. Tous les fichiers dans `Doc import/export doc et excel/sources/`.

====================================================================
1. OBJECTIF UI & INTÉGRATION DANS LA SECTION « TEMPLATES »
====================================================================
Dans le menu contextuel du projet cible (clic droit / menu `⋮` sur les nœuds d'étapes de mission / documents / arborescence, ainsi que dans la barre d'outils du visualiseur d'étape le cas échéant) :
- Crée une nouvelle section dédiée intitulée **"Templates"** (avec un séparateur visuel propre et un libellé de section clair `Templates`).
- Place à l'intérieur de cette section **"Templates"** deux menus déroulants principaux structurés exactement comme suit :

1) **Importer étape mission** (avec flèche d'expansion / sous-menu accordéon exclusif) :
   - Groupe `SANS [MODÉLISATION DESIGN] (STANDARD)` (`designMode: 'without-design'`) :
     • `Word · Tables (.doc / .docx)` -> accept=".doc,.docx,..." -> `POST /api/mission-steps/import-doc`
     • `Word · Rapport (.doc / .docx)` -> accept=".doc,.docx,..." -> `POST /api/mission-steps/import-doc-report`
     • `Excel (.xlsx / .xls)` -> accept=".xlsx,.xls,.xlsm,.ods,.csv,..." -> `POST /api/mission-steps/import-excel`
   - Séparateur visuel
   - Groupe `AVEC [MODÉLISATION DESIGN] (MULTI-NIVEAUX)` (`designMode: 'with-design'`) :
     • `Word · Tables + Design (.doc / .docx)` -> `POST /api/mission-steps/import-doc`
     • `Word · Rapport + Design (.doc / .docx)` -> `POST /api/mission-steps/import-doc-report`
     • `Excel + Design (.xlsx / .xls)` -> `POST /api/mission-steps/import-excel`

2) **Exporter étape mission** (avec flèche d'expansion / sous-menu accordéon exclusif) :
   - Groupe `SANS [MODÉLISATION DESIGN] (STANDARD)` (`designMode: 'without-design'`) :
     • `Word · Tables (.doc)` -> `exportMissionStepToDoc(...)`
     • `Word · Rapport (.doc)` -> `exportMissionStepReportToDoc(...)`
     • `Excel (.xlsx)` -> `exportMissionStepToExcel(...)`
   - Séparateur visuel
   - Groupe `AVEC [MODÉLISATION DESIGN] (MULTI-NIVEAUX)` (`designMode: 'with-design'`) :
     • `Word · Tables + Design (.doc)` -> `exportMissionStepToDoc(...)`
     • `Word · Rapport + Design (.doc)` -> `exportMissionStepReportToDoc(...)`
     • `Excel + Design (.xlsx)` -> `exportMissionStepToExcel(...)`

Contraintes UI obligatoires :
- L'ouverture du sous-menu Import ferme automatiquement le sous-menu Export (et inversement), et la fermeture du menu contextuel réinitialise leurs états.
- Respecter l'état de verrouillage (`locked`) des nœuds/étapes (désactiver l'import si verrouillé).
- Utiliser 3 `<input type="file" hidden />` distincts (Word Tables, Word Rapport, Excel) avec `pendingOptionsRef` et réinitialiser systématiquement `e.target.value = ''` dans `onChange` pour autoriser la ré-importation d'un même fichier modifié.
- Afficher un indicateur de chargement pendant l'import/export et un retour clair (succès avec nombre de tables/blocs, ou erreur explicite).

====================================================================
2. DÉPENDANCES & BACKEND EXPRESS + PARSERS MULTI-FORMATS
====================================================================
Installe les packages nécessaires :
`npm install exceljs xlsx jszip mammoth word-extractor cfb lucide-react`

Sur le serveur Node.js / Express (configurer `app.use(express.json({ limit: '25mb' }))` pour supporter l'upload base64), implémente les routes et parsers suivants en adaptant les chemins d'imports à l'architecture du projet :
- `server/tableSpanExtractor.ts` (extraction fidèle de grilles HTML & Word OOXML avec `colSpan`, `rowSpan`, couleurs `#RRGGBB` et couleurs de criticité)
- `server/docMissionStepParser.ts` -> `POST /api/mission-steps/import-doc`
- `server/docReportMissionStepParser.ts` -> `POST /api/mission-steps/import-doc-report`
- `server/excelMissionStepParser.ts` -> `POST /api/mission-steps/import-excel`
- `GET /api/mission-steps/sqlite` et `PUT /api/mission-steps/sqlite/:nodeId`

Exigences critiques sur les parsers :
- **Détection par magic bytes / signature du buffer** (ne JAMAIS se fier uniquement à l'extension `.doc` ou `.xlsx`) : gérer OpenXML `.docx` (`jszip` lecture `word/document.xml` avec `w:gridSpan` / `w:vMerge` / `w:shd` + fallback `mammoth`), HTML / MHTML `.doc`, Word 2003 XML, binaire OLE2 `.doc` (`word-extractor` + `cfb`) et RTF.
- **Excel via ExcelJS en priorité** (itérer de `1` à `worksheet.rowCount`, jamais `sheet_to_json` en premier choix) : résoudre `worksheet.model.merges` et `cell.master` pour préserver les en-têtes multi-niveaux et les fusions de corps ; utiliser `xlsx` (SheetJS) en fallback pour `.xls`, `.ods`, `.csv`.
- Appliquer systématiquement `resolveTablesForDesignMode(tables, designMode, designPreset)` : en `without-design`, nettoyer `headerRows`/`bodyMerges`/`cellStyles` et poser `designMode: 'none'` ; en `with-design`, préserver les fusions importées ou synthétiser l'architecture multi-niveaux + fusions verticales + coloration sémantique des criticités (`#FF0000`, `#FFFF00`, `#00B050`).

====================================================================
3. EXPORTEURS WORD & EXCEL + MODÉLISATION DESIGN
====================================================================
Intègre depuis `Doc import/export doc et excel/sources/` :
- Types : `tableDesign.ts` (`TableHeaderCell`, `TableBodyMerge`, `TableCellStyle`, `DesignModelingPresetId`) et `missionStepDocument.ts` (`heading`, `paragraph`, `table`, `page-break`).
- Logique : `tableDesignModeling.ts`, `missionStepDocumentModel.ts`, `workflowTheme.ts`, `exportHelpers.ts`.
- Exporteurs :
  1. `missionStepDocExporter.ts` : export `.doc` HTML/WordprocessingML avec BOM UTF-8 (`\uFEFF`) contenant uniquement les tableaux espacés proprement, avec styles de bordures `mso-border-alt` et charte graphique active.
  2. `missionStepDocReportExporter.ts` : export `.doc` rapport complet paginé A4 (`@page`, marges Word, en-tête/pied de page MSO, numérotation `PAGE`/`NUMPAGES`, titres `H1`–`H3`, paragraphes, sauts de page et tableaux synchronisés).
  3. `missionStepExcelExporter.ts` : export `.xlsx` via `ExcelJS` avec largeur automatique des colonnes, fusions multi-niveaux (`worksheet.mergeCells`), fusions verticales et styles ARGB.

====================================================================
4. SYSTÈME DE PERSISTANCE SQL (SQLITE DOUBLE COUCHE)
====================================================================
Adapte `server/sqliteMissionStore.ts` (via `node:sqlite` `DatabaseSync` si Node >= 22.5, sinon `better-sqlite3`) et le connecteur client (`eAuditSqliteStore.ts`) :
- Schéma SQL (`WAL`, `foreign_keys = ON`) avec 3 tables :
  1. `mission_step_tables` (`node_id PK`, `step_label`, `conversation_id`, `message_id`, `tables_json`, `document_json`, `markdown`, `source_file`, `parser_engine`, `updated_at`, `updated_by`) + migration `ALTER TABLE` sécurisée pour `document_json`.
  2. `messages` (stockant le Markdown généré + payload structuré).
  3. `audit_log` (traçabilité de chaque action import/export/édition avec `user_id`, `action`, `resource_id`, `details`, `created_at`).
- Règle d'upsert `ON CONFLICT(node_id) DO UPDATE` :
  - `preserveExistingDocument = true` lors des imports *Tables uniquement* (`.doc`/`.xlsx`) ou éditions inline afin de ne pas effacer un rapport Word existant.
  - `preserveExistingDocument = false` lors d'un import *Word · Rapport* afin de remplacer `document_json`.
- Hydratation au démarrage : appeler `hydrateClientSqliteFromServer()` au montage de l'application pour recharger toutes les étapes persistées après rafraîchissement (`F5`).
- Maintenir la synchronisation bidirectionnelle entre les vues *Tables* et *Document Word* via `syncDocumentWithTables(docData, tables)`.

====================================================================
5. ERREURS CRITIQUES À ÉVITER IMPÉRATIVEMENT
====================================================================
1. Ne jamais laisser un `ParsedBaseTable` sans `id` valide : toujours garantir un `id` unique non vide dès le parsing et résoudre les blocs `table` du rapport par `tableById.get(block.tableId) ?? tables[block.tableIndex]`.
2. Ne jamais confondre `worksheet.actualRowCount` et `worksheet.rowCount` dans ExcelJS lorsqu'il existe des lignes d'espacement entre tableaux ou des cellules fusionnées.
3. Toujours préfixer les `.doc` HTML générés par `\uFEFF` (UTF-8 BOM) + `<meta charset="utf-8" />` et échapper toute cellule avec `escapeHtml()` (anti-XSS).
4. Ne jamais écraser le mode `without-design` demandé par l'utilisateur par une auto-détection design implicite.
5. Vérifier en fin d'implémentation avec `tsc --noEmit` et `npm run build` (zéro erreur), puis tester un cycle complet Export -> Import -> Refresh navigateur pour chacun des 3 formats (Word Tables, Word Rapport, Excel) en mode Standard et Avec Design.
```
