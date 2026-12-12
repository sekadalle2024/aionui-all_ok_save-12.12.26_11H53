# 📋 MEMO D'ARCHITECTURE - Composant claraPapierTravailService.ts

**Date de création:** 3 décembre 2026  
**Projet source:** ClaraVerse (H:\ClaraVerse)  
**Projet cible:** Aionui_client (G:\Aionui_client)  
**Version du composant:** 1.0

---

## 🎯 VUE D'ENSEMBLE

### Rôle du composant

Le composant `claraPapierTravailService.ts` est un **service spécialisé** pour le traitement des **papiers de travail d'audit** (audit workpapers) provenant des réponses de l'endpoint n8n. Il transforme les données JSON complexes en structures UI spécialisées pour l'affichage des feuilles de test de révision des comptes.

### Responsabilités principales

1. **Détection automatique** des papiers de travail dans les réponses n8n
2. **Transformation** des données JSON en structures exploitables
3. **Pivot** des tables Markdown pour un affichage optimisé
4. **Extraction** des métadonnées (signature, référence, nature de test)
5. **Préparation** des données pour le rendu UI spécialisé

---

## 🏗️ ARCHITECTURE TECHNIQUE

### Localisation dans ClaraVerse

```
H:\ClaraVerse\
├── src\
│   └── services\
│       ├── claraPapierTravailService.ts    ← Composant principal
│       ├── claraChatService.ts             ← Traitement des messages/réponses
│       └── claraApiService.ts              ← Communication avec n8n
├── public\
│   ├── papier-travail-schema-calcul.js     ← Schéma de calcul
│   ├── papier-travail-totalisation.js      ← Totalisation automatique
│   └── papier-travail-cross-ref-horizontale.js ← Cross-références
└── Doc papier de travail javascript\       ← Documentation détaillée
```

### Dépendances techniques

#### Dépendances directes
- **TypeScript** (langage)
- **Aucune librairie externe** (service autonome)

#### Interactions avec d'autres services
1. **claraChatService.ts** → Appelle `claraPapierTravailService` pour détecter et traiter les papiers de travail
2. **claraApiService.ts** → Fournit les données JSON depuis l'endpoint n8n
3. **Scripts JavaScript (public/)** → Ajoutent des fonctionnalités UI après le rendu

---

## 🔄 FLUX DE TRAITEMENT

### 1. Détection des papiers de travail

```typescript
detectPapierTravail(data: any): boolean
```

**Critères de détection:**
- Présence de la clé `"Nature de test"` dans les données
- Recherche récursive dans les objets et tableaux
- Recherche dans les clés comme `"etape"`, `"feuille"`
- Support des variations: `"nature de test"`, `"nature_de_test"`, `"Nature de Test"`

**Cas d'usage:**
```javascript
// Exemple de structure détectée
{
  "Etape mission - Feuille couverture": [
    {
      "table 1": [
        {
          "Nature de test": "Rapprochement"  // ← Détection ici
        }
      ]
    }
  ]
}
```

### 2. Transformation Markdown → Pivot

```typescript
pivotMarkdownTables(markdown: string): string
```

**Objectif:** Transformer les 2 premières tables Markdown de N-colonnes en 2 colonnes (Rubrique | Description)

**Avant (table horizontale):**
```
| Client | Exercice | Date | Référence |
|--------|----------|------|-----------|
| FILTRACI | 2023 | 15/03/2026 | Test-Caisse-001 |
```

**Après (table pivotée):**
```
| Rubrique | Description |
|----------|-------------|
| Client | FILTRACI |
| Exercice | 2023 |
| Date | 15/03/2026 |
| Référence | Test-Caisse-001 |
```

**Algorithme:**
1. Découpe le markdown en sections
2. Détecte les tables Markdown (lignes commençant par `|`)
3. Pour les 2 premières tables uniquement:
   - Extrait les en-têtes (ligne 1)
   - Extrait les données (ligne 3+)
   - Reconstruit en format vertical
4. Garde les autres tables intactes

### 3. Traitement JSON complet

```typescript
process(data: any): string
```

**Entrée:** Objet JSON de la réponse n8n  
**Sortie:** String formatée `"__PAPIER_TRAVAIL__" + JSON.stringify(papierData)`

**Étapes de traitement:**

1. **Extraction des tables spécifiques:**
   - `table 0` ou `signature worksheet` → Signature
   - `table 1` → Informations mission
   - `table 2` ou `objectifs` → Objectifs
   - `table 3` ou `travaux` → Travaux à effectuer
   - `table 5` ou `modelised table` → Table de test principale
   - `table 8` ou `cross references documentaire` → Références
   - `table 9` ou `legendes` → Légendes
   - `table 10` ou `revue manager` → Revue manager

2. **Extraction des métadonnées:**
   - Référence du papier de travail
   - Préparateur (initiales)
   - Réviseur (initiales)
   - Objectifs (texte)

3. **Transformation de la revue manager:**
```typescript
// Format d'entrée
{
  "no": "1",
  "Titre": "Point de revue",
  "Statut": "Validé"
}

// Format de sortie
{
  num: 1,
  titre: "Point de revue",
  statut: 'ok', // ou 'warn' ou 'ko'
  prep: "",
  rev: ""
}
```

4. **Construction de l'objet final:**
```typescript
const papierData = {
  reference: "Test-Caisse-001",
  signature: { Client: "FILTRACI", Exercice: "2023", ... },
  missionInfo: { "Etape de mission": "...", "Nature de test": "Rapprochement" },
  objectives: "S'assurer de la réalité physique...",
  tasks: [{ no: "1", travaux: "..." }, ...],
  testSection: {
    headers: ["N°", "Date inventaire", "Réf. PV", ...],
    rows: [{ "N°": "1", "Date inventaire": "31/01/2023", ... }, ...]
  },
  legends: [{ Légende: "...", Symboles: "+" }, ...],
  managerReview: [{ num: 1, titre: "...", statut: 'ok' }, ...],
  crossRefs: [{ no: "1", "Cross references": "[A01]", Document: "..." }, ...],
  preparer: "KMP",
  reviewer: "JFK"
}
```

5. **Retour du résultat:**
```typescript
return "__PAPIER_TRAVAIL__" + JSON.stringify(papierData);
```

Le préfixe `__PAPIER_TRAVAIL__` permet au composant UI de reconnaître qu'il s'agit d'un papier de travail à afficher avec le renderer spécialisé.

---

## 🔍 MÉTHODES PRIVÉES

### findTable(data: any, keywords: string[]): any

**Rôle:** Recherche une table spécifique dans la structure JSON complexe

**Stratégies de recherche:**
1. **Niveau 1:** Recherche directe dans les clés de premier niveau
2. **Niveau 2:** Recherche dans les tableaux (structures comme `"Etape mission - Feuille couverture"`)
3. **Niveau 3:** Recherche dans les sous-objets

**Exemple:**
```typescript
// Recherche de la table 1
findTable(data, ["table 1"])

// Peut trouver:
data["table 1"]  // Niveau 1
data["Etape mission"][0]["table 1"]  // Niveau 2
```

---

## 🎨 INTÉGRATION AVEC LES SCRIPTS JAVASCRIPT

### Scripts complémentaires (dossier public/)

#### 1. papier-travail-schema-calcul.js

**Rôle:** Génère automatiquement le schéma de calcul au-dessus de la table principale

**Déclenchement:** Basé sur la valeur de `"Nature de test"`

**Modèles disponibles:**
- **Validation:** `| Solde N | Solde N-1 | Variation | Conclusion |`
- **Mouvement:** `| (A) | (B) | (C) | (D) = (A+B-C) | (E) | (F) = (D)-(E) |`
- **Rapprochement:** `| (A) | (B) | (C) = (A) - (B) |`
- **Séparation:** `| (A) | (B) | (C) = (A) - (B) |`
- **Estimation:** `| A | B | C = A*B | D | E = C - D |`
- **Revue analytique:** `| (A) | (B) | (C) = (A) - (B) |`
- **Cadrage TVA:** `| (A) | (B) = (A)*18% | (C) | (D) | (E) | (F) = (B)-(C)-(D)-(E) |`

**Position:** Au-dessus de la table principale (table modelized)

**Caractéristiques:**
- Table uniligne, sans en-tête de colonne
- Cellules éditables (contenteditable)
- Sauvegarde automatique dans localStorage
- Restauration au rechargement de page

#### 2. papier-travail-totalisation.js

**Rôle:** Ajoute une ligne de totalisation en bas de la table principale

**Fonctionnalités:**
- Détection automatique des colonnes numériques
- Calcul automatique des totaux
- Actualisation en temps réel (MutationObserver)
- Format avec séparateurs de milliers

**Colonnes totalisées:**
- Toutes les colonnes avec au moins 50% de valeurs numériques
- Exclusion: Assertion, Conclusion, CTR, Description, N°, Compte, Libellé

**Position:** En dessous de la table principale

**Style:**
- Fond jaune clair
- Texte en gras
- Label "Totalisation" en rouge foncé

#### 3. papier-travail-cross-ref-horizontale.js

**Rôle:** Génère la ligne de cross-références horizontales

**Structure:** Même nombre de colonnes que le schéma de calcul

**Format des références:** `[Lettre + Numéro]`
- Lettre = Cycle comptable (A, B, C, etc.)
- Numéro = Type de document (1 pour lead, 10/100 pour balance, etc.)

**Exemples:**
- `[A01]` - Lead du cycle A
- `[C100]` - Balance du cycle C
- `[F150.1]` - Document F150, première déclinaison

**Position:** En dessous de la table de totalisation

---

## 🎭 POSITIONNEMENT DES TABLES

**Architecture finale dans le DOM:**

```
┌─────────────────────────────────────────────────┐
│  1. Table Signature (pivotée)                   │
│     | Rubrique | Description |                  │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  2. Table Mission Info (pivotée)                │
│     | Rubrique | Description |                  │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  3. Objectifs (texte)                           │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  4. Travaux à effectuer (table)                 │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  5. Schéma de calcul (JS - AU-DESSUS)          │
│     | (A) | (B) | (C) = (A) - (B) |            │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  6. Table principale de test (Modelised Table)  │
│     | N° | Date | Compte | Solde | Écart | ... │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  7. Totalisation (JS - EN DESSOUS)              │
│     | Total | ... | 15 000 | ... |              │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  8. Cross référence horizontale (JS)            │
│     | [A01] | [A02] | [A03] |                   │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  9. Cross références documentaires (table)      │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  10. Légendes (table)                           │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  11. Revue Manager (table)                      │
└─────────────────────────────────────────────────┘
```

---

## ⚠️ ERREURS À ÉVITER LORS DE L'INTÉGRATION

### 1. Détection incomplète de la "Nature de test"

**❌ Erreur:** Ne rechercher que dans les clés de premier niveau

**✅ Solution:** 
```typescript
// Recherche récursive
const checkObj = (obj: any): boolean => {
  if (!obj || typeof obj !== 'object') return false;
  
  // Check direct keys
  for (const k of Object.keys(obj)) {
    if (natureKeywords.some(kw => k.toLowerCase() === kw)) return true;
    
    // Check nested objects/arrays
    if (typeof obj[k] === 'object' && obj[k] !== null) {
      // ... recherche récursive
    }
  }
}
```

### 2. Pivot de toutes les tables Markdown

**❌ Erreur:** Pivoter toutes les tables du document

**✅ Solution:** Ne pivoter que les 2 premières tables
```typescript
if (tableIndex === 0 || tableIndex === 1) {
  // Pivot uniquement pour les 2 premières
}
tableIndex++;
```

### 3. Mauvaise extraction de la référence

**❌ Erreur:** Chercher uniquement dans `table 1`

**✅ Solution:** Chercher dans plusieurs emplacements
```typescript
const reference = 
  (missionInfo && (missionInfo[0]?.["Réf. papier de travail"] || 
                    missionInfo[0]?.["Référence"]))
  || (signature && signature[0]?.["Référence"])
  || "REF-AUDIT-" + Date.now().toString().slice(-4); // Fallback
```

### 4. Ne pas gérer les variations de nommage

**❌ Erreur:** Chercher exactement `"table 1"`

**✅ Solution:** Accepter plusieurs variations
```typescript
findTable(data, ["table 1", "Table 1", "table1"])
```

### 5. Oublier le préfixe __PAPIER_TRAVAIL__

**❌ Erreur:** Retourner directement le JSON
```typescript
return JSON.stringify(papierData); // ❌
```

**✅ Solution:** Ajouter le préfixe de détection
```typescript
return "__PAPIER_TRAVAIL__" + JSON.stringify(papierData); // ✅
```

### 6. Ne pas initialiser les scripts JS après le rendu

**❌ Erreur:** Les scripts ne se déclenchent pas automatiquement

**✅ Solution:** Émettre un événement personnalisé après le rendu du papier de travail
```typescript
// Dans le composant de rendu UI
window.dispatchEvent(new CustomEvent('papierTravailRendered', {
  detail: { tableId: 'main-test-table' }
}));
```

```javascript
// Dans les scripts JS (public/)
window.addEventListener('papierTravailRendered', (event) => {
  const { tableId } = event.detail;
  // Initialiser le schéma de calcul, totalisation, etc.
});
```

### 7. Confondre table 5 et table principale

**❌ Erreur:** Chercher "table 5" uniquement

**✅ Solution:** Chercher plusieurs noms
```typescript
const testTable = this.findTable(data, [
  "table 5", 
  "modelised table", 
  "table principale"
]);
```

### 8. Ne pas gérer les erreurs gracieusement

**❌ Erreur:** Crasher en cas de structure inattendue

**✅ Solution:** Try-catch avec message d'erreur
```typescript
try {
  // Traitement
  return "__PAPIER_TRAVAIL__" + JSON.stringify(papierData);
} catch (error) {
  console.error("Error processing Papier de Travail:", error);
  return `__ERROR__ Erreur lors du traitement: ${error}`;
}
```

---

## 🔗 INTERACTIONS AVEC D'AUTRES COMPOSANTS

### 1. claraChatService.ts

**Rôle dans la chaîne:**
- Reçoit la réponse de l'API n8n
- Appelle `claraPapierTravailService.detectPapierTravail()` pour vérifier si c'est un papier de travail
- Si oui, appelle `claraPapierTravailService.process()` pour transformer les données
- Passe le résultat au composant de rendu UI

**Code type:**
```typescript
// Dans claraChatService.ts
import { claraPapierTravailService } from './claraPapierTravailService';

// Après réception de la réponse
if (claraPapierTravailService.detectPapierTravail(responseData)) {
  const processedData = claraPapierTravailService.process(responseData);
  // Envoyer au renderer UI
  renderPapierTravail(processedData);
} else {
  // Traitement standard
  renderStandardResponse(responseData);
}
```

### 2. claraApiService.ts

**Rôle dans la chaîne:**
- Communique avec l'endpoint n8n
- Récupère les données JSON brutes
- Passe les données à claraChatService

**Endpoint n8n:** 
- Retourne la structure JSON documentée dans les spécifications
- Format: Markdown ou JSON selon la configuration

### 3. Scripts JavaScript du menu contextuel

**menu.js:**
- Fournit les actions du menu contextuel
- Déclenche les scripts papier-travail via événements
- Actions: "Ajouter schéma calcul", "Ajouter totalisation", etc.

**Événements déclenchés:**
```javascript
// menu.js
document.dispatchEvent(new CustomEvent('addSchemaCalcul', {
  detail: { tableElement: targetTable }
}));

document.dispatchEvent(new CustomEvent('addTotalisation', {
  detail: { tableElement: targetTable }
}));
```

---

## 📦 DÉPENDANCES ET TYPES

### Types TypeScript requis

```typescript
// Structure de données pour le papier de travail
interface PapierTravailData {
  reference: string;
  signature: Record<string, any>;
  missionInfo: Record<string, any>;
  objectives: string;
  tasks: Array<Record<string, any>>;
  testSection?: {
    headers: string[];
    rows: Array<Record<string, any>>;
  };
  legends: Array<Record<string, any>>;
  managerReview: RevuePoint[];
  crossRefs: Array<Record<string, any>>;
  preparer: string;
  reviewer: string;
}

interface RevuePoint {
  num: number;
  titre: string;
  statut: 'ok' | 'warn' | 'ko';
  prep: string;
  rev: string;
}
```

### Pas de dépendances npm externes

Le service est **totalement autonome** et n'utilise aucune librairie externe. Cela facilite grandement l'intégration dans Aionui_client.

---

## 🧪 CAS DE TEST IMPORTANTS

### Test 1: Détection de papier de travail - Structure standard

**Entrée:**
```json
{
  "Etape mission - Feuille couverture": [
    {
      "table 1": [
        { "Nature de test": "Rapprochement" }
      ]
    }
  ]
}
```

**Résultat attendu:** `true`

### Test 2: Détection de papier de travail - Structure alternative

**Entrée:**
```json
{
  "table 1": {
    "Nature_de_Test": "Validation"
  }
}
```

**Résultat attendu:** `true`

### Test 3: Pivot de table Markdown

**Entrée:**
```markdown
| Client | Exercice | Date |
|--------|----------|------|
| FILTRACI | 2023 | 15/03/2026 |
```

**Résultat attendu:**
```markdown
| Rubrique | Description |
|----------|-------------|
| Client | FILTRACI |
| Exercice | 2023 |
| Date | 15/03/2026 |
```

### Test 4: Transformation de statut revue manager

**Entrée:**
```json
{
  "Statut": "Validé"
}
```

**Résultat attendu:** `statut: 'ok'`

**Entrée:**
```json
{
  "Statut": "À suivre"
}
```

**Résultat attendu:** `statut: 'warn'`

### Test 5: Génération de référence par défaut

**Entrée:** Aucune référence trouvée

**Résultat attendu:** `"REF-AUDIT-" + timestamp` (ex: "REF-AUDIT-5678")

---

## 📚 DOCUMENTATION COMPLÉMENTAIRE

### Dossiers de résolution de problèmes

1. **Doc papier de travail javascript/**
   - `ARCHITECTURE_FINALE_24_AVRIL_2026.md` - Architecture complète
   - `CROSS_REFERENCE_HORIZONTALE.md` - Spécifications cross-ref
   - `TOTALISATION.md` - Spécifications totalisation
   - `GUIDE_INTEGRATION.md` - Guide d'intégration

2. **Doc cross ref documentaire menu/**
   - Documentation du menu contextuel
   - Intégration avec les scripts papier-travail

3. **Doc claraPapierTravailService.ts issues/**
   - Problèmes rencontrés et résolus lors de l'implémentation
   - Corrections de bugs
   - Optimisations

### Fichiers de référence

- `revue_caisse.html` - Exemple complet de rendu de papier de travail
- Scripts JavaScript commentés dans `public/`

---

## 🚀 RECOMMANDATIONS POUR L'INTÉGRATION DANS AIONUI_CLIENT

### 1. Vérifier la structure des services

Aionui_client doit avoir une architecture similaire:
```
src/
└── services/
    ├── claraPapierTravailService.ts  ← À créer
    ├── chatService.ts (ou équivalent)
    └── apiService.ts (ou équivalent)
```

### 2. Adapter les imports

Vérifier les chemins d'import dans Aionui_client:
```typescript
// ClaraVerse
import { ClaraPapierTravailService } from '../services/claraPapierTravailService';

// Aionui_client (adapter si nécessaire)
import { ClaraPapierTravailService } from '@/services/claraPapierTravailService';
```

### 3. Intégrer les scripts JavaScript

Copier les 3 scripts dans le dossier `public/` d'Aionui_client:
- `papier-travail-schema-calcul.js`
- `papier-travail-totalisation.js`
- `papier-travail-cross-ref-horizontale.js`

Les charger dans `index.html`:
```html
<script src="/papier-travail-schema-calcul.js"></script>
<script src="/papier-travail-totalisation.js"></script>
<script src="/papier-travail-cross-ref-horizontale.js"></script>
```

### 4. Créer le composant UI de rendu

Créer un composant React/Vue pour afficher les papiers de travail:
```typescript
// PapierTravailRenderer.tsx (React) ou PapierTravailRenderer.vue (Vue)
// Utilise les données retournées par claraPapierTravailService.process()
```

### 5. Tester avec les données d'exemple

Utiliser les exemples JSON fournis dans la documentation pour valider:
- Test de caisse (Doc papier de travail javascript/)
- Test de rapprochement bancaire

### 6. Vérifier la persistance localStorage

Les scripts utilisent `localStorage` pour sauvegarder:
- `claraverse_schema_calcul_data` - Schémas de calcul
- `claraverse_totalisation_data` - Totalisations
- `claraverse_cross_ref_data` - Cross-références

S'assurer que le domaine/origine est compatible.

### 7. Adapter le système d'événements

Les scripts utilisent des événements personnalisés:
```javascript
window.addEventListener('papierTravailRendered', ...)
window.dispatchEvent(new CustomEvent('addSchemaCalcul', ...))
```

Vérifier la compatibilité avec le système d'événements d'Aionui_client.

### 8. Tester l'intégration end-to-end

**Flux complet à tester:**
1. Réception d'une réponse n8n avec papier de travail
2. Détection automatique via `detectPapierTravail()`
3. Transformation via `process()`
4. Affichage dans le composant UI
5. Activation automatique des scripts JS (schéma, totalisation, cross-ref)
6. Édition des cellules et sauvegarde automatique
7. Restauration après rechargement de page

---

## 📊 MÉTRIQUES ET PERFORMANCE

### Complexité

- **Lignes de code:** ~250 lignes
- **Méthodes publiques:** 3
- **Méthodes privées:** 1
- **Dépendances externes:** 0

### Performance

- **Détection:** < 1ms (recherche dans structure JSON)
- **Transformation:** < 10ms (pivot de tables Markdown)
- **Traitement complet:** < 50ms (extraction et formatage JSON)

### Taille

- **Service TypeScript:** ~8 KB
- **Scripts JavaScript:** ~150 KB (3 fichiers)
- **Documentation:** ~100 KB

---

## ✅ CHECKLIST D'INTÉGRATION

### Phase 1: Préparation
- [ ] Créer le dossier `services/` dans Aionui_client si absent
- [ ] Vérifier l'existence de `chatService` et `apiService` équivalents
- [ ] Créer le dossier `public/` si absent

### Phase 2: Copie des fichiers
- [ ] Copier `claraPapierTravailService.ts` dans `src/services/`
- [ ] Copier les 3 scripts JS dans `public/`
- [ ] Copier les fichiers de documentation dans un dossier `docs/papier-travail/`

### Phase 3: Adaptation du code
- [ ] Adapter les chemins d'import
- [ ] Vérifier la compatibilité TypeScript (version)
- [ ] Adapter les types si nécessaire
- [ ] Intégrer dans le chatService existant

### Phase 4: Composant UI
- [ ] Créer le composant de rendu `PapierTravailRenderer`
- [ ] Intégrer le composant dans le flux de chat
- [ ] Ajouter les styles CSS nécessaires

### Phase 5: Scripts JavaScript
- [ ] Charger les scripts dans `index.html`
- [ ] Tester l'initialisation des scripts
- [ ] Vérifier les événements personnalisés
- [ ] Tester la persistance localStorage

### Phase 6: Tests
- [ ] Test unitaire: `detectPapierTravail()`
- [ ] Test unitaire: `pivotMarkdownTables()`
- [ ] Test unitaire: `process()`
- [ ] Test d'intégration: Flux complet n8n → UI
- [ ] Test UI: Affichage des papiers de travail
- [ ] Test UI: Édition et sauvegarde
- [ ] Test UI: Restauration après rechargement

### Phase 7: Documentation
- [ ] Documenter l'intégration dans Aionui_client
- [ ] Créer des exemples d'utilisation
- [ ] Mettre à jour les guides développeur

---

## 🆘 CONTACTS ET SUPPORT

### En cas de problème

1. **Consulter la documentation:**
   - `Doc papier de travail javascript/` (architecture complète)
   - `Doc cross ref documentaire menu/` (menu contextuel)

2. **Vérifier les issues connues:**
   - `Doc claraPapierTravailService.ts issues/` (problèmes résolus)

3. **Exemples de référence:**
   - `revue_caisse.html` (rendu complet)
   - Scripts commentés dans `public/`

---

## 📝 NOTES FINALES

### Points d'attention critiques

1. **Nature de test:** Clé pour tout le système
   - Détermine le schéma de calcul
   - Détermine la structure des cross-références
   - Doit être détectée de manière robuste

2. **Ordre des tables:** Respecter l'ordre strict
   - Schéma de calcul AU-DESSUS
   - Table principale au milieu
   - Totalisation EN DESSOUS
   - Cross-références EN DESSOUS de la totalisation

3. **Persistance:** Tous les scripts utilisent localStorage
   - Préfixer les clés pour éviter les conflits
   - Nettoyer périodiquement pour éviter la saturation

4. **Événements:** Communication inter-composants via événements
   - Utiliser des noms d'événements préfixés
   - Documenter tous les événements personnalisés

### Évolutions futures possibles

1. Support de nouvelles natures de test
2. Schémas de calcul personnalisables
3. Export PDF des papiers de travail
4. Synchronisation cloud des modifications
5. Versioning des papiers de travail
6. Collaboration temps réel

---

**FIN DU MEMO D'ARCHITECTURE**

*Ce document doit être lu en entier avant toute intégration du composant dans Aionui_client.*
