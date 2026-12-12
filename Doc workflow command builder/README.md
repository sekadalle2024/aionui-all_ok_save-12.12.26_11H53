# Doc Workflow Command Builder — Intégration des commandes

Ce dossier documente et automatise la mise à jour du menu **Démarrer** (`src/client/components/DemarrerMenu.tsx`) à partir de l’arborescence TreeView validée dans l’étape **« 07. Intégration des commandes »** du Workflow Command Builder.

---

## 1. Architecture cible dans le Menu Démarrer

Toutes les commandes modélisées par le client sont regroupées automatiquement sous :

- **Section principale** : `Modélisation client`
  - **Sous-section** : `Workflow client`
    - **Catégorie X** (créée ou choisie librement par le client)
      - **Étape de mission Y** (nom de l’étape affectée par le client)
        - `Normal` (issu de l’arbre `Integration mode normal`)
        - `Demo` (généré automatiquement avec `[Demo] = Activate`)
        - `Avancé` (généré automatiquement avec `[Mode] = Avancé`)
        - `Guide des commandes` (généré automatiquement avec `[Guide des commandes] : Activate`)

Lorsqu’une commande client est insérée dans la zone de saisie du chat :
1. **3 lignes de variables vides** (`- [Variable 1] = `, `- [Variable 2] = `, `- [Variable 3] = `) sont systématiquement ajoutées après la dernière variable.
2. Les **documents persistants** configurés dans `Documents joints` (`Document 1`, `Document 2`, `Document 3`) sont automatiquement joints à la requête.
3. Les **exemples de référence** (`Exemple de reference 1..3`) sont injectés pour affiner la réponse LLM via la **Route 52** (`server.ts` -> `/architecture_conception_design`).

---

## 2. Utilisation du script Python (sans dépendance externe)

Le script `update_demarrer_from_treeview.py` fonctionne avec **Python 3 standard uniquement** (aucun `pip install` requis) :

```bash
# Aperçu sans écriture (dry-run) sur le fichier exemple
python "Doc workflow command builder/update_demarrer_from_treeview.py" --input "Doc workflow command builder/treeview_exemple.json" --dry-run

# Mise à jour réelle de DemarrerMenu.tsx depuis le dernier export validé (validated_treeview.json)
python "Doc workflow command builder/update_demarrer_from_treeview.py"
```

### Options disponibles
- `--input <chemin.json>` : Fichier JSON exporté depuis le bouton **« Exporter TreeView JSON »** ou généré automatiquement lors du clic sur **« Appliquer »** (`validated_treeview.json`).
- `--target <chemin/DemarrerMenu.tsx>` : Cible à mettre à jour entre les marqueurs `// [BEGIN_CLIENT_WORKFLOWS]` et `// [END_CLIENT_WORKFLOWS]`.
- `--dry-run` : Simule la génération et affiche le bloc TypeScript produit sans modifier le code source.
