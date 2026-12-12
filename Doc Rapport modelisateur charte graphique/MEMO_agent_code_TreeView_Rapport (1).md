# MEMO À L'AGENT DE CODE — Intégration du composant « TreeView Rapport » (modélisateur de rapport)

**Projet :** E-audit Workflow (React) — modale « Rapport Gemini & Word · Dashboard Plan annuel d'audit »
**Référence fonctionnelle :** `treeview_rapport.html` (prototype autonome, vanilla JS, fourni avec ce mémo). Il fait foi pour le comportement, les libellés et l'ergonomie. Il n'est **pas** à copier tel quel : il est à réimplémenter en React dans l'architecture du projet.
**Langue de l'UI :** français. Typographie : apostrophes courbes (’) dans les textes affichés.

---

## 0. Règles de conduite (à lire en premier)

1. **Explorer avant d'écrire.** Avant toute ligne de code, inspecter le dépôt et noter : version de React, TypeScript ou JS, gestionnaire d'état (Redux, Zustand, Context…), solution de style (Tailwind, CSS modules, styled-components…), bibliothèques UI (shadcn, Radix…), bibliothèque de drag & drop éventuellement déjà présente, framework de test.
2. **Réutiliser l'existant.** L'application possède déjà un système de **menus coulissants rétractables** (rails verticaux avec chevron, icône, libellé pivoté, pastille de compteur, bouton « + », cf. écran « Exécution séquentielle multi-endpoints » avec « Séquentiel », « TreeView Nodes », « Docs Office (D) », « Workflow (E) »). **Utiliser ce composant s'il existe** ; ne créer `CollapsiblePanel` (§5) que s'il n'existe pas ou n'est pas assez générique. Ne jamais dupliquer un composant existant.
3. **Réutiliser les tokens de design existants** (couleurs, rayons, polices, thème sombre). Le prototype utilise un accent bordeaux `#7B1E3A` (clair) / `#D0587D` (sombre) : à remplacer par les variables du projet si elles existent.
4. **Ne pas casser l'existant.** L'onglet « 2. Composants & Instructions (7/7) » et ses réglages par composant (Style d'analyse, Longueur, Instruction / Focus spécifique, Tout cocher / décocher, Sync Paramètres, Par défaut, Appliquer style du template aux cochés) doivent continuer à fonctionner. Le TreeView s'y **ajoute** (voir §7).
5. **Pas de dépendance lourde sans nécessité.** Privilégier le drag & drop natif HTML5 comme dans le prototype. Si une bibliothèque DnD est déjà dans le projet (dnd-kit, react-dnd…), l'utiliser à la place, à condition de respecter les règles du §4.
6. En cas de doute sur un point non couvert, **ne pas inventer** : lister la question dans le compte rendu final (§12).

---

## 1. Objectif fonctionnel

Les rapports sont générés automatiquement (n8n + Gemini + export Word) à partir de **composants de dashboard** (graphiques PLN-01 à PLN-07, etc.) et de **commentaires** sélectionnés par l'utilisateur. Le composant doit permettre à l'utilisateur de **modéliser le rapport** :

- voir le **sommaire** sous forme d'arbre (chapitres numérotés, sous-chapitres) ;
- placer **sous chaque nœud** des commentaires ou des composants de dashboard ;
- **regrouper** plusieurs composants (ou graphiques) dans un **groupe** pour qu'ils soient traités ensemble ;
- **ordonner librement** l'ensemble (aucun ordre imposé), par glisser-déposer ou au clavier ;
- produire une **structure JSON ordonnée** consommée par le générateur de rapport, et un **sommaire numéroté** en temps réel.

---

## 2. Modèle de données

### 2.1 Types (TypeScript recommandé ; adapter en JSDoc si le projet est en JS)

```ts
export type NodeType = 'chapter' | 'group' | 'component' | 'comment';

export interface ReportNode {
  id: string;                 // unique, stable (crypto.randomUUID() ou nanoid)
  type: NodeType;
  title: string;              // éditable
  open: boolean;              // état déplié/replié (UI, persistable)
  ref?: string;               // component : "PLN-01"… ; comment issu de la bibliothèque : "COM-SYN"…
  text?: string;              // comment uniquement
  children: ReportNode[];     // [] pour component et comment
  // Extension compatibilité avec l'onglet existant « Composants & Instructions » :
  options?: { style?: string; longueur?: string; instruction?: string };
}

export interface LibraryItem {
  ref: string;
  kind: 'component' | 'comment';
  title: string;
  tag?: string;               // sous-titre (ex. "Indicateurs clés · vue exécutive")
  text?: string;              // texte par défaut d'un commentaire
}

export type ReportTree = ReportNode[]; // racine = liste ordonnée
```

> `num` (numérotation) est **dérivé**, jamais stocké dans l'état (cf. §3.3).

### 2.2 Règles de contenance (invariants — à faire respecter dans la logique, pas seulement dans l'UI)

| Parent | Enfants acceptés |
|---|---|
| racine | chapter, group, component, comment |
| `chapter` | chapter, group, component, comment |
| `group` | component, comment uniquement (pas de chapitre, pas de groupe imbriqué) |
| `component` | aucun |
| `comment` | aucun |

Fonction de référence : `accepts(parent: ReportNode | null, childType: NodeType): boolean` (`null` = racine, accepte tout).

### 2.3 Source de la bibliothèque

La bibliothèque **ne doit pas être codée en dur** : elle doit être alimentée par les composants réellement disponibles pour le dashboard courant (les 7 composants PLN du dashboard « plan-audit » aujourd'hui) et par les commentaires disponibles (ceux que le logiciel permet déjà de sélectionner). Le prototype contient 7 composants et 5 commentaires **uniquement à titre d'exemple** (textes issus de la Note Flash DG 2026).

---

## 3. Logique métier (fonctions pures, testables, hors composants)

Créer un module `reportTree` (ex. `src/features/report-tree/treeOps.ts`) **sans dépendance React**, contenant :

### 3.1 Opérations
- `findNode(tree, id) → { node, list, index, parent } | null` (recherche récursive).
- `isDescendant(ancestor, id) → boolean`.
- `insertAt(tree, node, targetId | null, pos: 'before' | 'after' | 'inside') → ReportTree` : renvoie un **nouvel arbre** (immutabilité) ; si l'insertion est interdite par `accepts`, renvoie l'arbre inchangé. `targetId = null` ⇒ ajout en fin de racine. `inside` déplie le conteneur cible.
- `moveNode(tree, id, targetId, pos)` : refuse si `id === targetId`, si la cible est un descendant du nœud déplacé, ou si `accepts` échoue.
- `removeNode`, `updateNode(id, patch)`.
- `moveUp`, `moveDown` : échange avec le frère voisin (sans sortir du parent).
- `indent` (→) : le nœud devient **dernier enfant du frère précédent** si celui-ci est `chapter` ou `group` et accepte le type.
- `outdent` (←) : le nœud sort de son parent et est inséré **juste après** celui-ci, si le grand-parent (ou la racine) l'accepte.
- `setAllOpen(tree, open)`.
- `createFromLibrary(item) → ReportNode` (copie titre, ref, texte ; nouvel id).

### 3.2 Position de dépôt (`pos`)
Calcul à partir de la position verticale du pointeur sur la ligne cible (ratio `y` de 0 à 1) :
- si la cible est un **conteneur** (chapter/group) et `0.28 < y < 0.72` ⇒ `inside` ;
- sinon `y < 0.5` ⇒ `before`, sinon `after`.
- Si le résultat est interdit (invariants §2.2 ou descendant), **ne pas autoriser le drop** (pas de `preventDefault`, pas d'indicateur).

### 3.3 Numérotation et sommaire
- Fonction pure `computeNumbering(tree) → Map<id, string>` : seuls les `chapter` sont numérotés, hiérarchiquement (`1`, `1.1`, `1.2`, `2`…). Les groupes, composants et commentaires **ne consomment pas** de numéro et héritent de la numérotation du chapitre parent.
- Le sommaire = chapitres uniquement, avec pour chaque chapitre des pastilles résumant son contenu direct (ref des composants, « Texte » pour un commentaire sans ref, `Titre du groupe · N` pour un groupe).
- Calculé par `useMemo` à partir de l'arbre, jamais stocké.

### 3.4 Export
`toExportJson(tree, meta)` produit :

```json
{
  "rapport": "Note Flash Direction Générale",
  "sommaire": [
    {
      "type": "chapter", "title": "…", "numero": "1",
      "enfants": [
        { "type": "comment", "title": "Synthèse exécutive", "ref": "COM-SYN", "texte": "…" },
        { "type": "group", "title": "Vue d’ensemble", "enfants": [
            { "type": "component", "title": "…", "ref": "PLN-01" }
        ]}
      ]
    }
  ]
}
```
Règles : omettre `enfants` si vide ; `texte` uniquement pour les commentaires ; inclure `options` (style / longueur / instruction) si présentes. **Confirmer le nom des clés avec le consommateur réel (workflow n8n / générateur docx)** avant de figer le contrat ; ajouter un champ `version: 1` au JSON exporté.

---

## 4. Drag & drop et clavier

### 4.1 Sources de drag
- Une **ligne de l'arbre** (déplacement) : `draggable`, payload = `{ id }`.
- Un **élément de bibliothèque** (création) : payload = `{ lib: ref }`. Un composant peut être utilisé **plusieurs fois** ; l'élément déjà utilisé est seulement **grisé** (indication), jamais bloqué.

### 4.2 Zones de dépôt
- Sur une ligne : `before` / `after` / `inside` (§3.2), avec indicateur visuel (barre au-dessus, barre en dessous, fond teinté + bordure pour `inside`).
- Sur la zone vide de l'arbre : ajout **en fin de racine** (et, pour un déplacement, sortie vers la racine).
- Pendant le drag, stocker le payload dans un `ref` (pas dans l'état React) pour éviter les re-rendus à chaque `dragover`.
- Nettoyer les indicateurs sur `dragend` et `drop`.

### 4.3 Alternative clavier / accessibilité (obligatoire)
- Chaque ligne : `tabIndex=0`, rôle `treeitem`, conteneur `role="tree"`, `aria-level`, `aria-expanded` pour les conteneurs, `aria-selected`.
- Boutons d'action par ligne (visibles au survol et au focus) : monter ↑, descendre ↓, indenter →, désindenter ←, supprimer ✕, tous avec `aria-label` en français.
- Navigation : ↑/↓ déplacent le focus, ←/→ replient/déplient, Suppr supprime la sélection, `Alt+↑/↓` déplace le nœud.
- Focus visible, contraste suffisant, `prefers-reduced-motion` respecté.

### 4.4 Annuler
Pile d'historique (40 niveaux max) alimentée **avant chaque mutation structurelle** (ajout, suppression, déplacement, indentation, reset). Les frappes dans un titre ou un commentaire **ne créent pas** d'entrée d'historique (ou sont regroupées). Bouton « Annuler » + `Ctrl/Cmd+Z`.

---

## 5. Menus coulissants rétractables (point central de la demande)

Reproduire le comportement visible sur la capture « Exécution séquentielle multi-endpoints ». Composant générique `CollapsiblePanel` (ou composant existant du projet) :

```ts
interface CollapsiblePanelProps {
  id: string;                    // 'A' | 'B' | 'S' | 'E' … (sert aussi de raccourci clavier)
  side: 'left' | 'right';
  title: string;                 // ex. "Composants"
  icon: ReactNode;
  badge?: number | string;       // pastille en bas du rail replié
  collapsed: boolean;
  onToggle(id: string): void;
  width?: number;                // défaut 290 px déplié
  children: ReactNode;
}
```

### 5.1 Disposition de la zone de travail
Ligne flex horizontale, `gap` 10 px, panneaux à coins très arrondis (≈ 18 px) :

`[A Composants] [B Commentaires] [ZONE CENTRALE : Structure du rapport] [S Sommaire] [E Export JSON]`

- Zone centrale : `flex: 1 1 0`, `min-width: 0`.
- Panneaux latéraux : largeur fixe dépliée (≈ 290 px), **≈ 56 px** repliée, transition de `flex-basis` (≈ 240 ms), désactivée si `prefers-reduced-motion`.
- Défaut : A et S dépliés ; B et E repliés.

### 5.2 Apparence replié (rail)
De haut en bas : bouton chevron ; icône dans une pastille ; **libellé pivoté** (`writing-mode: vertical-rl; transform: rotate(180deg)`, lecture de bas en haut, suffixé de la lettre raccourci, ex. « Composants (A) ») ; **pastille de compteur** en bas.
- Chevron : panneau **gauche** replié `›` / déplié `‹` ; panneau **droit** replié `‹` / déplié `›`.
- Cliquer **n'importe où sur le rail** déplie le panneau.

### 5.3 Compteurs (pastilles)
- A : nombre de composants **non encore utilisés** dans l'arbre.
- B : nombre de commentaires **non encore utilisés**.
- S : nombre de chapitres.
- E : indicateur `{ }` (pas de compteur).

### 5.4 Raccourcis et modes
- Touches **A, B, S, E** (hors champ de saisie, sans modificateur) : plier/déplier le panneau correspondant. Éviter les collisions avec des raccourcis existants (par ex. « D » et « E » déjà utilisés par « Docs Office (D) » et « Workflow (E) » dans l'écran Séquentiel) : **vérifier et adapter les lettres** ; si collision, documenter le choix.
- **Mode focus** (bouton d'en-tête) : replie tous les panneaux latéraux d'un clic ; un second clic restaure l'état précédent.
- Persistance de l'état replié/déplié (localStorage ou préférences utilisateur de l'app) sous une clé versionnée, avec `try/catch`.
- Responsive (< 1000 px) : empilement vertical ; un panneau replié devient une barre horizontale (libellé non pivoté, pastille à droite).
- Accessibilité : `aria-expanded` et `aria-controls` sur le bouton chevron ; le contenu replié doit être retiré de l'ordre de tabulation (`inert` ou `hidden`).

---

## 6. Découpage en composants React (proposition)

```
features/report-tree/
  ReportTreeBuilder.tsx        // conteneur : disposition des 5 panneaux, état, mode focus
  hooks/useReportTree.ts       // reducer + historique + persistance (appelle treeOps)
  hooks/usePanels.ts           // états repliés + raccourcis + mode focus
  hooks/useTreeDnd.ts          // drag & drop (payload en ref, calcul de pos)
  components/
    LibraryPanel.tsx           // props: items, usedRefs, onAdd ; sert pour A et B
    TreeView.tsx               // rendu récursif + role="tree"
    TreeRow.tsx                // ligne : chevron, badge de type, n°, ref, titre éditable, actions
    CommentEditor.tsx          // textarea sous un nœud comment
    SummaryPanel.tsx           // sommaire numéroté + pastilles
    ExportPanel.tsx            // JSON en lecture seule + bouton Copier
    CollapsiblePanel.tsx       // §5 (ou composant existant)
  lib/treeOps.ts               // fonctions pures §3
  lib/types.ts
  __tests__/treeOps.test.ts
```

- Utiliser `useReducer` (actions : `ADD_FROM_LIB`, `ADD_NODE`, `MOVE`, `REMOVE`, `UPDATE`, `INDENT`, `OUTDENT`, `UP`, `DOWN`, `TOGGLE`, `SET_ALL_OPEN`, `RESET`, `CLEAR`, `UNDO`, `HYDRATE`) ou le gestionnaire d'état du projet.
- `React.memo` sur `TreeRow`, clés = `node.id` (jamais l'index).
- **Titres et textes** : champs contrôlés avec mise à jour locale puis envoi différé (debounce ≈ 250 ms) pour ne pas re-rendre tout l'arbre à chaque frappe ni perdre le focus.

### 6.1 Ajout contextuel
- Boutons de barre d'outils : « + Chapitre », « + Groupe de composants », « + Commentaire libre ».
- Cible d'insertion : si un nœud conteneur (chapter/group) est sélectionné ⇒ **dedans** ; si un nœud feuille est sélectionné ⇒ dans **son parent** ; sinon ⇒ racine. Si l'insertion est refusée par `accepts` (ex. chapitre dans un groupe), remonter au premier ancêtre qui accepte.
- Le bouton « + » d'un élément de bibliothèque suit la même règle. Le nouvel élément devient la sélection.
- Libellés par défaut : « Nouveau chapitre », « Nouveau groupe », « Commentaire ».

---

## 7. Intégration dans la modale existante

La modale « Rapport Gemini & Word » comporte les onglets : `1. Templates & Aperçu visuel`, `2. Composants & Instructions (7/7)`, `3. Questions (0)`, `Rapport généré (.docx/.doc)`.

À faire :
1. Ajouter le TreeView comme **nouvel onglet** (ex. « Structure du rapport ») placé après l'onglet 2, ou comme mode d'affichage alternatif de l'onglet 2. **Ne pas supprimer** l'actuelle liste cochable.
2. **Synchronisation avec les cases à cocher** : un composant coché dans l'onglet 2 est « disponible » dans l'arbre ; un composant présent dans l'arbre doit apparaître coché. Définir une **source de vérité unique** : proposition — l'arbre fait foi pour l'ordre et le regroupement, les cases à cocher pour l'inclusion. Si l'utilisateur décoche un composant déjà placé, le **retirer de l'arbre** après avertissement non bloquant (message dans l'interface, pas de `alert()`).
3. Les réglages par composant (Style d'analyse, Longueur, Instruction / Focus spécifique) restent attachés au composant ; dans l'arbre, afficher un **indicateur** si des instructions spécifiques sont définies, et ouvrir ce même formulaire au clic (panneau latéral ou popover).
4. Le bouton « Générer & Télécharger (.docx) » doit envoyer **la structure de l'arbre** (ordre, regroupements, numérotation) au workflow de génération, en plus des paramètres existants.
5. « Par défaut » : restaure la structure par défaut du template sélectionné (cf. `def()` du prototype comme exemple : 2 chapitres, groupes PLN-01/02/03 et PLN-04/05). « Sync Paramètres » : réaligner l'arbre sur la liste des composants cochés.
6. Persister l'arbre **par dashboard et par template** (clé du type `reportTree:{dashboardId}:{templateId}`), côté serveur si l'application a déjà une persistance de préférences, sinon localStorage avec `try/catch`.

---

## 8. Impact sur la génération du rapport (côté n8n / docx)

À valider avec le propriétaire du produit avant implémentation (les ajouter à la liste de questions §12 si non tranchés) :

- **Chapitres** → titres de niveau 1/2/3 Word, numérotés comme dans le sommaire ; page de couverture et tableaux d'identité du template inchangés.
- **Groupe de composants** → proposition par défaut : les composants du groupe sont **insérés à la suite, sans saut de page entre eux**, sous un intertitre (le titre du groupe), avec « conserver avec le suivant » pour éviter qu'ils soient séparés ; une synthèse/commentaire unique peut être générée pour tout le groupe (au lieu d'un commentaire par composant).
- **Commentaire** → texte tel que saisi, ou texte généré par Gemini si le commentaire est vide et un style/longueur sont définis.
- L'ordre de l'arbre est **l'ordre du document** ; aucune réorganisation côté serveur.

---

## 9. Style et ergonomie (fidélité au prototype)

- Thème sombre cohérent avec l'application ; rayon des panneaux ≈ 18 px ; boutons secondaires à fond légèrement teinté et bordure fine.
- Badges de type sur chaque ligne : **Chapitre** (accent), **Groupe** (ambre), **Graphique** (bleu), **Texte** (vert). Les libellés ne sont pas en majuscules.
- Chapitres : titre en gras, taille supérieure, numéro d'accent devant le titre.
- Enfants indentés de 20 px avec filet vertical en pointillés (ambre pour un groupe). Les enfants d'un **groupe s'affichent en grille** (colonnes d'au moins 210 px) pour rendre visible le « regroupement ».
- État vide explicite : « Glissez ici un graphique ou un commentaire. » ; arbre vide : « Rapport vide. Ajoutez un chapitre ou glissez un élément de la bibliothèque. »
- Barre de statut sous l'arbre : « N chapitres · N groupes · N graphiques · N commentaires ».
- Actions de ligne atténuées au repos, pleines au survol / focus / sélection.
- **Interdits** : `alert()`, `confirm()`, `prompt()` (utiliser des champs en ligne et des messages d'interface), états enregistrés dans le DOM, numérotation stockée.

---

## 10. Tests à écrire

**Unitaires (`treeOps`)** :
- `accepts` : toutes les combinaisons du tableau §2.2.
- `moveNode` : refus vers soi-même, vers un descendant, vers un parent qui n'accepte pas le type ; succès `before/after/inside`.
- `indent` / `outdent` : cas nominal, premier enfant (indent impossible), racine (outdent impossible), type refusé.
- `computeNumbering` : chapitres imbriqués, groupes et feuilles intercalés (ne décalent pas la numérotation).
- `toExportJson` : omission des clés vides, ordre conservé, présence de `version`.
- Historique : annulation après chaque type de mutation.

**Composants (React Testing Library)** :
- Ajout par bouton « + » d'un élément de bibliothèque avec chaque type de sélection.
- Repli / dépli d'un panneau (clic sur chevron, clic sur rail, raccourci clavier), compteur, mode focus (état restauré).
- Édition d'un titre : le focus n'est pas perdu, le sommaire se met à jour.
- Actions clavier ↑ ↓ → ← sur une ligne.

**E2E (si Playwright/Cypress en place)** : glisser un composant de la bibliothèque dans un groupe, réordonner deux chapitres, exporter le JSON et vérifier l'ordre.

---

## 11. Critères d'acceptation

1. Les 5 panneaux se replient/déplient comme sur la capture de référence (rail avec chevron, icône, libellé pivoté, pastille), avec persistance et mode focus.
2. L'utilisateur peut construire un rapport avec chapitres, sous-chapitres, groupes, graphiques et commentaires, dans **n'importe quel ordre**, par glisser-déposer **et** au clavier.
3. Les invariants §2.2 ne peuvent jamais être violés (même par manipulation rapide ou drop sur la mauvaise cible).
4. Le sommaire se met à jour en direct à chaque modification (structure et titres) et la numérotation est toujours cohérente.
5. L'export JSON reflète exactement l'arbre et est accepté par le générateur de rapport ; le .docx produit respecte l'ordre et les regroupements.
6. Les fonctions existantes de la modale (cases à cocher, réglages par composant, Par défaut, Sync Paramètres) fonctionnent toujours.
7. Aucun avertissement React en console (clés, accessibilité), pas de régression des tests existants, lint et types OK.
8. Performance : un arbre de 200 nœuds reste fluide (drag, frappe dans un titre).

---

## 12. Livrables et compte rendu attendu

1. Code du module `features/report-tree` (+ adaptation de la modale), tests, éventuelle documentation Storybook.
2. Un **compte rendu court** contenant : stack détectée, composants existants réutilisés (notamment le menu coulissant), fichiers créés/modifiés, écarts avec ce mémo et pourquoi, **questions ouvertes**.

**Questions ouvertes à poser avant ou pendant le travail :**
- Contrat exact du JSON attendu par le workflow n8n / générateur docx (noms de clés, versionnage).
- Rendu Word d'un groupe : à la suite, côte à côte (paysage), avec un commentaire unique ?
- Persistance : locale, par utilisateur, ou partagée par équipe ?
- Lettres de raccourci disponibles (collisions avec D et E de l'écran Séquentiel).
- Faut-il autoriser des groupes imbriqués ou des chapitres dans un groupe ? (le prototype l'interdit).
- Source réelle des commentaires (bibliothèque de commentaires existante, génération Gemini, saisie libre uniquement ?).

---

## 13. Addendum — Panneaux « Aperçu en direct (P) » et « Couverture (C) »

Deux panneaux coulissants supplémentaires, à droite de la zone centrale, avec le même `CollapsiblePanel` que A, B, S, E (ordre final : `[A][B] [Structure] [P][C][S][E]`). États par défaut : A et P dépliés ; B, C, S, E repliés. Largeurs dépliées : P ≈ 470 px, C ≈ 360 px. Raccourcis clavier **P** et **C** (même vérification de collisions qu'au §5.4). Prototype : `treeview_rapport.html`.

### 13.1 Modèle de données de la couverture

```ts
type CoverBlockKey = 'conf' | 'entite' | 'titre' | 'sous' | 'ligne' | 'table';
interface CoverConfig {
  blocks: { k: CoverBlockKey; on: boolean }[];   // ORDRE = ordre d'affichage sur la couverture
  conf: string;    // mention de confidentialité
  entite: string;  // entité émettrice
  titre: string;   // titre du rapport
  sous: string;    // sous-titre
  ligne: string;   // ligne descriptive (italique)
  rows: [string, string][]; // tableau d'identité : [rubrique, valeur], réordonnables, ajout/suppression
  opts: { fiche: boolean; sommaire: boolean };  // pages après la couverture
}
```
- Défaut = couverture de la Note Flash DG (valeurs dans `defCover()` du prototype). Bouton « Couverture par défaut ».
- Persistance : par dashboard + template (même schéma de clé que l'arbre, §7.6). Le **template** doit fournir la couverture par défaut.
- Panneau C : un bloc par élément (case d'activation, ↑ ↓, champ de saisie) ; le bloc « Tableau d'identité » contient l'éditeur de lignes (rubrique / valeur, ↑, ✕, « + Ligne »). Saisie = mise à jour en direct **sans reconstruire le formulaire** (focus conservé) ; les actions structurelles (ordre, ajout, suppression, reset) reconstruisent.
- Le dernier bloc « Statut » du tableau d'identité est une ligne comme les autres (pas de champ dédié).

### 13.2 Aperçu en direct (panneau P)
- Rendu **dérivé** de l'état (`tree` + `cover` + sélection), jamais stocké : à chaque modification de l'arbre, des titres, des commentaires ou de la couverture, l'aperçu est recalculé (même `useMemo` que le sommaire ; prévoir un `useDeferredValue`/debounce ≈ 100 ms si l'arbre est volumineux).
- Pages simulées au format A4 paysage (ratio 297/210), dans l'ordre : **couverture** (blocs actifs, dans l'ordre configuré) → **fiche d'identité & synthèse** (si `opts.fiche`) → **sommaire** (si `opts.sommaire`, chapitres numérotés et indentés) → **une page par chapitre de premier niveau** (sous-chapitres, groupes, graphiques et commentaires dans l'ordre de l'arbre) → une page « hors chapitre » pour les éléments posés à la racine.
- Représentation : commentaire = paragraphe (titre en gras + texte, ou « (commentaire à saisir) » si vide) ; composant = vignette (miniature de barres, code `PLN-xx`, titre) — **à remplacer par la vraie miniature du composant dashboard** quand elle est disponible ; groupe = cadre pointillé ambre contenant ses éléments en grille.
- La pagination est **indicative** (une page par chapitre, qui s'agrandit si le contenu déborde) ; elle ne prétend pas reproduire la pagination Word finale. Le compteur « N pages » en en-tête et la pastille du rail utilisent ce même calcul.
- Interaction : clic sur un bloc de l'aperçu ⇒ sélection du nœud correspondant dans l'arbre + défilement jusqu'à sa ligne ; le nœud sélectionné est surligné dans l'aperçu. Indicateur « en direct » (point animé, désactivé si `prefers-reduced-motion`).
- Le papier reste **blanc** même en thème sombre (représente la page Word).

### 13.3 Export JSON (extension du §3.4)
Ajouter `version: 1` et un objet `couverture` avant `sommaire` :
```json
"couverture": {
  "blocs": [
    { "id": "conf", "actif": true, "valeur": "…" },
    { "id": "titre", "actif": true, "valeur": "…" },
    { "id": "table", "actif": true, "lignes": [ { "rubrique": "Statut", "valeur": "…" } ] }
  ],
  "pages_suivantes": { "fiche_identite": true, "sommaire": true }
}
```
L'ordre du tableau `blocs` = ordre d'affichage. **Le générateur Word doit lire ce bloc** pour produire la page de couverture (mention, entité, titre souligné, sous-titre, ligne italique, tableau d'identité à libellés roses) au lieu de valeurs figées dans le template.

### 13.4 Critères d'acceptation supplémentaires
1. Toute modification (arbre, titre, texte de commentaire, bloc de couverture) est visible dans l'aperçu sans action utilisateur.
2. Réordonner ou désactiver un bloc de couverture change immédiatement la couverture de l'aperçu et l'ordre du JSON.
3. Le clic dans l'aperçu sélectionne le bon nœud ; la saisie dans les champs de couverture ne perd jamais le focus.
4. Le .docx généré reproduit la couverture et l'ordre des pages affichés dans l'aperçu (hors pagination fine).

---

## 14. Addendum — Modélisateur de présentation PowerPoint

Même architecture que le modélisateur de rapport (§1 à §13), appliquée à une présentation. **Référence fonctionnelle : `modelisateur_powerpoint.html`** (prototype autonome, même règles de réutilisation : composant de panneau coulissant existant, tokens de design du projet, logique pure séparée des composants React).

### 14.1 Différences de modèle

```ts
type PptNodeType = 'section' | 'slide' | 'component' | 'comment' | 'image';
interface PptNode extends ReportNode {
  type: PptNodeType;
  layout?: 'one' | 'two' | 'grid' | 'visual-right' | 'visual-left' | 'full'; // slide
  img?: string;      // ref d'un visuel de marque (slide : visuel de la disposition ; section : visuel du séparateur)
  notes?: string;    // notes de l'orateur (slide) → exportées dans le .pptx
}
```
Contenance (`accepts`) : racine = tout ; `section` = slide, component, comment, image (pas de section imbriquée) ; `slide` = component, comment, image ; feuilles = rien. **Un contenu déposé à la racine ou dans une section est automatiquement enveloppé dans une nouvelle diapositive** (`wrap`).

### 14.2 Diapositives générées automatiquement (ordre = `deckOrder()`)
Couverture → ordre du jour (option) → pour chaque section : séparateur (option) puis ses diapositives → clôture (option). La numérotation des diapositives est dérivée de cet ordre (jamais stockée) et affichée dans l'arbre, l'aperçu, le plan et le pied de page.

### 14.3 Panneaux
`[A Graphiques][B Commentaires][V Visuels de marque] [Structure] [P Aperçu des diapositives][C Couverture et marque][S Plan][E Export]`. Défauts : A et P dépliés. Le panneau V affiche les visuels en grille (glisser-déposer ou « + ») ; le panneau A affiche la **vraie miniature** de chaque graphique. Aperçu : diapositives 16:9 mises à l'échelle (container queries `cqw`), disposition par diapositive, clic ⇒ sélection du nœud, rendu dérivé en direct. Couverture : blocs ordonnables (mention, entité, titre, sous-titre, ligne), choix du visuel (grille), disposition (visuel à droite / plein visuel / bandeau), options (ordre du jour, séparateurs, clôture) + texte de clôture.

### 14.4 Visuels de marque et graphiques
- 12 photos fournies (IMG-01 à IMG-12) et 7 graphiques redessinés en charte rose (PLN-01 à PLN-07, fichiers du zip `Graphiques_PLN_charte_rose.zip`) sont embarqués dans le prototype. **En production : lire ces ressources depuis le dépôt / la médiathèque de marque du projet**, pas en dur. IMG-12 est en basse résolution (226×148 px) : à éviter en plein visuel.
- Aucune légende ne doit identifier les personnes ; les descriptions sont neutres. **Vérifier les droits d'utilisation** des photos (ressources de banque d'images) avant diffusion externe.
- Pour les graphiques PLN, **prévoir à terme le rendu natif** (graphiques PowerPoint éditables, ou SVG vectoriel) plutôt que des images PNG : demander au propriétaire du produit.

### 14.5 Export
- **JSON** : `version`, `type:'presentation'`, `couverture` (disposition, visuel, blocs, clôture), `options`, `plan` (sections → diapositives → contenus, avec `disposition`, `visuel`, `notes`, `ref`, `texte`). Contrat à valider avec le générateur.
- **.pptx** : le prototype génère le fichier côté navigateur avec **PptxGenJS 3.12.0** (A4 → 16:9, Calibri, bordeaux `7B1E3A`, rose `F2E6EA`), recadre les photos au format de leur zone via canvas (`crop`), place chaque graphique en « contain » dans une carte blanche, ajoute les notes de l'orateur. **En production, préférer la génération côté serveur** (même logique, mêmes dispositions) pour garantir la parité avec le workflow Word et la cohérence des gabarits ; garder le .pptx navigateur comme export rapide si souhaité.
- Les dispositions (`layout`) doivent avoir le **même rendu** dans l'aperçu et dans le .pptx : écrire des tests de parité (nombre de diapositives, ordre, présence des notes, recadrage).

### 14.6 Critères d'acceptation supplémentaires
1. Toute modification (structure, titre, commentaire, disposition, visuel, couverture) se reflète dans l'aperçu sans action.
2. Le .pptx exporté contient autant de diapositives, dans le même ordre, que l'aperçu ; les notes sont présentes ; les photos ne sont jamais déformées.
3. Un graphique ajouté sans cible crée une diapositive ; un graphique déposé sur une diapositive s'y ajoute.
4. Mode focus, plein écran, persistance des panneaux : identiques au modélisateur de rapport.

---

## 15. Addendum — Modélisateur de charte graphique (source unique des styles)

**Référence : `modelisateur_charte_graphique.html`.** Principe : la charte est **réglée une seule fois** et lue par les modélisateurs Word, PowerPoint et Excel **par rôle** (jamais par code couleur en dur). Remplacer toute constante `7B1E3A`, `F2E6EA`, `D9BFC8`, etc. du projet par une lecture de la charte.

### 15.1 Modèle (export JSON, `version: 1`, `type: 'charte-graphique'`)
- `couleurs` : 9 rôles — `primary`, `tint`, `line`, `rose` (accent), `text`, `muted`, `success`, `warning`, `danger`.
- `typographie` : `titres`, `texte`, `tailles_pt` (`title`, `h1`, `body`, `small`, `slideTitle`, `slideBody`). Polices limitées à celles installées d'office dans Office.
- `logo` : image (base64 ≤ 600 Ko) ou monogramme de remplacement ; `emplacement` (en-tête gauche / droite / aucun), `hauteur_pt`, `sur_couverture`.
- `entete` / `pied` : texte, alignement, filet, format de numéro de page (`Page N`, `N / total`, `N`, aucun), option « ni en-tête ni pied sur la couverture ».
- `couverture` : mention de confidentialité, visuel (réf. de la médiathèque), disposition. `diapositives` : pied et numérotation. `tableaux` : arrondi, zèbrage.
- `mappages` : documente quel rôle alimente quel élément (Word : titres = `primary`, en-tête de tableau = `primary` + texte blanc, libellés = `tint`, confidentialité = `danger` ; PowerPoint : fond de séparateur = `primary`, cartes = `tint` ; Excel : bandeau et en-têtes = `primary`, zèbrage = `tint`, statuts = `success` / `warning` / `danger` / `rose`).

### 15.2 À implémenter
1. Un **magasin de charte unique** (par organisation, éventuellement par dashboard) servi par l'API, chargé par les trois modélisateurs ; versionner chaque modification.
2. Trois sorties dérivées de la même source : **variables CSS** (`--brand-*`, pour l'UI et les aperçus), **jetons Office** (hex sans `#`, pour docx / pptxgenjs / openpyxl côté génération), **JSON** complet (import / export).
3. **Contrôle qualité bloquant à l'enregistrement** : 10 associations testées au seuil **WCAG AA (4,5:1)** (texte sur blanc, blanc sur couleur principale, couleur principale sur teinte, badges blancs sur succès / alerte, etc.), avec correction automatique (assombrissement par paliers). Reprendre la même fonction `ratio()` des deux côtés (aperçu et génération).
4. Dérivation automatique `tint` / `line` / `rose` à partir de `primary` (mélange avec le blanc à 90 %, 75 %, 50 %) comme valeur par défaut, modifiable.
5. Import / export de charte, annulation (40 niveaux), mêmes panneaux coulissants et mode focus que les autres modélisateurs.

### 15.3 Point d'attention
Avec la charte actuelle (bordeaux `7B1E3A`), la couleur de vigilance `B26A00` donne **4,2:1** sur blanc, sous le seuil AA : elle sert aujourd'hui aux en-têtes ambre du rapport (texte blanc dessus) et aux libellés « Points de vigilance ». Décider avec le propriétaire du produit : assombrir (≈ `A06000`) ou accepter l'écart (couleur décorative, grands corps seulement).
