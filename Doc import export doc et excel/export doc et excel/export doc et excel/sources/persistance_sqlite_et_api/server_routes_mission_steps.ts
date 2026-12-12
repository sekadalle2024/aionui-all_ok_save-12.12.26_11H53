// Extrait exact de /server.ts (routes Express liées à la persistance SQLite et à l'import Doc/Excel)
// À monter dans l'application Express après `app.use(express.json({ limit: '25mb' }));`

import type { Request, Response } from 'express';
import { parseDocFileToMissionTables } from './docMissionStepParser';
import { parseDocReportFileToMissionStep } from './docReportMissionStepParser';
import { parseExcelFileToMissionTables } from './excelMissionStepParser';
import {
  listPersistedStepTablesFromServerSqlite,
  saveStepTablesToServerSqlite,
} from './sqliteMissionStore';
import type { ParsedBaseTable } from '../src/data/missionStepsFormatData';
import type { MissionStepDocumentData } from '../src/types/missionStepDocument';
import type { DesignModelingPresetId } from '../src/types/tableDesign';

export function registerMissionStepImportExportRoutes(app: import('express').Express): void {
  app.get('/api/mission-steps/sqlite', (_req: Request, res: Response) => {
    try {
      const records = listPersistedStepTablesFromServerSqlite();
      res.json({ records });
    } catch (err) {
      console.error('[sqlite] Failed to read mission steps:', err);
      res.status(500).json({ error: 'Erreur lecture base SQLite aionui.db' });
    }
  });

  app.put('/api/mission-steps/sqlite/:nodeId', (req: Request, res: Response) => {
    const nodeId = decodeURIComponent(String(req.params.nodeId || ''));
    const body = req.body as {
      stepLabel?: string;
      conversationId?: string;
      messageId?: string;
      tables?: ParsedBaseTable[];
      document?: MissionStepDocumentData | null;
      sourceFile?: string | null;
      parserEngine?: string | null;
      updatedBy?: string;
      action?: string;
    };
    if (!nodeId || !Array.isArray(body?.tables)) {
      res.status(400).json({ error: 'Paramètres invalides pour sauvegarde SQLite' });
      return;
    }
    try {
      const record = saveStepTablesToServerSqlite({
        nodeId,
        stepLabel: body.stepLabel || nodeId,
        conversationId: body.conversationId,
        messageId: body.messageId,
        tables: body.tables,
        document: body.document,
        preserveExistingDocument: body.document === undefined,
        sourceFile: body.sourceFile,
        parserEngine: body.parserEngine,
        updatedBy: body.updatedBy,
        action: body.action || 'update_mission_step_tables',
      });
      res.json({ record });
    } catch (err) {
      console.error('[sqlite] Failed to save mission step:', err);
      res.status(500).json({ error: 'Erreur sauvegarde base SQLite aionui.db' });
    }
  });

  app.post('/api/mission-steps/import-doc', async (req: Request, res: Response) => {
    const body = req.body as {
      fileName?: string;
      fileBase64?: string;
      nodeId?: string;
      stepLabel?: string;
      conversationId?: string;
      messageId?: string;
      updatedBy?: string;
      designMode?: 'auto' | 'with-design' | 'without-design';
      designPreset?: DesignModelingPresetId;
    };

    if (!body?.fileName || !body?.fileBase64 || !body?.nodeId) {
      res.status(400).json({
        error: 'Fichier .doc, nom du fichier et identifiant étape requis.',
      });
      return;
    }

    try {
      const cleanBase64 = body.fileBase64.includes(',')
        ? body.fileBase64.split(',').pop() || ''
        : body.fileBase64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Le fichier importé est vide.' });
        return;
      }

      const parsed = await parseDocFileToMissionTables(buffer, body.fileName, {
        designMode: body.designMode,
        designPreset: body.designPreset,
      });
      const record = saveStepTablesToServerSqlite({
        nodeId: body.nodeId,
        stepLabel: body.stepLabel || body.nodeId,
        conversationId: body.conversationId,
        messageId: body.messageId,
        tables: parsed.tables,
        sourceFile: body.fileName,
        parserEngine: parsed.parserEngine,
        updatedBy: body.updatedBy || 'user_admin_oha',
        action:
          body.designMode === 'with-design'
            ? 'import_mission_step_doc_with_design'
            : body.designMode === 'without-design'
            ? 'import_mission_step_doc_without_design'
            : 'import_mission_step_doc',
      });

      res.json({
        tables: parsed.tables,
        parserEngine: parsed.parserEngine,
        detectedFormat: parsed.detectedFormat,
        warnings: parsed.warnings,
        record,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Impossible de lire les tables du fichier .doc.';
      res.status(422).json({ error: msg });
    }
  });

  app.post('/api/mission-steps/import-excel', async (req: Request, res: Response) => {
    const body = req.body as {
      fileName?: string;
      fileBase64?: string;
      nodeId?: string;
      stepLabel?: string;
      conversationId?: string;
      messageId?: string;
      updatedBy?: string;
      designMode?: 'auto' | 'with-design' | 'without-design';
      designPreset?: DesignModelingPresetId;
    };

    if (!body?.fileName || !body?.fileBase64 || !body?.nodeId) {
      res.status(400).json({
        error: 'Fichier Excel (.xlsx/.xls), nom du fichier et identifiant étape requis.',
      });
      return;
    }

    try {
      const cleanBase64 = body.fileBase64.includes(',')
        ? body.fileBase64.split(',').pop() || ''
        : body.fileBase64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Le fichier Excel importé est vide.' });
        return;
      }

      const parsed = await parseExcelFileToMissionTables(buffer, body.fileName, {
        designMode: body.designMode,
        designPreset: body.designPreset,
      });
      const record = saveStepTablesToServerSqlite({
        nodeId: body.nodeId,
        stepLabel: body.stepLabel || body.nodeId,
        conversationId: body.conversationId,
        messageId: body.messageId,
        tables: parsed.tables,
        sourceFile: body.fileName,
        parserEngine: parsed.parserEngine,
        updatedBy: body.updatedBy || 'user_admin_oha',
        action:
          body.designMode === 'with-design'
            ? 'import_mission_step_excel_with_design'
            : body.designMode === 'without-design'
            ? 'import_mission_step_excel_without_design'
            : 'import_mission_step_excel',
      });

      res.json({
        tables: parsed.tables,
        parserEngine: parsed.parserEngine,
        detectedFormat: parsed.detectedFormat,
        warnings: parsed.warnings,
        record,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Impossible de lire les tables du fichier Excel.';
      res.status(422).json({ error: msg });
    }
  });

  app.post('/api/mission-steps/import-doc-report', async (req: Request, res: Response) => {
    const body = req.body as {
      fileName?: string;
      fileBase64?: string;
      nodeId?: string;
      stepLabel?: string;
      conversationId?: string;
      messageId?: string;
      updatedBy?: string;
      designMode?: 'auto' | 'with-design' | 'without-design';
      designPreset?: DesignModelingPresetId;
    };

    if (!body?.fileName || !body?.fileBase64 || !body?.nodeId) {
      res.status(400).json({
        error: 'Fichier Word (.doc/.docx), nom du fichier et identifiant étape requis.',
      });
      return;
    }

    try {
      const cleanBase64 = body.fileBase64.includes(',')
        ? body.fileBase64.split(',').pop() || ''
        : body.fileBase64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Le fichier Word importé est vide.' });
        return;
      }

      const parsed = await parseDocReportFileToMissionStep(
        buffer,
        body.fileName,
        body.stepLabel || body.nodeId,
        {
          designMode: body.designMode,
          designPreset: body.designPreset,
        }
      );
      const record = saveStepTablesToServerSqlite({
        nodeId: body.nodeId,
        stepLabel: body.stepLabel || body.nodeId,
        conversationId: body.conversationId,
        messageId: body.messageId,
        tables: parsed.tables,
        document: parsed.document,
        preserveExistingDocument: false,
        sourceFile: body.fileName,
        parserEngine: parsed.parserEngine,
        updatedBy: body.updatedBy || 'user_admin_oha',
        action:
          body.designMode === 'with-design'
            ? 'import_mission_step_doc_report_with_design'
            : body.designMode === 'without-design'
            ? 'import_mission_step_doc_report_without_design'
            : 'import_mission_step_doc_report',
      });

      res.json({
        document: parsed.document,
        tables: parsed.tables,
        parserEngine: parsed.parserEngine,
        detectedFormat: parsed.detectedFormat,
        warnings: parsed.warnings,
        record,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Impossible de lire le document rapport Word (.doc/.docx).';
      res.status(422).json({ error: msg });
    }
  });
}
