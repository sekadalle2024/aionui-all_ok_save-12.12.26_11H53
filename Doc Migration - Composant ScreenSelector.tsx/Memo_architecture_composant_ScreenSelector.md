# MÉMO D'ARCHITECTURE & GUIDE DE MIGRATION — COMPOSANT ScreenSelector

> **Nom du composant** : `ScreenSelector` (`ScreenSelector.tsx` & `screenManager.ts`)  
> **Source** : Projet Open Source `Claraverse` (`H:\ClaraVerse`)  
> **Cible de migration** : Projet `Aionui_client` (`G:\Aionui_client`)  
> **Auteur / Rôle** : Développeur Senior Front-End (React / TypeScript / Tailwind CSS / Chatbots AI)  
> **Date** : 27 Novembre 2026  

---

## 1. Description & Objectif du Composant

Le composant **`ScreenSelector`** est un composant React natif premium développé pour remplacer l'ancienne extension Chrome (`background.js` / `content.js`) issue du dossier `Doc fullscreen-extension-v8`.

Dans un chatbot conversationnel d'audit et d'analyse de données (comme Claraverse, Grok, ChatGPT, Claude, Gemini), l'assistant génère régulièrement des **tables modélisées complexes** comportant de nombreuses colonnes (*Conclusion*, *Assertion*, *Écart/Ecart*, *Résultat/Resultat*, *CTR 1-4*, *Table de consolidation*, *Cross references*).

### Rôle central
* Basculer dynamiquement l'affichage entre **3 modes d'écran** :
  1. 🖥️ **Wide screen** (Icône bleue) : Élargissement maximal réactif des tables et conteneurs jusqu'à leur largeur naturelle (avec capping sécurisé aux limites physiques de l'écran, marges bord-à-bord de 6px).
  2. 🖥️ **Middle screen** (Icône orange) : Largeur intermédiaire fixée à **90%** du mode Wide screen.
  3. 🖥️ **Normal screen** (Icône grise) : Restauration immédiate et propre des styles et retraits réponsifs standards de l'application.
* Préserver l'immobilité et la stabilité absolue du viewport global (Topbar, Sidebar, En-tête de page) sans aucun défilement horizontal sur l'élément `body`/`html`.
* Empêcher les sauts d'affichage intempestifs du défilement verticaux lors du streaming de réponses grâce au mécanisme **User-Scroll Guard** et à l'annulation de l'ancrage CSS (`overflow-anchor: none`).

---

## 2. Architecture Technique & Top 3 des Fichiers Liés

L'architecture s'articule autour de 3 fichiers principaux indispensables à dupliquer et intégrer dans `Aionui_client` :

```
Doc Migration - Composant ScreenSelector.tsx/
├── Composants/
│   ├── ScreenSelector.tsx                 # Composant UI Dropdown React TSX
│   ├── screenManager.ts                  # Logique métier, MutationObserver & DOM Engine
│   ├── ScreenModeSelector.tsx             # Composant alternatif/legacy autonomes
│   └── Topbar_Integration_Snippet.tsx    # Exemple de raccordement dans Topbar / main.tsx
├── Memo_architecture_composant_ScreenSelector.md # Le présent mémo exhaustif
└── Doc_resolution_problemes_fullscreen.md         # Synthèse des résolutions de bugs critiques
```

### A. `ScreenSelector.tsx` (UI React)
* **Description** : Bouton dropdown React affichant l'icône `Monitor` de Lucide React, avec changement de couleur dynamique selon le mode actif et menu rétractable avec pastille verte de confirmation.
* **Synchronisation inter-composants** : Écoute l'événement global `window.addEventListener('clara-screen-mode-changed')` pour mettre à jour son état React local si le mode est changé par un autre module.

### B. `screenManager.ts` (Cœur Logique & Dynamic DOM Engine)
* **`getCurrentScreenMode()`** : Lit le mode depuis `localStorage` (clé `clara-screen-mode`).
* **`isModelizedTable(table)`** : Détecte automatiquement si une table HTML est une table d'audit modélisée en inspectant les 30 premières cellules d'en-tête (ou si elle comporte ≥ 5 colonnes).
* **`getTableNaturalWidth(table)`** : Mesure la largeur naturelle non contrainte d'une table en la clonant temporairement hors-écran (`fixed`, `-9999px`) pour éviter tout clignotement ou layout thrashing sur le DOM live.
* **`ensureStyleTagInjected()`** : Injecte dynamiquement une balise unique `<style id="clara-widescreen-styles">` gérant l'attribut `data-clara-screen-mode="wide"` et la variable CSS `--clara-target-width`.
* **`startWidescreenObserver()`** : Met en place un `MutationObserver` filtrant strictement les ajouts de balises `TABLE` ou conteneurs de tables pour adapter dynamiquement la largeur lors du streaming de nouveaux messages.
* **User-Scroll Guard** (`attachUserScrollGuard()`) : Intercepte les événements `scroll` utilisateurs et met en pause l'ajustement pendant 800ms (`USER_SCROLL_PAUSE_MS = 800`) pour éviter que le recalcul DOM ne déclenche un saut de viewport.

### C. `Topbar.tsx` / `main.tsx` (Points d'injection)
* **Démarrage (`main.tsx`)** : Appel de `initializeScreenMode()` au bootstrap React pour réappliquer automatiquement le mode mémorisé dans le `localStorage`.
* **Raccordement UI (`Topbar.tsx`)** : Placement de `<ScreenSelector showLabel={false} />` dans la barre d'outils supérieure à côté du sélecteur de thème.

---

## 3. Langage, Librairies & Sélecteurs CSS

### Langage & FrameWorks
* **TypeScript** (`.ts`, `.tsx`) en mode strict.
* **React 18+** (`useState`, `useEffect`, Custom Events DOM).
* **Lucide React** : Icônes `Monitor`, `ChevronDown`.

### Styling & CSS Utility
* **Tailwind CSS** : Classes utilitaires réponsives (`flex`, `items-center`, `gap-2`, `px-3`, `py-2`, `rounded-lg`, `bg-white/50`, `dark:bg-gray-800/50`, `hover:...`, `border`, `shadow-xl`, `z-50`, etc.).
* **CSS Dynamique & Variables CSS** :
  * Variable CSS master : `--clara-target-width` appliquée à `document.body.style`.
  * Style injecté `<style id="clara-widescreen-styles">` ciblant :
    - `html, body { overflow-x: hidden !important; }` (stabilité globale)
    - `body[data-clara-screen-mode="wide"] .flex-1.overflow-y-auto` (paddings réduits à 10px)
    - `body[data-clara-screen-mode="wide"] [data-widescreen-target="container"]` (`max-width: var(--clara-target-width)`, `width: 98%`)
    - `body[data-clara-screen-mode="wide"] [data-widescreen-target="bubble-inner"]` (padding 10px, `overflow-x: auto`)
    - `body[data-clara-screen-mode="wide"] .prose table` (`table-layout: auto`)

---

## 4. Informations Critiques & Erreurs à Éviter lors de l'Intégration dans `Aionui_client`

En se basant sur les mémos du dossier `Doc fullscreen-extension-v8` (`memo_resolution_scroll_jump.md`, `memo_updates_widescreen_v1_3.md`, `memo_implementation_screen_mode.md`), voici les points d'attention cruciaux :

### ⚠️ Erreur #1 : Saut brusque de défilement vers le haut (Scroll Jump)
* **Symptôme** : Quand l'utilisateur scroll vers le bas du chat pendant que le bot répond, la vue "saute" subitement vers le haut.
* **Cause** : Le recalcul DOM du Widescreen déclenche l'algorithme d'ancrage de défilement (*Scroll Anchoring*) du moteur Chrome/Chromium.
* **Solution retenue** :
  1. Forcer `overflow-anchor: none !important;` sur le conteneur scrollable et **tous** ses enfants.
  2. Activer le `USER_SCROLL_PAUSE_MS = 800` dans `screenManager.ts`. Dès que l'utilisateur défile manuellement, tout ajustement automatique est neutralisé pendant 800ms.

### ⚠️ Erreur #2 : Barre d'en-tête (Topbar) et barre latérale (Sidebar) qui défilent horizontalement
* **Symptôme** : En scrollant la table vers la droite, la Topbar et la Sidebar partent sur la gauche et sortent de l'écran.
* **Cause** : Un élément parent ou `body`/`html` a un `overflow-x: auto` ou laisse déborder la table hors du viewport.
* **Solution retenue** : Verrouiller `html, body { overflow-x: hidden !important; }`. Le défilement horizontal doit **impérativement** être cantonné au wrapper immédiat de la table (`.prose div:has(> table)` ou `[data-widescreen-target="bubble-inner"]`).

### ⚠️ Erreur #3 : Mesure erronée de la largeur des tables (Truncated width)
* **Symptôme** : La table reste contrainte à 800px ou 1200px même en mode Wide screen et les colonnes sont serrées.
* **Cause** : Mesurer `table.scrollWidth` directement sur le DOM live lorsque la table est bridée par un conteneur parent `max-w-3xl` retourne la largeur contrainte et non la largeur réelle.
* **Solution retenue** : Toujours utiliser la fonction `getTableNaturalWidth(table)` qui effectue une mesure clone offscreen en `max-content` hors flux document.

### ⚠️ Erreur #4 : Boucles d'ajustement infinies dans le MutationObserver
* **Symptôme** : Le navigateur rame ou bloque le thread JS lors de la frappe ou du streaming.
* **Cause** : Le `MutationObserver` réagit à ses propres modifications de styles CSS sur le DOM.
* **Solution retenue** : Filtre strict dans `startWidescreenObserver()` qui vérifie que les noeuds ajoutés sont des balises `TABLE` ou contiennent une `table`, combiné à une fonction `debouncedAdjust()` à 50ms.

### ⚠️ Erreur #5 : Alignement rompu de la bulle de message et de l'avatar
* **Symptôme** : En mode Wide screen, l'avatar de l'assistant se décale ou disparaît sous la bulle.
* **Solution retenue** : Ne **jamais** appliquer de marges fixes négatives ou de `position: absolute` sur la bulle. Conserver la structure Flexbox native (`.flex.gap-4`) avec `gap: 8px !important` et `min-width: 0 !important` sur la bulle.

---

## 5. Guide d'Intégration Pas-à-Pas dans `Aionui_client`

Pour réussir le transfert du projet Claraverse (`H:\ClaraVerse`) vers `Aionui_client` (`G:\Aionui_client`) :

1. **Copie des Fichiers** :
   - Copier `ScreenSelector.tsx` vers `Aionui_client/src/components/ScreenSelector.tsx`
   - Copier `screenManager.ts` vers `Aionui_client/src/utils/screenManager.ts`
2. **Attributs sur le Conteneur de Chat de `Aionui_client`** :
   - S'assurer que le div principal englobant les messages du chat possède l'attribut :
     `data-widescreen-target="container"`
   - S'assurer que les bulles de messages contiennent les attributs :
     `data-widescreen-target="bubble"` et `data-widescreen-target="bubble-inner"`
3. **Bootstrap Application (`main.tsx` ou `App.tsx` dans `Aionui_client`)** :
   ```typescript
   import { initializeScreenMode } from './utils/screenManager';
   
   // Au montage de l'application
   useEffect(() => {
     initializeScreenMode();
   }, []);
   ```
4. **Insertion dans l'UI Header (`Topbar.tsx` dans `Aionui_client`)** :
   ```tsx
   import ScreenSelector from './ScreenSelector';

   // Dans le JSX du header
   <ScreenSelector showLabel={false} />
   ```

---
*Ce mémo constitue le référentiel complet pour l'intégration sécurisée de la fonctionnalité Wide Screen dans Aionui_client.*
