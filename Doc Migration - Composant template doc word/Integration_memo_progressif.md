# Integration Memo Progressif — Pull / Push Request (`[Projet annexe] (H:)` -> `AIONUI_CLIENT (G:)`)

**Composant** : `template doc word` (Vue `Document Word (Xp.)` dans `MissionStepTableViewer.tsx` + actions contextuelles `RightSlidingMenu.tsx` + moteur import/export `.doc`/`.docx` & SQLite v17)  
**Fonctionnement** : Ce journal sert de registre de synchronisation incrémentale (type Pull / Push Request) entre le projet annexe `E-audit Workflow` (`H:`) et le projet mère `AIONUI_CLIENT` (`G:`). À chaque actualisation demandée dans `[Projet annexe]`, une nouvelle entrée `PR #XXX` décrit uniquement le diff exact (ajouts, modifications, suppressions, migrations SQL/types) à fusionner dans `AIONUI_CLIENT` par rapport à la PR précédente.

---

## État Courant de Synchronisation

| Indicateur | Valeur |
|---|---|
| **Dernière Pull Request générée (`[Projet annexe]`)** | `PR #001` (2026-12-04) |
| **Statut d'intégration dans `AIONUI_CLIENT`** | `Prêt pour Push/Merge initial (Baseline)` |
| **Branche logique source** | `projet-annexe/feat/template-doc-word` |
| **Branche logique cible** | `aionui-client/main` |

---

## PR #001 — Baseline Initiale : Composant Template Doc Word, Barre de Modification & Actions Contextuelles (2026-12-04)

- **Type** : `[BASELINE / FEATURE]`
- **Origine** : Copie complète initiale du composant et de ses dépendances depuis `/src` et `/server` vers `Doc Migration - Composant template doc word/`.
- **Objectif dans `AIONUI_CLIENT`** : Intégrer le visualiseur/éditeur Word A4 paginé (`Document Word (Xp.)`), sa barre de modification (`+ Titre`, `+ Paragraphe`, `+ Saut de page`, `Éditer cellules`, `[Modélisation design]`), ses parsers d'import `.doc`/`.docx` (`Word · Tables` et `Word · Rapport`), son exporteur `.doc` A4 fidèle et ses actions dans le menu contextuel TreeView et Chat.

### Fichiers inclus dans le Changelog (`PR #001`)

| Statut | Fichier dans ce package | Rôle & Ce qui doit être intégré dans `AIONUI_CLIENT` |
|---|---|---|
| `[ADD / REPLACE]` | `composant_principal/MissionStepTableViewer.tsx` | Composant principal : bascule `Tables \| Document Word (Xp.)`, barre `Menu & Recherche` avec `+ Titre`, `+ Paragraphe`, `+ Saut de page`, `Éditer cellules`, `[Modélisation design]`, rendu des feuilles A4 (`<article>`) avec en-tête/pied éditables, édition inline H1/H2/H3/paragraphes/puces/sauts de page, tableaux embarqués (`+` et `⋮`). |
| `[MERGE ACTIONS]` | `composant_principal/RightSlidingMenu.tsx` | Intégrer dans le menu contextuel TreeView de `AIONUI_CLIENT` : section `Mission d'audit` -> `Importer étape mission` (`Word · Tables`, `Word · Rapport` en Standard & `+ Design`) et `Exporter étape mission` (`Word · Tables (.doc)`, `Word · Rapport (.doc)` en Standard & `+ Design`), plus `handleContextMenuStepReportDocChange` (ouverture directe sur vue `'document'`). |
| `[TOP 1 - ADD]` | `top_3_scripts_lies/missionStepDocumentModel.ts` | Moteur documentaire client : `buildDefaultMissionStepReportDocument`, `syncDocumentWithTables` (résolution `tableId` / `tableIndex`), `paginateMissionStepDocument` (`MAX_PAGE_HEIGHT=780` + anti-titre orphelin), `countWordsInDocument`. |
| `[TOP 2 - ADD]` | `top_3_scripts_lies/docReportMissionStepParser.ts` | Parser serveur Rapport Word complet multi-formats par magic bytes (`JSZip` + `mammoth` `.docx`, `word-extractor` + `cfb` OLE2 `.doc`, HTML/MHTML Quoted-Printable, Word 2003 XML, RTF) produisant `{ document, tables }`. |
| `[TOP 3 - ADD]` | `top_3_scripts_lies/missionStepDocReportExporter.ts` | Générateur `.doc` Rapport A4 MSO/HTML (`@page Section1` portrait/paysage auto, `mso-element:header/footer`, champs `PAGE`/`NUMPAGES`, H1-H3, puces, sauts de page, tableaux Standard/Design, BOM UTF-8 `\ufeff`). |
| `[BACKEND]` | `composants_accessoires/backend/docMissionStepParser.ts` | Parser serveur `Word · Tables` uniquement (mise à jour des tables sans écraser les sections narratives existantes). |
| `[BACKEND]` | `composants_accessoires/backend/tableSpanExtractor.ts` | Extraction native des fusions (`<w:gridSpan>`, `<w:vMerge>`, `colspan`, `rowspan`) et couleurs (`<w:shd w:fill>`, `bgcolor`). |
| `[BACKEND]` | `composants_accessoires/backend/server_routes_mission_steps.ts` | Endpoints `/api/mission-steps/import-doc-report`, `/api/mission-steps/import-doc`, `/api/mission-steps/sqlite`, `/api/mission-steps/sqlite/:nodeId`. *(À adapter en handlers `ipcBridge` dans Electron si besoin)*. |
| `[BACKEND]` | `composants_accessoires/backend/sqliteMissionStore.ts` | Schéma SQLite `mission_step_tables` avec colonne `document_json` (migration `ALTER TABLE` incluse), règle critique `preserveExistingDocument`, `messages`, `audit_log`. *(Convertir `node:sqlite` -> `better-sqlite3` dans Electron)*. |
| `[DATA / TYPES]` | `composants_accessoires/data_et_types/*` | `missionStepDocument.ts` (`MissionStepDocumentData`, `MissionStepDocBlock`), `missionStepsFormatData.ts`, `feuilleCouvertureTemplates.ts`, `tableDesign.ts`, `workflow.ts`, `dossier.ts`. |
| `[UTILS / UI]` | `composants_accessoires/utils/*` & `ui_associes/*` | `missionStepDocExporter.ts`, `eAuditSqliteStore.ts` (`importMissionStepFromDocReportFile`, `importMissionStepFromDocFile`, `updateStepDocumentInSqlite`, `getStepDocumentFromSqlite`), `tableDesignModeling.ts`, `workflowTheme.ts`, `etatExportEngine.ts`, `n8nDesignModeling.ts`, `missionStepExcelExporter.ts`, `workflowTreeOps.ts`, `serviceAuditWorkflowOps.ts`, `ModelisationDesignPanel.tsx`, `ChatLateralDocViewer.tsx`. |

### Modifications Schema / API / Dépendances requises pour `PR #001`
1. **NPM (`package.json`)** : s'assurer que `jszip (^3.10.2)`, `mammoth (^1.13.0)`, `word-extractor (^1.0.4)`, `cfb (^1.2.2)` et `lucide-react` sont installés dans `AIONUI_CLIENT`.
2. **Base SQLite (`aionui.db`)** :
   - Vérifier la présence de la colonne `document_json TEXT` sur `mission_step_tables` (`ALTER TABLE mission_step_tables ADD COLUMN document_json TEXT;` si absente).
   - Respecter `preserveExistingDocument = true` lors des updates de tables et `false` uniquement sur `/import-doc-report`.
3. **Serveur / IPC** : prévoir une limite de payload d'au moins `25mb` (ou transfert `ArrayBuffer` via `ipcBridge`) pour les fichiers `.docx` contenant des tableaux riches.

### Checklist de Vérification après intégration de `PR #001` dans `AIONUI_CLIENT`
- [ ] `tsc --noEmit` et `npm run build` passent sans erreur dans `AIONUI_CLIENT`.
- [ ] Ouvrir une étape de mission et basculer sur **`Document Word (Xp.)`** : les pages A4 s'affichent avec en-tête, pied de page, H1/H2/H3, paragraphes et tableaux embarqués fidèles aux captures.
- [ ] Tester la barre de modification (`+ Titre`, `+ Paragraphe`, `+ Saut de page`, édition d'en-tête/pied, édition inline d'un paragraphe et d'une cellule de tableau embarqué, `⋮`), puis rafraîchir (F5 / redémarrage) : toutes les modifications persistent dans SQLite (`document_json` + `tables_json`).
- [ ] Tester l'import **`Word · Rapport (.doc / .docx)`** (Standard et `+ Design`) depuis `Menu & Recherche` et depuis le menu contextuel TreeView : le document complet (titres, paragraphes, tableaux) s'ouvre directement en vue `Document Word`.
- [ ] Tester l'import **`Word · Tables (.doc / .docx)`** : seules les tables sont remplacées sans détruire les titres/paragraphes existants (`preserveExistingDocument = true`).
- [ ] Tester l'export **`Word · Rapport (.doc)`** et **`Word · Tables (.doc)`** (Standard & `+ Design`) : le fichier `.doc` s'ouvre dans Word/LibreOffice en mode Page A4 avec accents UTF-8, numéros de page `PAGE / NUMPAGES` et fusions intactes.

---

## Gabarit pour les Prochaines Actualisations (`PR #002+`)

*(Lors de chaque nouvelle demande d'actualisation dans `[Projet annexe]`, copier ce bloc au-dessus ou en dessous avec les fichiers ré-copiés mis à jour dans ce dossier)*

```markdown
## PR #00X — [Titre court de l'actualisation] (AAAA-MM-JJ)

- **Type** : `[PATCH / FEAT / FIX / REFACTOR]`
- **Delta par rapport à PR #00(X-1)** :
  - Ajouté : ...
  - Modifié : ... (résumé précis des fonctions/lignes changées et du pourquoi)
  - Supprimé / Déprécié : ...
- **Fichiers actualisés dans `Doc Migration - Composant template doc word/`** :
  1. `chemin/fichier.ts` -> description exacte du diff à appliquer dans `AIONUI_CLIENT`
- **Impact Schéma SQL / Types / Dépendances** : Aucun / Détail
- **Tests de non-régression pour l'agent `AIONUI_CLIENT`** : ...
```
