# Mémo d'Architecture — Composant `menu contextuel chat` (`menu.js` + `TemplateChatContextMenu.tsx`)

**Projet source (`[AIONUI CLIENT]`)** : Application E-audit / AionUi Client  
**Projet cible** : `Manuel formation interactif`  
**Composant cible (`[nom_composant]`)** : **`menu contextuel chat`** — Système dual de menus contextuels du chat composé de :
1. **Menu contextuel de base / avancé** (`public/scripts/menu.js` — `ContextualMenuManager`, Vanilla JS ES6).
2. **Menu contextuel Templates Doc & Multi-onglets** (`src/client/components/TemplateChatContextMenu.tsx` — React 19 + TypeScript + Tailwind CSS + Lucide).

Les deux menus basculent instantanément l'un vers l'autre sur la même table et cellule cible via le bouton **`Switch menu`** en conservant les coordonnées `(x, y)` et le contexte DOM.

---

## 1. Inventaire des Fichiers Copiés dans ce Dossier

```text
Doc Migration - Composant menu contextuel chat/
├── Memo_archirecture_composant_menu contextuel chat.md  <-- Ce document (Architecture, langages, interactions, erreurs à éviter)
│
├── composant_principal/                                 <-- [LES DEUX MENUS CONTEXTUELS DU CHAT]
│   ├── menu.js                                          <-- Menu contextuel principal/avancé (ContextualMenuManager v9.3, 8 137 lignes,
│   │                                                        14 sections accordéon + section Templates + bouton "Switch menu")
│   └── TemplateChatContextMenu.tsx                      <-- Menu contextuel Templates Doc & Multi-onglets (React/TS, bouton "Switch menu",
│                                                            actions rapides, Import/Export Standard/+Design/Intégral, Suppression)
│
├── top_3_scripts_lies/                                  <-- [TOP 3 DES SCRIPTS / COMPOSANTS LIÉS AU FONCTIONNEMENT]
│   ├── 1. missionTemplatesBridge.ts                     <-- Pont global window.eauditMissionTemplatesAPI (résolution DOM -> Case 52 /
│   │                                                        DocTemplate / PapierTravail / Markdown, Import/Export Word & Excel,
│   │                                                        Import/Export Intégral, Suppression simple & intégrale, Lead/Échantillonnage)
│   ├── 2. tablePersistence.ts                           <-- Moteur de persistance DOM/Shadow DOM -> Markdown/HTML -> API
│   │                                                        (findMessageContainer avec traversée Shadow DOM, serializeTableClean,
│   │                                                        replaceTablesInMessageContent, collectLeadBalance/Echantillonnage)
│   └── 3. MessageRenderer.tsx                           <-- Hôte de rendu du chat posant data-eaudit-message-id / data-message-id /
│                                                            .message-item et encapsulant les tableaux (TableToolbarWrapper) & accordéons
│
└── composants_accessoires/                              <-- [COMPOSANTS & SCRIPTS ACCESSOIRES INDISPENSABLES]
    ├── react_hosts/
    │   ├── App.tsx                                      <-- Montage de <TemplateChatContextMenu />, exposition window.XLSX,
    │   │                                                    window.claraverseSyncAPI et registerMissionTemplatesBridge(...)
    │   ├── TableToolbarWrapper.tsx                      <-- Enveloppe [data-eaudit-table="true"] autour des tables Markdown du chat
    │   ├── Case52AccordionRenderer.tsx                  <-- Accordéon multi-étapes (data-case52-accordion-id, data-case52-section-id,
    │   │                                                    couverture protégée + boutons suppression simple & intégrale)
    │   └── MissionStepTableViewer.tsx                   <-- Visualiseur Word/Excel multi-onglets (__DOC_TEMPLATE__) possédant son propre
    │                                                        menu contextuel interne + passerelle "Switch menu" vers openMenuAt()
    ├── scripts_publics_lies/
    │   ├── index.html                                   <-- Ordre exact de chargement <script defer> des scripts globaux
    │   ├── conso.js                                     <-- Processeur window.claraverseProcessor (copie/collage table, consolidation)
    │   ├── papier-travail-totalisation.js               <-- window.PapierTravailTotalisation (lignes de totalisation)
    │   ├── papier-travail-schema-calcul.js              <-- window.SchemaCalculManager (tables schéma de calcul)
    │   └── papier-travail-cross-ref-horizontale.js      <-- window.CrossRefHorizontaleManager (cross-références horizontales)
    ├── utils_et_exports/
    │   ├── api.ts                                       <-- chatApi.patchMessage & chatApi.deleteMessage (persistance serveur)
    │   ├── eAuditSqliteStore.ts                         <-- Parsing/import/export SQLite client, tablesToMarkdown, Word DOCX tables
    │   ├── missionStepsFormatData.ts                    <-- extractParsedTableFromDomElement, normalizeWorkflowBaseTables, templates Case 52
    │   ├── missionStepDocExporter.ts                    <-- Export Word · Tables (.doc)
    │   ├── missionStepDocReportExporter.ts              <-- Export Word · Rapport (.doc)
    │   ├── missionStepExcelExporter.ts                  <-- Export Excel (.xlsx) & Multi-onglets
    │   ├── auditReportExporter.ts                       <-- Export Rapport structuré & FRAP individuelle
    │   ├── tableDesignModeling.ts                       <-- Détection et résolution [Modélisation design]
    │   ├── leadBalanceEngine.ts                         <-- Contexte & export Lead Balance intégrale / Lead Sheet
    │   └── echantillonnageEngine.ts                     <-- Contexte & export Échantillonnage audit
    └── dossier_resolution_probleme/                     <-- Copie du dossier racine Doc_menu_contextuel/
        ├── INDEX.md
        ├── PROBLEMES_ET_SOLUTIONS.md
        ├── PROBLEMES_SOLUTIONS_EXHAUSTIF.md
        ├── SHADOW_DOM_FIX.md
        ├── RESOLUTION_PERSISTANCE.md
        └── MIGRATION_CLARAVERSE.md
```

---

## 2. Langages et Librairies Utilisés (Instruction 4)

### 2.1 Menu contextuel 1 — `menu.js` (`ContextualMenuManager`)
- **Langage** : JavaScript ES6+ Vanilla (`"use strict"`, IIFE auto-exécutée `(function () { ... })()`), sans étape de compilation TypeScript/JSX.
- **API & UI** : DOM natif (`document.createElement`, `MutationObserver`, `CustomEvent`, `e.composedPath()`), styles CSS inline + feuille `<style id="contextual-cell-styles-advanced">` injectée dynamiquement, icônes SVG inline (palette sombre alignée sur le menu Templates : `#0f172a`, `#020617`, `#1e293b`, `#334155`).
- **Modales sans blocage iframe** : Méthodes internes `askConfirm()`, `askPrompt()`, `showQuickNotification()`, `showAlert()` (aucun `window.alert`, `window.confirm`, `window.prompt`).
- **Librairies externes utilisées dynamiquement à l'exécution** :
  - `xlsx-republish` / `xlsx` exposée sur `window.XLSX` (avec fallback dynamique CDN `xlsx-js-style@1.2.0` ou `xlsx@0.18.5` si absent).
  - `mammoth@1.6.0` (chargement CDN fallback uniquement pour les méthodes legacy locales si `eauditMissionTemplatesAPI` n'est pas utilisé).

### 2.2 Menu contextuel 2 — `TemplateChatContextMenu.tsx`
- **Langage** : TypeScript (`^5.8.3`, JSX/TSX strict).
- **Framework UI** : React `^19.1.0` (composant fonctionnel avec hooks `useState`, `useEffect`, `useRef`).
- **Styling** : Tailwind CSS `^4.1.11` via `@tailwindcss/vite` (classes utilitaires sombres `bg-slate-900`, `border-slate-700`, `bg-slate-950`, `z-[15000]` pour le menu, `z-[25500]` pour le toast de chargement, `z-[26000]` pour la modale de confirmation).
- **Librairie d'icônes** : `lucide-react` `^0.577.0` (`ArrowDown`, `ArrowLeftRight`, `BookOpen`, `Check`, `ChevronRight`, `Copy`, `FileDown`, `FileSpreadsheet`, `FileText`, `FileUp`, `Layers`, `Loader2`, `Pencil`, `Table2`, `Trash2`, `X`).

### 2.3 Top 3 des scripts liés & écosystème TypeScript (`package.json`)

| Fichier / Couche | Langage & Librairies | Rôle dans le fonctionnement des menus |
|---|---|---|
| `missionTemplatesBridge.ts` | TypeScript, `exceljs` `^4.4.0`, `xlsx-republish` `^0.20.3`, `jszip` `^3.10.2`, `mammoth` `^1.13.0`, `cfb` `^1.2.2`, `word-extractor` `^1.0.4` | Implémente `window.eauditMissionTemplatesAPI` : import/export Word & Excel, routage `.doc` par défaut vs `.xlsx` multi-onglets, import/export intégral, suppression simple/intégrale, Lead Balance & Échantillonnage. |
| `tablePersistence.ts` | TypeScript, DOM API (`ShadowRoot`, `Node.DOCUMENT_FRAGMENT_NODE`, `fetch` `keepalive`) | Trouve le message hôte au travers du Shadow DOM, convertit les tableaux DOM en Markdown GFM ou HTML minifié nettoyé, et synchronise via `chatApi.patchMessage`. |
| `MessageRenderer.tsx` | TypeScript, React 19, `react-markdown` `^10.1.0`, `remark-gfm` `^4.0.1`, `remark-breaks` `^4.0.0`, `rehype-raw` `^7.0.0` | Rend les messages Markdown, HTML et paylods `__*` (`__CASE52_ACCORDION__`, `__DOC_TEMPLATE__`, `__PAPIER_TRAVAIL__`, etc.) avec les attributs DOM nécessaires à l'accroche des menus. |

---

## 3. Fonctionnement Détaillé dans l'Environnement Source (Instruction 3)

### 3.1 Cycle d'initialisation et de montage
1. **`index.html`** charge React (`/src/client/main.tsx` -> `App.tsx`) puis les scripts publics en `defer` dans cet ordre :
   - `/scripts/conso.js`
   - `/scripts/menu.js` (instancié sur `window.contextualMenuManager`, initialisé à `DOMContentLoaded + 100ms`)
   - `/scripts/LeadBalanceAutoTrigger.js`, `/scripts/EchantillonnageAutoTrigger.js`
   - `/scripts/papier-travail-schema-calcul.js`, `papier-travail-totalisation.js`, `papier-travail-cross-ref-horizontale.js`
   - `/scripts/aionui_flowise.js`
2. **`App.tsx`** monte deux passerelles globales dans un `useEffect` :
   - `window.XLSX = XLSX` (`xlsx-republish`).
   - `window.claraverseSyncAPI` (`getCurrentSessionId`, `getSavedConsolidation`, `saveConsolidation`, `forceSaveTable`, `notifyTableUpdate`, `saveAllTables`) relié au système de debounce (`120ms`) -> `persistMessageTablesToServer()` (`tablePersistence.ts`) et flush automatique sur `beforeunload`.
   - `registerMissionTemplatesBridge(...)` (`missionTemplatesBridge.ts`) qui publie `window.eauditMissionTemplatesAPI` avec accès aux refs fraîches `userRef`, `activeConvIdRef`, `conversationsRef`, `messagesRef` et aux callbacks React `replaceTemplateMessageContent`, `appendTemplateMessage`, `removeTemplateMessage`, `patchMessageMetadata`.
3. **`App.tsx`** rend `<TemplateChatContextMenu />` à la racine (portail fixe `z-[15000]`, toujours prêt à écouter l'événement `eaudit:switch-to-template-menu`).

### 3.2 Détection du clic droit et ciblage DOM (`menu.js`)
Dans `menu.js` (`ContextualMenuManager`), `attachEventListeners()` enregistre trois écouteurs globaux en **phase de capture (`true`)** :
1. **`contextmenu` (capture `true`)** :
   - Appelle `findTableFromEvent(e)` qui inspecte d'abord `e.composedPath()` (crucial pour traverser un éventuel Shadow DOM), puis `e.target.closest(...)`.
   - **Exclusions obligatoires** : ignore tout clic provenant de `#contextual-table-menu-advanced`, `.eaudit-modal-overlay`, ou `[data-mission-doc-viewer="true"]` (car `MissionStepTableViewer.tsx` gère son propre menu contextuel interne pour les vues `__DOC_TEMPLATE__`).
   - Appelle `isTableInChat(table)` qui remonte la chaîne DOM **y compris au-delà d'une frontière `ShadowRoot` (`parentNode.nodeType === Node.DOCUMENT_FRAGMENT_NODE` -> `parentNode.host`)** et retourne `true` si l'un des ancêtres possède :
     - `data-eaudit-message-id`, `data-message-id`, ou `data-eaudit-table`
     - OU l'une des classes `.message-item`, `.markdown-shadow-body`, `.markdown-body`, `.prose`.
   - Si valide : exécute `e.preventDefault(); e.stopPropagation();`, enregistre `this.activeCell`, `this.targetTable` et `this.activeCellPosition = { row, col }` via `handleCellClick()`, puis ouvre le menu à `(e.clientX, e.clientY)` via `showMenu()`.
2. **`click` (capture `true`)** : ferme le menu si le clic est en dehors de `#contextual-table-menu-advanced` ; sélectionne la cellule cliquée si dans une table du chat.
3. **`keydown`** : gère `Escape` (fermeture) et 22 raccourcis clavier (`Ctrl+E`, `Ctrl+Shift+↓/→`, `Ctrl+1..5`, `Ctrl+R/P/M/L/F`, `Ctrl+Shift+1..6/S/R/F/V/P`).

### 3.3 Mécanisme bidirectionnel `"Switch menu"` entre les deux menus
Les deux menus contextuels coopèrent sans se marcher dessus :

```text
  Clic droit sur table du chat
             │
             ▼
  ┌──────────────────────────────────────────────────────────┐
  │  MENU 1 : ContextualMenuManager (public/scripts/menu.js) │
  │  #contextual-table-menu-advanced (z-index: 15000)        │
  │  Bouton header [⇄ Switch menu] -> switchToTemplateMenu() │
  └──────────────────────────┬───────────────────────────────┘
                             │
     (A) Si ouvert depuis MissionStepTableViewer (onSwitchBack défini) :
         exécute onSwitchBack() -> réouvre le menu React du Viewer
                             │
     (B) Sinon (cas général dans le chat) :
         hideMenu() + window.dispatchEvent(new CustomEvent(
           "eaudit:switch-to-template-menu",
           { detail: { x, y, table, cell, row, col } }
         ))
                             ▼
  ┌──────────────────────────────────────────────────────────┐
  │  MENU 2 : TemplateChatContextMenu.tsx (React 19)         │
  │  Écoute window "eaudit:switch-to-template-menu"          │
  │  Bouton header [⇄ Switch menu] -> handleSwitchBackToBase │
  └──────────────────────────┬───────────────────────────────┘
                             │
         window.contextualMenuManager.openMenuAt({
           x, y, table, cell
         })
                             ▼
              Réouvre MENU 1 sur la même table/cellule
```

- En complément, `TemplateChatContextMenu.tsx` délègue ses actions rapides de lignes/cellules (`Activer l'édition rapide`, `Terminer l'édition`, `Insérer une ligne en dessous`, `Dupliquer cette ligne`, `Supprimer cette ligne`, `showQuickNotification`, `showAlert`) directement aux méthodes publiques de `window.contextualMenuManager` pour éviter toute duplication de logique DOM.
- Et réciproquement, `menu.js` délègue l'ensemble des imports/exports Word/Excel avancés, l'import/export intégral, la suppression simple/intégrale d'étapes, le Lead Balance intégral, l'Échantillonnage et les Rapports FRAP à `window.eauditMissionTemplatesAPI` (`missionTemplatesBridge.ts`).

### 3.4 Inventaire fonctionnel des deux menus

#### A. Menu 1 (`menu.js`) — 14 sections accordéon + bloc Templates
1. **Édition des cellules** : Activer/Désactiver `contentEditable` + sauvegarde sur `blur`/`input`/`keydown`.
2. **Lignes** : Insérer en dessous, Dupliquer, Supprimer, Vider toutes lignes, Coller depuis Excel (`navigator.clipboard`), Remplacer table depuis Excel.
3. **Colonnes** : Insérer à droite, Dupliquer, Vider colonne, Ajouter colonnes CTR, Ajouter colonnes de pointage, Supprimer colonne.
4. **Arithmétique** : Validation (`C=A+B`), Mouvement (`D=A+B-C`), Rapprochement (`C=A-B`), Séparation dates, Estimation (`C=A*B`).
5. **Évaluation des risques** : Matrice de criticité, Couleurs risques, Colonnes risques.
6. **Tables** : Créer tableau mission standard, Insérer table en dessous, Copier/Coller table en mémoire (`conso.js` ou `_menuCopiedTableData`), Supprimer la table.
7. **Excel (legacy + template)** : Import/Export Excel standard, colonnes test, multi-onglets, 1er onglet, Word legacy.
8. **Modélisation Pandas / n8n / Lead** : Pandas Agent (`127.0.0.1:5000`), Modélisation tables, Modélisation table n8n (webhook), Lead Balance (`processLeadBalanceFile`).
9. **Lead balance** : Export Lead balance intégrale, Export Lead sheet intégrale, Export Lead sheet (via `eauditMissionTemplatesAPI`).
10. **États Financiers SYSCOHADA** : Calcul États Financiers (`127.0.0.1:5000`), Import Balance Excel, Bilan, Compte de Résultat.
11. **Échantillonnage Audit** : Aléatoire, Systématique, Monétaire (MUS), Stratifié, Enregistrements fixes, Avec remise, Taille échantillon, Export Échantillonnage intégral & table.
12. **Analyse & Détection Fraude** : Doublons, Trous de séquence, Benford, Seuils suspects, Week-end, Montants ronds, Z-score, Changements brutaux.
13. **Rapports d'Audit** : Export Rapport Structuré, Synthèse FRAP, Rapport Provisoire, Rapport Final, FRAP Individuelle.
14. **Papier de travail** : Totalisation (Toggle/Actualiser/Supprimer via `PapierTravailTotalisation`), Schéma de calcul (`SchemaCalculManager`), Cross-réf horizontale (`CrossRefHorizontaleManager`).
15. **Bloc Templates (`createTemplatesSection()`)** :
    - Sous-menu **Importer étape mission** (désactivé si `isStepLocked()` est vrai) : `Word · Tables`, `Word · Rapport`, `Excel`, `Excel · Multi-onglets` (en *Standard* et *Avec [Modélisation design]*), et **`Import étape mission intégrale`** (multi-fichiers créant ou enrichissant un accordéon Case 52).
    - Sous-menu **Exporter étape mission** : mêmes 8 formats + **`Export étape mission intégrale`** (exporte chaque section de l'accordéon dans son format dédié : **`.doc` par défaut pour toute table, papier de travail, heatmap ou `[Modélisation design]`**, et **`.xlsx` uniquement pour les étapes multi-onglets Excel sans modélisation design**).
    - Actions destructives (désactivées si verrouillé, protégées par `askConfirm`) : **`Supprimer étape de mission`** et **`Suppression intégrale des étapes mission`** (supprime toutes les sections et laisse uniquement la section Couverture).

#### B. Menu 2 (`TemplateChatContextMenu.tsx`)
Conçu pour une ergonomie directe sur les étapes de mission et templates Doc/Multi-onglets :
- En-tête contextuel affichant `Templates · Ligne X` et `Colonne : ...` + bouton **`Switch menu`** -> retour vers `menu.js`.
- Actions rapides sur la table active (si non verrouillée) : édition rapide, terminer édition, insérer ligne, dupliquer ligne, supprimer ligne.
- Actions de copie presse-papiers : copier la cellule, copier la ligne (` | `), copier la table en Markdown (`extractParsedTableFromDomElement` + `tablesToMarkdown`).
- Sous-menus déroulants complets **`Importer étape mission`** (dont `Import étape mission intégrale` avec `<input multiple>`) et **`Exporter étape mission`** (dont `Export étape mission intégrale`).
- **`Supprimer étape de mission`** & **`Suppression intégrale des étapes mission`** avec boîte de dialogue modale React dédiée (`role="dialog"`).

### 3.5 Comment les modifications sont résolues et persistées
Deux pipelines coexistent selon la nature du message hôte :
1. **Tables Markdown / HTML classiques, Lead Balance & Échantillonnage (`tablePersistence.ts`)** :
   - `menu.js` appelle `syncWithDev()` -> `window.claraverseSyncAPI.forceSaveTable(table)`.
   - `App.tsx` déclenche avec un debounce de `120ms` `persistMessageTablesToServer()`.
   - `findMessageContainer(table)` traverse DOM + Shadow DOM jusqu'à `[data-eaudit-message-id]` / `[data-message-id]`.
   - `serializeTableClean(table)` clone la table, nettoie les attributs temporaires (`contenteditable`, `data-editable`, `contextual-active-cell`, lignes de totalisation temporaires), synchronise les valeurs live des `<select>`/`<input>`, puis produit du **HTML minifié** si la table contient des contrôles/styles/fusions (`colspan`/`rowspan`/`data-design-table`), ou du **Markdown GFM** sinon.
   - `replaceTablesInMessageContent()` reconstitue le message (tout en **refusant de toucher** aux messages commençant par `__`, protégés car ce sont des payloads JSON structurés).
   - Envoie `PATCH /api/conversations/:id/messages/:messageId` via `chatApi.patchMessage()`.
2. **Templates structurés & Accordéon Case 52 (`missionTemplatesBridge.ts`)** :
   - `resolveTargetContext(targetTable, deps)` identifie `messageId`, `case52SectionIndex` (via `[data-case52-section-index]` / `[data-case52-section-id]`), `isLocked` (`[data-step-locked="true"]` ou `msg.metadata?.locked`), et construit un `WorkflowTreeNode` virtuel.
   - Les imports (`importToTable`, `importMissionStepsIntegrale`), suppressions simples (`deleteMissionStep` : renumérotation séquentielle des sections Case 52 ou appel `DELETE /api/conversations/:id/messages/:messageId` si message autonome) et suppressions intégrales (`deleteAllMissionStepsIntegrale` : met `sections: []` en préservant `title`/couverture) mettent à jour **à la fois l'état React (`replaceMessageContent` / `appendMessage` / `removeMessage`) ET le serveur (`chatApi.patchMessage` / `chatApi.deleteMessage`)**.

---

## 4. Dossier de Résolution Problèmes & Erreurs Critiques à Éviter (Instructions 3 & 5)

Le dossier racine **`Doc_menu_contextuel/`** (copié dans `composants_accessoires/dossier_resolution_probleme/`) documente les problèmes majeurs rencontrés lors du portage vers AionUi. Voici **toutes les informations critiques et erreurs à éviter** lors de l'intégration dans `"Manuel formation interactif"` :

1. **Scripts externes 404 sous Electron-Vite / Build vs Dev** *(Doc_menu_contextuel/PROBLEMES_ET_SOLUTIONS.md §1)*
   - **Erreur** : Mettre `menu.js` dans `public/scripts/` sans vérifier si le serveur de dev (`electron-vite` ou Vite configuré autrement) sert `public/` en développement provoque des erreurs `404 Not Found` sur `/scripts/menu.js`.
   - **Solution dans `"Manuel formation interactif"`** : Vérifier que `public/scripts/` est bien servi en dev ET copié au build, **ou** importer/charger le script dans le bundler/index approprié, et toujours vérifier `window.contextualMenuManager` au montage.

2. **Barrière Shadow DOM (`.markdown-shadow-body`)** *(SHADOW_DOM_FIX.md & PROBLEMES_SOLUTIONS_EXHAUSTIF.md §1)*
   - **Erreur** : Utiliser `e.target.closest('table')` ou `table.closest('[data-message-id]')` échoue silencieusement si le moteur de rendu Markdown du chat encapsule les messages dans un `#shadow-root` (`e.target` est alors retargeté sur l'hôte shadow, et `closest()` s'arrête à la frontière du `ShadowRoot`).
   - **Solution obligatoire** :
     - Dans `menu.js` : utiliser **`e.composedPath()`** dans `findTableFromEvent(e)` pour trouver le vrai `<table>` et la vraie `<td>`/`<th>` à l'intérieur du Shadow DOM.
     - Dans `isTableInChat()` et `findMessageContainer()` : boucler manuellement sur `parentElement` et, lorsqu'il est `null`, tester `parentNode.nodeType === Node.DOCUMENT_FRAGMENT_NODE` pour sauter vers `parentNode.host`.

3. **Placement exact de `data-message-id` / `data-eaudit-message-id` et `[data-eaudit-table]`** *(RESOLUTION_PERSISTANCE.md)*
   - **Erreur** : Placer `data-message-id` à l'intérieur du composant Markdown ou sous le Shadow DOM empêche la persistance de relier la table à son message en base (`[TablePersistence] Could not find message container`).
   - **Solution obligatoire** : Placer `data-message-id={message.id}` et `data-eaudit-message-id={message.id}` sur le **wrapper externe `.message-item`** dans `MessageRenderer.tsx` (au-dessus de tout Shadow DOM / Markdown / Accordéon), et entourer les tables Markdown de `<div data-eaudit-table="true">` (`TableToolbarWrapper`).

4. **Phase de capture `contextmenu` obligatoire (éviter le menu natif navigateur/Electron)** *(PROBLEMES_SOLUTIONS_EXHAUSTIF.md §5.1)*
   - **Erreur** : Écouter `contextmenu` en phase de bubbling (`false`) ou utiliser `Ctrl+Click` laisse le menu contextuel natif d'Electron/navigateur ou d'autres handlers bloquer l'ouverture.
   - **Solution obligatoire** : Enregistrer `document.addEventListener("contextmenu", handler, true)` (**capture phase**) avec `e.preventDefault(); e.stopPropagation();`.

5. **Conflit entre les menus contextuels et tables internes**
   - **Erreur** : Laisser `menu.js` capturer les clics droits à l'intérieur de son propre menu, des modales, ou dans la visionneuse Word/Excel multi-onglets (`MissionStepTableViewer.tsx`), ou laisser `tablePersistence.ts` persister des tables accessoires (totalisation, schéma de calcul, widgets).
   - **Solution obligatoire** :
     - Exclure `#contextual-table-menu-advanced`, `.eaudit-modal-overlay`, `[data-mission-doc-viewer="true"]` dans `findTableFromEvent()`.
     - Exclure `.claraverse-conso-table`, `.claraverse-schema-calcul`, `.claraverse-cross-ref-horizontale`, `.local-excel-widget`, `.echantillonnage-accordion-mount` et les tables imbriquées dans `isPersistableTable()`.

6. **Ne JAMAIS écraser les messages structurés `__*` lors de la persistance DOM**
   - **Erreur** : Si `replaceTablesInMessageContent()` sérialise les tables DOM d'un message `__CASE52_ACCORDION__`, `__DOC_TEMPLATE__` ou `__PAPIER_TRAVAIL__`, il détruit tout le JSON de l'accordéon ou du document Word.
   - **Solution obligatoire** : Conserver la garde `if (originalContent.startsWith('__')) return originalContent;` dans `tablePersistence.ts`. Les messages `__*` passent exclusivement par `missionTemplatesBridge.ts` / `onUpdateMessageContent`.

7. **Séparateurs Markdown GFM & préservation HTML des tables complexes** *(TABLE_CONTEXT_MENU_FINAL.md & tablePersistence.ts)*
   - **Erreur** : Exporter une table avec `<select>`, `colspan`/`rowspan`, `[data-design-table]` ou styles de criticité vers du Markdown GFM détruit les listes déroulantes, fusions et couleurs ; à l'inverse, oublier la ligne `| --- | --- |` casse le rendu Markdown après rechargement.
   - **Solution obligatoire** : Conserver `tableNeedsHtmlPreservation(clone)` qui choisit HTML minifié (nettoyé de `contenteditable`, `contextual-active-cell`, `claraverse-totalisation-row`) pour les tables enrichies et Markdown GFM strict avec ligne séparateur pour les tables simples.

8. **Doubles écouteurs & fuites mémoire au démontage / re-render React** *(PROBLEMES_SOLUTIONS_EXHAUSTIF.md §5.3)*
   - **Erreur** : Réinitialiser `menu.js` ou `registerMissionTemplatesBridge` sans cleanup déclenche plusieurs sauvegardes simultanées ou plusieurs exécutions par clic.
   - **Solution obligatoire** : Appeler `cleanup()` sur `menu.js` (`beforeunload` + `this.initialized` guard) et retourner les fonctions de nettoyage des `useEffect` dans `App.tsx` et `TemplateChatContextMenu.tsx`.

9. **Blocage des dialogues natifs dans les iframes (`window.alert` / `window.confirm`)**
   - **Erreur** : Utiliser `alert()`, `confirm()` ou `prompt()` dans un environnement iframe ou WebView strict bloque ou annule silencieusement l'action (notamment lors des suppressions d'étapes).
   - **Solution obligatoire** : Toujours utiliser `askConfirm()` / `askPrompt()` / `showQuickNotification()` dans `menu.js` et la modale React `confirmDelete` dans `TemplateChatContextMenu.tsx`.

10. **Dépendances réseau/backend externes à adapter dans `"Manuel formation interactif"`**
    - **API de persistance chat** : Vérifier que le projet cible expose l'équivalent de `PATCH /api/conversations/:id/messages/:messageId` et `DELETE /api/conversations/:id/messages/:messageId` (ou un pont IPC Electron `database.updateMessageContent` / `deleteMessage` comme documenté dans `Doc_menu_contextuel/RESOLUTION_PERSISTANCE.md`) et les routes `/api/mission-steps/import-*` si les imports serveur sont activés.
    - **Services optionnels codés en dur dans `menu.js`** : Les actions `Modélisation Pandas` et `États Financiers SYSCOHADA` appellent `http://127.0.0.1:5000/*` et `Modélisation table n8n` appelle un webhook n8n ; adapter ces URLs ou masquer ces items si ces microservices ne sont pas déployés dans `"Manuel formation interactif"`.
    - **Export intégral & suppression intégrale** : Conserver les règles métier de `missionTemplatesBridge.ts` — tables/modélisation design en `.doc` par défaut, `.xlsx` réservé aux multi-onglets Excel sans design, et préservation obligatoire de la section Couverture (`sections: []`) lors de la suppression intégrale.
