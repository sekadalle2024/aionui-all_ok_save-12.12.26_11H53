import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import type { ParsedBaseTable } from '../src/data/missionStepsFormatData';
import type {
  DesignModelingPresetId,
  TableBodyMerge,
  TableCellStyle,
  TableHeaderCell,
} from '../src/types/tableDesign';
import { resolveTablesForDesignMode } from '../src/utils/tableDesignModeling';
import { normalizeHexColor } from './tableSpanExtractor';

export interface ExcelParseOptions {
  designMode?: 'auto' | 'with-design' | 'without-design';
  designPreset?: DesignModelingPresetId;
}

export interface ExcelParseResult {
  tables: ParsedBaseTable[];
  parserEngine: string;
  detectedFormat: 'xlsx' | 'xls' | 'ods' | 'csv';
  warnings: string[];
}

interface ExcelCellInfo {
  text: string;
  bgColor?: string;
  textColor?: string;
  bold?: boolean;
}

interface MergedRangeRect {
  r1: number; // 1-based Excel row start
  c1: number; // 1-based Excel col start
  r2: number; // 1-based Excel row end
  c2: number; // 1-based Excel col end
}

function parseExcelRangeA1(rangeStr: string): MergedRangeRect | null {
  try {
    const decoded = XLSX.utils.decode_range(rangeStr);
    return {
      r1: decoded.s.r + 1,
      c1: decoded.s.c + 1,
      r2: decoded.e.r + 1,
      c2: decoded.e.c + 1,
    };
  } catch {
    return null;
  }
}

function extractExcelJsCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (val instanceof Date) {
    return val.toLocaleDateString('fr-FR');
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || '').join('').trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
  }
  return (cell.text || '').trim();
}

function extractArgbColor(colorObj?: Partial<ExcelJS.Color> | null): string | undefined {
  if (!colorObj || !colorObj.argb) return undefined;
  const raw = String(colorObj.argb).trim().toUpperCase();
  if (/^[0-9A-F]{8}$/.test(raw)) {
    // Strip alpha AA -> #RRGGBB
    return `#${raw.slice(2)}`;
  }
  return normalizeHexColor(raw);
}

function isNeutralBg(hex?: string): boolean {
  if (!hex) return true;
  const u = hex.toUpperCase();
  return u === '#FFFFFF' || u === '#F8FAFC' || u === '#F1F5F9' || u === '#000000';
}

function isDarkHeaderBg(hex?: string): boolean {
  if (!hex || hex.toUpperCase() === '#000000') return false;
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.65;
}

function finalizeExcelBlockWithMerges(
  blockStartRow1: number,
  blockEndRow1: number,
  maxColCount: number,
  getCell: (r1: number, c1: number) => ExcelCellInfo,
  merges: MergedRangeRect[],
  tableIndex: number,
  explicitTitle?: string
): ParsedBaseTable | null {
  // Retirer les colonnes de droite entièrement vides
  let effectiveCols = 0;
  for (let r1 = blockStartRow1; r1 <= blockEndRow1; r1++) {
    for (let c1 = maxColCount; c1 >= 1; c1--) {
      if (getCell(r1, c1).text.length > 0) {
        if (c1 > effectiveCols) effectiveCols = c1;
        break;
      }
    }
  }
  if (effectiveCols === 0) return null;

  let startR1 = blockStartRow1;
  let resolvedTitle = explicitTitle?.trim() || `table ${tableIndex + 1}`;

  // Si la première ligne du bloc ne contient qu'un texte titre au-dessus d'un tableau >= 2 colonnes
  if (blockEndRow1 - startR1 + 1 >= 2 && effectiveCols >= 2) {
    const r0Cells: string[] = [];
    for (let c1 = 1; c1 <= effectiveCols; c1++) {
      const t = getCell(startR1, c1).text;
      if (t.length > 0) r0Cells.push(t);
    }
    const r1NonEmpty = Array.from({ length: effectiveCols }, (_, idx) =>
      getCell(startR1 + 1, idx + 1).text
    ).filter((t) => t.length > 0);
    const fullRowMerge = merges.find(
      (m) => m.r1 === startR1 && m.r2 === startR1 && m.c1 === 1 && m.c2 >= effectiveCols
    );
    const r0Dark = isDarkHeaderBg(getCell(startR1, 1).bgColor);
    if ((r0Cells.length === 1 || fullRowMerge) && r1NonEmpty.length >= 2 && !r0Dark) {
      if (!explicitTitle && r0Cells[0]) {
        resolvedTitle = r0Cells[0];
      }
      startR1 += 1;
    }
  }

  const totalBlockRows = blockEndRow1 - startR1 + 1;
  if (totalBlockRows <= 0) return null;

  // Fusion locale à ce bloc
  const localMerges = merges
    .filter(
      (m) =>
        m.r1 >= startR1 &&
        m.r2 <= blockEndRow1 &&
        m.c1 >= 1 &&
        m.c2 <= effectiveCols
    )
    .map((m) => ({
      row: m.r1 - startR1,
      col: m.c1 - 1,
      rowSpan: m.r2 - m.r1 + 1,
      colSpan: m.c2 - m.c1 + 1,
    }));

  // Déterminer le nombre de lignes d'en-tête
  let headerRowCount = 1;
  const row0Bg = Array.from({ length: effectiveCols }, (_, i) => getCell(startR1, i + 1).bgColor).find(
    (bg) => bg && !isNeutralBg(bg)
  );
  for (let relR = 0; relR < Math.min(4, totalBlockRows - 1); relR++) {
    const absR = startR1 + relR;
    if (relR === 0) {
      const hasMergeInRow0 = localMerges.some((m) => m.row === 0 && (m.colSpan > 1 || m.rowSpan > 1));
      const row0Dark = isDarkHeaderBg(row0Bg);
      if (!hasMergeInRow0 && !row0Dark) break;
      // Aussi inclure les lignes couvertes par un rowSpan démarrant en row 0
      const maxRow0Span = localMerges
        .filter((m) => m.row === 0)
        .reduce((acc, m) => Math.max(acc, m.rowSpan), 1);
      headerRowCount = Math.max(headerRowCount, Math.min(totalBlockRows - 1, maxRow0Span));
    } else {
      const colsInfo = Array.from({ length: effectiveCols }, (_, c) => getCell(absR, c + 1));
      const sameBgCount = row0Bg
        ? colsInfo.filter((ci) => ci.bgColor?.toUpperCase() === row0Bg.toUpperCase()).length
        : 0;
      const darkCount = colsInfo.filter((ci) => isDarkHeaderBg(ci.bgColor)).length;
      const hasMergeOnRow = localMerges.some((m) => m.row === relR && m.colSpan > 1);
      if (
        relR < headerRowCount ||
        sameBgCount >= Math.ceil(effectiveCols * 0.5) ||
        darkCount >= Math.ceil(effectiveCols * 0.5) ||
        hasMergeOnRow
      ) {
        headerRowCount = Math.max(headerRowCount, relR + 1);
      } else {
        break;
      }
    }
  }
  if (headerRowCount >= totalBlockRows && totalBlockRows >= 2) {
    headerRowCount = Math.min(headerRowCount, totalBlockRows - 1);
  }

  const id = `excel-import-tbl-${tableIndex + 1}-${Date.now().toString(36)}`;

  // Détection Table 0 méta 2 colonnes
  if (tableIndex === 0 && effectiveCols === 2 && headerRowCount === 1 && totalBlockRows >= 2) {
    const c0 = getCell(startR1, 1).text.toLowerCase();
    const c1 = getCell(startR1, 2).text.toLowerCase();
    const isAlreadyRubriqueHeader =
      (c0 === 'rubrique' || c0 === 'champ' || c0 === 'élément' || c0 === 'element') &&
      (c1 === 'description' || c1 === 'valeur' || c1 === 'détail' || c1 === 'detail');

    const looksLikeKeyValueData =
      !isAlreadyRubriqueHeader &&
      (c0.includes('etape') ||
        c0.includes('étape') ||
        c0.includes('norme') ||
        c0.includes('méthode') ||
        c0.includes('methode') ||
        c0.includes('reference') ||
        c0.includes('référence') ||
        c0.includes('client') ||
        c0.includes('exercice') ||
        c0.includes('objectif'));

    if (looksLikeKeyValueData) {
      const kvRows: string[][] = [];
      for (let r1 = startR1; r1 <= blockEndRow1; r1++) {
        kvRows.push([getCell(r1, 1).text, getCell(r1, 2).text]);
      }
      return {
        id,
        title: resolvedTitle,
        headers: ['Rubrique', 'Description'],
        rows: kvRows.filter((r) => r.some((c) => c.length > 0)),
      };
    }
  }

  // Construire les merges indexés
  const headerOccupied = new Set<string>();
  const headerMergeByAnchor = new Map<string, { colSpan: number; rowSpan: number }>();
  for (const m of localMerges) {
    if (m.row < headerRowCount) {
      const clampedRowSpan = Math.min(m.rowSpan, headerRowCount - m.row);
      headerMergeByAnchor.set(`${m.row}:${m.col}`, {
        colSpan: m.colSpan,
        rowSpan: clampedRowSpan,
      });
      for (let dr = 0; dr < clampedRowSpan; dr++) {
        for (let dc = 0; dc < m.colSpan; dc++) {
          if (dr !== 0 || dc !== 0) {
            headerOccupied.add(`${m.row + dr}:${m.col + dc}`);
          }
        }
      }
    }
  }

  const headerRows: TableHeaderCell[][] = [];
  let hasMultiSpanOrLevel = headerRowCount > 1;
  for (let r = 0; r < headerRowCount; r++) {
    const rowCells: TableHeaderCell[] = [];
    for (let c = 0; c < effectiveCols; c++) {
      if (headerOccupied.has(`${r}:${c}`)) continue;
      const merge = headerMergeByAnchor.get(`${r}:${c}`);
      const cSpan = merge?.colSpan ?? 1;
      const rSpan = merge?.rowSpan ?? 1;
      if (cSpan > 1 || rSpan > 1) hasMultiSpanOrLevel = true;
      const cellInfo = getCell(startR1 + r, c + 1);
      rowCells.push({
        label: cellInfo.text || `Colonne ${c + 1}`,
        colIndex: c,
        colSpan: cSpan,
        rowSpan: rSpan,
        ...(cellInfo.bgColor && !isNeutralBg(cellInfo.bgColor)
          ? { bgColor: cellInfo.bgColor }
          : {}),
      });
    }
    headerRows.push(rowCells);
  }

  // En-têtes feuilles
  const leafHeaders: string[] = [];
  for (let c = 0; c < effectiveCols; c++) {
    let found = '';
    for (let r = headerRowCount - 1; r >= 0; r--) {
      const t = getCell(startR1 + r, c + 1).text;
      if (t) {
        found = t;
        break;
      }
    }
    leafHeaders.push(found || `Colonne ${c + 1}`);
  }

  // Corps du tableau, fusions et styles de cellules
  const bodyRows: string[][] = [];
  const bodyMerges: TableBodyMerge[] = [];
  const cellStyles: Record<string, TableCellStyle> = {};
  const bodyRowCount = totalBlockRows - headerRowCount;

  // Propager les valeurs des fusions du corps vers les cellules couvertes pour la matrice rectangulaire
  const mergeValueAt = new Map<string, ExcelCellInfo>();
  for (const m of localMerges) {
    if (m.row >= headerRowCount) {
      const bodyR = m.row - headerRowCount;
      const clampedRSpan = Math.min(m.rowSpan, bodyRowCount - bodyR);
      const clampedCSpan = Math.min(m.colSpan, effectiveCols - m.col);
      if (clampedRSpan > 1 || clampedCSpan > 1) {
        bodyMerges.push({
          row: bodyR,
          col: m.col,
          rowSpan: clampedRSpan,
          colSpan: clampedCSpan,
        });
      }
      const anchorInfo = getCell(startR1 + m.row, m.col + 1);
      for (let dr = 0; dr < clampedRSpan; dr++) {
        for (let dc = 0; dc < clampedCSpan; dc++) {
          mergeValueAt.set(`${bodyR + dr}:${m.col + dc}`, anchorInfo);
        }
      }
    }
  }

  for (let bR = 0; bR < bodyRowCount; bR++) {
    const absR = startR1 + headerRowCount + bR;
    const rowArr: string[] = [];
    for (let c = 0; c < effectiveCols; c++) {
      const mergedAnchor = mergeValueAt.get(`${bR}:${c}`);
      const info = mergedAnchor && !getCell(absR, c + 1).text
        ? mergedAnchor
        : getCell(absR, c + 1);
      rowArr.push(info.text);

      if (info.bgColor && !isNeutralBg(info.bgColor)) {
        cellStyles[`${bR}:${c}`] = {
          bgColor: info.bgColor,
          ...(info.textColor ? { textColor: info.textColor } : {}),
          bold:
            Boolean(info.bold) ||
            info.bgColor.toUpperCase() === '#FF0000' ||
            info.bgColor.toUpperCase() === '#FFFF00' ||
            info.bgColor.toUpperCase() === '#00B050',
          align:
            info.bgColor.toUpperCase() === '#FF0000' ||
            info.bgColor.toUpperCase() === '#FFFF00' ||
            info.bgColor.toUpperCase() === '#00B050'
              ? 'center'
              : undefined,
        };
      }
    }
    if (rowArr.some((v) => v.length > 0)) {
      bodyRows.push(rowArr);
    }
  }

  const finalRows = bodyRows.length > 0 ? bodyRows : [leafHeaders.map(() => '—')];
  const isDesignActive =
    hasMultiSpanOrLevel ||
    bodyMerges.length > 0 ||
    Object.keys(cellStyles).length > 0;

  return {
    id,
    title: resolvedTitle,
    headers: leafHeaders,
    rows: finalRows,
    ...(isDesignActive ? { headerRows } : {}),
    ...(bodyMerges.length > 0 ? { bodyMerges } : {}),
    ...(Object.keys(cellStyles).length > 0 ? { cellStyles } : {}),
    ...(isDesignActive
      ? {
          designMode: 'with-design' as const,
          appliedDesigns: headerRows[0]
            .filter((c) => (c.colSpan || 1) >= 2 || (c.rowSpan || 1) === 1)
            .map((c) => c.label),
        }
      : {}),
  };
}

function splitRowRangesIntoBlocks(
  maxRowCount: number,
  maxColCount: number,
  getCell: (r1: number, c1: number) => ExcelCellInfo,
  merges: MergedRangeRect[]
): Array<{ startR1: number; endR1: number }> {
  const rowHasMergeContinuation = (r1: number) =>
    merges.some((m) => r1 > m.r1 && r1 <= m.r2);

  const rowHasContent = (r1: number) => {
    if (rowHasMergeContinuation(r1)) return true;
    for (let c1 = 1; c1 <= maxColCount; c1++) {
      if (getCell(r1, c1).text.length > 0) return true;
    }
    return false;
  };

  const blocks: Array<{ startR1: number; endR1: number }> = [];
  let currentStart: number | null = null;

  for (let r1 = 1; r1 <= maxRowCount; r1++) {
    if (rowHasContent(r1)) {
      if (currentStart === null) currentStart = r1;
    } else if (currentStart !== null) {
      blocks.push({ startR1: currentStart, endR1: r1 - 1 });
      currentStart = null;
    }
  }
  if (currentStart !== null) {
    blocks.push({ startR1: currentStart, endR1: maxRowCount });
  }
  return blocks;
}

async function parseWithExcelJS(
  buffer: Buffer,
  warnings: string[]
): Promise<{ tables: ParsedBaseTable[]; sheetCount: number } | null> {
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const tables: ParsedBaseTable[] = [];

    for (const worksheet of workbook.worksheets) {
      if (tables.length >= 10) break;
      const maxRow = Math.max(worksheet.rowCount || 0, worksheet.actualRowCount || 0);
      const maxCol = Math.max(worksheet.columnCount || 0, worksheet.actualColumnCount || 0);
      if (maxRow === 0 || maxCol === 0) continue;

      const merges: MergedRangeRect[] = [];
      const modelMerges = (worksheet.model as { merges?: string[] })?.merges || [];
      for (const rangeStr of modelMerges) {
        const rect = parseExcelRangeA1(rangeStr);
        if (rect) merges.push(rect);
      }

      const getCell = (r1: number, c1: number): ExcelCellInfo => {
        const cell = worksheet.getRow(r1).getCell(c1);
        const master = cell.master && cell.master !== cell ? cell.master : cell;
        const fill = (master.fill || cell.fill) as ExcelJS.FillPattern | undefined;
        const font = master.font || cell.font;
        let bgColor: string | undefined;
        if (fill && fill.type === 'pattern' && fill.fgColor) {
          bgColor = extractArgbColor(fill.fgColor);
        }
        const textColor = font?.color ? extractArgbColor(font.color) : undefined;
        return {
          text: extractExcelJsCellText(cell),
          bgColor,
          textColor,
          bold: Boolean(font?.bold),
        };
      };

      const blocks = splitRowRangesIntoBlocks(maxRow, maxCol, getCell, merges);
      for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
        if (tables.length >= 10) break;
        const defaultTitle =
          workbook.worksheets.length > 1 && blocks.length === 1
            ? worksheet.name
            : undefined;
        const tbl = finalizeExcelBlockWithMerges(
          blocks[bIdx].startR1,
          blocks[bIdx].endR1,
          maxCol,
          getCell,
          merges,
          tables.length,
          defaultTitle
        );
        if (tbl) tables.push(tbl);
      }
    }

    if (tables.length > 0) {
      return { tables, sheetCount: workbook.worksheets.length };
    }
  } catch (err) {
    warnings.push(
      `ExcelJS fallback vers SheetJS : ${err instanceof Error ? err.message : String(err)}`
    );
  }
  return null;
}

export async function parseExcelFileToMissionTables(
  buffer: Buffer,
  fileName: string,
  options?: ExcelParseOptions
): Promise<ExcelParseResult> {
  const lower = fileName.toLowerCase();
  const warnings: string[] = [];
  const detectedFormat: ExcelParseResult['detectedFormat'] = lower.endsWith('.xls')
    ? 'xls'
    : lower.endsWith('.ods')
    ? 'ods'
    : lower.endsWith('.csv')
    ? 'csv'
    : 'xlsx';

  const mode = options?.designMode ?? 'auto';
  const preset = options?.designPreset ?? 'auto';

  // 1. Utiliser ExcelJS pour .xlsx / .xlsm afin de lire les fusions ET les couleurs de fond exactes
  if (detectedFormat === 'xlsx') {
    const excelJsRes = await parseWithExcelJS(buffer, warnings);
    if (excelJsRes && excelJsRes.tables.length > 0) {
      if (excelJsRes.tables.length >= 10) {
        warnings.push('Nombre maximal de 10 tables atteint pour l’import.');
      }
      return {
        tables: resolveTablesForDesignMode(
          excelJsRes.tables.slice(0, 10),
          mode,
          preset
        ),
        parserEngine: `exceljs (${excelJsRes.sheetCount} feuille(s) · fusions & couleurs)`,
        detectedFormat,
        warnings,
      };
    }
  }

  // 2. Fallback SheetJS (.xls, .ods, .csv ou .xlsx complexe) avec support des !merges
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true, cellStyles: true });
  } catch (err) {
    throw new Error(
      `Impossible de lire le classeur Excel « ${fileName} » : ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }

  const tables: ParsedBaseTable[] = [];

  for (const sheetName of workbook.SheetNames) {
    if (tables.length >= 10) break;
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });
    const maxRow = rawRows.length;
    const maxCol = rawRows.reduce(
      (acc, row) => Math.max(acc, Array.isArray(row) ? row.length : 0),
      0
    );
    if (maxRow === 0 || maxCol === 0) continue;

    const merges: MergedRangeRect[] = (sheet['!merges'] || []).map((m) => ({
      r1: m.s.r + 1,
      c1: m.s.c + 1,
      r2: m.e.r + 1,
      c2: m.e.c + 1,
    }));

    const getCell = (r1: number, c1: number): ExcelCellInfo => {
      const rowArr = rawRows[r1 - 1];
      const text =
        Array.isArray(rowArr) && rowArr[c1 - 1] !== undefined
          ? String(rowArr[c1 - 1] ?? '').trim()
          : '';
      return { text };
    };

    const blocks = splitRowRangesIntoBlocks(maxRow, maxCol, getCell, merges);
    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      if (tables.length >= 10) break;
      const defaultTitle =
        workbook.SheetNames.length > 1 && blocks.length === 1
          ? sheetName
          : undefined;
      const tbl = finalizeExcelBlockWithMerges(
        blocks[bIdx].startR1,
        blocks[bIdx].endR1,
        maxCol,
        getCell,
        merges,
        tables.length,
        defaultTitle
      );
      if (tbl) tables.push(tbl);
    }
  }

  if (tables.length === 0) {
    throw new Error(
      `Aucune table n'a pu être extraite du fichier Excel « ${fileName} ». Vérifiez que les feuilles contiennent des tableaux séparés par une ligne vide.`
    );
  }

  if (tables.length >= 10) {
    warnings.push('Nombre maximal de 10 tables atteint pour l’import.');
  }

  return {
    tables: resolveTablesForDesignMode(tables.slice(0, 10), mode, preset),
    parserEngine: `xlsx (SheetJS · ${workbook.SheetNames.length} feuille(s) · !merges)`,
    detectedFormat,
    warnings,
  };
}
