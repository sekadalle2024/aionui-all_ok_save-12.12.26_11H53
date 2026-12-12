# Mémo Technique Exhaustif — Intégration JavaScript Frontend « Lead Balance » & Exports Menu Contextuel (`menu.js`)

**Statut** : Implémenté, compilé (`vite build`), linté (`eslint`) et validé sur des balances réelles `.xlsx` et `.xls` (Sage).  
**Public cible** : Tout agent de code ou ingénieur chargé de reprendre, corriger, déboguer ou faire évoluer le module **Lead Balance SYSCOHADA Révisé** et ses actions d'export dans le menu contextuel (`public/scripts/menu.js`) au sein d'`E-audit` / `AionUi`.

---

## 1. Vue d'ensemble et Objectif

Auparavant, le calcul comparatif des balances N / N-1 et leur ventilation par sections SYSCOHADA dépendaient d'un backend Python (`py_backend/pandas_lead.py` exposé sur `http://127.0.0.1:5000/lead-balance/process-excel`), tandis que `public/scripts/LeadBalanceAutoTrigger.js` reposait sur les anciens sélecteurs CSS de Claraverse.

Les travaux documentés ici ont réalisé une **refonte 100 % JavaScript/TypeScript côté navigateur** :

1. **Suppression totale de la dépendance Python pour Lead Balance** : création du moteur client `/src/client/utils/leadBalanceEngine.ts` utilisant **`xlsx-republish` (`^0.20.3`)** pour lire les classeurs `.xlsx` et `.xls` (legacy Sage) directement depuis `File` / `ArrayBuffer` / `Base64`, détecter automatiquement les colonnes, filtrer les lignes parasites et ventiler les comptes dans les **30 sections du plan SYSCOHADA Révisé**.
2. **Double mode d'exécution unifié** :
   - **Widget React dédié (`LocalExcelWidget.tsx`)** lorsque le chat reçoit le format `local_lead_balance` depuis le menu **Démarrer → Lead balance → Normal** (routé en interne par `server.ts` Case 21 via `SENTINEL_LEAD_BALANCE`, sans appel n8n ni Python).
   - **Exécution via scripts contextuels (`public/scripts/menu.js` `Ctrl+L` / `📊 Lead Balance` et `public/scripts/LeadBalanceAutoTrigger.js` V4.0)** : modernisés avec les sélecteurs AIONUI (`table.min-w-full`, `div.message-item`, `[data-eaudit-message-id]`), branchés sur `window.eauditMissionTemplatesAPI`, avec délégation automatique au `<input type="file">` du `LocalExcelWidget` s'il est déjà monté dans le message.
3. **Nouvelle section « Lead balance » dans le menu contextuel (`menu.js`)** avec trois exports Excel natifs générés via **`ExcelJS` (`^4.4.0`)** et stylés aux couleurs du thème actif (`workflowTheme.ts`) :
   - **`📑 Export Lead balance integrale`** : un seul fichier `.xlsx` contenant un onglet par section non vide, chaque onglet portant le nom de la section.
   - **`📂 Export Lead sheet integrale`** : autant de fichiers `.xlsx` séparés que de sections non vides (`<Nom_Section>.xlsx`), chacun avec un unique onglet portant le nom de la section.
   - **`📄 Export Lead sheet`** : un seul fichier `.xlsx` pour **une seule section** (auto-détectée si le clic droit a eu lieu dans une section `[data-lead-section-id]`, sinon sélectionnée via la modale applicative `askLeadSectionPicker`).

> **Note sur `py_backend/`** : le dossier `/py_backend/` (et notamment `py_backend/pandas_lead.py`) a été conservé à la racine du dépôt uniquement comme **référence historique** et pour ses fichiers Excel de test (`BALANCES_N_N1_N2.xlsx`, `P000 -BALANCE DEMO N_N-1_N-2.xls`). Aucune route frontend ne l'appelle pour Lead Balance. Ne pas modifier `/py_backend/`, `/Doc import export doc et excel/`, `/Doc_menu_contextuel/` ni `/Migration AIONUI/`.

---

## 2. Cartographie Complète des Fichiers

| Fichier | Rôle exact dans l'architecture Lead Balance JS |
|---|---|
| `/src/client/utils/leadBalanceEngine.ts` | Cœur métier (1758 lignes). Lecture `.xlsx`/`.xls` (`xlsx-republish`), détection en-têtes/colonnes, nettoyage montants FR/EN, filtrage pieds de page Sage, calcul N vs N-1, 30 sections `SYSCOHADA_SECTIONS`, générateur HTML accordéon, registre contextuel `__eauditLeadBalanceData`, extraction sections + fallback DOM, exports Excel `ExcelJS` (`exportLeadBalanceIntegraleExcel`, `exportLeadSheetIntegraleExcel`, `exportSingleLeadSheetExcel`) et export synthèse 4 onglets (`exportLeadBalanceToExcel`). |
| `/src/client/utils/missionTemplatesBridge.ts` | Passerelle globale `window.eauditMissionTemplatesAPI` (déclarée dans `App.tsx`). Expose au JS pur : `processLeadBalanceFile`, `processLeadBalanceBase64`, `exportLeadBalanceExcel`, `registerLeadBalanceContext`, `getLeadBalanceExportContext`, `exportLeadBalanceIntegrale`, `exportLeadSheetIntegrale`, `exportSingleLeadSheet`. |
| `/src/client/components/LocalExcelWidget.tsx` | Composant React monté pour `format === 'local_lead_balance'`. Affiche le sélecteur de fichier, les KPI de synthèse, les accordéons Bilan (Actif/Passif), Compte de Résultat (Charges/Produits) + les 3 cartes de synthèse (`common_accounts`, `only_n`, `only_n_1`). Enregistre automatiquement ses données via `registerLeadBalanceContext` et pose `data-lead-section-id` / `data-lead-section-title`. |
| `/src/client/components/MessageRenderer.tsx` | Rend les tableaux Markdown dans `TableToolbarWrapper` (`[data-eaudit-table="true"]`) et monte `<LocalExcelWidget format={format} />` lorsque `message.metadata?.format === 'local_lead_balance'`. |
| `/src/client/components/DemarrerMenu.tsx` | Entrée menu **Démarrer → Revue Analytique → Lead balance → Normal** (ligne ~1582) envoyant la commande `Lead_balance = Activate`. |
| `/server.ts` | Intercepte `Lead_balance = Activate` via `routeKey: 'lead_balance'` → `SENTINEL_LEAD_BALANCE` (`__INTERNAL__LEAD_BALANCE__`, Case 21, sans appel n8n). Retourne la table Markdown `\| Lead_balance \|` avec `metadata: { format: 'local_lead_balance', caseName, routeKey }`. |
| `/public/scripts/menu.js` | Ajoute la section `{ id: "lead-balance", title: "Lead balance", icon: "📊" }` dans `getMenuSections()` avec les 3 actions d'export (`exportLeadBalanceIntegrale`, `exportLeadSheetIntegrale`, `exportLeadSheet`) + `askLeadSectionPicker(sections)`. Met à jour `executeLeadBalance` (`Ctrl+L`) et `insertLeadBalanceResults` pour utiliser le moteur frontend JS sans backend Python. |
| `/public/scripts/LeadBalanceAutoTrigger.js` | Version `4.0.0` (AIONUI Pure Frontend JS). Scanne `table.min-w-full, table.min-w-full.border` (hors `.local-excel-widget`, `[data-eaudit-ignore]`, `.lead-balance-results`) pour repérer l'en-tête `Lead_balance`, délègue au `LocalExcelWidget` s'il existe dans le message, sinon calcule localement via `processLeadBalanceFile` et injecte `.lead-balance-results`. |
| `/index.html` | Charge `/scripts/menu.js` et `/scripts/LeadBalanceAutoTrigger.js` (avec `defer`) dans cet ordre après `/src/client/main.tsx`. |
| `/src/client/utils/tablePersistence.ts` | Exclut `.local-excel-widget` et `[data-eaudit-ignore]` dans `isPersistableTable()` (ligne 253) pour éviter que les tableaux internes des accordéons Lead Balance écrasent le contenu Markdown du message. |
| `/src/client/utils/workflowTheme.ts` | Fournit `getWorkflowTheme(loadSavedWorkflowTheme())` utilisé par `addLeadSectionWorksheet()` pour colorer les bannières et en-têtes Excel selon le thème actif. |
| `/src/client/utils/exportHelpers.ts` | Fournit `downloadBlob` et `sanitizeFilenameSegment`. |

### Dépendances NPM clés (`package.json`)
- `xlsx-republish`: `^0.20.3` — lecture tolérante des classeurs `.xlsx` **et `.xls` binaires** (BIFF8 Sage), ainsi que l'export rapide 4 onglets (`exportLeadBalanceToExcel`).
- `exceljs`: `^4.4.0` — génération des classeurs `.xlsx` stylés multi-onglets / mono-onglet des 3 exports de la section **« Lead balance »** (couleurs ARGB, bordures, fusions de titres, formats numériques `#,##0.00`, mise en page A4 paysage/portrait).

---

## 3. Architecture et Diagrammes de Flux

### 3.1 Flux 1 — Déclenchement nominal via « Démarrer » (`LocalExcelWidget` + `LeadBalanceAutoTrigger`)

```text
Utilisateur : Démarrer → Revue Analytique → Lead balance → Normal
  │  envoie "Lead_balance = Activate"
  ▼
server.ts (routeKey: 'lead_balance' -> SENTINEL_LEAD_BALANCE)
  │  retourne Markdown : | Lead_balance | + metadata: { format: 'local_lead_balance' }
  ▼
MessageRenderer.tsx (dans div.message-item[data-eaudit-message-id])
  ├─ 1. Rend la table Markdown déclencheur (table.min-w-full dans [data-eaudit-table="true"])
  └─ 2. Rend <LocalExcelWidget format="local_lead_balance" /> (.local-excel-widget)
          │
          ├─ Interaction directe : clic sur "Sélectionner Balance (.xlsx/.xls)"
          └─ Interaction table : clic sur cellule de la table "Lead_balance"
                └─> LeadBalanceAutoTrigger.js (V4.0) détecte .local-excel-widget input[type="file"]
                      et délègue via widgetInput.click()
                        │
                        ▼
LocalExcelWidget.handleFileChange() -> computeLeadBalanceFromFile(file) [leadBalanceEngine.ts]
  ├─ Met à jour l'état React (leadResult, accordéons SYSCOHADA + 3 synthèses)
  ├─ useEffect -> registerLeadBalanceContext(rootRef.current, leadResult.results, fileName)
  │     └─ Stocke __eauditLeadBalanceData sur .local-excel-widget, sur .message-item parent
  │        et dans latestLeadBalanceEntry (mémoire module)
  └─ Dispatche CustomEvent 'claraverse:lead-balance:success'
```

### 3.2 Flux 2 — Déclenchement alternatif via Menu Contextuel (`Ctrl+L`) ou Table Standalone

```text
Clic droit sur une table -> "Modélisation Pandas" -> "📊 Lead Balance (Ctrl+L)" [menu.js]
  └─> ContextualMenuManager.executeLeadBalance()
        └─> openFileDialogForLeadBalance() (.xlsx, .xls)
              └─> window.eauditMissionTemplatesAPI.processLeadBalanceFile(file)
                    └─> insertLeadBalanceResults(result.html, result.results, file.name)
                          ├─ Repère anchorEl = targetTable.closest('[data-eaudit-table="true"]') || targetTable
                          ├─ Supprime l'ancien .lead-balance-results du hostParent uniquement
                          ├─ Crée <div class="lead-balance-results" data-eaudit-ignore="true">
                          │     ├─ Bouton "📥 Exporter Excel (.xlsx)" -> exportLeadBalanceExcel(...)
                          │     └─ Accordéons HTML (generateLeadBalanceAccordionHtml)
                          │           avec attributs data-lead-section-id & data-lead-section-title
                          ├─ Insère via hostParent.insertBefore(container, anchorEl.nextSibling)
                          │     (sans toucher aux nœuds gérés par React)
                          └─ Appelle registerLeadBalanceContext(container, results, filename)
```

### 3.3 Flux 3 — Export par Sections depuis le Menu Contextuel (« Lead balance »)

```text
Clic droit sur N'IMPORTE QUEL tableau du message ou d'une section Lead Balance
  └─> ContextualMenuManager (section "Lead balance")
        │
        ├─ 1. "📑 Export Lead balance integrale" -> this.exportLeadBalanceIntegrale()
        │       └─> API.exportLeadBalanceIntegrale(this.targetTable)
        │             ├─ resolveLeadBalanceContext(targetTable, { includeCommonSummary: false })
        │             └─ exportLeadBalanceIntegraleExcel(...)
        │                   └─ 1 classeur ExcelJS (.xlsx) avec N onglets = N sections non vides
        │                      Chaque onglet nommé par sanitizeExcelTabName(section.name)
        │
        ├─ 2. "📂 Export Lead sheet integrale" -> this.exportLeadSheetIntegrale()
        │       └─> API.exportLeadSheetIntegrale(this.targetTable, onProgress)
        │             ├─ resolveLeadBalanceContext(targetTable, { includeCommonSummary: false })
        │             └─ exportLeadSheetIntegraleExcel(...)
        │                   └─ N classeurs ExcelJS séparés : <Nom_Section>.xlsx
        │                      Chaque fichier a 1 onglet nommé <Nom_Section> (délai 200ms entre fichiers)
        │
        └─ 3. "📄 Export Lead sheet" -> this.exportLeadSheet()
                ├─ API.getLeadBalanceExportContext(this.targetTable, { includeCommonSummary: true })
                ├─ Résolution de la section cible :
                │     ├─ Si clic droit dans une section ([data-lead-section-id] / .lead-syscohada-section
                │     │   / .lead-balance-accordion) -> sélection automatique de ctx.activeSectionId
                │     └─ Sinon (clic sur table externe / en-tête global) -> modale askLeadSectionPicker(ctx.sections)
                └─> API.exportSingleLeadSheet(this.targetTable, selectedSectionId)
                      └─ exportSingleLeadSheetExcel(section) -> 1 fichier <Nom_Section>.xlsx
                         avec 1 onglet nommé <Nom_Section>
```

---

## 4. Fonctionnement Interne du Moteur (`leadBalanceEngine.ts`)

### 4.1 Lecture Excel et Détection Dynamique des Colonnes
1. **`computeLeadBalanceFromArrayBuffer(buffer, filename)`** lit le classeur via `XLSX.read(buffer, { type: 'array' })` et exige au moins **2 onglets** :
   - **Onglet 0** (`sheetNames[0]`) : Balance **N** (période courante).
   - **Onglet 1** (`sheetNames[1]`) : Balance **N-1** (période précédente).
2. **`findHeaderRowIndex(rawRows)`** scanne les **15 premières lignes** de chaque onglet (certains exports comptables Sage / Ciel ont des lignes de titre société ou de période avant l'en-tête des colonnes).
3. **`detectBalanceColumnIndexes(headerRow)`** normalise chaque cellule avec `normalizeHeaderText` (suppression des espaces multiples, insécables `\u00A0`, `\u202F`, passage en minuscules — essentiel pour des en-têtes comme `"Solde       Débit"` fréquents dans les exports Sage) et identifie :
   - `numero` : contient `numéro`, `numero`, `compte` ou égal à `n°`.
   - `intitule` : contient `intitulé`, `intitule`, `libellé`, `libelle`.
   - `soldeDebit` / `soldeCredit` : contient `solde` + `débit`/`debit` ou `crédit`/`credit` (avec repli sur colonne exacte `débit`/`crédit` si absents).
   - `soldeNetFallback` : contient `solde` (utilisé si seules des colonnes de solde net existent).

### 4.2 Nettoyage Numérique et Filtrage des Lignes Parasites
- **`cleanBalanceNumber(value)`** gère indifféremment les formats numériques bruts, les chaînes avec séparateurs d'espaces / insécables, les formats français (`1 234 567,89` ou `1.234.567,89`) et anglo-saxons (`1,234,567.89`).
- **`processBalanceSheetRows(rawRows, periodName)`** calcule `Solde_Net = Solde_Debit - Solde_Credit` et filtre rigoureusement les lignes non comptables :
  - Valeurs vides, `'nan'`, `'null'`, `'undefined'`.
  - Lignes de totaux et pieds de page comptables (regex insensible à la casse) :
    ```regex
    /^(totaux?|total|sous[-\s]?totaux?|sous[-\s]?total|attention\b|regroupement\b|[eé]dition\b|imprim[eé]\b|page\s+\d)/i
    ```
    *(Correctif validé sur `P000 -BALANCE DEMO N_N-1_N-2.xls` qui contenait en pied de feuille les notices Sage « Attention vous avez demandé... » et « Regroupement auxiliaire... »).*
  - Garde-fou supplémentaire pour les phrases libres sans intitulé : `!intitule && numero.length > 24 && /\s/.test(numero)`.
  - Dédoublonnage conservant la première occurrence de chaque `Compte`.

### 4.3 Comparaison N vs N-1 et Classement SYSCOHADA Révisé
- Pour chaque compte présent en N et N-1 → **`common_accounts`** (`Ecart = Solde_N - Solde_N_1`, `Variation = ((Solde_N - Solde_N_1) / Math.abs(Solde_N_1)) * 100` ou `null` si `Solde_N_1 === 0 && Solde_N !== 0`).
- Comptes présents uniquement en N → **`only_n`** (Nouveaux).
- Comptes présents uniquement en N-1 → **`only_n_1`** (Supprimés).
- Tri numérique français sur le numéro de compte (`localeCompare('fr', { numeric: true })`).
- **30 sections SYSCOHADA (`SYSCOHADA_SECTIONS`)** filtrées par préfixes de compte (`filterAccountsBySyscohadaSection`) :
  - **Bilan - Actif (3)** : `actif_immobilise` (`20..27`), `actif_circulant` (`31..38, 41..48`), `tresorerie_actif` (`50..54, 57..58`).
  - **Bilan - Passif (6)** : `capitaux_propres` (`10..15`), `dettes_financieres` (`16..19`), `dettes_fournisseurs` (`40`), `dettes_fiscales_sociales` (`42..45`), `autres_dettes` (`46..48`), `tresorerie_passif` (`56`).
  - **Compte de Résultat - Charges (10)** : `achats_marchandises` (`60`) à `dotations_provisions` (`69`).
  - **Compte de Résultat - Produits (9)** : `ventes` (`70`) à `reprises_provisions` (`79`).
  - **HAO (2)** : `charges_hao` (`81, 83, 85, 87, 89`), `produits_hao` (`82, 84, 86, 88`).
  > **Note métier** : certains comptes de tiers (`42..48`) apparaissent par construction dans `actif_circulant` et dans `dettes_fiscales_sociales` / `autres_dettes` selon la convention historique du script Python `pandas_lead.py`, préservée à l'identique.

---

## 5. Registre Contextuel et Résolution des Sections

### 5.1 Pourquoi un Registre en Plus du DOM ?
Dans `LocalExcelWidget.tsx`, le rendu des tableaux de chaque section est **conditionnel** (`{isOpen && (<table>...</table>)}`). Si les accordéons sont fermés au moment où l'utilisateur demande **`Export Lead balance integrale`** ou **`Export Lead sheet integrale`**, un simple scraping du DOM ne trouverait aucune `<table>` dans les sections repliées.

### 5.2 Mécanisme de Résolution (`resolveLeadBalanceContext`)
1. **Enregistrement** : `registerLeadBalanceContext(containerEl, results, filename)` écrit un objet `{ results, filename, updatedAt }` dans la propriété non-visuelle `el.__eauditLeadBalanceData` :
   - sur `containerEl` (`.local-excel-widget` ou `.lead-balance-results`),
   - sur le conteneur de message parent (`[data-eaudit-message-id], [data-message-id], .message-item`),
   - et dans `latestLeadBalanceEntry` (dernier calcul effectué dans l'onglet).
2. **Détection de la section active** : à partir de `targetTable`, `resolveLeadBalanceContext` remonte à `targetTable.closest('[data-lead-section-id], .lead-syscohada-section, .lead-balance-accordion')` pour extraire `activeSectionId` et `activeSectionName`.
3. **Remontée des données** (`readEntryFromElement`) :
   - cherche `__eauditLeadBalanceData` sur `.local-excel-widget` / `.lead-balance-results` le plus proche,
   - sinon sur `.message-item` (ou un descendant `.local-excel-widget` / `.lead-balance-results` à l'intérieur du même message),
   - sinon sur `latestLeadBalanceEntry` (utile si l'utilisateur fait un clic droit sur une table du message qui a servi à déclencher le widget).
4. **Construction de `sections` (`extractLeadBalanceSections`)** :
   - Si `results` est trouvé : génère les sections à partir des 30 `SYSCOHADA_SECTIONS` non vides + `only_n` + `only_n_1`, et inclut `common_accounts` lorsque `includeCommonSummary` vaut `true` (`Export Lead sheet` ou clic droit direct dans la section `common_accounts`).
   - **Fallback DOM** (si `results === null`, par ex. accordéons HTML externes injectés manuellement) : parcourt `[data-lead-section-id], .lead-syscohada-section, .lead-balance-accordion` dans `containerEl` et parse chaque `<table>` via `parseTableElementToSectionTable`.

---

## 6. Détails des Exports Excel (`ExcelJS`)

### 6.1 Comportement des 3 Actions du Menu « Lead balance »
| Action (`menu.js`) | Méthode API | Option `includeCommonSummary` | Fichiers produits | Onglets produits |
|---|---|---|---|---|
| **📑 Export Lead balance integrale** | `exportLeadBalanceIntegrale(targetTable)` | `false` (sections SYSCOHADA + Nouveaux + Supprimés) | **1 fichier** : `Lead_balance_integrale_<source>_YYYY-MM-DD.xlsx` | **Multi-onglets** : 1 onglet par section non vide, nommé `<section.name>` |
| **📂 Export Lead sheet integrale** | `exportLeadSheetIntegrale(targetTable, onProgress)` | `false` | **N fichiers séparés** : `<section.name>.xlsx` (espacés de `200 ms`) | **1 onglet** par fichier, nommé `<section.name>` |
| **📄 Export Lead sheet** | `exportSingleLeadSheet(targetTable, sectionId)` | `true` (inclut `Comptes communs` dans la liste) | **1 fichier** : `<section.name>.xlsx` | **1 onglet**, nommé `<section.name>` |

*(L'action existante **`📥 Exporter Excel (.xlsx)`** sur le bandeau du widget / `.lead-balance-results` appelle quant à elle `exportLeadBalanceToExcel()`, qui produit un classeur de **4 onglets globaux** : `Synthèse SYSCOHADA`, `Comptes Communs`, `Nouveaux N`, `Supprimés N-1`.)*

### 6.2 Contraintes Excel & Mise en Forme (`addLeadSectionWorksheet`)
- **Noms d'onglets (`sanitizeExcelTabName`)** : supprime `[\\/?*[\]:]`, normalise les espaces, tronque à **31 caractères maximum** (limite stricte du format OOXML Excel) et dédoublonne de façon insensible à la casse (`(2)`, `(3)`...) via `usedNames: Set<string>`.
- **Noms de fichiers (`sanitizeExcelSectionFilename`)** : nettoie `[\\/:*?"<>|]` pour compatibilité Windows/macOS/Linux, conserve les accents et espaces lisibles (ex. `Achats et Variations de Stocks.xlsx`).
- **Téléchargements multiples (`exportLeadSheetIntegraleExcel`)** : utilise `downloadBlobRetained` (révocation différée de l'URL Blob à **`10 000 ms`**) et une pause de **`200 ms`** entre chaque fichier afin d'éviter le blocage/annulation des téléchargements consécutifs par Chromium/Electron.
- **Charte visuelle** : lit le thème actif via `getWorkflowTheme(loadSavedWorkflowTheme())` (`tableHeadBg`, `tableHeadText`, `tableHeadDivider`), formate les nombres en `#,##0.00`, colore `Écart` en vert (`FF15803D`) ou rouge (`FFB91C1C`), applique zébrage alterné, ligne `TOTAL` grasse avec bordure `medium`, largeur de colonnes auto-calculée (12 à 48) et orientation auto (`landscape` si ≥ 5 colonnes).

---

## 7. Contrats d'API (`window.eauditMissionTemplatesAPI`)

Déclarée dans `/src/client/utils/missionTemplatesBridge.ts` et attachée à `window` dans `/src/client/App.tsx` :

```ts
processLeadBalanceFile(file: File): Promise<LeadBalanceComputationResult>
processLeadBalanceBase64(fileBase64: string, filename?: string): Promise<LeadBalanceComputationResult>
exportLeadBalanceExcel(results: LeadBalanceResults, sourceFilename?: string): string

registerLeadBalanceContext(
  containerEl: HTMLElement | null | undefined,
  results: LeadBalanceResults,
  filename?: string
): void

getLeadBalanceExportContext(
  targetTable?: HTMLTableElement | null,
  options?: { includeCommonSummary?: boolean }
): ResolvedLeadBalanceContext

exportLeadBalanceIntegrale(targetTable?: HTMLTableElement | null): Promise<{ filename: string; sheetCount: number }>
exportLeadSheetIntegrale(
  targetTable?: HTMLTableElement | null,
  onProgress?: (index: number, total: number, sectionName: string) => void
): Promise<{ fileCount: number; filenames: string[] }>
exportSingleLeadSheet(
  targetTable?: HTMLTableElement | null,
  sectionId?: string
): Promise<{ filename: string; sheetName: string }>
```

**Événement DOM émis après chaque calcul réussi** :
```js
document.dispatchEvent(new CustomEvent('claraverse:lead-balance:success', {
  detail: { filename, timestamp, results }
}));
```

---

## 8. Règles Critiques & Pièges à Éviter pour la Relève

1. **Ne jamais réécrire `parentDiv.innerHTML` autour d'un composant React** : `MessageRenderer` rend les tables Markdown et `<LocalExcelWidget />` dans React. Toujours insérer `.lead-balance-results` via `hostParent.insertBefore(container, anchorEl.nextSibling)` avec `anchorEl = targetTable.closest('[data-eaudit-table="true"]') || targetTable`.
2. **Marquage `data-eaudit-ignore="true"` obligatoire** sur tout conteneur HTML injecté (`.lead-balance-results`) et maintien de `.local-excel-widget` dans `isPersistableTable()` (`src/client/utils/tablePersistence.ts`), sans quoi l'auto-sauvegarde des tables sérialiserait les 30 tableaux SYSCOHADA dans le texte Markdown du message.
3. **Conserver `data-lead-section-id` et `data-lead-section-title`** sur chaque bloc de section (dans `LocalExcelWidget.tsx` ET `generateLeadBalanceAccordionHtml()`), sinon `exportLeadSheet()` ne pourra pas auto-détecter la section lors d'un clic droit direct sur un tableau de section.
4. **Ne pas utiliser `window.alert` / `window.confirm` / `window.prompt`** (bloqués en contexte iframe / AI Studio). Utiliser la modale DOM `this.askLeadSectionPicker(sections)` et `this.showAlert` / `this.showQuickNotification` dans `menu.js`.
5. **Conserver `xlsx-republish` pour le parsing d'entrée** : `ExcelJS` ne lit pas les anciens fichiers binaires `.xls` (BIFF8 Sage). Le couple **`xlsx-republish` (lecture `.xlsx` + `.xls`) + `ExcelJS` (écriture `.xlsx` stylée)** est intentionnel et complémentaire.
6. **Sélecteurs AIONUI dans `LeadBalanceAutoTrigger.js`** : le DOM des messages utilise `.message-item` / `[data-eaudit-message-id]` et `table.min-w-full`. Si `MessageRenderer.tsx` modifie ses classes de table, mettre à jour `CONFIG.SELECTORS` dans `LeadBalanceAutoTrigger.js` et le garde-fou `.closest('.local-excel-widget, [data-eaudit-ignore], .lead-balance-results')`.
7. **Chargement synchrone/différé dans `index.html`** : `LeadBalanceAutoTrigger.js` s'appuie sur `window.eauditMissionTemplatesAPI` enregistré au montage d'`App.tsx`. Les appels sont donc effectués uniquement au clic utilisateur (jamais au top-level d'initialisation).

---

## 9. Validation & Commandes de Vérification

### 9.1 Fichiers de test disponibles dans `/py_backend/`
- `py_backend/BALANCES_N_N1_N2.xlsx` : balance `.xlsx` multi-onglets standard (`2024` vs `2023`, 223 comptes communs, 27 sections SYSCOHADA actives).
- `py_backend/P000 -BALANCE DEMO N_N-1_N-2.xls` : balance Sage `.xls` binaire avec en-têtes décalés, espaces multiples dans les titres de colonnes (`Solde    Débit`) et lignes de pied de page textuelles (`Attention...`, `Regroupement...`).

### 9.2 Commandes de contrôle qualité après toute modification
```bash
# 1. Vérification syntaxique des scripts Vanilla JS
node --check public/scripts/menu.js
node --check public/scripts/LeadBalanceAutoTrigger.js

# 2. Vérification TypeScript stricte
npx tsc --noEmit

# 3. Linter + Prettier (doit passer sans erreur)
npm run lint

# 4. Build de production Vite
npm run build
```

### 9.3 Smoke-test rapide du moteur et des exports ExcelJS (`tsx`)
Exécuter un script temporaire avec `npx tsx` important `computeLeadBalanceFromArrayBuffer`, `extractLeadBalanceSections`, `exportLeadBalanceIntegraleExcel`, `exportSingleLeadSheetExcel` et `exportLeadSheetIntegraleExcel` sur les deux fichiers témoins (en bouchonnant uniquement `document.createElement`, `URL.createObjectURL` et `URL.revokeObjectURL` — **sans écraser `globalThis.URL`** requis par Node/tsx), puis relire les buffers générés avec `ExcelJS` pour vérifier le nombre d'onglets et la limite ≤ 31 caractères des noms de feuilles.
