# Mémo d'Architecture — Actions Import / Export Word (`.doc`/`.docx`) & Excel (`.xlsx`/`.xls`), Modélisation Design & Persistance SQLite

**Objet** : Spécification complète destinée à un agent de développement pour intégrer à l'identique les actions **« Importer étape mission »** et **« Exporter étape mission »** (modes **Standard** et **Avec `[Modélisation design]`**) dans un autre projet React / TypeScript / Node.js Express / SQLite.

---

## 1. Inventaire des Actions (conformément aux menus UI)

Chaque étape de mission expose **2 menus déroulants principaux** (en barre d'outils de `MissionStepTableViewer.tsx`, en menu contextuel de tableau et en menu contextuel de l'arborescence TreeView `RightSlidingMenu.tsx`), chacun décliné en **6 sous-actions** :

### A. `Exporter étape mission` (génération côté client, téléchargement direct)
| Groupe | Sous-action UI | Format généré | Fichier source |
|---|---|---|---|
| **Standard** | `Word · Tables (.doc)` | `.doc` (HTML WordprocessingML avec tables uniquement, sans infos générales hors tables, espacement inter-tables) | `sources/actions_export/export_word_tables/missionStepDocExporter.ts` |
| **Standard** | `Word · Rapport (.doc)` | `.doc` (Document complet paginé A4 : marges Word, en-tête/pied de page, titres H1–H3, paragraphes, sauts de page, tables) | `sources/actions_export/export_word_rapport/missionStepDocReportExporter.ts` |
| **Standard** | `Excel (.xlsx)` | `.xlsx` natif via `ExcelJS` (onglet dédié par table ou consolidé avec styles de marque) | `sources/actions_export/export_excel/missionStepExcelExporter.ts` |
| **Avec `[Modélisation design]`** | `Word · Tables + Design (.doc)` | `.doc` avec en-têtes hiérarchiques 2 à 3 niveaux (`colspan`/`rowspan`), fusions verticales de cellules identiques et coloration sémantique de criticité | `missionStepDocExporter.ts` (`designMode: 'with-design'`) |
| **Avec `[Modélisation design]`** | `Word · Rapport + Design (.doc)` | `.doc` rapport A4 complet intégrant les tableaux multi-niveaux + fusions + criticités | `missionStepDocReportExporter.ts` (`designMode: 'with-design'`) |
| **Avec `[Modélisation design]`** | `Excel + Design (.xlsx)` | `.xlsx` via `ExcelJS` avec `worksheet.mergeCells(...)` multi-niveaux en en-tête et en corps de table + couleurs sémantiques ARGB | `missionStepExcelExporter.ts` (`designMode: 'with-design'`) |

### B. `Importer étape mission` (upload base64 -> parsing backend Express -> persistance SQLite serveur & client -> mise à jour UI)
| Groupe | Sous-action UI | Extensions acceptées | Endpoint Express | Fichier source backend |
|---|---|---|---|---|
| **Standard** | `Word · Tables (.doc / .docx)` | `.doc`, `.docx` | `POST /api/mission-steps/import-doc` | `sources/actions_import/import_word_tables/docMissionStepParser.ts` |
| **Standard** | `Word · Rapport (.doc / .docx)` | `.doc`, `.docx` | `POST /api/mission-steps/import-doc-report` | `sources/actions_import/import_word_rapport/docReportMissionStepParser.ts` |
| **Standard** | `Excel (.xlsx / .xls)` | `.xlsx`, `.xls`, `.xlsm`, `.ods`, `.csv` | `POST /api/mission-steps/import-excel` | `sources/actions_import/import_excel/excelMissionStepParser.ts` |
| **Avec `[Modélisation design]`** | `Word · Tables + Design (.doc / .docx)` | `.doc`, `.docx` | `POST /api/mission-steps/import-doc` (`designMode: 'with-design'`) | `docMissionStepParser.ts` |
| **Avec `[Modélisation design]`** | `Word · Rapport + Design (.doc / .docx)` | `.doc`, `.docx` | `POST /api/mission-steps/import-doc-report` (`designMode: 'with-design'`) | `docReportMissionStepParser.ts` |
| **Avec `[Modélisation design]`** | `Excel + Design (.xlsx / .xls)` | `.xlsx`, `.xls`, `.xlsm`, `.ods`, `.csv` | `POST /api/mission-steps/import-excel` (`designMode: 'with-design'`) | `excelMissionStepParser.ts` |

---

## 2. Dépendances requises (`package.json`)

| Rôle | Package | Usage exact |
|---|---|---|
| Export & Import `.xlsx` avancé (fusions + styles) | `exceljs` | Génération `.xlsx` stylé (`missionStepExcelExporter.ts`) et lecture `.xlsx` avec préservation des `merges` et couleurs (`excelMissionStepParser.ts`) |
| Fallback `.xls` / `.ods` / `.csv` | `xlsx` (SheetJS) | Lecture de secours des anciens classeurs `.xls`, `.ods`, `.csv` |
| Lecture `.docx` (ZIP XML) | `jszip` | Décompression de `word/document.xml` et `word/styles.xml` pour extraire titres, paragraphes, `w:gridSpan`, `w:vMerge`, `w:shd` |
| Fallback `.docx` -> HTML | `mammoth` | Conversion de secours `.docx` vers HTML structuré si le XML brut est atypique |
| Lecture binaire `.doc` (OLE2) | `word-extractor` & `cfb` | Extraction des flux binaires Microsoft Word 97-2003 (`.doc`) |
| Base de données SQLite serveur | `node:sqlite` (`DatabaseSync`) | Module natif Node.js ≥ 22.5 (aucune compilation native C++ requise contrairement à `better-sqlite3`) |
| Icônes UI | `lucide-react` | `FileUp`, `FileDown`, `FileText`, `BookOpen`, `FileSpreadsheet`, `ChevronDown`, `Loader2` |

> **Remarque importante sur l'export Word `.doc`** : L'export des étapes de mission génère volontairement un **document HTML / MSO WordprocessingML encodé en UTF-8 avec BOM (`\uFEFF`)** enregistré en `.doc` plutôt que via la librairie `docx`. Raison : Microsoft Word et LibreOffice ouvrent nativement ce format en conservant **100 % des styles CSS `@page`, marges A4, en-têtes/pieds de page `mso-element`, couleurs de thème, `colspan`/`rowspan` complexes à 3 niveaux et largeurs exactes sans déformation**.

---

## 3. Modèles de Données Centraux

### 3.1 `ParsedBaseTable` (tableau unifié)
Chaque étape manipule un tableau `ParsedBaseTable[]` :
```ts
export interface ParsedBaseTable {
  id: string;                          // Toujours unique et non vide (ex: 'doc-tbl-1-...')
  title: string;                       // Ex: 'Informations générales' ou 'Table 2 — Programme'
  headers: string[];                   // En-têtes feuilles (1 niveau = colonne réelle de data)
  rows: string[][];                    // Matrice de chaînes alignée sur headers.length
  headerRows?: TableHeaderCell[][];    // [Modélisation design] Lignes d'en-tête multi-niveaux
  bodyMerges?: TableBodyMerge[];       // [Modélisation design] Fusions verticales/horizontales du corps
  cellStyles?: Record<string, TableCellStyle>; // Clé `${rowIdx}:${colIdx}` -> bgColor/textColor/bold/align
  designMode?: 'none' | 'with-design'; // Verrouillage explicite du mode choisi
  appliedDesigns?: string[];           // Libellés des blocs design appliqués
}
```
- **Convention métier critique** : Dans une étape de mission standard, `tables[0]` est la table de métadonnées verticale à 2 colonnes `['Rubrique', 'Description']` (ex. `Etape de mission`, `Norme`, `Méthode`, `Reference`) et `tables[1..N]` sont les matrices opérationnelles (`['no', 'Sous-processus', 'Tâche clé', 'Risque', ...]`).

### 3.2 `MissionStepDocumentData` (mode Document / Rapport Word)
Un rapport Word est modélisé par une séquence ordonnée de blocs dans `MissionStepDocumentData` :
- `heading` (`level: 1 | 2 | 3`, `text`)
- `paragraph` (`text`, optionnel `listType: 'bullet' | 'numbered'`)
- `table` (`tableId`, `tableIndex` -> pointe vers une entrée de `tables: ParsedBaseTable[]`)
- `page-break` (saut de page explicite dans l'aperçu A4 et dans le `.doc` exporté via `page-break-before: always`)

---

## 4. Architecture Fonctionnelle par Flux

### 4.1 Flux d'IMPORT (Client -> Backend -> Parsers -> SQLite -> UI)
1. **Déclenchement UI** (`MissionStepTableViewer.tsx` ou `RightSlidingMenu.tsx`) :
   - Un menu déroulant appelle `triggerDocImportPicker(designMode, preset)`, `triggerReportDocImportPicker(...)` ou `triggerExcelImportPicker(...)`.
   - Les options choisies (`designMode: 'without-design' | 'with-design'`, `designPreset`) sont stockées dans une ref (`pendingImportOptionsRef`) avant `.click()` sur l'`<input type="file" hidden />`.
   - À la sélection (`onChange`), `e.target.value = ''` est exécuté immédiatement pour permettre de ré-importer le même fichier plus tard.
2. **Transport vers le backend** (`eAuditSqliteStore.ts`) :
   - `readFileAsBase64(file)` convertit le `File` navigateur en base64.
   - Appel HTTP `POST /api/mission-steps/import-doc`, `/import-doc-report`, ou `/import-excel` avec `{ fileName, fileBase64, nodeId, stepLabel, conversationId, messageId, updatedBy, designMode, designPreset }`.
   - Express doit être configuré avec `app.use(express.json({ limit: '25mb' }))`.
3. **Détection multi-format & extraction fidèle** (`server/*.ts`) :
   - **Ne jamais se fier uniquement à l'extension `.doc`** ! Un `.doc` provenant de Word, d'un export HTML ou d'un logiciel tiers peut être en réalité :
     1. Un ZIP OpenXML (`.docx`, magic bytes `PK\x03\x04`) -> décompressé avec `JSZip`, lecture de `word/document.xml` avec gestion des fusions horizontales (`w:gridSpan`), verticales (`w:vMerge restart` / continuation) et couleurs (`w:shd w:fill`), fallback `mammoth.convertToHtml`.
     2. Un HTML / MHTML (`<html`, `<table`, `Content-Type: text/html`) -> décodage HTML / Quoted-Printable, parsing DOM-like via `extractStructuredHtmlTables` (`tableSpanExtractor.ts`) qui reconstruit une grille 2D exacte à partir de `colspan` / `rowspan` + couleurs CSS `background` / `bgcolor`.
     3. Un XML Word 2003 (`<?mso-application progid="Word.Document"?>` ou `<w:wordDocument`) -> parser XML avec fusions.
     4. Un binaire OLE2 (`.doc` hérité, magic bytes `D0 CF 11 E0`) -> extraction texte tabulaire/structuré via `word-extractor` + `cfb`.
     5. Un fichier RTF (`{\rtf`) -> décodage du texte et reconstitution tabulaire.
   - Pour **Excel** (`excelMissionStepParser.ts`) :
     - Lecture primaire via **ExcelJS** (`workbook.xlsx.load(buffer)`) pour récupérer les zones fusionnées (`worksheet.model.merges` / `cell.master`), distinguer les lignes d'en-tête multi-niveaux (fond sombre / gras) des lignes de corps, et extraire les couleurs de fond ARGB et de police.
     - Fallback via **SheetJS (`XLSX.read`)** pour `.xls`, `.ods`, `.csv`.
4. **Application du Mode (`without-design` vs `with-design`)** :
   - `resolveTablesForDesignMode(tables, designMode, designPreset)` :
     - Si `without-design` : nettoie `headerRows`, `bodyMerges`, `cellStyles` et force `designMode = 'none'` (tables simples standard).
     - Si `with-design` : si le fichier importé possédait déjà ses propres en-têtes fusionnés (`headerRows.length > 1`), ils sont préservés ; sinon la modélisation design multi-niveaux est synthétisée automatiquement (`Cadrage`, `Logique de contrôle`, `Exécution du test`, etc.) + merges verticaux automatiques + coloration des colonnes de criticité/risque (`#FF0000`, `#FFFF00`, `#00B050`).
5. **Persistance SQLite + Retour UI** :
   - Le serveur sauvegarde via `saveStepTablesToServerSqlite(...)` dans `aionui.db` et retourne `{ tables, document?, parserEngine, detectedFormat, warnings, record }`.
   - Le client exécute `normalizeWorkflowBaseTables(payload.tables)` et appelle `updateStepTablesInSqlite(...)` (ou `updateStepDocumentInSqlite(...)` pour les rapports) afin de mettre à jour la base locale `localStorage`, le Markdown de la conversation et l'`audit_log`.

### 4.2 Flux d'EXPORT (UI / SQLite -> Moteur Export -> Téléchargement Navigateur)
1. **Résolution des données** :
   - Depuis le viewer (`MissionStepTableViewer.tsx`), on exporte les `tables` (et `docData`) actifs en mémoire.
   - Depuis le menu contextuel du TreeView (`RightSlidingMenu.tsx`), on lit d'abord la base SQLite (`loadEAuditSqliteDb()` -> `getStepTablesFromSqlite()` / `getStepDocumentFromSqlite()`), garantissant ainsi d'exporter les dernières données importées/éditées même sans avoir ouvert l'étape.
2. **Filtrage selon le mode choisi** :
   - `resolveTablesForDesignMode` applique ou supprime les structures multi-niveaux selon que l'utilisateur a cliqué dans la section *Standard* ou *Avec `[Modélisation design]`*.
3. **Génération selon la cible** :
   - **`Word · Tables (.doc)`** (`missionStepDocExporter.ts`) : génère un HTML compatible Word contenant **uniquement les tableaux** séparés par un espacement propre (`margin-bottom` + paragraphe espaceur), stylés avec le thème actif (rouge/bordeaux/rose/marron/orange) et l'attribut `mso-border-alt` pour des bordures nettes dans Word.
   - **`Word · Rapport (.doc)`** (`missionStepDocReportExporter.ts`) : génère un document Word paginé A4 (`@page { size: A4; margin: 20mm 18mm; }`), avec en-tête/pied de page MSO, numérotation de pages Word (`PAGE` / `NUMPAGES`), titres `H1`/`H2`/`H3` brandés, paragraphes justifiés, sauts de page explicites et tables intercalées.
   - **`Excel (.xlsx)`** (`missionStepExcelExporter.ts`) : construit un classeur `ExcelJS` en mémoire (`await workbook.xlsx.writeBuffer()`), dimensionne les largeurs de colonnes automatiquement selon le contenu, applique les fusions `sheet.mergeCells(r1, c1, r2, c2)` pour les en-têtes multi-niveaux et les fusions verticales de corps, colore les cellules criticité en ARGB, puis télécharge via `downloadBlob`.

---

## 5. Architecture de Persistance SQL (SQLite Client + Serveur)

Le système repose sur une **persistance hybride synchrone/asynchrone à double niveau** :

### 5.1 Schéma SQL Serveur (`aionui.db` via `node:sqlite`, mode `WAL`, `foreign_keys = ON`, `user_version = 17`)
Fichier : `sources/persistance_sqlite_et_api/sqliteMissionStore.ts`

```sql
CREATE TABLE IF NOT EXISTS mission_step_tables (
  node_id TEXT PRIMARY KEY,
  step_label TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  tables_json TEXT NOT NULL,       -- JSON sérialisé de ParsedBaseTable[]
  document_json TEXT,              -- JSON sérialisé de MissionStepDocumentData (rapport Word)
  markdown TEXT NOT NULL,          -- Représentation Markdown des tables
  source_file TEXT,                -- Nom du dernier fichier importé
  parser_engine TEXT,              -- Moteur ayant parsé le fichier (ex: 'docx-ooxml', 'exceljs')
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  msg_id TEXT,
  type TEXT NOT NULL,
  content TEXT NOT NULL,           -- JSON SqliteMessageContentPayload (content Markdown + n8nData)
  position TEXT,
  status TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,            -- Ex: 'import_mission_step_excel_with_design'
  resource_type TEXT,
  resource_id TEXT,
  details TEXT,                    -- JSON { stepLabel, tablesCount, blocksCount, sourceFile, parserEngine }
  created_at INTEGER NOT NULL
);
```

### 5.2 Migration et Conservation Conditionnelle de `document_json`
- Au démarrage, `getDb()` inspecte `PRAGMA table_info(mission_step_tables)` et exécute `ALTER TABLE mission_step_tables ADD COLUMN document_json TEXT;` si la colonne manque sur une ancienne base.
- **Règle d'upsert (`ON CONFLICT(node_id) DO UPDATE`)** :
  - Lors d'un import **Tables seules** (`import-doc`, `import-excel`) ou d'une **édition inline de cellule**, le paramètre `preserveExistingDocument = true` est passé :
    ```sql
    document_json = CASE
      WHEN ? = 1 THEN COALESCE(excluded.document_json, mission_step_tables.document_json)
      ELSE excluded.document_json
    END
    ```
    Cela évite d'effacer la rédaction d'un rapport Word existant lorsqu'on met uniquement à jour ses tableaux de données.
  - Lors d'un import **Rapport Word** (`import-doc-report`), `preserveExistingDocument = false` remplace intégralement `document_json` par la nouvelle structure importée.

### 5.3 Hydratation & Synchronisation Client <-> Serveur (`eAuditSqliteStore.ts`)
1. **Au chargement de l'application** (`hydrateClientSqliteFromServer()`):
   - Appelle `GET /api/mission-steps/sqlite`.
   - Fusionne chaque enregistrement serveur (`mission_step_tables`) dans le store client (`EAuditSqliteDatabase` stocké dans `localStorage`), garantissant la persistance même après rechargement complet du navigateur.
2. **Lors d'une écriture côté client** (`updateStepTablesInSqlite` / `updateStepDocumentInSqlite`) :
   - Écrit immédiatement dans `localStorage` (réactivité instantanée + résilience hors ligne).
   - Envoie en parallèle un `PUT /api/mission-steps/sqlite/:nodeId` pour répliquer `tables`, `document` et `audit_log` dans `aionui.db` côté serveur.
3. **Synchronisation Document <-> Tables (`syncDocumentWithTables`)** :
   - À l'affichage ou l'export d'un rapport Word, `syncDocumentWithTables(docData, tables)` résout chaque bloc `{ type: 'table', tableId, tableIndex }` vers les dernières `tables` éditées/importées afin que les modifications de cellules faites en vue *Tables* soient immédiatement visibles dans la vue *Document Word* et son export.

---

## 6. Points d'Attention Critiques & Erreurs à Éviter

1. **IDs de tables manquants ou désynchronisés dans les blocs Rapport Word**
   - *Erreur rencontrée* : Si un parser produit un tableau sans `id` valide ou que `normalizeWorkflowBaseTables` régénère un tableau, une map `tableById.get(block.tableId)` échoue (`undefined`) et fait disparaître les tableaux dans l'aperçu Rapport Word.
   - *Solution obligatoire* : Toujours garantir un `id` non vide dès le parsing (`tbl.id || 'tbl-' + idx`), ET dans `syncDocumentWithTables` / le renderer, résoudre chaque bloc table par `tableById.get(block.tableId) ?? tables[block.tableIndex]`.

2. **ExcelJS : `worksheet.actualRowCount` vs `worksheet.rowCount` & cellules fusionnées**
   - *Erreur rencontrée* : Lorsqu'une feuille Excel contient des lignes d'espacement vides entre 2 tables (fréquent lors d'un export multi-tables sur une même feuille) ou des en-têtes fusionnés (`mergeCells`), `actualRowCount` peut sauter ou décaler les index, et lire `cell.value` directement sur une cellule esclave d'une fusion renvoie la valeur répétée ou `null` selon les versions.
   - *Solution obligatoire* : Itérer explicitement de `1` à `worksheet.rowCount`, construire d'abord la carte des fusions (`worksheet.model.merges`), et ne lire la valeur texte/couleur que depuis la cellule maître (`cell.master === cell`) tout en propageant `colSpan` / `rowSpan` dans la grille 2D.

3. **Le piège des fichiers `.doc` qui ne sont pas des binaires Word**
   - *Erreur rencontrée* : Tenter de passer un fichier `.doc` exporté par HTML/Word/ERP directement dans `word-extractor` provoque une erreur OLE2 (`Invalid header signature`). Inversement, passer un vrai `.doc` OLE2 ou `.docx` dans un parser HTML échoue silencieusement.
   - *Solution obligatoire* : Implémenter une cascade par **inspection du buffer brut (magic bytes)** : ZIP (`50 4B 03 04`) -> OLE2 (`D0 CF 11 E0`) -> MHTML (`MIME-Version:` / `Content-Type: multipart/related`) -> Word 2003 XML (`<w:wordDocument`) -> HTML (`<html` / `<table`) -> RTF (`{\rtf`). Voir `docMissionStepParser.ts`.

4. **Perte des en-têtes multi-niveaux à l'import**
   - *Erreur rencontrée* : Utiliser `mammoth.extractRawText()` ou `XLSX.utils.sheet_to_json()` aplatit toutes les lignes de titre sur 1 ligne, détruisant le `[Modélisation design]` (ex : `Cadrage` sur 2 colonnes, `Logique de contrôle` sur 5 colonnes avec sous-niveaux `Risque et assertion` et `Contrôle clé`).
   - *Solution obligatoire* : Conserver la matrice de grille complète via `server/tableSpanExtractor.ts` (`PlacedCell` -> `GridSlot` -> `headerRows: TableHeaderCell[][]`). Ne jamais utiliser `sheet_to_json` sur les fichiers Excel quand `ExcelJS` peut lire la géométrie des merges.

5. **Conflit entre `without-design` (Standard) et auto-détection**
   - *Erreur rencontrée* : L'utilisateur clique sur *Importer Standard* ou *Exporter Standard*, mais un helper applique automatiquement une modélisation design s'il détecte certains noms de colonnes.
   - *Solution obligatoire* : Passer explicitement `designMode: 'without-design'` vs `'with-design'` de bout en bout (UI -> API -> Parser -> Exporter) et respecter `resolveTablesForDesignMode()`.

6. **Ré-import du même fichier bloqué par le navigateur**
   - *Erreur* : Si l'utilisateur importe `programme.xlsx`, le modifie sur son PC et ré-importe `programme.xlsx`, l'événement `onChange` de `<input type="file">` ne se déclenche pas si `e.target.value` n'a pas été réinitialisé.
   - *Solution* : Toujours exécuter `e.target.value = ''` au tout début de `onChange`.

7. **Taille des requêtes Express & encodage des exports Word**
   - Configurer `express.json({ limit: '25mb' })` car l'envoi en base64 ajoute ~33 % de surcoût par rapport au poids binaire du `.docx`/`.xlsx`.
   - Préfixer les `.doc` HTML générés avec `'\uFEFF'` (BOM UTF-8) + `<meta charset="utf-8" />` pour que Microsoft Word sur Windows affiche correctement tous les caractères accentués français (`é, è, à, ç, œ, °`).
   - Toujours échapper le contenu des cellules avec `escapeHtml()` lors de la génération HTML `.doc` pour prévenir toute injection HTML/XSS.
