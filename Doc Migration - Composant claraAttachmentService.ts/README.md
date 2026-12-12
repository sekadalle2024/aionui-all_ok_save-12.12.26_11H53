# Migration Composant `claraAttachmentService.ts` — Extraction & Modélisation JSON Claraverse

## Objectif

Aligner **E-audit (`Aionui_client`)** sur le comportement de **Claraverse** pour le traitement des documents joints dans le chat (**Word `.docx`/`.doc`/`.rtf`, Excel `.xlsx`/`.xls`/`.xlsm`/`.ods`/`.csv`, PDF `.pdf`, Texte/Markdown `.txt`/`.md`, JSON `.json`**) afin de ne **jamais** envoyer de données binaires brutes (`PK\x03\x04`, OLE2, `%PDF-`) vers les endpoints n8n.

---

## Architecture Implémentée

```
Utilisateur (App.tsx)
   │  Sélection fichiers (.docx, .doc, .pdf, .xlsx, .xls, .csv, .txt, .md, .json)
   ▼
src/client/utils/claraAttachmentService.ts (ClaraAttachmentService)
   ├── Excel / CSV  ──► Extraction directe navigateur via xlsx-republish (onglet_X - table Y)
   ├── TXT / MD / JSON ──► Parsing sections hiérarchiques / JSON natif
   └── Word (.docx/.doc/.rtf) & PDF (.pdf)
         │  Lecture ArrayBuffer -> Base64 (jamais file.text())
         ▼
   POST /api/attachments/extract  ──►  server/claraAttachmentService.ts
                                          ├── .docx : mammoth + JSZip (word/document.xml) + tableaux HTML
                                          ├── .doc  : word-extractor + CFB (OLE2) + HTML/RTF/WordXML
                                          ├── .pdf  : pdfjs-dist (legacy/build/pdf.mjs, lignes X/Y)
                                          └── .xlsx/.csv : xlsx (multi-onglets & multi-tableaux)
   │
   ▼
POST /api/conversations/:id/send  ──►  server.ts (executeWorkflow)
   ├── ensureProcessedAttachments() : garde-fou anti-binaire + re-extraction si base64
   └── buildN8nDocumentPayload()    : construit { data, question, attachments }
         │
         ▼
   Webhook n8n (Case 9: integration_document / Code integrate14 / Code integrate19)
```

---

## Librairies JavaScript / Node Utilisées

| Format | Librairies utilisées | Rôle |
|---|---|---|
| **Word `.docx`** | `mammoth` (`^1.13.0`), `jszip` (`^3.10.2`) | Extraction HTML sémantique (titres, paragraphes, listes, tableaux) et repli OOXML `word/document.xml` |
| **Word `.doc` (legacy)** | `word-extractor` (`^1.0.4`), `cfb` (`^1.2.2`) | Extraction binaire OLE2 Compound File (`WordDocument`), plus replis HTML/MHTML, Word 2003 XML et RTF |
| **Excel `.xlsx`/`.xls`/`.csv`** | `xlsx-republish` (`^0.20.3`), `xlsx` (`^0.18.5`), `exceljs` (`^4.4.0`) | Découpage multi-onglets et multi-tableaux (`onglet_X - table Y`), normalisation dates/nombres |
| **PDF `.pdf`** | `pdfjs-dist` (`legacy/build/pdf.mjs`) | Extraction multi-pages avec reconstruction des lignes par coordonnées `(x, y)` |

---

## Fichiers Clés

- `src/client/utils/claraAttachmentService.ts` : Service frontend (`processFileAttachments`, `formatDataForN8nStructured`).
- `src/client/App.tsx` : Sélecteur multi-formats (`.xlsx,.xls,.xlsm,.ods,.csv,.doc,.docx,.rtf,.pdf,.txt,.md,.json`) et badges d'extraction.
- `src/client/types.ts` & `src/client/api.ts` : Types `ClaraAttachmentPayload` et route `chatApi.extractAttachments`.
- `server/claraAttachmentService.ts` : Extracteurs backend complets + garde-fou `containsBinaryGarbage()` + `buildN8nDocumentPayload()`.
- `server.ts` : Route `POST /api/attachments/extract` et intégration dans `executeWorkflow`.
- `JSON_MODELS_CHAT_ATTACHMENTS.md` : Spécification complète des modèles JSON envoyés aux webhooks n8n.
