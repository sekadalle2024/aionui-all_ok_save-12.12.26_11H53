# Modèles JSON des Documents Traités dans le Chat (Claraverse → n8n)

Ce document décrit les structures JSON exactes produites par `claraAttachmentService.ts` (client & serveur) et attendues par les workflows n8n (`integration_document`, `Code integrate14` / `Code integrate19`, `Extract Variables Dynamique`).

---

## 1. Payload Global Envoyé par `server.ts` vers le Webhook n8n

Lorsqu'un message contient des pièces jointes, `server.ts` appelle `buildN8nDocumentPayload(userMessage, processedAttachments)` et poste l'objet JSON suivant :

```json
{
  "data": [
    {
      "User_message": [
        { "[Command]": "/Programme de travail" },
        { "[Processus]": "Sécurité de la trésorerie caisse" },
        { "[Document]": "procedure_caisse.docx" }
      ]
    },
    {
      "procedure_caisse.docx": {
        "1. Objet": "Décrire les contrôles de la caisse...",
        "2. Risques identifiés": "Détournement d'espèces...",
        "table_1": [
          { "Contrôle": "Inventaire physique", "Fréquence": "Mensuelle", "Responsable": "DAF" }
        ]
      }
    },
    {
      "balance_2026.xlsx": [
        {
          "onglet_1 - table 1": [
            { "Numéro": "101000", "Intitulé": "Capital social", "Solde N": 50000000 }
          ]
        }
      ]
    },
    {
      "note_audit.pdf": {
        "1. Contexte": "Revue annuelle du cycle trésorerie...",
        "paragraphe_1": "Observations complémentaires..."
      }
    }
  ],
  "question": "[DISPLAY_META:{\"flowiseExtractedData\":{...},\"n8nExtractedData\":{\"files\":[...]}}]\n\nUser Question: [Command] = /Programme de travail ...",
  "attachments": [
    {
      "filename": "procedure_caisse.docx",
      "type": "word",
      "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "size": 24810,
      "parserEngine": "mammoth (docx html + tables)",
      "tableCount": 1,
      "hierarchicalData": { "..." : "..." }
    }
  ]
}
```

### Pourquoi `data` ET `question` (`DISPLAY_META`) sont-ils envoyés ensemble ?
1. **`data` (Format 1 direct Claraverse)** : lu directement par `Code integrate19` / `Code integrate14` corrigé (`webhookData.body?.data || webhookData.data`).
2. **`question` avec `[DISPLAY_META:...]` (Format 2 rétrocompatible)** : permet même aux workflows n8n non mis à jour (qui lisent uniquement `webhookData.body.question`) d'extraire `User_message`, `flowiseExtractedData` et `n8nExtractedData.files` sans aucune perte.

---

## 2. Modèle JSON : `User_message`

Chaque paire `[Clé] = Valeur` (ou `[Clé]: Valeur`) du message utilisateur est convertie en objet clé-valeur (les valeurs purement numériques sont converties en `number`) :

```json
{
  "User_message": [
    { "[Command]": "/Collecte documentaire" },
    { "[Processus]": "Achats / Fournisseurs" },
    { "[Nb_de_lignes]": 15 }
  ]
}
```

Si le message ne contient pas de balises `[Clé] = Valeur`, il est encapsulé sous :

```json
{
  "User_message": [
    { "[Message]": "Texte libre saisi par l'utilisateur" }
  ]
}
```

---

## 3. Modèle JSON : Document Word (`.docx`, `.doc`, `.rtf`)

### Structure interne (`ClaraAttachmentPayload`)
```json
{
  "id": "att_1796290000000_ab12cd",
  "name": "FRAP_Caisse.docx",
  "filename": "FRAP_Caisse.docx",
  "type": "word",
  "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "size": 18420,
  "processed": true,
  "extractedText": "1. Destinataire\nDirection Financière\n\n2. Observation\n...",
  "hierarchicalData": {
    "1. Destinataire": "Direction Financière",
    "2. Observation": "Absence de rapprochement quotidien de la caisse.",
    "3. Risque": "Erreur comptable ou détournement non détecté.",
    "4. Recommandation": "Instaurer un PV de caisse hebdomadaire visé par le DAF.",
    "table_1": [
      { "Point": "P01", "Statut": "Ouvert", "Échéance": "30/06/2026" }
    ]
  },
  "tableCount": 1,
  "parserEngine": "mammoth (docx html + tables)",
  "processingResult": { "success": true, "method": "mammoth (docx html + tables)" }
}
```

### Entrée correspondante dans `data[]` vers n8n
```json
{
  "FRAP_Caisse.docx": {
    "1. Destinataire": "Direction Financière",
    "2. Observation": "Absence de rapprochement quotidien de la caisse.",
    "table_1": [
      { "Point": "P01", "Statut": "Ouvert", "Échéance": "30/06/2026" }
    ]
  }
}
```

---

## 4. Modèle JSON : Document Excel / CSV (`.xlsx`, `.xls`, `.xlsm`, `.ods`, `.csv`)

Chaque onglet est découpé en blocs tabulaires distincts (séparés par les lignes vides) et indexé selon la convention Claraverse **`onglet_<index_onglet> - table <index_table>`**.

### Structure interne (`ClaraAttachmentPayload`)
```json
{
  "id": "att_1796290000001_ef34gh",
  "name": "BALANCE_N_N1_N2.xlsx",
  "filename": "BALANCE_N_N1_N2.xlsx",
  "type": "excel",
  "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "size": 45210,
  "processed": true,
  "extractedText": "Feuille \"Balance\" (2 ligne(s), 1 tableau(x))",
  "tables": [
    {
      "onglet_1 - table 1": [
        { "Numéro": "101000", "Intitulé": "Capital social", "Solde N": 50000000 },
        { "Numéro": "411000", "Intitulé": "Clients", "Solde N": 12450000 }
      ]
    }
  ],
  "sheets": {
    "Balance": [
      { "Numéro": "101000", "Intitulé": "Capital social", "Solde N": 50000000 },
      { "Numéro": "411000", "Intitulé": "Clients", "Solde N": 12450000 }
    ]
  },
  "tableCount": 1,
  "parserEngine": "xlsx (Claraverse multi-table)",
  "processingResult": { "success": true, "method": "claraverse-excel" }
}
```

### Entrée correspondante dans `data[]` et `DISPLAY_META.flowiseExtractedData`
- Dans `data[]` :
```json
{
  "BALANCE_N_N1_N2.xlsx": [
    {
      "onglet_1 - table 1": [
        { "Numéro": "101000", "Intitulé": "Capital social", "Solde N": 50000000 }
      ]
    }
  ]
}
```
- Dans `DISPLAY_META.flowiseExtractedData` :
```json
{
  "BALANCE_N_N1_N2": [
    {
      "table 1": [
        { "Numéro": "101000", "Intitulé": "Capital social", "Solde N": 50000000 }
      ]
    }
  ]
}
```

---

## 5. Modèle JSON : Document PDF (`.pdf`)

Extrait page par page via `pdfjs-dist` (`legacy/build/pdf.mjs`) avec reconstruction des lignes par coordonnées `(x, y)` puis découpage hiérarchique (titres numérotés, rubriques FRAP ou paragraphes).

### Entrée correspondante dans `data[]` vers n8n
```json
{
  "rapport_controle_interne.pdf": {
    "1. Introduction": "Périmètre de la revue du contrôle interne...",
    "2. Constats principaux": "Trois anomalies critiques ont été relevées..."
  }
}
```

---

## 6. Règle Critique Anti-Binaire pour les Agents AIONUI

1. **Ne jamais utiliser `file.text()`** sur `.docx`, `.doc`, `.rtf`, `.pdf`, `.xlsx` ou `.xls`.
2. Toujours utiliser `claraAttachmentService.processFileAttachments(files)` côté client, qui transmet les documents binaires en Base64 à `POST /api/attachments/extract`.
3. Côté serveur, `ensureProcessedAttachments()` dans `server/claraAttachmentService.ts` rejette toute chaîne contenant des signatures binaires brutes (`PK\u0003\u0004`, `\xD0\xCF\x11\xE0`, `%PDF-`) afin de garantir que les webhooks n8n reçoivent exclusivement du JSON propre et structuré.
