import ExcelJS from 'exceljs';
import {
  buildFormatageDataForNode,
  normalizeWorkflowBaseTables,
  ParsedBaseTable,
} from '../data/missionStepsFormatData';
import type { DesignModelingPresetId } from '../types/tableDesign';
import { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import {
  downloadBlob,
  sanitizeFilenameSegment,
} from './etatExportEngine';
import {
  buildBodyMergeLookup,
  getEffectiveHeaderRows,
  hasActiveDesignModeling,
  resolveCellVisualStyle,
  resolveTablesForDesignMode,
} from './tableDesignModeling';
import {
  getWorkflowTheme,
  loadSavedWorkflowTheme,
  WorkflowThemeId,
} from './workflowTheme';

export interface ExportMissionStepExcelOptions {
  node: WorkflowTreeNode;
  tables: ParsedBaseTable[];
  session: Pick<ClientSessionConfig, 'client' | 'userSignature'>;
  themeId?: WorkflowThemeId;
  designMode?: 'auto' | 'with-design' | 'without-design';
  designPreset?: DesignModelingPresetId;
}

export interface ExportMissionStepExcelResult {
  filename: string;
  tableCount: number;
  byteLength: number;
}

function toArgb(hex: string, fallback = 'FF8B0000'): string {
  const clean = (hex || '').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `FF${clean.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{8}$/.test(clean)) {
    return clean.toUpperCase();
  }
  return fallback;
}

function sanitizeWorksheetName(raw: string): string {
  const cleaned = (raw || 'Etape Mission')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Etape Mission').slice(0, 31);
}

/**
 * Construit le classeur Excel (.xlsx) contenant uniquement les tables de l'étape,
 * séparées par une ligne vide et stylisées selon le thème workflow actif.
 * En mode [Modélisation design], crée les fusions multi-niveaux d'en-têtes,
 * les fusions verticales/horizontales du corps et les aplats de criticité (#FF0000/#FFFF00/#00B050).
 */
export async function buildMissionStepExcelBuffer({
  node,
  tables,
  themeId,
  designMode = 'auto',
  designPreset = 'auto',
}: ExportMissionStepExcelOptions): Promise<{
  buffer: Uint8Array;
  tableCount: number;
}> {
  const theme = getWorkflowTheme(themeId ?? loadSavedWorkflowTheme());
  const headBgArgb = toArgb(theme.tableHeadBg, 'FF8B0000');
  const headTextArgb = toArgb(theme.tableHeadText, 'FFFFFFFF');
  const headDividerArgb = toArgb(theme.tableHeadDivider, 'FF5C0A0A');

  const normalizedTables = resolveTablesForDesignMode(
    normalizeWorkflowBaseTables(tables),
    designMode,
    designPreset
  );
  const maxCols = normalizedTables.reduce(
    (max, tbl) => Math.max(max, tbl.headers.length),
    1
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'E-audit Pro';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sanitizeWorksheetName(node.label), {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: maxCols >= 5 ? 'landscape' : 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const colWidths = Array.from({ length: maxCols }, () => 18);
  let currentRowIdx = 1;

  normalizedTables.forEach((table, tIdx) => {
    const headers = table.headers.length > 0 ? table.headers : ['Information'];
    const useDesign = hasActiveDesignModeling(table);
    const isRubriqueDescTable =
      headers.length === 2 &&
      headers[0].trim().toLowerCase() === 'rubrique' &&
      headers[1].trim().toLowerCase() === 'description';

    const effectiveHeaderRows = getEffectiveHeaderRows(table, useDesign);
    const isMultiLevelHeader = effectiveHeaderRows.length > 1;
    const headerStartRow = currentRowIdx;

    // Écrire et styliser toutes les cellules d'en-tête (multi-niveaux ou simple ligne)
    effectiveHeaderRows.forEach((hRow, hrOffset) => {
      const targetRowIdx = headerStartRow + hrOffset;
      const excelHeaderRow = worksheet.getRow(targetRowIdx);
      excelHeaderRow.height = isMultiLevelHeader ? 26 : 24;

      // D'abord styliser l'ensemble des colonnes de l'en-tête pour assurer bordures & fond même dans les cellules fusionnées
      for (let c = 1; c <= headers.length; c++) {
        const bgCell = excelHeaderRow.getCell(c);
        bgCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: headBgArgb },
        };
        bgCell.border = {
          top: { style: 'thin', color: { argb: headDividerArgb } },
          bottom: { style: 'thin', color: { argb: headDividerArgb } },
          left: { style: 'thin', color: { argb: headDividerArgb } },
          right: { style: 'thin', color: { argb: headDividerArgb } },
        };
      }

      hRow.forEach((cellSpec) => {
        const cStart = cellSpec.colIndex + 1;
        const cSpan = cellSpec.colSpan && cellSpec.colSpan > 1 ? cellSpec.colSpan : 1;
        const rSpan = cellSpec.rowSpan && cellSpec.rowSpan > 1 ? cellSpec.rowSpan : 1;
        const bgArgb = cellSpec.bgColor ? toArgb(cellSpec.bgColor, headBgArgb) : headBgArgb;

        const cell = excelHeaderRow.getCell(cStart);
        cell.value = cellSpec.label;
        cell.font = {
          name: 'Calibri',
          size: headers.length >= 11 ? 9.5 : 10,
          bold: true,
          color: { argb: headTextArgb },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: bgArgb },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: isMultiLevelHeader || cSpan > 1 || rSpan > 1 ? 'center' : 'left',
          wrapText: true,
        };
        cell.border = {
          top: { style: 'thin', color: { argb: headDividerArgb } },
          bottom: {
            style: hrOffset + rSpan >= effectiveHeaderRows.length ? 'medium' : 'thin',
            color: { argb: headDividerArgb },
          },
          left: { style: 'thin', color: { argb: headDividerArgb } },
          right: { style: 'thin', color: { argb: headDividerArgb } },
        };

        if (cSpan === 1) {
          colWidths[cellSpec.colIndex] = Math.max(
            colWidths[cellSpec.colIndex] ?? 16,
            Math.min(44, Math.max(11, cellSpec.label.length + 4))
          );
        }

        if (cSpan > 1 || rSpan > 1) {
          try {
            worksheet.mergeCells(
              targetRowIdx,
              cStart,
              targetRowIdx + rSpan - 1,
              cStart + cSpan - 1
            );
          } catch {
            // Ignorer si chevauchement déjà couvert
          }
        }
      });
    });

    currentRowIdx = headerStartRow + effectiveHeaderRows.length;

    const bodyStartRow = currentRowIdx;
    const bodyRows = table.rows.length > 0 ? table.rows : [headers.map(() => '—')];
    const { spanMap, hiddenSet } = buildBodyMergeLookup(table, useDesign);

    bodyRows.forEach((row, rIdx) => {
      const targetRowIdx = bodyStartRow + rIdx;
      const excelRow = worksheet.getRow(targetRowIdx);
      let maxLines = 1;

      headers.forEach((_, cIdx) => {
        const key = `${rIdx}:${cIdx}`;
        const rawVal = (row[cIdx] ?? '').trim() || '—';
        const isHidden = hiddenSet.has(key);
        const merge = spanMap.get(key);
        const rSpan = merge && merge.rowSpan > 1 ? merge.rowSpan : 1;
        const cSpan = merge && merge.colSpan > 1 ? merge.colSpan : 1;

        const visualStyle = resolveCellVisualStyle(table, rIdx, cIdx, rawVal, useDesign);
        const isRubriqueCol = isRubriqueDescTable && cIdx === 0;
        const isIndexCol =
          !isRubriqueDescTable &&
          cIdx === 0 &&
          ['no', 'n°', '#', 'code'].includes(headers[0].trim().toLowerCase());

        const cell = excelRow.getCell(cIdx + 1);
        if (!isHidden) {
          cell.value = rawVal;
        }
        const fgArgb = visualStyle?.bgColor ? toArgb(visualStyle.bgColor, 'FFFFFFFF') : 'FFFFFFFF';
        const txtArgb = visualStyle?.textColor
          ? toArgb(visualStyle.textColor, 'FF1E293B')
          : isRubriqueCol
          ? 'FF334155'
          : isIndexCol
          ? 'FF475569'
          : 'FF1E293B';

        cell.font = {
          name: 'Calibri',
          size: headers.length >= 11 ? 9 : 9.5,
          bold: Boolean(visualStyle?.bold || isRubriqueCol || rSpan > 1),
          color: { argb: txtArgb },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: fgArgb },
        };
        cell.alignment = {
          vertical: rSpan > 1 || visualStyle?.bgColor ? 'middle' : 'top',
          horizontal: visualStyle?.align || (isIndexCol || rSpan > 1 ? 'center' : 'left'),
          wrapText: true,
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };

        const suggestedWidth = isIndexCol
          ? 8
          : isRubriqueCol
          ? 28
          : Math.min(46, Math.max(14, rawVal.length + 3));
        colWidths[cIdx] = Math.max(colWidths[cIdx] ?? 14, suggestedWidth);

        if (rSpan === 1) {
          const wrappedLines = Math.max(
            rawVal.split(/\r?\n/).length,
            Math.ceil(rawVal.length / Math.max(18, colWidths[cIdx]))
          );
          if (wrappedLines > maxLines) maxLines = wrappedLines;
        }

        if (!isHidden && (rSpan > 1 || cSpan > 1)) {
          try {
            worksheet.mergeCells(
              targetRowIdx,
              cIdx + 1,
              targetRowIdx + rSpan - 1,
              cIdx + 1 + cSpan - 1
            );
          } catch {
            // Ignorer si déjà fusionné
          }
        }
      });

      excelRow.height = Math.max(20, Math.min(110, maxLines * 14 + 6));
    });

    currentRowIdx = bodyStartRow + bodyRows.length;

    // Espace explicite entre les tables (ligne vierge séparatrice)
    if (tIdx < normalizedTables.length - 1) {
      const spacerRow = worksheet.getRow(currentRowIdx);
      spacerRow.height = 14;
      currentRowIdx += 1;
    }
  });

  colWidths.forEach((width, idx) => {
    worksheet.getColumn(idx + 1).width = width;
  });

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const bytes =
    rawBuffer instanceof Uint8Array ? rawBuffer : new Uint8Array(rawBuffer);

  return {
    buffer: bytes,
    tableCount: normalizedTables.length,
  };
}

export async function exportMissionStepToExcel(
  options: ExportMissionStepExcelOptions
): Promise<ExportMissionStepExcelResult> {
  const formatPayload = buildFormatageDataForNode(
    options.node,
    options.session.client,
    '2026'
  );
  const { buffer, tableCount } = await buildMissionStepExcelBuffer(options);

  const datePart = new Date().toISOString().slice(0, 10);
  const labelPart = sanitizeFilenameSegment(options.node.label);
  const refPart = sanitizeFilenameSegment(formatPayload.reference);
  const designSuffix =
    options.designMode === 'with-design'
      ? '_Design'
      : options.designMode === 'without-design'
      ? '_Standard'
      : '';
  const filename = `${labelPart}${designSuffix}_${refPart}_${datePart}.xlsx`;

  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, filename);

  return {
    filename,
    tableCount,
    byteLength: buffer.byteLength,
  };
}
