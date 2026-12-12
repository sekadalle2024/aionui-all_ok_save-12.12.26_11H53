# Mémo d'implémentation — Workflow Documentaire (Version Démo Front-End)

Ce dossier (`Doc workflow documentaire version demo`) contient une **version autonome, purement front-end et figée** du composant **Workflow Documentaire** (barre `Menu & Recherche`, arborescence `TreeView` navigable et menu contextuel droit complet).

Il a été conçu pour s'intégrer directement dans le panneau **`Slide Menu E · Workflow`** du projet cible (**Workflow builder - séquentiel**), sans backend, sans fenêtre de chat, sans base SQLite et sans identifiants utilisateurs.

---

## 1. Périmètre et garanties de cette version démo

### Ce qui fonctionne (Navigation & Exploration)
- **Arborescence `TreeView` interactive** : déplier/replier les dossiers, exercices, workflows par nature, phases et collections documentaires au clic ou via les chevrons.
- **Sélection & Cases à cocher tri-état** (`checked`, `indeterminate`, `unchecked`) avec compteur en temps réel (`X coché(s)`).
- **Barre `Menu & Recherche`** :
  - Recherche instantanée dans les libellés, rôles et codes missions (avec conservation automatique des chemins parents).
  - Actions de navigation : `Tout déplier`, `Tout replier`, `Tout cocher` / `Tout décocher`.
  - Sélecteur de **Thèmes** actif en temps réel (thème par défaut `'slide-menu-e'` calibré sur `#1C1F24` / `#23272E` / `#2F343D`, sans modifier le DOM global de l'application hôte).
- **Menu contextuel droit (`WorkflowDemoContextMenu`)** :
  - S'ouvre au clic droit sur n'importe quel nœud ou zone libre du `TreeView`, ainsi qu'au clic sur le bouton `⋮` au survol d'une ligne.
  - Repositionnement automatique (`fixed`) pour ne jamais dépasser de la fenêtre à droite ou en bas dans `Slide Menu E`.
  - Sections accordéon navigables : `Collection documentaire`, `Exporter état`, `Mode view`, `Thèmes`, `Suivi des recos`, `Plan annuel d'audit`, `Risk management`, `Mission d'audit` (avec sous-menus import/export/design), `Service audit & risques`, `Statut` et `Ajouter workflow par nature`.

### Ce qui est volontairement désactivé / supprimé
- **Aucun backend** : zéro appel `fetch('/api/...')`, zéro endpoint de partage, zéro serveur Express.
- **Aucune fenêtre de chat** : tout l'espace chat (`EauditChatWorkspace`) et la section `Chat` du menu contextuel ont été retirés.
- **Aucune base SQLite** : zéro dépendance à `eAuditSqliteStore`, `aionui.db` ou aux propriétés `sqlite*`.
- **Aucun identifiant utilisateur ni clé API** : zéro `userId`, `ownerEmail`, `email`, `userApiKey` ou `teamApiKey`. Les intervenants sont représentés uniquement par des libellés de rôles génériques (`Chef de mission`, `Auditeur Senior`, etc.).
- **Boutons d'action non fonctionnels (no-op démo)** : cliquer sur une action métier (Ajouter, Supprimer, Dupliquer, Renommer, Importer, Exporter, Partager, Verrouiller PIN, Notes, Versions, etc.) ferme le menu contextuel et ne modifie aucune donnée (affiche uniquement une notification discrète désactivable via `showDemoActionNotice={false}`).

---

## 2. Arborescence du package à copier

Copier l'intégralité du dossier `Doc workflow documentaire version demo` dans le projet cible (par exemple sous `src/features/workflow-demo/` ou `src/components/workflow-demo/`) :

```text
workflow-demo/
├── index.ts                              # Point d'entrée (exports publics)
├── MEMO_IMPLEMENTATION_AGENT.md          # Ce mémo d'intégration
├── types/
│   └── workflowDemo.ts                   # Types TypeScript front-end uniquement
├── data/
│   └── frozenWorkflowDemoData.ts         # Jeu de données hiérarchique figé (E-audit)
├── utils/
│   ├── workflowDemoTreeOps.ts            # Fonctions pures de recherche, comptage & tri-état
│   └── workflowDemoThemes.ts             # Palettes CSS scopées (défaut: 'slide-menu-e')
├── styles/
│   └── workflowDemo.css                  # Scrollbar fine & variables CSS scopées (.wfd-root)
└── components/
    ├── WorkflowDocumentaireDemo.tsx      # Composant principal (Menu & Recherche + TreeView)
    └── WorkflowDemoContextMenu.tsx       # Menu contextuel droit complet avec accordéons
```

> **Important** : tous les imports internes sont relatifs au dossier lui-même (`../types/...`, `../utils/...`, etc.). Aucun import ne pointe vers l'extérieur.

---

## 3. Dépendances requises dans le projet cible

Le composant n'utilise que :
- `react` (`^18` ou `^19`)
- `lucide-react` (icônes standard de l'arborescence et du menu contextuel)
- **Tailwind CSS** (classes utilitaires standard : `flex`, `rounded-md`, `border`, `text-xs`, `truncate`, `fixed`, `z-[100]`, etc.)

Aucune bibliothèque lourde (`exceljs`, `docx`, `jspdf`, `recharts`, `sqlite`) n'est requise.

---

## 4. Intégration dans `Slide Menu E · Workflow`

Dans le composant qui rend la carte **`Workflow / Slide Menu E`** (colonne de droite visible sur l'écran `11. Workflow builder - séquentiel`) :

### Étape 1 — Importer le composant
```tsx
import { WorkflowDocumentaireDemo } from './workflow-demo';
```

### Étape 2 — Remplacer le placeholder de `Slide Menu E · Workflow`
Le composant est conçu en `h-full w-full min-h-0 flex flex-col`. Il faut donc que le conteneur parent de `Slide Menu E` dispose d'une hauteur bornée (`flex-1 min-h-0` ou hauteur fixe/viewport) pour que le scroll interne de l'arborescence fonctionne correctement :

```tsx
<div className="flex h-full min-h-0 flex-col rounded-xl border border-[#2F343D] bg-[#1C1F24]">
  {/* En-tête existant de Slide Menu E */}
  <div className="flex shrink-0 items-center justify-between border-b border-[#2F343D] px-3.5 py-2.5">
    <div>
      <div className="text-xs font-semibold text-gray-200">Workflow</div>
      <div className="text-[11px] text-gray-400">Slide Menu E</div>
    </div>
  </div>

  {/* Corps du panneau : intégration directe du Workflow Documentaire Démo */}
  <div className="min-h-0 flex-1 p-2">
    <WorkflowDocumentaireDemo
      defaultThemeId="slide-menu-e"
      showDemoActionNotice={true}
      onSelectNode={(node) => {
        // Optionnel : synchroniser un état de sélection dans le builder
        console.debug('Nœud sélectionné (démo):', node.id, node.label);
      }}
      onDemoActionAttempt={(actionLabel, node) => {
        // Optionnel : journaliser ou ignorer l'action non fonctionnelle
        console.debug('Action démo inactive:', actionLabel, node?.label);
      }}
    />
  </div>
</div>
```

---

## 5. Props disponibles (`WorkflowDemoDocumentProps`)

| Prop | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| `initialTrees` | `WorkflowDemoTreeNode[]` | `FROZEN_WORKFLOW_DEMO_TREES` | Permet de fournir ou restreindre les branches figées affichées. |
| `defaultExpandedIds` | `string[]` | `DEFAULT_DEMO_EXPANDED_IDS` | Identifiants des dossiers dépliés au montage initial. |
| `defaultThemeId` | `WorkflowDemoThemeId` | `'slide-menu-e'` | Palette initiale (`'slide-menu-e'`, `'automatique'`, `'gris-fonce'`, `'noir-mat'`, `'bordeaux'`, `'blanc'`). |
| `showDemoActionNotice` | `boolean` | `true` | Affiche un bandeau temporaire discret lorsqu'un bouton d'action inactif est cliqué. |
| `onSelectNode` | `(node: WorkflowDemoTreeNode) => void` | `undefined` | Callback déclenché au clic sur un nœud de l'arbre. |
| `onDemoActionAttempt` | `(actionLabel: string, node: WorkflowDemoTreeNode \| null) => void` | `undefined` | Callback déclenché lors du clic sur un bouton non fonctionnel du menu contextuel ou de la barre supérieure. |
| `onClose` | `() => void` | `undefined` | Affiche un bouton `X` dans la barre supérieure si renseigné (utile si `Slide Menu E` peut être refermé). |
| `className` | `string` | `''` | Classes CSS supplémentaires sur la racine `.wfd-root`. |

---

## 6. Points d'attention pour l'agent d'intégration

1. **Isolation CSS (`workflowDemo.css`)** :
   - Les variables `--wfd-*` sont appliquées en style inline sur `.wfd-root` et sur le menu contextuel `.wfd-context-menu`. Elles n'écrivent jamais sur `document.documentElement` et ne rentrent pas en conflit avec Tailwind ou le thème sombre du projet cible.
   - Vérifier que le bundler (Vite / Next.js) autorise l'import CSS relatif `import '../styles/workflowDemo.css';` dans `WorkflowDocumentaireDemo.tsx`.
2. **Hauteur du conteneur parent (`min-h-0`)** :
   - Si `Slide Menu E` utilise une mise en page flex verticale, s'assurer que le wrapper du composant possède `min-h-0 flex-1` (ou une hauteur explicite) afin que la zone `role="tree"` scrolle proprement sans étirer toute la page.
3. **Z-index du menu contextuel (`z-[100]`)** :
   - `WorkflowDemoContextMenu` utilise `fixed z-[100]`. Si le parent direct dans le projet hôte applique un `transform` CSS (qui crée un nouveau contexte d'empilement pour `position: fixed`), il est recommandé soit d'éviter `transform` sur le conteneur de `Slide Menu E`, soit d'envelopper le menu contextuel dans `createPortal(..., document.body)`.
4. **Personnalisation des données figées** :
   - Pour adapter l'arborescence à un scénario spécifique du builder séquentiel, éditer directement `data/frozenWorkflowDemoData.ts` ou passer une prop `initialTrees` filtrée (par exemple uniquement `Exercice 2026` ou `Audit trésorerie`).
