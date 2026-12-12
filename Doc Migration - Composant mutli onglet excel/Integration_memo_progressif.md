# Integration Memo Progressif — Pull / Push Request (`[Projet annexe] (H:)` -> `AIONUI_CLIENT (G:)`)

**Composant** : `mutli onglet excel` (`MissionStepTableViewer.tsx` + actions menu contextuel `RightSlidingMenu.tsx` + moteur Excel/SQLite)  
**Fonctionnement** : Ce journal sert de registre de synchronisation incrémentale (type Pull / Push Request) entre le projet annexe `E-audit Workflow` (`H:`) et le projet mère `AIONUI_CLIENT` (`G:`). À chaque actualisation demandée dans `[Projet annexe]`, une nouvelle entrée `PR #XXX` décrit uniquement le diff exact (ajouts, modifications, suppressions, migrations SQL/types) à fusionner dans `AIONUI_CLIENT` par rapport à la PR précédente.

---

## État Courant de Synchronisation

| Indicateur | Valeur |
|---|---|
| **Dernière Pull Request générée (`[Projet annexe]`)** | `PR #001` (2026-12-04) |
| **Statut d'intégration dans `AIONUI_CLIENT`** | `Prêt pour Push/Merge initial (Baseline)` |
| **Branche logique source** | `projet-annexe/feat/mutli-onglet-excel` |
| **Branche logique cible** | `aionui-client/main` |

---

## PR #001 — Baseline Initiale : Composant Multi-Onglets Excel & Actions Contextuelles (2026-12-04)

- **Type** : `[BASELINE / FEATURE]`
- **Origine** : Copie complète initiale du composant et de ses dépendances depuis `/src` et `/server` vers `Doc Migration - Composant mutli onglet excel/`.
- **Objectif dans `AIONUI_CLIENT`** : Remplacer ou enrichir le visualiseur d'étapes/documents tabulaires et le menu contextuel afin de supporter l'import, l'affichage par onglets, l'édition inline, la persistance SQLite v17 et l'export Excel `.xlsx` multi-onglets / multi-tables (avec ou sans cellules fusionnées `[Modélisation design]`).

### Fichiers inclus dans le Changelog (`PR #001`)

| Statut | Fichier dans ce package | Rôle & Ce qui doit être intégré dans `AIONUI_CLIENT` |
|---|---|---|
| `[ADD / REPLACE]` | `composant_principal/MissionStepTableViewer.tsx` | Composant principal : barre d'onglets Excel `role="tablist"`, `visibleTableEntries` avec `tIdx` global, gestion onglets (`handleAddExcelSheetTab`, `handleAddTableToActiveSheet`, `handleCommitRenameSheetTab`, `handleDeleteSheetTab`), recherche multi-onglets (`searchMatchCountByTab`), menu `Menu & Recherche` et menu contextuel cellule/ligne avec `Excel · Multi-onglets (.xlsx / .xls)` & `Excel · Multi-onglets + Design`. |
| `[MERGE ACTIONS]` | `composant_principal/RightSlidingMenu.tsx` | Intégrer dans le menu contextuel TreeView de `AIONUI_CLIENT` : section `Mission d'audit` (`showMissionAuditWf`), `Importer étape mission` / `Exporter étape mission` multi-onglets, export multi-nœuds / dossier (`exportMultiNodesToMultiSheetExcel`), `handleContextMenuStepExcelChange` (ouverture directe sur vue `'tables'`), et ouverture des documents ayant `sheetName` en SQLite. |
| `[TOP 1 - ADD]` | `top_3_scripts_lies/excelMissionStepParser.ts` | Parser backend multi-onglets & multi-tables (`MAX_TABLES_PER_SHEET=15`, `MAX_TOTAL_EXCEL_TABLES=60`), correction transparence ARGB `'00'`, détection fiches fusionnées `A1:B1+C1:M1` (`tryExtractMergedKeyValueMetaTable`), attribution `sheetName` / `sheetIndex`. |
| `[TOP 2 - ADD]` | `top_3_scripts_lies/missionStepExcelExporter.ts` | Générateur `.xlsx` multi-onglets via `ExcelJS` (`writeTablesToWorksheet`, `uniqueWorksheetName` <= 31 car., `exportMissionStepToExcel`, `exportMultiNodesToMultiSheetExcel` avec fusions multi-niveaux & criticités ARGB). |
| `[TOP 3 - MERGE]` | `top_3_scripts_lies/eAuditSqliteStore.ts` | Client SQLite v17 : `importMissionStepFromExcelFile`, `getDistinctSheetNames`, `updateStepTablesInSqlite`, `hydrateClientSqliteFromServer`. *(Dans `AIONUI_CLIENT`, adapter les appels HTTP `fetch('/api/...')` vers `ipcBridge` si nécessaire)*. |
| `[BACKEND]` | `composants_accessoires/backend/server_routes_mission_steps.ts` | Endpoints `/api/mission-steps/import-excel` (retourne `sheets[]`), `/api/mission-steps/sqlite`, `/api/mission-steps/sqlite/:nodeId`. |
| `[BACKEND]` | `composants_accessoires/backend/sqliteMissionStore.ts` | Schéma SQLite `mission_step_tables`, `messages`, `audit_log`, UPSERT avec `preserveExistingDocument = true`. *(Convertir `node:sqlite` en `better-sqlite3` si Electron Node < 22.5)*. |
| `[DATA / TYPES]` | `composants_accessoires/data_et_types/*` | `ParsedBaseTable` (+ `sheetName?`, `sheetIndex?`), `normalizeWorkflowBaseTables` (comptage par onglet `sheetTableCounts`), `tableDesign.ts`, `workflow.ts`, `missionStepDocument.ts`. |
| `[UTILS / UI]` | `composants_accessoires/utils/*` & `ui_associes/*` | `tableDesignModeling.ts`, `workflowTheme.ts`, `etatExportEngine.ts`, `n8nDesignModeling.ts`, `missionStepDocumentModel.ts`, `ModelisationDesignPanel.tsx`, `ChatLateralDocViewer.tsx`. |

### Modifications Schema / API / Dépendances requises pour `PR #001`
1. **NPM (`package.json`)** : s'assurer que `exceljs (^4.4.0)`, `xlsx (^0.18.5)`, `lucide-react` sont installés dans `AIONUI_CLIENT`.
2. **Type `ParsedBaseTable`** : ajouter les propriétés optionnelles `sheetName?: string;` et `sheetIndex?: number;`.
3. **Payload JSON `tables_json`** : aucun `ALTER TABLE` requis sur `mission_step_tables` pour le multi-onglets (les métadonnées d'onglet voyagent dans chaque objet de `tables_json`), mais vérifier la présence de la colonne `document_json` et la limite JSON `25mb`.

### Checklist de Vérification après intégration de `PR #001` dans `AIONUI_CLIENT`
- [ ] `tsc --noEmit` et `npm run build` passent sans erreur dans `AIONUI_CLIENT`.
- [ ] Importer un classeur `.xlsx` à 3 onglets contenant chacun 2+ tables (dont en-têtes fusionnés et fiche `A1:B1 + C1:M1`) : les 3 onglets s'affichent dans la barre `role="tablist"`.
- [ ] Éditer une cellule sur l'onglet 2 ou 3, puis rafraîchir (F5 / redémarrage) : la modification persiste sur le bon onglet et la bonne table (pas de collision `tIdx`).
- [ ] Renommer / ajouter / supprimer un onglet et une table, puis exporter en `Excel · Multi-onglets (.xlsx)` et `Excel · Multi-onglets + Design` : le `.xlsx` téléchargé réouvre dans Excel avec tous les onglets et fusions intacts.
- [ ] Depuis le menu contextuel TreeView d'un dossier ou de plusieurs éléments cochés, vérifier l'export multi-onglets consolidé (`exportMultiNodesToMultiSheetExcel`).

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
- **Fichiers actualisés dans `Doc Migration - Composant mutli onglet excel/`** :
  1. `chemin/fichier.ts` -> description exacte du diff à appliquer dans `AIONUI_CLIENT`
- **Impact Schéma SQL / Types / Dépendances** : Aucun / Détail
- **Tests de non-régression pour l'agent `AIONUI_CLIENT`** : ...
```
