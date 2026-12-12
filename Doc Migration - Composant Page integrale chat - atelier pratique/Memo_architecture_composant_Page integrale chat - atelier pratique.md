# MÉMO D'ARCHITECTURE & GUIDE DE MIGRATION — COMPOSANT `Page integrale chat - atelier pratique`

> **Nom du composant demandé** : `Page integrale chat - atelier pratique`  
> **Composant principal réel dans `ONBOARDING CLIENT`** : `src/components/CommandExecutionView.tsx` (onglet **« Exécution de la commande »**)  
> **Projet source** : `ONBOARDING CLIENT` (codebase active — poste source `H:`)  
> **Projet cible prévu** : `Manuel formation interactif` (`G:`)  
> **Date d'extraction** : 06 Décembre 2026

---

## 1. Description & Rôle Central du Composant

**`Page integrale chat - atelier pratique`** (`CommandExecutionView.tsx`) est la **page intégrale de poste de travail d'exécution des commandes E-Audit**. Elle transforme les commandes structurées (issues du parcours d'onboarding, d'un module de formation, ou sélectionnées via le menu `Démarrer`) en tables, documents et accordéons interactifs via les workflows n8n Cloud (`https://2dl3ntnj.rpcld.co/webhook/*`).

Dans l'interface affichée en front-end (voir capture de référence `ATELIER_PRATIQUE_1b662ecd.png`), la page est structurée en **3 parties complémentaires** :

1. **Partie 1 (`1/4` gauche — Panneau « Commandes à exécuter »)** :
   - Affiche les cartes de commandes préparées (`commands: GeneratedCommand[]`) avec leur titre, leur texte complet en police monospace et deux actions immédiates :
     - **`Copier`** (presse-papier)
     - **`Coller`** (injecte directement la commande dans le `<textarea>` de la zone de chat et place le focus).
2. **Partie 2 (`1/4` bas droite — Zone de saisie & Menu `Démarrer`)** :
   - `<textarea>` multi-lignes (`Entrée` envoie la commande, `Shift+Entrée` insère un saut de ligne).
   - Bouton **`Démarrer`** (`DemarrerMenu.tsx`) : catalogue hiérarchique complet de **11 suites logicielles E-Audit**, **29 phases**, **72 étapes**, **50 cycles**, **156 tests** et **903 modes** qui formate automatiquement les lignes `[Clé] = Valeur` avec des puces `- [...]` avant injection.
   - Bouton **`Envoyer`** qui déclenche `POST /api/n8n/execute`.
3. **Partie 3 (`2/4` haut droite — Fil de discussion, `ScreenSelector` & Tables modélisées)** :
   - Barre d'en-tête avec **`ScreenSelector`** (`Wide screen`, `Middle screen`, `Normal screen`) et bouton **`Effacer`**.
   - Fil conversationnel affichant :
     - Les messages utilisateur (bulles `#7B1E3A`).
     - Les réponses assistant via **`MarkdownMessage.tsx`** (mémoïsé par `React.memo`), prenant en charge :
       - Les **5 types de formatage n8n (`Formatage data` Types 1–5)** et les tableaux HTML multi-niveaux `[Modélisation design]` (`colspan` / `rowspan`).
       - Les **5 types d'accordéons interactifs** (`CiaAccordionRenderer`, `CiaMethodoAccordionRenderer`, `CiaQcmAccordionRenderer`).
       - La barre **`Menu Table`** au-dessus de chaque tableau (`Menu Table`, `Copier`, `CSV`, `Excel`) reliée au menu contextuel complet **`public/menu.js`** (clic droit natif + bouton `Menu Table` pour CRUD cellules/lignes/colonnes, import/export Excel/Word).

---

## 2. Langage, Runtime & Librairies Utilisées

### Langages
- **TypeScript (`.tsx` / `.ts`)** : l'ensemble de l'interface React (`CommandExecutionView.tsx`, `DemarrerMenu.tsx`, `MarkdownMessage.tsx`, `ScreenSelector.tsx`, `screenManager.ts`) et du serveur proxy/routeur (`server.ts`, `server/n8nExecutionService.ts`).
- **JavaScript Vanilla (`.js`)** : script DOM natif `public/menu.js` (`ContextualMenuManager` V9.3) chargé globalement pour le menu contextuel sur les tables.
- **CSS (Tailwind CSS v4 + règles `.prose` / `.eaudit-design-table`)** : dans `src/index.css`.

### Stack & Dépendances exactes (`package.json`)
| Couche | Librairie / Version | Rôle dans le composant |
|--------|---------------------|------------------------|
| **Framework UI** | `react` (`^19.0.1`), `react-dom` (`^19.0.1`) | Composants fonctionnels, hooks (`useState`, `useRef`, `useEffect`), `ReactDOM.createPortal` (`DemarrerMenu`), `React.memo` (`MarkdownMessage`) |
| **Icônes UI** | `lucide-react` (`^0.546.0`) | Icônes du chat (`Send`, `Copy`, `Check`, `Trash2`, `ArrowDownToLine`, `Monitor`, `Play`, etc.) |
| **Rendu Markdown & HTML** | `react-markdown` (`^10.1.0`), `remark-gfm` (`^4.0.1`), `remark-breaks` (`^4.0.0`), `rehype-raw` (`^7.0.0`) | Rendu des tables GFM, sauts de ligne et tables HTML `colspan`/`rowspan` (`Modélisation design`) |
| **Export & Import Excel** | `xlsx` (`^0.18.5`) | Export Excel dans `InteractiveTable` et exposition globale `window.XLSX` dans `main.tsx` pour `public/menu.js` |
| **Styling** | `tailwindcss` (`^4.3.3`), `@tailwindcss/vite` (`^4.3.3`) | Classes utilitaires, dark mode `@custom-variant dark`, styles `.prose` et `.eaudit-cell-risk-*` |
| **Backend Proxy & Routeur** | `express` (`^4.21.2`), `tsx` (`^4.21.0`), `dotenv` (`^17.2.3`) | Serveur port `3000`, route `POST /api/n8n/execute`, évitement CORS navigateur, timeout 5 min |
| **Menu contextuel DOM** | `public/menu.js` (ClaraVerse V9.3) | Opérations CRUD cellules/lignes/colonnes, tri, fusion, coloration, import/export Excel/Word |

> **Remarque importante par rapport aux anciens dépôts ClaraVerse / AIONUI** : Dans `ONBOARDING CLIENT`, la librairie UI `@arco-design/web-react` et l'ancien service client `claraApiService.ts` (dépendant d'Electron/IPC) ont été **remplacés** par des composants React 19 + Tailwind purs côté front-end (`CommandExecutionView.tsx` + `MarkdownMessage.tsx`) et un service serveur propre sans dépendances Electron (`server/n8nExecutionService.ts`), appelé via `fetch('/api/n8n/execute')`.

---

## 3. Contenu du Dossier `Doc Migration - Composant Page integrale chat - atelier pratique`

```text
Doc Migration - Composant Page integrale chat - atelier pratique/
├── Composants/
│   ├── CommandExecutionView.tsx         # [COMPOSANT PRINCIPAL] Page intégrale 3 parties (Atelier pratique)
│   ├── DemarrerMenu.tsx                 # [TOP 1 LIÉ] Menu Démarrer complet (11 logiciels, 903 modes + Portal)
│   ├── MarkdownMessage.tsx              # [TOP 2 LIÉ] Parseur Markdown/HTML/Accordéons + InteractiveTable
│   ├── ScreenSelector.tsx               # [TOP 3a LIÉ] Bouton & menu Wide / Middle / Normal screen
│   ├── screenManager.ts                 # [TOP 3b LIÉ] MutationObserver + CSS --clara-target-width
│   ├── CiaAccordionRenderer.tsx         # Sous-composant accordéon __CIA_ACCORDION__ & __GUIDE_COMMANDES__
│   ├── CiaMethodoAccordionRenderer.tsx  # Sous-composant accordéon __CIA_METHODO__ & __METHODO_REVISION__
│   ├── CiaQcmAccordionRenderer.tsx      # Sous-composant accordéon QCM interactif __CIA_QCM_ACCORDION__
│   ├── BrandMark.tsx                    # Avatar rond du assistant / logo de marque
│   ├── commandGenerator.ts              # Interface GeneratedCommand & utilitaires de chaîne de commandes
│   ├── index.css                        # Styles .prose, .eaudit-design-table, .eaudit-cell-risk-*, .contextual-active-cell
│   └── main.tsx                         # Point d'entrée exposant window.XLSX = XLSX
├── Server/
│   ├── n8nExecutionService.ts           # [SCRIPT SERVEUR CLÉ] Routeur Cases 1–51 + Normaliseur Types 1–5 (ex-claraApiService)
│   └── server.ts                        # Serveur Express + Vite exposant POST /api/n8n/execute
├── Public/
│   ├── menu.js                          # Script natif ContextualMenuManager V9.3 (clic droit sur .prose table)
│   └── index.html                       # Chargement de <script src="/menu.js" defer></script>
├── Memo_architecture_composant_Page integrale chat - atelier pratique.md  # Le présent mémo
└── Doc_resolution_problemes_Page integrale chat - atelier pratique.md     # Dossier de résolution & pièges critiques
```

---

## 4. Fonctionnement Détaillé dans l'Environnement Source (`ONBOARDING CLIENT`)

### 4.1. Contrat d'interface (`CommandExecutionViewProps`)

`App.tsx` monte `CommandExecutionView` avec 4 props :

```ts
interface CommandExecutionViewProps {
  commands: GeneratedCommand[]; // Liste des commandes pré-calculées (panneau gauche)
  n8nBaseUrl: string;           // Ex: "https://2dl3ntnj.rpcld.co"
  isDark: boolean;              // Thème clair/sombre propagé aux accordéons CIA
  onBackToCommands: () => void; // Callback du bouton "Retour"
}
```

Où `GeneratedCommand` (dans `commandGenerator.ts`) vaut :
```ts
export interface GeneratedCommand {
  stepId: string;
  title: string;
  commandText: string;
  rationale?: string;
}
```

### 4.2. Persistance du DOM lors du changement d'onglets (Pattern critique)

Dans `App.tsx`, `CommandExecutionView` **n'est pas démonté** quand l'utilisateur change d'onglet :

```tsx
<div className={activeTab === 'execution' ? '' : 'hidden'}>
  <CommandExecutionView ... />
</div>
```

Pourquoi ?
- L'historique de discussion (`messages`), la saisie en cours (`input`) et **surtout les modifications DOM effectuées par `public/menu.js`** (édition de cellules `contentEditable`, ajout/suppression de lignes ou colonnes, import Excel) sont conservés intacts entre les changements d'onglets.
- En complément, `MarkdownMessage` est enveloppé dans `React.memo(MarkdownMessageInner, (prev, next) => prev.content === next.content && prev.isDark === next.isDark)`, ce qui empêche React de réécraser les tableaux déjà modifiés dans le DOM par `menu.js` lorsque de nouveaux messages arrivent.

### 4.3. Flux d'exécution complet d'une commande

1. **Composition de la commande** :
   - Soit l'utilisateur clique sur **`Coller`** dans la Partie 1 (`handleInsertCommand(step.commandText)`).
   - Soit l'utilisateur ouvre **`Démarrer`** (`DemarrerMenu.tsx`) → sélectionne `Logiciel` → `Phase` → `Étape` (ou `Cycle -> Test`) → `Mode`. `SubMenuPortal` s'ouvre via `ReactDOM.createPortal(..., document.body)` (`z-index: 9999`), applique `formatCommandWithBullets()` et appelle `onInsertCommand(finalCommand)`.
2. **Envoi (`handleSend`)** :
   - Ajoute immédiatement le message utilisateur (`ExecutionChatMessage`) à `messages`, vide `input`, passe `sending = true`.
   - Appelle le proxy backend :
     ```ts
     fetch('/api/n8n/execute', {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({ message: text, baseUrl: n8nBaseUrl }),
     })
     ```
3. **Routage & Exécution Backend (`server.ts` → `server/n8nExecutionService.ts`)** :
   - `getN8nEndpointWithInfo(message, customBase)` inspecte la commande selon l'ordre de priorité **Cases 1 à 51** :
     - **Sentinelles locales sans HTTP** : `Case 8` (`Notification` si absence de `Command`/`/`), `Case 21` (`Lead_balance`), `Case 24` (`Etat fin`), `Cases 35–43` (`Template_table_*`), `Case 44` (`Editeur`), `Case 50` (`Data analyst`).
     - **Endpoints Cloud n8n** (`https://2dl3ntnj.rpcld.co/webhook/...`) : `cia_cours_gemini`, `qcm_cia_gemini`, `synthese_cia_gemini`, `methodo_audit`, `methodo_revision`, `guide_des_commandes`, `modelisation_designer` (Case 51), `template` (Case 49 / Case 1 défaut), `leadsheet`, `revue_analytique`, `plan_audit`, `cartographie`, etc.
   - `executeN8nCommand()` appelle n8n via `fetch` avec un **`AbortController` de 5 minutes (`300 000 ms`)**, décode la réponse en **UTF-8 explicite** via `TextDecoder('utf-8')` sur `arrayBuffer()`, puis lance **`normalizeN8nResponse()`**.
4. **Normalisation multi-formats (`normalizeN8nResponse`)** :
   - Déballe `response.body[0].data`, nettoie `` `json `` / ```` ```json ```` dans `[{ output }]`.
   - Convertit vers :
     - **Marqueurs accordéons préfixés** : `__CIA_QCM_ACCORDION__`, `__CIA_METHODO_ACCORDION__`, `__CIA_ACCORDION__`, `__METHODO_REVISION_ACCORDION__`, `__GUIDE_COMMANDES_ACCORDION__`.
     - **Tables HTML `[Modélisation design]` (Type 4 / Case 51)** : `<table class="eaudit-design-table" data-design-table="true">` avec `colspan`/`rowspan` et classes `.eaudit-cell-risk-high` / `med` / `low`.
     - **Markdown GFM multi-tables (Types 1, 2, 3, 5)** : tables de synthèse, FRAP à 6 tables, documents multi-pages structurés.
5. **Restitution Front-End (`MarkdownMessage.tsx` + `ScreenSelector.tsx` + `public/menu.js`)** :
   - Si le contenu commence par un marqueur `__*_ACCORDION__`, `MarkdownMessage` délègue au renderer React dédié (`CiaAccordionRenderer`, `CiaMethodoAccordionRenderer` ou `CiaQcmAccordionRenderer`).
   - Sinon, `ReactMarkdown` (`remarkGfm`, `remarkBreaks`, `rehypeRaw`) rend le contenu dans un conteneur `.prose` et remplace toute balise `<table>` par **`InteractiveTable`** (`eaudit-table-card`).
   - `InteractiveTable` fournit la barre d'actions (`Menu Table`, `Copier`, `CSV`, `Excel`) et déclenche un événement `MouseEvent('contextmenu', { bubbles: true })` au clic sur **`Menu Table`** pour ouvrir `public/menu.js`.
   - `screenManager.ts` observe les ajouts de `<table>` dans le DOM (via `MutationObserver`) et ajuste dynamiquement `--clara-target-width` sur les éléments marqués `data-widescreen-target="container" | "bubble" | "bubble-inner"`.

---

## 5. Interactions Clés & Prérequis d'Intégration dans `Manuel formation interactif` (`G:`)

### 5.1. Côté HTML & Point d'entrée Front-End
1. Charger `/menu.js` dans `index.html` :
   ```html
   <script src="/menu.js" defer></script>
   ```
2. Exposer `window.XLSX` dans `main.tsx` (évite tout appel CDN externe de SheetJS dans `menu.js`) :
   ```ts
   import * as XLSX from 'xlsx';
   (window as unknown as { XLSX?: typeof XLSX }).XLSX = XLSX;
   ```
3. Conserver les attributs DOM ciblés par `screenManager.ts` dans `CommandExecutionView.tsx` :
   - `data-widescreen-target="container"` sur le wrapper du fil de messages
   - `data-widescreen-target="bubble"` sur la colonne de la bulle assistant
   - `data-widescreen-target="bubble-inner"` sur la carte interne de la bulle assistant
   - Un conteneur parent scrollant portant la classe `.flex-1.overflow-y-auto` (ciblé par les sélecteurs CSS de `screenManager.ts`).

### 5.2. Côté CSS (`index.css`)
- Conserver les styles `.prose`, `.prose table`, `.eaudit-design-table`, `.eaudit-cell-risk-high/med/low`, et **impérativement** :
  ```css
  .dark .contextual-active-cell {
    color: #18181b !important;
  }
  ```
  *(Sans cette règle, la cellule sélectionnée par `public/menu.js` sur fond clair devient illisible en mode sombre.)*

### 5.3. Côté Layout (`DemarrerMenu` & `Overflow`)
- La `<section>` de la Partie 2 (contenant `<textarea>` + `<DemarrerMenu />`) **ne doit jamais porter `overflow-hidden`**, car `DemarrerMenu` s'ouvre vers le haut (`bottom-full mb-2`).
- Le sous-menu des modes (`SubMenuPortal`) utilise `ReactDOM.createPortal(..., document.body)` avec `z-index: 9999` : vérifier que l'application cible `Manuel formation interactif` n'a pas de modale ou couche supérieure bloquant le portail.

### 5.4. Côté Backend (`server.ts` + `server/n8nExecutionService.ts`)
- Porter la route `POST /api/n8n/execute` (ou l'adapter au serveur Express / API de `Manuel formation interactif`).
- **Ne jamais appeler `2dl3ntnj.rpcld.co/webhook/*` directement depuis le navigateur** : conserver le passage par `/api/n8n/execute` côté serveur pour éviter les blocages CORS et les corruptions d'encodage UTF-8.
- Si `Manuel formation interactif` alimente la Partie 1 (« Commandes à exécuter ») depuis un chapitre de formation au lieu de l'onboarding, il suffit de lui passer un tableau `commands: GeneratedCommand[]` contextualisé pour l'atelier pratique en cours !

---

## 6. Erreurs Critiques à Éviter (Synthèse)

1. **Monter un deuxième listener `contextmenu` en React** en parallèle de `public/menu.js` → provoque des menus en double ou incohérents. Laisser `public/menu.js` seul gestionnaire et utiliser un `dispatchEvent(new MouseEvent('contextmenu'))` depuis le bouton `Menu Table`.
2. **Oublier `rehype-raw`** dans `ReactMarkdown` → casse toutes les tables `[Modélisation design]` (Case 51) et les balises `<br>` injectées dans les tableaux.
3. **Omettre `React.memo` sur `MarkdownMessage` ou démonter `CommandExecutionView` au changement d'onglet** → détruit toutes les éditions DOM faites via `menu.js` à chaque frappe ou changement d'écran.
4. **Laisser `overflow-hidden` sur le conteneur du compositeur** → coupe le menu `Démarrer` qui se déploie vers le haut.
5. **Timeout HTTP < 5 minutes côté serveur** → coupe les générations LLM complexes côté n8n avant leur fin.
6. **Inclure les dossiers `Doc Migration - *` dans `tsconfig.json`** → échoue sur d'anciens imports Claraverse/Electron présents dans les archives de référence.

*(Pour le détail complet de chaque incident résolu, consulter `Doc_resolution_problemes_Page integrale chat - atelier pratique.md` dans ce même dossier.)*
