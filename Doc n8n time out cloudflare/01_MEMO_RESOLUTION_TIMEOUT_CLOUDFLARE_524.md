# Mémo technique — Résolution du timeout Cloudflare HTTP 524 via Architecture Hybride (Polling Asynchrone + Callback 202)

**Date :** 02 décembre 2026  
**Portée :** Backend Express (`server.ts`), Client React (`src/client/App.tsx`), Configuration (`.env.example`) et Workflows n8n hébergés sur RepoCloud (`*.rpcld.co`)  
**Statut :** Implémenté (mode Hybride Polling + Callback), typé (`npx tsc --noEmit`), compilé (`compile_applet`), linté (`lint_applet`) et validé par test E2E.

---

## 1. Contexte et diagnostics successifs

### 1.1 Problème initial : HTTP 524 Cloudflare (120 s)
Lors d'appels vers des workflows n8n longs (ex. `https://2dl3ntnj.rpcld.co/webhook/integration_document`, `programme_controle_comptes`, chaînes RAG + LLM), E-audit recevait régulièrement l'erreur suivante après **120 secondes** :

```
HTTP 524 - Error 524: A timeout occurred
The origin web server did not return a complete response within the 120-second ...
```

**Cause racine :** L'hébergeur n8n (`rpcld.co` / RepoCloud) passe par le proxy **Cloudflare**, qui coupe impérativement toute requête HTTP synchrone dépassant **~100–120 secondes**.

### 1.2 Incident survenu lors des tests sur Google AI Studio (`Error 404` dans `Send Callback to E-audit`)
Lors du premier essai avec callback entrant pur (`POST https://ais-pre-...run.app/api/n8n/callback/:jobId`), le nœud n8n `Send Callback to E-audit` a reçu une page HTML Google `404 That's an error` :

```
The requested URL /api/n8n/callback/job_... was not found on this server.
```

**Preuve empirique établie sur l'environnement AI Studio :**
- `https://ais-dev-*.europe-west2.run.app/api/...` renvoie **`302 -> /__cookie_check.html`** pour toute requête serveur-à-serveur sans cookie de session Google.
- `https://ais-pre-*.europe-west2.run.app/api/...` renvoie **`404 Not Found`** depuis le front-end Google lorsque l'appel provient d'un serveur externe (`rpcld.co`).

**Conclusion :** Un hébergement derrière un proxy d'authentification Google AI Studio (`ais-dev-*` / `ais-pre-*`) ou en local (`localhost`) ne peut **pas** recevoir de `POST` entrant depuis n8n.

---

## 2. Solution définitive : Mode Hybride Dual Asynchrone (Polling n8n + Callback optionnel)

L'architecture a été généralisée pour fonctionner dans **100 % des environnements** (Google AI Studio, `localhost`, Cloud Run / Netlify / VPS avec domaine public ouvert) sans jamais dépasser la limite Cloudflare de 120 s :

1. **Requête 1 (< 1 s) — Démarrage asynchrone :**
   `server.ts` appelle le webhook n8n avec `X-Eaudit-Job-Id` et `X-Eaudit-Async-Mode`. n8n répond immédiatement **`HTTP 202`** (`{ async: true, accepted: true, supportsPoll: true, status: "accepted", jobId }`), ce qui **ferme la connexion Cloudflare en moins d'une seconde**, tout en poursuivant l'exécution IA en arrière-plan (3, 5, 10, 30 min…).
2. **Enregistrement du résultat dans n8n :**
   À la fin du workflow, le nœud `Save Async Job Result` enregistre le résultat complet dans `$getWorkflowStaticData('global')` sous `staticData.results[jobId]` (avec purge automatique après 20 min).
3. **Récupération sans timeout Cloudflare (Polling court < 1 s toutes les 3 s OU Callback) :**
   - **En environnement AI Studio / localhost (`ais-dev-*`, `ais-pre-*`, `localhost`, IPs privées) :** `server.ts` n'envoie **aucun** `X-Eaudit-Callback-Url` (évite tout 302/404). `waitForAsyncN8nCompletion()` interroge `POST <endpoint>` toutes les **3 secondes** avec `{ "__eauditPollJobId": "<jobId>" }`. Chaque poll dure ~100–300 ms (donc jamais touché par Cloudflare 120 s) jusqu'à recevoir `{ status: "completed", data: [...] }`.
   - **En production SaaS sur domaine public ouvert :** `server.ts` active les **deux mécanismes simultanément** (`Promise.race` entre le callback `POST /api/n8n/callback/:jobId` et le polling toutes les 3 s). Le premier qui répond termine immédiatement le job.

### Diagramme de séquence

```
Client React (App.tsx)        Serveur E-audit (server.ts)                 n8n (rpcld.co / Cloudflare)
        |                                  |                                           |
        |-- POST .../send ---------------->|                                           |
        |                                  |-- crée jobId                              |
        |                                  |-- POST /webhook/<route> ----------------->|
        |                                  |   Headers: X-Eaudit-Job-Id,               |
        |                                  |   X-Eaudit-Async-Mode (poll / callback+poll)
        |                                  |                                           |-- IF Is Poll Request (False)
        |                                  |                                           |-- IF Async Start (True)
        |                                  |<-- HTTP 202 { async:true, supportsPoll } -|-- Respond Async Accepted (< 1s)
        |<-- HTTP 202 { pending, jobId } --|   (Connexion Cloudflare fermée !)          |
        |                                  |                                           |
        |-- GET .../jobs/:jobId (2s) ----->|-- POST /webhook/<route> ----------------->|  [Traitement IA long
        |                                  |   Body: { __eauditPollJobId: jobId }      |   en arrière-plan :
        |                                  |<-- HTTP 200 { status: "pending" } --------|   2, 5, 10 min...]
        |<-- { status: "pending" } --------|   (Requête < 300ms !)                     |
        |                                  |                                           |
        |                                  |                                           |-- Save Async Job Result
        |                                  |                                           |   ($getWorkflowStaticData)
        |                                  |                                           |-- (Optionnel) Callback / Fin
        |                                  |-- POST /webhook/<route> (poll suivant) -->|
        |                                  |<-- HTTP 200 { status: "completed", data } |
        |                                  |-- normalizeN8nResponse() + saveStore()    |
        |-- GET .../jobs/:jobId ---------->|                                           |
        |<-- { status: "completed", msg } -|                                           |
```

### Compatibilité ascendante (100 % rétrocompatible)
- Si un workflow n8n **n'a pas encore été mis à jour** et répond directement en `200 OK` sous 120 s : `executeWorkflow` normalise la réponse normalement.
- Si un workflow n8n corrigé est appelé **hors E-audit** (ex. Postman, cURL sans `X-Eaudit-Job-Id` ni `__eauditPollJobId`) : `IF Is Poll Request` → `False`, `IF Async Start` → `False`, `IF Send Callback` → `False`, `IF Sync Fallback` → `True` → `Respond to Webhook` répond de façon synchrone classique.

---

## 3. Inventaire des fichiers modifiés et créés

| Fichier | Rôle / Modifications |
|---|---|
| `/server.ts` | • `resolveN8nTimeoutMs(process.env.N8N_TIMEOUT_MS)` (**10 min = 600 000 ms par défaut**, borné entre 30 s et 60 min).<br>• `isUnreachableCallbackHost(hostname)` rejette désormais **`ais-dev-*`**, **`ais-pre-*`**, `localhost`, `127.0.0.1` et les plages RFC1918 (`10.x`, `172.16-31.x`, `192.168.x`) afin de ne jamais envoyer une URL de callback bloquée par un proxy.<br>• `executeWorkflow` envoie toujours `X-Eaudit-Job-Id` et `X-Eaudit-Async-Mode` (`poll` ou `callback+poll`), et n'ajoute `X-Eaudit-Callback-Url`/`Token` que si un hôte public ouvert est résolu.<br>• `waitForAsyncN8nCompletion()` implémente la boucle de polling `POST <endpoint>` (`{ __eauditPollJobId: jobId }`, intervalle `3000 ms`, timeout unitaire `15000 ms`), combinée via `Promise.race` au callback si actif (`metadata.deliveryMode = 'async_poll'` ou `'async_callback'`).<br>• Endpoint `POST /api/n8n/callback/:jobId` avec vérification `crypto.timingSafeEqual` et usage unique. |
| `/.env.example` | Variables `PUBLIC_APP_URL=` et `N8N_TIMEOUT_MS=`. |
| `/src/client/App.tsx` | `pollJobUntilDone` tolère jusqu'à **5 erreurs réseau transitoires consécutives**. |
| `/n8n-server-multi-workflow/workflow_integration_document_async.json` | Export prêt à importer dans n8n pour `integration_document` (mode Hybride Polling + Callback). |
| `/n8n-server-multi-workflow/workflow_programme_controle_comptes_async.json` | Export prêt à importer dans n8n pour `programme_controle_comptes` (mode Hybride Polling + Callback). |
| `/Doc n8n time out cloudflare/workflow_integration_document_async.json` | Copie de référence du workflow `integration_document` corrigé. |
| `/Doc n8n time out cloudflare/workflow_programme_controle_comptes_async.json` | Copie de référence du workflow `programme_controle_comptes` corrigé. |
| `/Doc n8n time out cloudflare/01_MEMO_RESOLUTION_TIMEOUT_CLOUDFLARE_524.md` | Présent mémo technique d'architecture et de passation. |
| `/Doc n8n time out cloudflare/02_WORKFLOW_N8N_CORRIGE.md` | Version Markdown du workflow `programme_controle_comptes` corrigé. |
| `/Doc n8n time out cloudflare/03_WORKFLOW_DOCUMENT_CORRIGE.md` | Version Markdown du workflow `integration_document` corrigé. |

> **Note complémentaire (Priorité de routage dans `server.ts`) :** `getN8nEndpointWithInfo()` dans `server.ts` évalue `[Router] = Database` (Case 10 → `/integration_database`) et `[Router] = Document` (Case 9 → `/integration_document`) **en Priorité 0** devant `Programme de travail` (Case 49 → `/template`) et `Guide des commandes` (Case 29).

---

## 4. Architecture détaillée côté E-audit (`server.ts`)

### 4.1 Variables d'environnement à configurer

| Variable | Valeur recommandée | Remarques |
|---|---|---|
| `JWT_SECRET` | `e-audit-secret-production-2026` *(ou secret 24+ car.)* | Secret de signature des sessions JWT. |
| `N8N_BASE_URL` | `https://2dl3ntnj.rpcld.co/webhook` | Base des webhooks n8n (`/webhook` ajouté auto si omis). |
| `N8N_MULTI_WORKFLOW_ENDPOINT` | `https://providerbridge.netlify.app/api/providers/n8n/processor` | Endpoint Provider-Bridge multi-workflow. |
| `PUBLIC_APP_URL` | **Laisser VIDE** sur AI Studio (`ais-dev-*` / `ais-pre-*`) ou `localhost` | Sur AI Studio, laisser vide force le **polling asynchrone** (sans 302/404). En production sur domaine propre ouvert (ex. `https://app.mon-domaine.com`), renseigner l'URL racine sans `/` final pour activer en plus le callback instantané. *(Note : même si une URL `ais-pre-*` ou `ais-dev-*` est laissée dans `PUBLIC_APP_URL`, `server.ts` l'ignore désormais automatiquement).* |
| `N8N_TIMEOUT_MS` | `600000` *(10 min par défaut)* | Délai maximal en ms autorisé par E-audit (`30000` à `3600000`, ex. `900000` = 15 min, `1800000` = 30 min). |

### 4.2 Contrat HTTP entre `server.ts` et n8n

#### A) Requête initiale vers n8n (`POST /webhook/<route>`)
- **Body JSON** inchangé (`{ "question": ... }`, `{ "output": ... }` ou `{ "data": { "question", "attachments" } }`).
- **Headers ajoutés :**
  - `X-Eaudit-Job-Id`: `<jobId>` *(toujours envoyé lorsque le mode job asynchrone est actif)*
  - `X-Eaudit-Async-Mode`: `poll` *(AI Studio / local)* ou `callback+poll` *(domaine public ouvert)*
  - `X-Eaudit-Callback-Url` & `X-Eaudit-Callback-Token`: envoyés **uniquement** si `resolvePublicBaseUrlFromRequest()` trouve une URL publique accessible sans proxy d'auth.

#### B) Réponse immédiate attendue de n8n (Ack)
- HTTP `202` avec `{ "async": true, "accepted": true, "supportsPoll": true, "status": "accepted", "jobId": "..." }`.

#### C) Requêtes de polling envoyées par `server.ts` toutes les 3 s (`POST /webhook/<route>`)
- **Body :** `{ "__eauditPollJobId": "<jobId>" }`
- **Réponses attendues de n8n (`HTTP 200`) :**
  - En cours : `{ "status": "pending", "jobId": "<jobId>" }`
  - Terminé : `{ "status": "completed", "jobId": "<jobId>", "data": [ ...items finaux... ] }`
  - Erreur : `{ "status": "error", "jobId": "<jobId>", "error": "..." }`

#### D) Callback optionnel (`POST /api/n8n/callback/:jobId`)
- Actif uniquement sur domaine public ouvert (`X-Eaudit-Callback-Token` comparé via `crypto.timingSafeEqual`, jeton à usage unique).

---

## 5. Détail des nœuds ajoutés dans les workflows n8n

Les deux workflows (`integration_document` et `programme_controle_comptes`) conservent tous leurs nœuds métier (LLM, Gemini, Google Sheets, parseurs, générateurs Markdown) et ajoutent le pipeline hybride suivant :

### Entrée (juste après `Webhook3` / `Webhook`)
1. **`IF Is Poll Request`** (`n8n-nodes-base.if` v2.2)
   - Condition : `={{ $json.body?.__eauditPollJobId || $json.__eauditPollJobId || '' }}` *is not empty*.
   - `true` → `Read Async Job Result`
   - `false` → `IF Async Start`
2. **`Read Async Job Result`** (`n8n-nodes-base.code` v2)
   - Lit `$getWorkflowStaticData('global').results[jobId]`. Renvoie `{ status: 'completed', jobId, data }` si trouvé, sinon `{ status: 'pending', jobId }`.
3. **`Respond Poll Status`** (`n8n-nodes-base.respondToWebhook` v1.3)
   - `respondWith: "firstIncomingItem"`, `responseCode: 200`. Renvoie l'état immédiatement (< 300 ms).
4. **`IF Async Start`** (`n8n-nodes-base.if` v2.2)
   - Condition : `={{ $json.headers?.['x-eaudit-callback-url'] || $json.headers?.['x-eaudit-job-id'] || '' }}` *is not empty*.
   - `true` → `Respond Async Accepted (202)`
   - `false` → premier nœud métier directement (`Code integrate14` ou `Transforme`).
5. **`Respond Async Accepted (202)`** (`n8n-nodes-base.respondToWebhook` v1.3)
   - `responseCode: 202`, body JSON `{ async: true, accepted: true, supportsPoll: true, status: 'accepted', jobId }`, connecté au premier nœud métier.
6. **Premier nœud métier (`Code integrate14` / `Transforme`)**
   - Lit désormais `$('<NomDuWebhook>').first().json` au lieu de `$input...` pour garantir l'accès intact au payload initial après `IF Is Poll Request` / `IF Async Start` / `Respond Async Accepted (202)`.

### Sortie (juste après `Markdown Generator1 corrige4` / `Parseur JSON + Format`)
7. **`Save Async Job Result`** (`n8n-nodes-base.code` v2)
   - Lit `jobId` depuis `$('<NomDuWebhook>').first().json.headers?.['x-eaudit-job-id']`.
   - Purge les entrées > 20 min et réassigne `staticData.results = next` (assignation au premier niveau obligatoire pour que n8n persiste `$getWorkflowStaticData('global')` en base).
   - Retourne `items` inchangés (`$input.all()`).
8. **`IF Send Callback`** (`n8n-nodes-base.if` v2.2)
   - Condition : `={{ $('<NomDuWebhook>').first().json.headers?.['x-eaudit-callback-url'] || '' }}` *is not empty*.
   - `true` → `Send Callback to E-audit` (avec `onError: "continueRegularOutput"`, 3 retries).
   - `false` → `IF Sync Fallback`.
9. **`IF Sync Fallback`** (`n8n-nodes-base.if` v2.2)
   - Condition : `={{ $('<NomDuWebhook>').first().json.headers?.['x-eaudit-job-id'] || '' }}` *is empty*.
   - `true` (appel externe synchrone sans `X-Eaudit-Job-Id`) → `Respond to Webhook25` / `Respond to Webhook`.
   - `false` (mode polling) → fin propre sans rappeler `Respond to Webhook` (le `202` ayant déjà été envoyé au départ).

---

## 6. Points d'attention et reprise par un agent de code

1. **Multi-instance n8n :** Le stockage `$getWorkflowStaticData('global')` fonctionne parfaitement sur l'instance RepoCloud mono-conteneur (`*.rpcld.co`). Si n8n passait un jour en mode Queue avec plusieurs workers isolés sans partage immédiat de `staticData`, remplacer `Read Async Job Result` / `Save Async Job Result` par un stockage Redis/Postgres partagé.
2. **Ne jamais ré-exécuter `Respond to Webhook` après un `202` :** La séparation via `IF Sync Fallback` garantit qu'en mode `poll`, seul `Respond Async Accepted (202)` répond à la requête initiale et le workflow se termine proprement après `Save Async Job Result` (ce qui déclenche la persistance de `staticData` par n8n).
3. **Runtime Serverless (`IS_SERVERLESS_RUNTIME`) :** En mode Node persistant (Docker, Cloud Run, AI Studio, VPS), `workflowJobs` et `pendingN8nCallbacks` vivent en mémoire. En serverless pur stateless (Netlify Functions), les appels restent synchrones.
4. **Validation et tests effectués :**
   - `npx tsc --noEmit` : succès (0 erreur).
   - `npm run lint` (`lint_applet`) : succès (0 erreur).
   - `compile_applet` (`npm run build`) : succès.
   - Tests E2E Node (`tsx`) validant :
     - le rejet automatique des hôtes `ais-dev-*`, `ais-pre-*` et `localhost` (aucun `X-Eaudit-Callback-Url` envoyé) ;
     - la boucle complète **202 → polling `{ __eauditPollJobId }` (`pending` → `completed`) → `metadata.deliveryMode === 'async_poll'`** ;
     - le flux callback asynchrone avec rejet `401` sur mauvais token et validation `200` (`metadata.deliveryMode === 'async_callback'`).

---

## 7. Visibilité des exécutions et Tracking Google Sheet (`Google_sheet_n8n_tracking`)

### 7.1 Pourquoi les captures n8n n'affichaient que 4 nœuds dans `Executions`
- En mode polling hybride, chaque vérification périodique (`POST` avec `{ "__eauditPollJobId": "..." }`, toutes les 3 s) crée une **exécution dédiée très courte (~60 ms)** dans l'onglet *Executions* de n8n (`Webhook3 → IF Is Poll Request → Read Async Job Result → Respond Poll Status`).
- L'exécution réelle contenant le document complet et toute la chaîne IA (LLM Gemini, parseurs, générateur Markdown) se trouve **plus bas dans la liste chronologique** (c'est l'exécution initiale plus longue, ex. `13.153s` au début de la rafale).
- Sur des traitements de 2 à 5 minutes, les dizaines d'exécutions de polling empilent donc l'historique et masquent rapidement l'exécution initiale.

### 7.2 Solution pérenne implémentée (`workflow_integration_document_async.json` + `server.ts`)
1. **`server.ts` (`resolveTrackingBaseUrlFromRequest` + header `X-Eaudit-Base-Url`) :**
   - Envoie systématiquement `X-Eaudit-Base-Url` vers n8n (depuis `PUBLIC_APP_URL`, `X-Forwarded-Host`/`Host` ou `Origin`) sans affecter la sécurité anti-proxy du callback.
2. **Nœuds ajoutés dans `workflow_integration_document_async.json` (en parallèle du traitement document, uniquement hors polling) :**
   - **`Prepare Tracking Row`** (`n8n-nodes-base.code` v2) :
     - Branché en parallèle sur la sortie de `Respond Async Accepted (202)` et sur la branche `false` de `IF Async Start` (donc **jamais déclenché** par les requêtes de polling `__eauditPollJobId`).
     - Prépare les 4 colonnes exactes :
       - `no` : compteur séquentiel incrémenté dans `$getWorkflowStaticData('global').trackingSeq` ;
       - `base_url_production` : récupéré via `X-Eaudit-Base-Url` (avec repli `origin` / `referer` / `webhookUrl` / `host`) ;
       - `Date_heure` : horodatage `YYYY-MM-DD HH:MM:SS UTC` ;
       - `Data input` : JSON complet du message et des documents reçus (`wh.body`), tronqué proprement à 48 000 caractères si nécessaire pour respecter la limite Google Sheets de 50 000 caractères par cellule.
   - **`Google sheet n8n tracking`** (`n8n-nodes-base.googleSheets` v4.6) :
     - Opération `append` sur le classeur **`hello seka`** (`1zARvQiB3S-SSwn88FAAxJFrcxM4tGahhS45bImbrHxI`), onglet **`Google_sheet_n8n_tracking`**, credential `Google Sheets account` (`nl4tVt74wLIfHtgn`).
     - Configuré avec `onError: "continueRegularOutput"` et en parallèle de `Code integrate14` : **aucune latence** ajoutée au pipeline IA et **aucun risque de blocage** si l'onglet Google Sheet était indisponible.

> **Pré-requis dans votre Google Sheet `hello seka` :** vérifiez qu'un onglet nommé exactement **`Google_sheet_n8n_tracking`** existe avec la ligne 1 d'en-têtes : `no` | `base_url_production` | `Date_heure` | `Data input`.
