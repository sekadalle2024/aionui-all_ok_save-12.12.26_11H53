# DOSSIER DE RÉSOLUTION DE PROBLÈMES — `Page integrale chat - atelier pratique`

> **Composant concerné** : `CommandExecutionView.tsx` + `DemarrerMenu.tsx` + `MarkdownMessage.tsx` + `ScreenSelector.tsx` + `public/menu.js` + `server/n8nExecutionService.ts`  
> **Sources compilées depuis `ONBOARDING CLIENT`** :
> - `Doc integration execution des commandes/Memo_architecture_et_reprise.md`
> - `Doc Migration - Composant ClaraApiservice.tsx/Doc_resolution_problemes_ClaraApiservice.md`
> - `Doc Migration - Composant N8nSendBox.tsx/Doc_resolution_problemes_N8nSendBox.md`
> - `Doc Migration - Composant aionui_menu.js/Doc_resolution_problemes_aionui_menu.md`

---

## 1. Incidents Résolus & Règles Critiques lors de la Mise en Place

| # | Problème | Symptôme observé | Cause racine | Solution appliquée dans `ONBOARDING CLIENT` |
|---|----------|------------------|--------------|---------------------------------------------|
| 1 | **Menu contextuel clic droit non conforme sur les tables** | Un menu React simplifié apparaissait au lieu du menu complet V9.3 (`menu.js` à 14 sections : édition, lignes/colonnes, calcul, Word, Excel, n8n). | Conflit entre un composant `TableContextMenu.tsx` custom et le script natif `public/menu.js`. | Suppression du menu custom React, chargement unique de `<script src="/menu.js" defer></script>` dans `index.html`, et déclenchement d'un `MouseEvent('contextmenu')` synthétique par le bouton **`Menu Table`** (`InteractiveTable`). |
| 2 | **Perte des éditions DOM de `menu.js` lors de la navigation ou saisie** | Les cellules éditées, lignes ajoutées ou imports Excel disparaissaient au changement d'onglet ou lors d'un re-render. | Démontage de `CommandExecutionView` au changement d'onglet + re-rendu de `ReactMarkdown` à chaque `setInput`. | Maintien de `CommandExecutionView` monté via CSS `hidden` dans `App.tsx`, et mémoïsation stricte de `MarkdownMessage` via `React.memo` (`prev.content === next.content && prev.isDark === next.isDark`). |
| 3 | **Export / Import Excel dans `menu.js` bloqué hors-ligne ou sans CDN** | Échec d'export/import `.xlsx` si l'environnement restreint les scripts externes. | `public/menu.js` attend `window.XLSX` global et tente sinon un chargement dynamique. | Exposition directe de SheetJS au démarrage dans `src/main.tsx` : `(window as any).XLSX = XLSX`. |
| 4 | **Texte illisible sur cellule sélectionnée en mode sombre** | La cellule cliquée via `menu.js` devenait blanche sur fond jaune/clair en Dark Mode. | Classe `.contextual-active-cell` injectée par `menu.js` héritant d'une couleur de texte claire sous `.dark`. | Ajout dans `src/index.css` de `.dark .contextual-active-cell { color: #18181b !important; }`. |
| 5 | **Menu `Démarrer` tronqué à l'ouverture** | Le panneau `Menu Démarrer` était coupé au-dessus de la zone de saisie. | Conteneur parent (`<section>`) muni de `overflow-hidden`. | Retrait impératif de `overflow-hidden` sur la `<section>` de la Partie 2 (zone de saisie) et utilisation de `ReactDOM.createPortal` pour les sous-menus de modes. |
| 6 | **Blocage CORS / `Origin` vers n8n Cloud & Encodage UTF-8 cassé** | Erreurs `Failed to fetch` depuis le navigateur/iframe ou accents corrompus (`M├®thode`). | Appels directs navigateur vers `2dl3ntnj.rpcld.co` + lecture texte non forcée en UTF-8. | Proxy backend `POST /api/n8n/execute` dans `server.ts` + décodage `new TextDecoder('utf-8').decode(await res.arrayBuffer())` + timeout `AbortController` à **5 minutes (300 000 ms)**. |
| 7 | **Tableaux `[Modélisation design]` (Type 4) et Accordéons CIA affichés en brut** | Balises `<table>` échappées ou gros JSON brut dans la bulle assistant. | Absence de `rehype-raw` ou d'interception des préfixes `__CIA_*_ACCORDION__` avant `ReactMarkdown`. | Chaîne `remarkPlugins={[remarkGfm, remarkBreaks]}` + `rehypePlugins={[rehypeRaw]}` et routage des 5 préfixes `__*_ACCORDION__` dans `MarkdownMessage.tsx`. |
| 8 | **Erreurs `tsc --noEmit` à cause des dossiers `Doc Migration - *`** | Le build TypeScript échoue sur des imports Electron / `@arco-design` présents dans les dossiers d'archives. | `tsconfig.json` analysait tout le workspace par défaut. | Conserver `"include": ["src", "server", "server.ts", "vite.config.ts"]` dans `tsconfig.json` pour isoler les dossiers `Doc Migration - *`. |
| 9 | **Sauts de scroll intempestifs en mode `Wide screen`** | La page remontait lors du scroll manuel sur les longues tables. | `MutationObserver` de `screenManager.ts` déclenchant un recalcul pendant le scroll. | Garde `USER_SCROLL_PAUSE_MS = 800` + règles `overflow-anchor: none !important` déjà intégrées dans `src/utils/screenManager.ts`. |

---

## 2. Points d'Attention Spécifiques pour l'Intégration dans `Manuel formation interactif` (`G:`)

1. **Services historiques de `public/menu.js`** :
   - Certaines actions avancées internes de `public/menu.js` (ex. `executeModelisationN8n()` pointant vers `barow52161.app.n8n.cloud`, export Word Python `:5000`, X-Ref `n8nsqlite.zeabur.app`, Pandas) ciblent des URLs historiques Claraverse (avec fallback JavaScript local pour l'export Word et XLSX). Vérifier si ces actions doivent être redirigées vers votre serveur n8n `2dl3ntnj.rpcld.co` dans `Manuel formation interactif`.
2. **Sentinelles locales dans `n8nExecutionService.ts`** :
   - Les commandes contenant `Lead_balance`, `Etat fin`, `Editeur`, `Data analyst` ou `Template_table_*` (`Cases 21, 24, 35-44, 50`) sont traitées localement sans appel n8n Cloud et renvoient directement un gabarit Markdown/HTML prêt pour `menu.js`.
3. **Persistance long terme des tables éditées (évolution optionnelle)** :
   - `public/menu.js` émet les événements personnalisés `claraverse:table:updated` et `claraverse:table:structure:changed`. Si `Manuel formation interactif` doit conserver les exercices corrigés d'un apprenant après rechargement `F5`, écouter ces événements dans `CommandExecutionView.tsx` pour sauvegarder `event.detail.table.outerHTML` dans `localStorage` ou base de données par `messageId + tableIndex`.
