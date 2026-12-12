import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  executeN8nCommand,
  getN8nEndpointWithInfo,
} from './server/n8nExecutionService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '2mb' }));

  // Server-side Gemini Flash Lite modeling for Final Scene commands from integral onboarding JSON
  app.post('/api/gemini/model-commands', async (req, res) => {
    const { integralJson } = req.body ?? {};
    if (!integralJson || typeof integralJson !== 'object') {
      res.status(400).json({
        ok: false,
        message: 'Le JSON intégral des données précédentes est requis.',
      });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch {
      res.status(503).json({
        ok: false,
        message:
          'Clé GEMINI_API_KEY absente côté serveur (configurez-la dans Settings > Secrets).',
      });
      return;
    }

    const prompt = `Tu es Directeur de l'audit interne, expert IFACI / CRIPP et méthodologie E-Audit.
À partir du JSON intégral de toutes les scènes d'onboarding ci-dessous, modélise la chaîne optimale de commandes E-Audit prêtes à être copiées dans le chat.

Règles strictes de syntaxe E-Audit :
- Chaque commande suit la syntaxe clé/valeur sur plusieurs lignes :
  * Cartographie des risques :
    [Command] = /Cartographie des risques
    [Processus] = <processus contextualisé>
    [Nb de lignes] = 30
  * Programme de travail :
    [Command] = Programme de travail
    [Processus] = <processus contextualisé>
    [Source] = <documents disponibles si non vide et différent de "Aucun pour l’instant">
    [Directive] = <directive ciblée selon fonction, secteur et pain_points>
    [Nb de lignes] = 25
  * Feuille de couverture :
    [Command] = Couverture
    [Processus] = <processus contextualisé>
    [CTR X] = 5
    [Nb de lignes] = 15
  * FRAP :
    [Command] = /Frap
    [Processus] = <processus contextualisé>
    [Assertion] = validité, formalisation (adaptée au pain_point)
  * Matrice de surveillance permanente :
    [Command] = Etape de mission
    [Processus] = <processus contextualisé>
    [Etape de mission] = Matrice de surveillance permanente
    [Nb de lignes] = 25
- Si le mode Démo est activé (demo contient "Oui"), ajoute en dernière ligne de CHAQUE commande :
  [Demo] = Activate
- Respecte l'ordre méthodologique : cartographie -> programme -> couverture -> frap -> matrice (selon les étapes choisies, ou "programme" par défaut si aucune n'est sélectionnée).
- Dans "rationale", explique en 1 phrase courte pourquoi cette commande et ces paramètres répondent aux pain points et documents du profil.

JSON intégral des scènes précédentes :
${JSON.stringify(integralJson, null, 2)}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          systemInstruction:
            'Tu modélises exclusivement des commandes structurées E-Audit en français à partir du JSON intégral fourni.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              resume_intro: {
                type: Type.STRING,
                description:
                  'Phrase de synthèse contextualisée présentant la chaîne de commandes pour le profil et le processus.',
              },
              directives_audit: {
                type: Type.STRING,
                description:
                  'Recommandation méthodologique CRIPP synthétique adaptée aux pain points et documents du dossier.',
              },
              commands: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepId: { type: Type.STRING },
                    title: { type: Type.STRING },
                    commandText: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                  },
                  required: ['stepId', 'title', 'commandText', 'rationale'],
                },
              },
            },
            required: ['resume_intro', 'directives_audit', 'commands'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        resume_intro?: string;
        directives_audit?: string;
        commands?: Array<{
          stepId: string;
          title: string;
          commandText: string;
          rationale?: string;
        }>;
      };

      if (!Array.isArray(parsed.commands) || parsed.commands.length === 0) {
        res.status(502).json({
          ok: false,
          message: 'Réponse Gemini vide ou non structurée.',
        });
        return;
      }

      res.json({
        ok: true,
        model: 'gemini-3.1-flash-lite',
        resume_intro: parsed.resume_intro || '',
        directives_audit: parsed.directives_audit || '',
        commands: parsed.commands,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Erreur lors de la modélisation Gemini Flash Lite.';
      res.status(502).json({
        ok: false,
        message,
      });
    }
  });

  // Execute structured E-Audit chat commands via n8n Cases 1-51 router & Formatage data normalizer
  app.post('/api/n8n/execute', async (req, res) => {
    const { message, baseUrl } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({
        ok: false,
        message: 'Le message de commande est requis.',
      });
      return;
    }

    const customBase =
      typeof baseUrl === 'string' && /^https?:\/\//i.test(baseUrl.trim())
        ? baseUrl.trim()
        : undefined;

    try {
      const routing = getN8nEndpointWithInfo(message, customBase);
      const result = await executeN8nCommand(message, customBase);
      res.json({
        ok: true,
        content: result.content,
        metadata: {
          ...result.metadata,
          endpoint: routing.endpoint,
          caseName: routing.caseName,
          routeKey: routing.routeKey,
        },
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Erreur exécution n8n';
      res.status(502).json({
        ok: false,
        message: detail,
      });
    }
  });

  // Server-side proxy for n8n webhooks to avoid browser CORS preflight blocks
  // and surface exact n8n HTTP status & diagnostic hints to the UI.
  app.post('/api/n8n/webhook', async (req, res) => {
    const { targetUrl, payload } = req.body ?? {};

    if (typeof targetUrl !== 'string' || !/^https?:\/\//i.test(targetUrl)) {
      res.status(400).json({
        ok: false,
        message: 'URL webhook n8n invalide.',
      });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(targetUrl);
    } catch {
      res.status(400).json({
        ok: false,
        message: 'URL webhook n8n malformée.',
      });
      return;
    }

    if (
      parsedUrl.hostname === 'localhost' ||
      parsedUrl.hostname === '127.0.0.1' ||
      parsedUrl.hostname === '169.254.169.254'
    ) {
      res.status(400).json({
        ok: false,
        message: 'Cible locale ou non autorisée.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const upstream = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload ?? {}),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      const rawText = await upstream.text();
      let parsedBody: Record<string, unknown> = {};
      if (rawText) {
        try {
          parsedBody = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          parsedBody = { message: rawText };
        }
      }

      res.status(upstream.status).json({
        ...parsedBody,
        upstreamStatus: upstream.status,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Délai dépassé (15s) lors de la connexion à n8n'
            : err.message
          : 'Impossible de joindre le serveur n8n';

      res.status(502).json({
        ok: false,
        upstreamStatus: 502,
        message,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`E-Audit server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
