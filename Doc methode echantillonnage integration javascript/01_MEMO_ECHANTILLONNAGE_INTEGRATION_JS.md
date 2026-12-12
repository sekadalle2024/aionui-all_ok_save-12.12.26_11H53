# Mémo technique — Intégration 100 % JavaScript des méthodes d'échantillonnage et d'analyse de données (E-Data Analyst)

**Date :** 02 décembre 2026  
**Portée :** Application Web AIONUI / E-audit (`src/client`, `server.ts`, `public/scripts`, `index.html`)  
**Statut :** Implémenté, compilé (`compile_applet`), typé (`npx tsc --noEmit`), linté (`lint_applet`) et testé fonctionnellement.

---

## 1. Contexte et objectifs de la migration

Historiquement, le module **Échantillonnage Audit & Analyse de données (Case 50 / E-Data analyst)** reposait sur :
- un backend Python FastAPI (`py_backend/echantillonnage.py` sur `http://localhost:5000/echantillonnage/*`),
- le script `public/scripts/EchantillonnageAutoTrigger.js` V1.0 utilisant les anciens sélecteurs CSS Claraverse et des appels natifs `prompt()`,
- des appels `fetch('http://127.0.0.1:5000/echantillonnage/...')` dans `public/scripts/menu.js`.

Les objectifs atteints par cette intégration :
1. **Suppression complète de la dépendance backend Python** : 100 % des calculs statistiques, méthodes d'échantillonnage, détection de fraude et parsing/export Excel/CSV tournent côté client en TypeScript/JavaScript via `xlsx-republish` (déjà présente dans `package.json`).
2. **Adaptation aux sélecteurs CSS AIONUI** : ciblage des tables React/Tailwind (`table.min-w-full`) et des conteneurs de messages (`div.message-item`, `[data-eaudit-message-id]`, `[data-message-id]`), sans altérer le DOM géré par React lorsque `.local-excel-widget` est présent.
3. **Correction des bogues historiques MUS et Stratifié** : résolution du bogue documenté (`KeyError: 'Montant'`) provoqué par la commande par défaut `[Colonne cible] = Montant` envoyée par `DemarrerMenu.tsx`.
4. **Interface Accordéon Bordeaux (`#800020`) unifiée** : restitution systématique dans un composant accordéon inspiré de `CiaAccordionRenderer.tsx` respectant l'ordre exact des 4 volets métier + page de couverture.
5. **Persistance complète sur serveur** : sauvegarde de l'état complet de l'accordéon (données, onglets ouverts/fermés et éditions manuelles de tableaux dans les volets) dans `message.metadata.samplingData` via `PATCH /api/conversations/:id/messages/:messageId`.

---

## 2. Inventaire des fichiers créés et modifiés

### Nouveaux fichiers
| Fichier | Rôle |
|---|---|
| `/src/client/utils/echantillonnageEngine.ts` | Moteur pur TypeScript/JS : parsing Excel/CSV, nettoyage numérique, 6 méthodes d'échantillonnage + calcul de taille Cochran/ISA, 8 méthodes d'analyse/fraude, registre de contexte (`registerEchantillonnageContext`, `resolveEchantillonnageContext`), extracteur de sections (`extractEchantillonnageSections`), exports ExcelJS stylés (`exportEchantillonnageIntegraleExcel`, `exportEchantillonnageTableExcel`), types `EchantillonnageAccordionData`, `EchantillonnageSavedData`, `EchantillonnageExportSection`. |
| `/src/client/components/EchantillonnageAccordionRenderer.tsx` | Composant React d'affichage en accordéon bordeaux (`#800020` -> `#a31535`) avec recherche, pagination 50 lignes / affichage complet, surlignage des anomalies, attributs `data-echantillonnage-section-id` et `data-echantillonnage-section-title`, enregistrement automatique du contexte d'export et synchronisation des tables éditées. |
| `/Doc methode echantillonnage integration javascript/01_MEMO_ECHANTILLONNAGE_INTEGRATION_JS.md` | Présent mémo d'architecture et de passation technique. |

### Fichiers modifiés
| Fichier | Modifications principales |
|---|---|
| `/src/client/types.ts` | Ajout de `samplingData?: EchantillonnageSavedData` et `_samplingDomSyncedAt?: number` dans `StoredMessage['metadata']`. |
| `/src/client/utils/tablePersistence.ts` | Exclusion de `.echantillonnage-accordion-widget` et `.echantillonnage-accordion-mount` dans `isPersistableTable` ; ajout de `collectEchantillonnageSectionTables` et branchement dans `persistMessageTablesToServer` (callback `onSamplingUpdated` + événement `eaudit:echantillonnage:tables-persisted`). |
| `/src/client/components/LocalExcelWidget.tsx` | Intégration du moteur JS et de `<EchantillonnageAccordionRenderer />` pour `format === 'local_data_analyst'` : sélecteur unifié (échantillonnage + fraude), formulaires contextuels (taille, intervalle, indices fixes, colonne cible, seuil, Z-score, calcul de taille sans fichier) et sauvegarde automatique. |
| `/src/client/components/MessageRenderer.tsx` | Rendu du préfixe `__ECHANTILLONNAGE_AUDIT__`, passage de `isDark`, `initialSamplingData` et `onSaveSamplingData` à `LocalExcelWidget`, montage automatique de `<EchantillonnageAccordionRenderer />` lorsque `samplingData` existe sur un message standard (déclenché depuis `menu.js` ou `EchantillonnageAutoTrigger.js`), mise à jour du comparateur `React.memo`. |
| `/src/client/App.tsx` | Ajout de `applyLocalSyncedSamplingData`, `saveSamplingData`, `markEchantillonnageTableEdited` dans `scheduleTargetPersist`, nettoyage de `_samplingDomSyncedAt` dans `patchMessageMetadata`, transmission de `onSaveSamplingData` à `MessageRenderer`. |
| `/src/client/utils/missionTemplatesBridge.ts` | Exposition sur `window.eauditMissionTemplatesAPI` de `parseSamplingFile`, `performSampling`, `calculateSampleSize`, `performAnalysis`, `exportEchantillonnageExcel`, `getEchantillonnageExportContext`, `exportEchantillonnageIntegrale`, `exportEchantillonnageTable` et `saveEchantillonnageState`. |
| `/server.ts` | Extension de `buildDataAnalystLocalResponse` (Case 50) pour détecter `Détection fraude`, `Analyse fraude` et les noms de méthodes d'analyse individuelle (`Doublons`, `Benford`, `Trous de séquence`, `Week-end`, `Montants ronds`, `Valeurs aberrantes`, `Variations`) en plus des 7 méthodes d'échantillonnage. |
| `/public/scripts/EchantillonnageAutoTrigger.js` | Réécriture complète en **V2.0** pure JS front-end : sélecteurs CSS AIONUI, modale HTML non-bloquante remplaçant `window.prompt()`, délégation propre vers `.local-excel-widget` si déjà monté dans le message, persistance via `saveEchantillonnageState`, repli HTML bordeaux annoté avec `data-echantillonnage-data`, `data-echantillonnage-section-id` et `data-echantillonnage-section-title`. |
| `/public/scripts/menu.js` | Suppression des `fetch('http://127.0.0.1:5000/echantillonnage/...')` dans `callSamplingAPI`, `calculateSampleSize` et `callAnalysisAPI` ; appel direct à `window.eauditMissionTemplatesAPI` + persistance via `saveEchantillonnageState` ; ajout dans la section **Échantillonnage Audit** des actions `Export Echantillonnage integrale` et `Export Echantillonnage table` (+ modale `askEchantillonnageSectionPicker`) ; marquage `data-echantillonnage-table-edited="true"` dans `syncWithDev()`. |
| `/index.html` | Chargement de `<script src="/scripts/EchantillonnageAutoTrigger.js" defer></script>`. |

> **Note :** Le dossier `/py_backend/` n'a pas été modifié et n'est plus sollicité par l'application.

---

## 3. Nouvelle architecture et flux de données

### 3.1 Les trois points d'entrée unifiés

1. **Menu Démarrer -> Case 50 (`E-Data analyst` via `DemarrerMenu.tsx` et `server.ts`)** :
   - `server.ts` détecte `"Data analyst"` et retourne un message Markdown déclencheur (`| Data analyst | ... |`) avec `metadata.format = 'local_data_analyst'` et les paramètres extraits (`method`, `sampleSize`, `interval`, `fixedRecords`, `monetaryColumn`).
   - `MessageRenderer.tsx` monte `<LocalExcelWidget format="local_data_analyst" />`.
   - L'utilisateur importe son `.xlsx/.xls/.csv` (ou calcule directement une taille avec `calculate-size`), ajuste éventuellement la méthode/les paramètres, puis exécute le traitement via `echantillonnageEngine.ts`.

2. **Détection automatique DOM (`public/scripts/EchantillonnageAutoTrigger.js` V2.0)** :
   - Surveille les tables `table.min-w-full` contenant un en-tête `Data analyst` (en ignorant les tables situées dans `.local-excel-widget`, `[data-eaudit-ignore]`, `.echantillonnage-accordion-widget`, `.lead-balance-accordion-widget`).
   - **Cas A (présence d'un `.local-excel-widget` dans le même message)** : marque la table `data-echantillonnage-processed="delegated"` ; un clic sur la cellule déclenche directement l'input fichier ou le bouton de calcul du widget React sans casser le rendu ni ouvrir de modale parasite.
   - **Cas B (table `Data analyst` autonome sans widget React, ex. flux n8n/Flowise)** : parse les paramètres de cellule, ouvre une modale DOM non-bloquante si un paramètre manque (jamais `window.prompt()`/`window.alert()`), lit le fichier sélectionné via `parseSamplingFile` (ou `window.XLSX`), exécute `performSampling` / `calculateSampleSize` / `performAnalysis` via `window.eauditMissionTemplatesAPI`, puis sauvegarde via `saveEchantillonnageState`. Si aucun message React actif n'est trouvé, un accordéon HTML bordeaux 4 volets de repli est injecté dans `.echantillonnage-accordion-mount`.

3. **Menu contextuel clic droit (`public/scripts/menu.js`)** :
   - Les sections **Échantillonnage Audit** et **Analyse & Détection Fraude** extraient les en-têtes/lignes de la table HTML cliquée (`collectTableDataForSampling()`), appellent `window.eauditMissionTemplatesAPI.performSampling` / `calculateSampleSize` / `performAnalysis`, et enregistrent le résultat dans `message.metadata.samplingData` via `saveEchantillonnageState`.
   - React monte instantanément `<EchantillonnageAccordionRenderer />` sous le message (avec repli sur `displaySampleResults`/`displayAnalysisResults` uniquement si `eauditMissionTemplatesAPI` est indisponible).

### 3.2 Bridge JS global (`window.eauditMissionTemplatesAPI`)

Défini dans `/src/client/utils/missionTemplatesBridge.ts`, il expose :
- `parseSamplingFile(file)` : lecture Excel (SheetJS `XLSX.read`, première feuille) et CSV (détection `;` vs `,`, support UTF-8 et guillemets).
- `performSampling(tableData, params)` : exécute l'échantillonnage et retourne `{ success, originalTable, sampleTable, message, statistics, accordionData, accordionPayload }`.
- `calculateSampleSize(params)` : calcul statistique Cochran / ISA avec correction de population finie.
- `performAnalysis(tableData, params)` : exécute l'analyse de fraude et retourne `{ success, result, message, statistics, accordionData, accordionPayload }`.
- `exportEchantillonnageExcel(data, sourceFilename)` : génère un classeur `.xlsx` à 4 onglets (`Statistiques`, `Description`, nom de la méthode, `Données source`).
- `getEchantillonnageExportContext(targetTable)` : résout le contexte d'échantillonnage actif (section cliquée, tables éventuellement modifiées en DOM ou persistées dans `sectionTables`, et liste complète des sections).
- `exportEchantillonnageIntegrale(targetTable)` : exporte via ExcelJS toutes les sections (`Statistiques`, `Description`, `Données source`, `[Nom de la méthode]`) dans un classeur multi-onglets stylé aux couleurs du thème.
- `exportEchantillonnageTable(targetTable, sectionId?)` : exporte une section unique ciblée (ou choisie via sélecteur modal dans `menu.js`) dans un fichier Excel dédié comportant un onglet nommé d'après la section.
- `saveEchantillonnageState(targetTable, { accordionData, source })` : supprime les éventuels conteneurs DOM transitoires et sauvegarde `{ samplingData }` dans React + base serveur via `chatApi.patchMessage`.

---

## 4. Structure de l'accordéon bordeaux (`EchantillonnageAccordionRenderer.tsx`)

Le thème visuel reprend l'identité bordeaux de `CiaAccordionRenderer.tsx` (`#800020` -> `#a31535` en en-tête de couverture et accents `#800020` / `#ff6b5b` en mode sombre).

- **Panneau de couverture (`📋 Couverture`)** :
  - Badge de catégorie (`Échantillonnage Audit` ou `Analyse de Données & Fraude`), nom de la méthode, fichier source, synthèse chiffrée rapide et bouton **Export Excel (`.xlsx`)**.
- **Position 1 — `📈 Statistiques`** (`id: 'stats'`) :
  - Cartes KPI dynamiques (`population_size`, `sample_size`, `sampling_rate`, totaux monétaires, anomalies détectées, Khi-deux Benford, etc.).
- **Position 2 — `📝 Description`** (`id: 'description'`) :
  - Tableau récapitulatif des paramètres exécutés + signification d'audit ISA (`METHOD_AUDIT_SIGNIFICANCE`).
- **Position 3 — `📑 Données source`** (`id: 'source'`) :
  - Table complète des données d'entrée transmises/importées, avec barre de recherche, pagination (50 lignes/page ou « Tout afficher ») et hôte DOM persistant pour conserver les éditions éventuelles.
- **Position 4 — `🎯 Méthode analyse de données : [Nom de la méthode]`** (`id: 'result'`) :
  - Table des lignes échantillonnées ou des anomalies détectées (mise en évidence rouge sur les statuts `⚠️` / `SUSPECT` / `ABERRANT`), recherche, pagination et édition persistante via `menu.js`.

L'état initial par défaut ouvre `stats`, `description` et `result`, et laisse `source` replié pour préserver la lisibilité sur de grands jeux de données. L'état d'ouverture est persisté dans `samplingData.openSections`.

---

## 5. Méthodes implémentées et corrections métier

### 5.1 Échantillonnage Audit (`SamplingMethodKey`)
- `random` (*Aléatoire simple*) : tirage Fisher-Yates sans remise, ordre conservé.
- `systematic` (*Systématique*) : pas fixe `interval` avec point de départ aléatoire dans `[0, interval - 1]`.
- `monetary` / `mus` (*Monétaire (MUS)*) : tirage proportionnel aux montants absolus (Monetary Unit Sampling).
- `stratified` (*Stratifié*) : regroupement par strates catégorielles et allocation proportionnelle (`Math.max(1, Math.round(...))`).
- `fixed` (*Enregistrements fixes*) : extraction par indices (base 0).
- `with_replacement` (*Avec remise*) : tirages indépendants pouvant inclure des doublons (colonne `Tirage #`).
- `calculate-size` (*Calculer taille échantillon*) : formule de Cochran ajustée par taille de population finie :
  `n0 = (z^2 * p * (1 - p)) / E^2`, `n = ceil(n0 / (1 + (n0 - 1) / N))`.

### 5.2 Analyse & Détection de fraude (`AnalysisMethodKey`)
- `duplicates` (*Détection doublons*) : sur toutes les colonnes ou sous-ensemble ciblé.
- `gaps` (*Trous de séquence*) : détection des numéros manquants sur colonne séquentielle (factures, bons...).
- `benford` (*Loi de Benford*) : distribution du 1er chiffre significatif (1..9), écarts % et test Khi-deux (seuil critique `15.51`, 8 ddl à 95 %).
- `threshold` (*Transactions sous seuil*) : repérage du fractionnement entre 80 % et 100 % du seuil d'autorisation.
- `weekend` (*Transactions week-end*) : parsing dates ISO et FR (`DD/MM/YYYY`), repérage Samedi/Dimanche.
- `round_amounts` (*Montants ronds*) : détection des multiples de 100 et multiples de 1000 (`⚠️ MULTIPLE 1000`).
- `outliers` (*Valeurs aberrantes*) : calcul moyenne, écart-type et Z-score (`>= zScoreThreshold`).
- `period_changes` (*Variations inter-périodes*) : détection des variations `>= 50 %` entre lignes successives.

### 5.3 Résolution du bogue MUS & Stratifié (`KeyError: 'Montant'`)
`DemarrerMenu.tsx` envoie par défaut `[Colonne cible] = Montant` dans le prompt Case 50. Deux garde-fous résolvent ce blocage :
1. **`resolveMonetaryColumn(headers, rows, hint)`** : cherche une correspondance exacte, puis insensible à la casse/aux accents/underscores, puis par mots-clés monétaires (`montant`, `solde`, `valeur`, `amount`, `total`, `prix`, `ca`, `debit`, `credit`, `ht`, `ttc`), puis par détection statistique d'une colonne majoritairement numérique.
2. **`resolveStratifyColumn(headers, rows, hint)`** : rejette explicitement les indices génériques monétaires (`montant`, `solde`, `amount`, etc.) lorsque la colonne exacte n'existe pas ou est purement quantitative ; recherche les mots-clés de strates (`categorie`, `category`, `type`, `region`, `pays`, `statut`, `client`, `fournisseur`, `service`, `compte`, `classe`, `groupe`) ou la première colonne non numérique comptant entre 2 et 20 valeurs distinctes.

---

## 5bis. Exports Excel via menu contextuel (`Export Echantillonnage integrale` & `Export Echantillonnage table`)

Inspirés directement du modèle Lead Balance, deux exports ExcelJS stylés (charte du thème workflow actif / bordeaux `#800020`) ont été ajoutés dans la section **Échantillonnage Audit** de `public/scripts/menu.js` :

### 5bis.1 Résolution du contexte (`registerEchantillonnageContext` & `resolveEchantillonnageContext`)
- Dès le montage/mise à jour de `<EchantillonnageAccordionRenderer />`, le composant enregistre dans un `WeakMap` (sur le nœud `.echantillonnage-accordion-widget` et son conteneur message `[data-eaudit-message-id]`) : `accordionData`, `filename` et `sectionTables`.
- Lors d'un clic droit sur n'importe quelle table du message ou d'une section (`statistics`, `description`, `source`, `result`), `resolveEchantillonnageContext(targetTable)` :
  1. Identifie la section directement ciblée via `targetTable.closest('[data-echantillonnage-section-id]')` (`activeSectionId`, `activeSectionName`).
  2. Récupère les données structurées complètes (indépendamment de la pagination écran à 50 lignes).
  3. Applique en priorité les éventuelles éditions manuelles de l'utilisateur (`data-echantillonnage-table-edited="true"` dans le DOM live, puis `sectionTables[sectionId].tableHtml`, puis `data.sourceTable` / `data.resultTable`).
  4. Dispose d'un repli DOM sur les attributs `data-echantillonnage-data` / `[data-echantillonnage-section-id]` pour les rendus HTML hors React (`EchantillonnageAutoTrigger.js`).

### 5bis.2 Actions disponibles dans `menu.js`
1. **`📑 Export Echantillonnage integrale`** (`menu.exportEchantillonnageIntegrale()` -> `exportEchantillonnageIntegraleExcel`) :
   - Exporte toutes les sections actives dans **un seul fichier Excel** (`Echantillonnage_integrale_<Methode>_<YYYY-MM-DD>.xlsx`).
   - Génère **un onglet par section**, portant le nom exact de la section liée (tronqué/nettoyé à 31 caractères avec déduplication automatique) :
     - `Statistiques` (`['Indicateur', 'Valeur']`)
     - `Description` (`['Rubrique', 'Description']`)
     - `Données source` (table d'entrée complète ou éditée)
     - `<Nom de la méthode>` (ex. `Aléatoire simple`, `Monétaire (MUS)`, `Stratifié`, `Détection doublons`, etc.)
   - Mise en forme ExcelJS : bandeau titre thématique, ligne de métadonnées (fichier source, catégorie, nombre de lignes, date), volet figé ligne 4, zébrage, format numérique (`#,##0` / `#,##0.00`), surbrillance rouge des cellules contenant `⚠️` / `SUSPECT` / `ABERRANT`.
2. **`📄 Export Echantillonnage table`** (`menu.exportEchantillonnageTable()` -> `exportEchantillonnageTableExcel`) :
   - Si le clic droit a eu lieu directement dans une section précise (`activeSectionId`), exporte immédiatement cette section.
   - Sinon, ouvre la modale non-bloquante **`askEchantillonnageSectionPicker(sections, methodLabel)`** permettant de choisir la section à exporter.
   - Génère **un fichier Excel dédié** (`<Nom_de_la_section>.xlsx`) contenant **un unique onglet** nommé d'après la section choisie.

---

## 6. Mécanisme de persistance et anti-boucle React

Le cycle de persistance reprend exactement l'architecture mise en place pour Lead Balance :
1. **`isPersistableTable` (`tablePersistence.ts`)** : exclut les tables internes de `.echantillonnage-accordion-widget` et `.echantillonnage-accordion-mount` afin que la sérialisation Markdown du message principal n'écrase pas la table déclencheuse.
2. **Édition de tableaux dans l'accordéon (`menu.js` / `TableToolbarWrapper` / `PersistedSamplingTableHost`)** :
   - Chaque volet contenant un tableau porte `data-echantillonnage-section-id="<sectionId>"` (`source` ou `result`).
   - Toute modification (via `menu.js` `syncWithDev()` ou `App.tsx` `scheduleTargetPersist`) pose `data-echantillonnage-table-edited="true"` sur la `<table>`.
   - Lors de la persistance (`persistMessageTablesToServer`), `collectEchantillonnageSectionTables(container, existingSamplingData)` capture le HTML propre des tableaux modifiés dans `samplingData.sectionTables[sectionId]`.
   - De plus, lorsque l'utilisateur replie un volet dans `EchantillonnageAccordionRenderer.tsx`, `captureEditedTableHtml()` sauvegarde immédiatement son HTML avant démontage du contenu DOM du volet.
3. **Prévention des boucles de re-render** :
   - Les mises à jour issues du DOM utilisent `syncOnly: true` / `onSamplingUpdated`, mettant à jour `samplingData` et un horodatage transitoire `_samplingDomSyncedAt`.
   - `MessageRenderer.tsx` (`React.memo`) ignore le re-rendu lorsque seul `_samplingDomSyncedAt` varie, évitant ainsi de réécraser les nœuds en cours d'édition ou la sélection active.
   - `patchMessageMetadata` supprime `_samplingDomSyncedAt` lors des sauvegardes explicites (ouverture/fermeture de volet, nouveau calcul).

---

## 7. Commandes de vérification et recommandations pour la relève

### Vérifications à exécuter après toute modification
```bash
# 1. Syntaxe des scripts publics
node --check public/scripts/EchantillonnageAutoTrigger.js
node --check public/scripts/menu.js

# 2. Vérification TypeScript stricte
npx tsc --noEmit

# 3. Lint (ESLint + Prettier) et build complet
npm run lint
npm run build
```

### Contraintes à respecter impérativement
- **Aucune boîte de dialogue native** (`window.alert`, `window.prompt`, `window.confirm`, `window.open`) dans le code client/scripts : l'application tourne dans une iFrame ; utiliser les modales DOM non-bloquantes existantes (`openParamModal` dans `EchantillonnageAutoTrigger.js`, `askPrompt`/`showAlert` dans `menu.js`).
- **Formatage Prettier** : guillemets simples (`'...'`), virgules finales dans les objets/tableaux multi-lignes, respecter ESLint sur `server.ts` et `src/client`.
- **Éviter tout appel résiduel à `localhost:5000/echantillonnage`** : toutes les évolutions futures doivent passer par `src/client/utils/echantillonnageEngine.ts` et `window.eauditMissionTemplatesAPI`.
- **Évolution suggérée** : si de nouvelles méthodes statistiques sont ajoutées dans `echantillonnageEngine.ts`, les enregistrer dans `METHOD_LABELS`, `METHOD_AUDIT_SIGNIFICANCE`, le sélecteur de `LocalExcelWidget.tsx`, le détecteur de `server.ts` (`buildDataAnalystLocalResponse`) et le sous-menu correspondant de `public/scripts/menu.js`.
