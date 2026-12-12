# Mémo d'Architecture — Composant `template doc word` (Éditeur/Visualiseur A4 Paginé Word, Barre de Modification, Import/Export `.doc`/`.docx`, Menu Contextuel & Persistance SQLite)

**Projet source (`[Projet annexe]`)** : `E-audit Workflow` (workspace disque `(H:)`)  
**Projet cible (`[Projet principal]`)** : `AIONUI_CLIENT` (workspace disque `(G:)`)  
**Composant cible** : Vue **Document Word (`Document Word (Xp.)`)** au format A4 paginé avec barre de modification (`+ Titre`, `+ Paragraphe`, `+ Saut de page`, `Éditer cellules`, `[Modélisation design]`), import/export Word (`Word · Tables` et `Word · Rapport`, Standard ou `+ Design`), actions contextuelles TreeView (`RightSlidingMenu.tsx`), panneau latéral Chat (`ChatLateralDocViewer.tsx`), et persistance SQLite v17 (`document_json` + `tables_json`).

---

## 1. Inventaire des Fichiers Copiés dans ce Dossier

```text
Doc Migration - Composant template doc word/
├── Memo_archirecture_composant_template doc word.md     <-- Ce document (Architecture, langages, pièges, résolutions)
├── Integration_memo_progressif.md                       <-- Suivi incrémental type Pull/Push Request entre (H:) et (G:)
│
├── composant_principal/
│   ├── MissionStepTableViewer.tsx                       <-- [COMPOSANT PRINCIPAL] Visualiseur & Éditeur Word A4 paginé (viewMode='document'),
│   │                                                        barre Menu & Recherche (+ Titre, + Paragraphe, + Saut de page, Éditer cellules),
│   │                                                        en-tête/pied A4 éditables, H1/H2/H3/paragraphes/listes/tables embarquées (+ et ⋮)
│   └── RightSlidingMenu.tsx                             <-- [HÔTE MENU CONTEXTUEL TREEVIEW] Clic droit arborescence ("Mission d'audit"),
│                                                            actions Word · Tables & Word · Rapport (Import/Export Standard & + Design)
│
├── top_3_scripts_lies/                                  <-- [TOP 3 DES SCRIPTS LIÉS AU FONCTIONNEMENT]
│   ├── 1. missionStepDocumentModel.ts                   <-- Moteur documentaire client : buildDefaultMissionStepReportDocument,
│   │                                                        syncDocumentWithTables (sync ID/Index), paginateMissionStepDocument (A4 + anti-orphelin),
│   │                                                        countWordsInDocument
│   ├── 2. docReportMissionStepParser.ts                 <-- Parser serveur Rapport Word complet (.docx OOXML, OLE2 .doc, HTML/MHTML .doc,
│   │                                                        Word 2003 XML, RTF/Texte) -> { document, tables } avec styles & fusions
│   └── 3. missionStepDocReportExporter.ts               <-- Exporteur client Rapport Word (.doc MSO/HTML A4 @page, mso-element:header/footer,
│                                                            PAGE/NUMPAGES, H1-H3, puces, page-break, tables Standard/Design)
│
└── composants_accessoires/                              <-- [COMPOSANTS & SCRIPTS ACCESSOIRES INDISPENSABLES]
    ├── backend/
    │   ├── server_routes_mission_steps.ts               <-- Routes Express /api/mission-steps/import-doc-report, /import-doc, /import-excel, /sqlite
    │   ├── docMissionStepParser.ts                      <-- Parser serveur Word Tables uniquement (.doc/.docx/.rtf -> tables sans écraser le récit)
    │   ├── tableSpanExtractor.ts                        <-- Extraction spans (<w:gridSpan>/<w:vMerge>, rowspan/colspan) & couleurs (<w:shd>, bgcolor)
    │   ├── sqliteMissionStore.ts                        <-- Persistance SQLite serveur (aionui.db via node:sqlite, colonne document_json & UPSERT)
    │   └── excelMissionStepParser.ts                    <-- Dépendance de server_routes_mission_steps.ts (/import-excel)
    ├── data_et_types/
    │   ├── missionStepDocument.ts                       <-- Types pivot MissionStepDocumentData, MissionStepDocBlock (H1-H3, p, table, page-break)
    │   ├── missionStepsFormatData.ts                    <-- ParsedBaseTable, normalizeWorkflowBaseTables, templates par étape
    │   ├── feuilleCouvertureTemplates.ts                <-- Dépendance de missionStepsFormatData.ts
    │   ├── tableDesign.ts                               <-- Types TableHeaderCell, TableBodyMerge, TableCellStyle, DesignModelingPresetId
    │   ├── workflow.ts                                  <-- Types WorkflowTreeNode, ClientSessionConfig
    │   └── dossier.ts                                   <-- Dépendance de ChatLateralDocViewer.tsx (ChatContextItemKind, ChatIntegratedItem)
    ├── utils/
    │   ├── missionStepDocExporter.ts                    <-- Exporteur Word · Tables uniquement (.doc MSO/HTML avec espaceurs inter-tables)
    │   ├── eAuditSqliteStore.ts                         <-- Orchestrateur SQLite v17 client (importMissionStepFromDocReportFile,
    │   │                                                    importMissionStepFromDocFile, getStepDocumentFromSqlite, updateStepDocumentInSqlite)
    │   ├── tableDesignModeling.ts                       <-- Résolution Standard/Design, fusions automatiques, criticités & palettes ARGB/HTML
    │   ├── workflowTheme.ts                             <-- Thèmes CSS/Couleurs (Blanc, Rouge, Bordeaux, Marron, Rose, Orange)
    │   ├── etatExportEngine.ts                          <-- downloadBlob & sanitizeFilenameSegment
    │   ├── n8nDesignModeling.ts                         <-- Modélisation design n8n
    │   ├── missionStepExcelExporter.ts                  <-- Dépendance Excel de MissionStepTableViewer & RightSlidingMenu
    │   ├── workflowTreeOps.ts                           <-- Dépendance de ChatLateralDocViewer & RightSlidingMenu
    │   └── serviceAuditWorkflowOps.ts                   <-- Dépendance de sqliteMissionStore.ts
    └── ui_associes/
        ├── ModelisationDesignPanel.tsx                  <-- Panneau latéral droit [Modélisation design] (Split-screen avec le document A4)
        └── ChatLateralDocViewer.tsx                     <-- Panneau latéral du Chat embarquant <MissionStepTableViewer> (boutons Tables / Word)
```

---

## 2. Langage et Librairies Utilisées (Instruction 4)

### 2.1 Langage & Stack UI
- **Langage** : TypeScript `~7.0.2` (`.tsx` / `.ts`), React `19.0.1`, Vite `8.3.0`.
- **Styling** : Tailwind CSS `^4.3.3` (`@tailwindcss/vite`) — mise en page des feuilles A4 (`min-h-[820px] max-w-[820px] shadow-[0_8px_30px_rgba(15,23,42,0.10)]`), repères de coupe A4 aux 4 coins, typographie hiérarchisée H1/H2/H3 et barre d'outils `Menu & Recherche`.
- **Backend (Projet annexe)** : Node.js (`>= 22.5` pour `node:sqlite`), Express `^4.21.2` (`express.json({ limit: '25mb' })`), exécuté via `tsx` `^4.21.0`. *(Voir section 5 pour l'adaptation vers `better-sqlite3` + `ipcBridge` dans `AIONUI_CLIENT` Electron)*.

### 2.2 Librairies dédiées au composant `template doc word` (`package.json`)

| Package | Version | Rôle exact dans le composant Word |
|---|---|---|
| `jszip` | `^3.10.2` | Décompression directe des archives OOXML `.docx` (`word/document.xml`, `word/header*.xml`, `word/footer*.xml`) afin d'extraire les en-têtes/pieds de page, les spans natifs `<w:gridSpan>` / `<w:vMerge>` et les couleurs `<w:shd w:fill>`. |
| `mammoth` | `^1.13.0` | Conversion `.docx -> HTML sémantique` (`<h1>`, `<h2>`, `<h3>`, `<p>`, `<li>`, `<table>`) conservant l'ordre exact des sections narratives et des tableaux dans `docReportMissionStepParser.ts` (enrichi ensuite par les spans/couleurs `JSZip`). |
| `word-extractor` | `^1.0.4` | Extraction binaire des anciens fichiers Microsoft Word 97-2003 OLE2 (`.doc`) : `getBody()`, `getHeaders()`, `getFooters()`, et détection des tableaux tabulés (`0x07` -> `\t`). |
| `cfb` | `^1.2.2` | Pré-inspection des conteneurs binaires OLE2 Compound File (`CFB.read`, recherche du flux `WordDocument`) avant l'extraction par `word-extractor`. |
| `docx` | `^9.15.4` | Présent dans `package.json` comme bibliothèque OOXML ; **note architecturale importante** : l'export Word actif du composant (`missionStepDocReportExporter.ts` & `missionStepDocExporter.ts`) génère volontairement du **HTML/MSO WordprocessingML avec BOM UTF-8 (`\ufeff`)** (`.doc`), car Microsoft Word et LibreOffice y préservent sans perte `@page`, `mso-element:header/footer`, les champs `PAGE`/`NUMPAGES`, les fusions multi-niveaux `colspan`/`rowspan` et les couleurs de criticité. |
| `lucide-react` | `^0.546.0` | Icônes de la barre de modification Word (`BookOpen`, `FileText`, `Heading1`, `Type`, `SeparatorHorizontal`, `Pencil`, `Layers`, `Menu`, `Search`, `FileUp`, `FileDown`, `Share2`, `MessageSquarePlus`, `RotateCcw`, `MoreVertical`, `Plus`, `Trash2`, `Copy`). |
| `node:sqlite` | natif Node | Persistance serveur dans `aionui.db` (table `mission_step_tables` avec colonne `document_json`, table `messages`, table `audit_log`). |

---

## 3. Fonctionnement Détaillé dans le Projet Source (`[Projet annexe]`)

### 3.1 Modèle de données pivot : `MissionStepDocumentData` & `ParsedBaseTable`
Le composant Word repose sur la dualité entre :
1. **`tables: ParsedBaseTable[]`** (les tableaux structurés avec `id`, `title`, `headers`, `rows`, `headerRows?`, `bodyMerges?`, `cellStyles?`, `designMode?`).
2. **`document: MissionStepDocumentData`** (`src/types/missionStepDocument.ts`) :
```ts
export interface MissionStepDocumentData {
  headerText: string;            // En-tête répété sur chaque page A4
  footerText: string;            // Pied de page répété (accompagné de Page X / Y)
  blocks: MissionStepDocBlock[]; // Flux ordonné de blocs Word
  sourceFileName?: string;
  updatedAt: number;
}
```
Chaque bloc dans `blocks` est l'un des 4 types suivants :
- `heading` (`level: 1 | 2 | 3`, `text`) :
  - `H1` : grand titre thématique en couleur thème (`brandRed`, bordure inférieure `2px`), ex. `1. Procédure : Lettre de mission`.
  - `H2` : sous-titre noir/slate foncé semi-gras, ex. `1.1 Objet et champ d'application`.
  - `H3` : sous-section accentuée en couleur thème, ex. `1.1.1 Objet de la phase de contrôle` ou `2.1.1 table 2`.
- `paragraph` (`text`, `listType?: 'bullet' | 'numbered'`) : texte justifié ou puce.
- `table` (`tableId: string`, `tableIndex?: number`) : référence vers une table vivante dans `tables[]`.
- `page-break` : saut de page explicite forçant le passage à la page A4 suivante.

### 3.2 Synchronisation bidirectionnelle `Tables <-> Document Word` (`missionStepDocumentModel.ts`)
- Si l'étape ne possède pas encore de `document_json` en SQLite, **`buildDefaultMissionStepReportDocument(node, tables, clientName, wordBodyText)`** génère un rapport A4 structuré par défaut :
  - Page 1 : `table 1` (Identification `Rubrique | Description`) + `H1` (`1. Procédure : ...`) + `H2` + `H3` + paragraphes méthodologiques CRIPP (ou les paragraphes issus de `wordBodies[node.id]` pour les documents `formatType === 4`).
  - Page 2+ (si `tables.length > 1`) : `page-break` + `H1` (`2. Programme de vérifications et matrices d'audit`) + `H2` + pour chaque table `2..N`, un couple `H3` + bloc `table` + paragraphe de synthèse intermédiaire.
- À chaque rendu et à chaque sauvegarde (`persistTables` / `resolvedDocument`), **`syncDocumentWithTables(doc, tables)`** garantit la cohérence :
  1. Résout chaque `DocTableBlock` d'abord par `tableId`, puis en fallback par `tableIndex`.
  2. Met à jour `tableId` et `tableIndex` si l'ordre a changé.
  3. Supprime les blocs `table` orphelins (table supprimée) et **ajoute automatiquement à la fin du document** toute nouvelle table créée depuis la vue `Tables` ou importée par Excel/Word Tables.
  - **Résultat** : éditer une cellule dans l'onglet `Tables` met à jour instantanément le tableau correspondant dans la vue `Document Word (Xp.)`, et inversement !

### 3.3 Pagination A4 et Rendu Éditable (`MissionStepTableViewer.tsx` + `paginateMissionStepDocument`)
1. **Calcul de pagination (`paginateMissionStepDocument`)** :
   - Estime la hauteur de chaque bloc (`estimateBlockHeight` : titres `68 / 46 / 38 px`, paragraphes selon longueur `Math.ceil(len / 86) * 21 + 14`, tableaux selon nombre d'en-têtes multi-niveaux + longueur max des cellules).
   - Hauteur utile par feuille A4 : `MAX_PAGE_HEIGHT = 780`.
   - **Protection anti-titre orphelin** : si un bloc `heading` suivi du bloc suivant dépasse `780 px`, le titre bascule automatiquement avec son bloc suivant sur la page suivante (`neededWithFollower`).
   - Respecte strictement les blocs `{ type: 'page-break' }`.
   - Le bouton du header affiche dynamiquement le nombre réel de pages : **`Document Word (${paginatedPages.length}p.)`** (ex. `Document Word (5p.)` visible sur les captures `DOC 1.png` / `DOC 2.png`).

2. **Barre de modification Word (`Menu & Recherche` dépliée en mode `document`)** :
   - **Bouton `Menu & Recherche`** (déplié par défaut ou basculé en haut de la visionneuse) révèle :
     - **Ligne 1** : Champ de recherche plein texte (`Rechercher une rubrique, valeur ou ligne dans cette étape...`) + sélecteur de vue **`Tables`** | **`Document Word (Xp.)`**.
     - **Ligne 2** :
       - `Importer étape mission` (menu déroulant : `Word · Tables`, **`Word · Rapport`**, `Excel`, `Excel · Multi-onglets` en sections **Standard** et **Avec [Modélisation design]**)
       - `Exporter étape mission` (idem : **`Word · Rapport (.doc)`**, `Word · Tables (.doc)`, Excel)
       - `[Modélisation design]` (choix de preset + ouverture panneau split `ModelisationDesignPanel.tsx`)
       - `Éditer cellules` (bascule l'édition inline des cellules de tableaux embarqués)
       - `Partager` & `Envoyer au chat`
     - **Ligne 3** :
       - Sélecteur rapide `Standard | Design | Auto`
       - `+ Onglet Excel` & `Réinitialiser`
       - **Barre d'insertion Word dédiée (visible quand `viewMode === 'document'`)** :
         - **`H1 + Titre`** -> `handleAddDocBlock('heading', 1)` (insère un bloc titre H1 à la fin du document et ouvre immédiatement son mode édition)
         - **`T + Paragraphe`** -> `handleAddDocBlock('paragraph')` (insère un paragraphe éditable)
         - **`⇕ + Saut de page`** -> `handleAddDocBlock('page-break')` (force une nouvelle page A4)

3. **Interactions sur la feuille A4 (`<article>`)** :
   - **En-tête A4 (`headerText`) & Pied de page A4 (`footerText`)** : clic direct (si `!isLocked`) pour éditer in-situ + `Enter` / `onBlur` -> `handleUpdateDocHeader` / `handleUpdateDocFooter` (persiste en SQLite).
   - **Titres (`H1`, `H2`, `H3`) et Paragraphes (`<p>` / `<li>`)** : clic direct pour éditer inline dans `<input>` / `<textarea>` ; au survol, boutons **Monter/Descendre** (`moveDocBlock`) ou **Supprimer** (`handleDeleteDocBlock`) ; l'insertion de blocs entre sections est aussi possible via `insertDocBlockAfter`.
   - **Blocs `page-break`** : matérialisés en bas/haut de page avec badge interactif permettant de supprimer le saut de page.
   - **Tableaux embarqués dans les pages Word** :
     - Rendu complet avec en-têtes colorés du thème (`workflowTheme.ts`), fusions `headerRows` / `bodyMerges`, couleurs de criticité (`resolveCellVisualStyle`).
     - En-tête d'action rapide à droite de chaque tableau : bouton **`+`** (`handleAddRow` pour ajouter une ligne) et **`⋮`** (`openRowContextMenu` pour ouvrir le menu contextuel sur la table).
     - Double-clic sur cellule ou mode `Éditer cellules` -> `<textarea>` inline (`handleCommitCell`) ; clic droit sur cellule/ligne -> menu contextuel complet (modifier, insérer dessus/dessous, dupliquer, vider, supprimer ligne, copier Markdown, `[Modélisation design]`, Importer/Exporter Word).

### 3.4 Flux d'IMPORT Word (`Word · Rapport` vs `Word · Tables`)

Le projet distingue **deux workflows complémentaires** selon que l'utilisateur veut remplacer toute la mise en page narrative Word ou seulement les tableaux d'audit :

| Mode d'import | Route API | Parser Backend | Stockage SQLite (`preserveExistingDocument`) | Ouverture UI |
|---|---|---|---|---|
| **`Word · Rapport (.doc / .docx)`** (Standard ou `+ Design`) | `POST /api/mission-steps/import-doc-report` | `docReportMissionStepParser.ts` (`parseDocReportFileToMissionStep`) | **`preserveExistingDocument = false`** : remplace `tables_json` **ET** `document_json` (`updateStepDocumentInSqlite`) | Bascule automatiquement sur **`Document Word (Xp.)`** |
| **`Word · Tables (.doc / .docx)`** (Standard ou `+ Design`) | `POST /api/mission-steps/import-doc` | `docMissionStepParser.ts` (`parseDocFileToMissionTables`) | **`preserveExistingDocument = true`** : remplace `tables_json` **sans écraser** `document_json` personnalisé | Vue `Tables` (et `syncDocumentWithTables` injecte les nouvelles tables dans `Document Word`) |

**Chaîne de détection multi-formats par "magic bytes" (sans jamais faire confiance à l'extension seule)** :
1. **`50 4B 03 04` (`PK..` -> `.docx` OOXML)** :
   - `JSZip.loadAsync(buffer)` extrait `word/header*.xml`, `word/footer*.xml` et `word/document.xml`.
   - **`docReportMissionStepParser`** : utilise `mammoth.convertToHtml({ buffer })` pour obtenir le flux séquentiel exact (`<h1>`/`<h2>`/`<h3>`/`<p>`/`<li>`/`<table>`), puis **enrichit chaque table extraite avec les spans et couleurs `<w:shd w:fill>` extraits nativement depuis `word/document.xml`** via `extractStructuredWordXmlTables` (`tableSpanExtractor.ts`). En fallback si Mammoth retourne vide : `parseWordXmlReport`.
   - Détection hiérarchique automatique des titres par style Word (`MsoTitle`, `Heading1..6`, `Titre1..6`, `<w:pStyle>`) **ET** par numérotation (`1. ...` -> H1, `1.1 ...` -> H2, `1.1.1 ...` -> H3 via `detectHeadingLevelFromText`).
2. **`D0 CF 11 E0` (Binaire OLE2 Word 97-2003 `.doc`)** :
   - Pré-inspecté avec `CFB.read`, extrait avec `word-extractor` (`getBody`, `getHeaders`, `getFooters`), découpe les lignes tabulées (`\t`) en tables et les paragraphes/sauts de page `\f` en blocs documentaires.
3. **HTML / MHTML enregistré en `.doc` (`<html`, `<table`, `MIME-Version: ... quoted-printable`)** :
   - Décode le `quoted-printable` (`=0D=0A`, `=XX`), lit `<div style="mso-element:header">`, `<div style="mso-element:footer">`, les sauts `page-break-before:always` / `<hr>`, les `<h1>..<h3>`/`<p>`/`<li>` et les `<table>` avec `colspan`/`rowspan`/`bgcolor`/`background-color`.
4. **Word 2003 XML (`<w:wordDocument` / `<w:tbl`)** : parsing direct du flux XML WordprocessingML.
5. **RTF (`{\rtf`) ou texte structuré** : nettoyage des balises RTF (`\par`, `\tab`, `\row`, `\cell`, `\'xx`, `\uN`) et reconstruction des blocs/tables.
6. **Application du design (`applyDesignOptionToTables` / `resolveTablesForDesignMode`)** : applique `without-design`, `with-design` ou `auto` (préserve les fusions natives du fichier si présentes).

### 3.5 Flux d'EXPORT Word (`Word · Rapport (.doc)` vs `Word · Tables (.doc)`)
1. **`exportMissionStepReportToDoc` (`top_3_scripts_lies/missionStepDocReportExporter.ts`)** :
   - Normalise les tables avec `resolveTablesForDesignMode(normalizeWorkflowBaseTables(tables), designMode, designPreset)`.
   - Construit un document HTML5 + namespaces Office (`xmlns:o`, `xmlns:w`) + bloc XML conditionnel `<!--[if gte mso 9]><w:WordDocument><w:View>Print</w:View>...` pour forcer Word en **Mode Page (Print Layout)** dès l'ouverture.
   - Déclare `@page Section1` avec orientation **automatique** (`29.7cm 21cm` paysage si `maxCols >= 7`, sinon `21cm 29.7cm` portrait A4) et marges adaptatives.
   - Injecte les véritables en-têtes/pieds Word (`<div style="mso-element:header" id="h1">` et `<div style="mso-element:footer" id="f1">` avec champs dynamiques `<span style="mso-field-code:'PAGE'">` et `<span style="mso-field-code:'NUMPAGES'">`).
   - Restitue chaque bloc `heading` (H1 souligné en couleur thème, H2, H3), `paragraph` (justifié ou puce `&#8226;`), `page-break` (`page-break-before:always`), et `table` (avec `headerRows` multi-niveaux `colspan`/`rowspan`, `bodyMerges` du corps et couleurs de criticité `bgcolor` + `background-color`).
   - Encapsule avec BOM UTF-8 **`'\ufeff'`** pour garantir l'affichage des accents français sous Microsoft Word Windows/macOS, et télécharge `*_Rapport_[Design|Standard]_[Ref]_[Date].doc`.
2. **`exportMissionStepToDoc` (`composants_accessoires/utils/missionStepDocExporter.ts`)** :
   - Variante dédiée à l'export des **tables seules** (`Word · Tables (.doc)`), insérant un séparateur de paragraphe `tableSpacerHtml` entre deux tableaux consécutifs afin d'empêcher Word de fusionner deux balises `<table>` adjacentes.

### 3.6 Intégration TreeView (`RightSlidingMenu.tsx`) & Chat (`ChatLateralDocViewer.tsx`)
- **Menu contextuel TreeView (`RightSlidingMenu.tsx`)** :
  - Section **`Mission d'audit`** : `Importer étape mission` (`triggerStepReportDocImportFromMenu`, `triggerStepDocImportFromMenu`) et `Exporter étape mission` (`handleExportStepDocReportFromMenu`, `handleExportStepDocFromMenu`) pour **Standard** et **Avec [Modélisation design]**.
  - Après import `Word · Rapport`, `handleContextMenuStepReportDocChange` marque `targetNode.sqliteHasData = true` et appelle `openMissionStepPanel(updatedNode, 'document')` pour ouvrir instantanément la vue **Document Word**.
  - Clic sur un nœud document source (`node.nodeType === 'document'` hors étape) : ouvre le panneau approprié ou `MissionStepTableViewer` selon la nature SQLite du nœud.
- **Panneau latéral du Chat (`ChatLateralDocViewer.tsx`)** :
  - Monte `<MissionStepTableViewer embeddedInChat flushTop compactHeader initialViewMode={...} />`, affiche les boutons de bascule rapide `Tables` / `Document Word` et le bouton de téléchargement `.doc` (`exportMissionStepReportToDoc`) ainsi que le compteur de mots calculé par `countWordsInDocument`.

---

## 4. Points Critiques du Dossier de Résolution Problèmes & Erreurs à Éviter (Instructions 3 & 5)

### 4.1 Synthèse des dossiers de résolution / référence existants à la racine
1. **`/Doc dev projet source/`** (`01_STRUCTURE_DATABASE_SQLITE.md`, `02_SYSTEME_SAUVEGARDE_TABLES.md`, `03_ISOLATION_DONNEES_UTILISATEURS.md`, `04_STRUCTURE_MESSAGES_JSON.md`) :
   - Base `aionui.db` schéma **v17** (`PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`).
   - Isolation stricte par `user_id` (`users -> conversations -> messages`) + journalisation `audit_log`.
   - **Différence structurelle majeure avec `AIONUI_CLIENT`** : `[Projet annexe]` tourne sous Express + `node:sqlite` (`DatabaseSync`), alors que `AIONUI_CLIENT` est une application Electron où la base `better-sqlite3` vit dans `src/process/database/` et communique avec le renderer React via `ipcBridge` (`database.getConversationMessages`, `database.updateMessageContent`). De plus, dans `AIONUI_CLIENT`, les tableaux rendus dans les bulles de chat peuvent être encapsulés dans un **Shadow DOM** (`useTablePersistence.ts`), alors que `MissionStepTableViewer` rend son template Word A4 directement dans le DOM React.
2. **`/Doc import/export doc et excel/`** (`00_MEMO_ARCHITECTURE_ET_PERSISTANCE_SQL.md`, `01_GUIDE_IMPLEMENTATION_AGENT.md`, `02_PROMPT_AGENT_DE_CODE.md`) :
   - Définit les contrats d'UPSERT SQLite (`preserveExistingDocument`), la tolérance multi-formats par octets magiques, le maintien strict du mode `without-design` vs `with-design`, et la limite JSON `25mb`.

### 4.2 Pièges critiques spécifiques à `template doc word` à éviter dans `AIONUI_CLIENT`

1. **ÉCRASEMENT ACCIDENTEL DE `document_json` LORS DES SAUVEGARDES DE TABLES (`preserveExistingDocument`)**
   - **Erreur** : Sur `PUT /api/mission-steps/sqlite/:nodeId` ou `import-doc` / `import-excel`, passer `document = null` avec `preserveExistingDocument = false` (ou remplacer tout le record) détruit tous les titres `H1/H2/H3`, paragraphes et sauts de page saisis par l'auditeur dans la vue `Document Word` !
   - **Règle obligatoire** :
     - Mettre `preserveExistingDocument: true` pour `import-doc` (`Word · Tables`), `import-excel`, et toute édition de cellule (`updateStepTablesInSqlite`).
     - Utiliser `preserveExistingDocument: false` **UNIQUEMENT** pour `import-doc-report` (`Word · Rapport`), qui remplace légitimement le document narratif complet.
     - Toujours exécuter la migration idempotente `ALTER TABLE mission_step_tables ADD COLUMN document_json TEXT;` si la base `aionui.db` existante de `AIONUI_CLIENT` ne possède pas encore la colonne.

2. **DÉSYNCHRONISATION `tableId` / `tableIndex` ENTRE BLOCS DOCUMENT ET `tables_json`**
   - **Erreur** : Afficher `tables[block.tableIndex]` directement ou supprimer une table sans nettoyer `document.blocks` crée soit des tableaux fantômes vides, soit des tableaux perdus à l'export `.doc`.
   - **Règle obligatoire** : Toujours passer par `syncDocumentWithTables(doc, tables)` avant le rendu A4 (`paginateMissionStepDocument`), lors de l'ajout/suppression/réinitialisation de tables (`persistTables`), et avant l'export (`buildMissionStepDocReportHtml`).

3. **FIABILITÉ DES FICHIERS `.doc` / `.docx` RENOMMÉS (MAGIC BYTES VS EXTENSION)**
   - **Erreur** : Router `.doc` -> `word-extractor` et `.docx` -> `mammoth` uniquement selon l'extension du fichier. De nombreux exports Web/ERP ou LibreOffice ont l'extension `.doc` mais contiennent en réalité du HTML/MHTML, du Word 2003 XML, du RTF, voire un `.docx` ZIP renommé !
   - **Règle obligatoire** : Conserver l'inspection des **magic bytes** de `docReportMissionStepParser.ts` et `docMissionStepParser.ts` (`50 4B` ZIP/OOXML -> `D0 CF 11 E0` OLE2 -> `<html`/`<table`/MHTML Quoted-Printable -> `<w:tbl` Word XML -> `{\rtf` -> Texte).

4. **FUSION SILENCIEUSE DE DEUX TABLEAUX ADJACENTS DANS MICROSOFT WORD**
   - **Erreur** : Écrire `</table><table>` sans nœud intermédiaire dans le HTML exporté. Word fusionne alors les deux tableaux en un seul bloc bancal.
   - **Règle obligatoire** : Conserver `<p style="margin:0; padding:0; font-size:6pt; line-height:6pt;">&nbsp;</p>` (ou `tableSpacerHtml`) après chaque `</table>` dans `missionStepDocReportExporter.ts` et `missionStepDocExporter.ts`.

5. **ENCODAGE DES ACCENTS FRANÇAIS ET SÉCURITÉ XSS DANS L'EXPORT `.doc`**
   - **Erreur** : Oublier le BOM UTF-8 (`'\ufeff'`) ou injecter des valeurs de cellules/paragraphes non échappées dans le template HTML Word.
   - **Règle obligatoire** : Toujours préfixer le `Blob` par `'\ufeff'` (`type: 'application/msword;charset=utf-8'`) et systématiquement passer tout texte utilisateur (`headerText`, `footerText`, `block.text`, cellules, titre) dans `escapeHtml()`.

6. **LIMITE PAYLOAD BASE64 & RÉINITIALISATION `<input type="file">`**
   - **Erreur** : Garder la limite Express par défaut (`100kb`) fait échouer tout import `.docx` > 70 Ko en HTTP 413 (`PayloadTooLargeError`). Oublier `e.target.value = ''` empêche de ré-importer deux fois le même fichier corrigé.
   - **Règle obligatoire** : Configurer `limit: '25mb'` (ou passer le `ArrayBuffer` directement via `ipcBridge` dans Electron `AIONUI_CLIENT`) et réinitialiser `e.target.value = ''` dès lecture de `e.target.files?.[0]`.

7. **SURCHARGE DU MODE `without-design` PAR L'AUTO-DÉTECTION**
   - **Erreur** : Lancer les heuristiques de fusion `[Modélisation design]` même quand l'utilisateur a cliqué sur **Standard (`without-design`)**.
   - **Règle obligatoire** : Dans `resolveTablesForDesignMode`, si `mode === 'without-design'`, supprimer explicitement `headerRows` multi-niveaux et `bodyMerges` pour restituer une grille plate standard fidèle.

8. **TITRES H1/H2/H3 COUPÉS EN BAS DE PAGE A4**
   - **Erreur** : Paginer bloc par bloc sans regarder le bloc suivant laisse un titre `H1`/`H2` seul en bas de page A4 et à l'impression Word.
   - **Règle obligatoire** : Conserver à la fois le contrôle `neededWithFollower` dans `paginateMissionStepDocument` (aperçu React) **et** la règle CSS `page-break-after:avoid;` sur `<h1>`/`<h2>`/`<h3>` (export Word `.doc`).
