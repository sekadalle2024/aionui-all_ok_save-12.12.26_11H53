export interface N8nRoutingInfo {
  endpoint: string;
  caseName: string;
  routeKey: string;
}

export interface N8nExecutionResult {
  content: string;
  metadata: Record<string, unknown>;
}

const SENTINEL_NOTIFICATION = '__INTERNAL__NOTIFICATION__';
const SENTINEL_LEAD_BALANCE = '__INTERNAL__LEAD_BALANCE__';
const SENTINEL_ETAT_FIN = '__INTERNAL__ETAT_FIN__';
const SENTINEL_TEMPLATE_TABLE = '__INTERNAL__TEMPLATE_TABLE__';
const SENTINEL_EDITEUR = '__INTERNAL__EDITEUR__';
const SENTINEL_DATA_ANALYST = '__INTERNAL__DATA_ANALYST__';

function normalizeBaseWebhookUrl(customBaseUrl?: string): string {
  const raw = (customBaseUrl || process.env.N8N_BASE_URL || 'https://2dl3ntnj.rpcld.co').trim();
  const clean = raw.replace(/\/+$/, '');
  if (/\/webhook(-test)?$/i.test(clean)) {
    return clean;
  }
  return `${clean}/webhook`;
}

export function getN8nEndpointWithInfo(
  userMessage: string,
  customBaseUrl?: string,
): N8nRoutingInfo {
  const msg = userMessage;
  let routeKey = 'default';
  let caseName = 'Case 1';

  if (
    (msg.includes('CIA') || msg.includes('cia') || msg.includes('Cia')) &&
    (msg.includes('Cours') || msg.includes('COURS') || msg.includes('cours'))
  ) {
    routeKey = 'cia_cours';
    caseName = 'Case 11';
  } else if (
    (msg.includes('CIA') || msg.includes('cia') || msg.includes('Cia')) &&
    (msg.includes('Qcm') || msg.includes('QCM') || msg.includes('Question'))
  ) {
    routeKey = 'cia_qcm';
    caseName = 'Case 12';
  } else if (
    (msg.includes('CIA') || msg.includes('cia') || msg.includes('Cia')) &&
    (msg.includes('Synthèse') ||
      msg.includes('Synthese') ||
      msg.includes('synthèse') ||
      msg.includes('synthese'))
  ) {
    routeKey = 'cia_synthese';
    caseName = 'Case 13';
  } else if (msg.includes('Methodo audit') || msg.includes('Methodologie audit')) {
    routeKey = 'methodo_audit';
    caseName = 'Case 28';
  } else if (msg.includes('Methodo revision') || msg.includes('Methodologie revision')) {
    routeKey = 'methodo_revision';
    caseName = 'Case 33';
  } else if (msg.includes('Guide des commandes') || msg.includes('guide des commandes')) {
    routeKey = 'guide_des_commandes';
    caseName = 'Case 29';
  } else if (msg.includes('Guide intelligent') || msg.includes('guide intelligent')) {
    routeKey = 'guide_intelligent';
    caseName = 'Case 30';
  } else if (msg.includes('Guide menu contextuel')) {
    routeKey = 'guide_menu_contextuel';
    caseName = 'Case 31';
  } else if (msg.includes('Guide produit')) {
    routeKey = 'guide_produit';
    caseName = 'Case 32';
  } else if (msg.includes('Heatmap') || msg.includes('heatmap')) {
    routeKey = 'heatmap_risque';
    caseName = 'Case 34';
  } else if (msg.includes('Recos contrôle interne comptable')) {
    routeKey = 'recos_controle_interne';
    caseName = 'Case 25';
  } else if (msg.includes('Recos revision des comptes')) {
    routeKey = 'recos_revision_comptes';
    caseName = 'Case 26';
  } else if (msg.includes('Recos_revision')) {
    routeKey = 'recos_revision';
    caseName = 'Case 23';
  } else if (msg.includes('Rapport de synthèse CAC')) {
    routeKey = 'rapport_synthese_cac';
    caseName = 'Case 27';
  } else if (msg.includes('Implementation_modelisation')) {
    routeKey = 'implementation_modelisation';
    caseName = 'Case 16';
  } else if (msg.includes('Implementation_programme_controle')) {
    routeKey = 'implementation_programme_controle';
    caseName = 'Case 17';
  } else if (msg.includes('Implementation_cartographie')) {
    routeKey = 'implementation_cartographie';
    caseName = 'Case 18';
  } else if (msg.includes('Programme_controle_comptes')) {
    routeKey = 'programme_controle_comptes';
    caseName = 'Case 19';
  } else if (msg.includes('Revue manager')) {
    routeKey = 'revue_manager';
    caseName = 'Case 20';
  } else if (msg.includes('Lead_balance')) {
    routeKey = 'lead_balance';
    caseName = 'Case 21';
  } else if (msg.includes('Règles et méthodes comptables')) {
    routeKey = 'regles_comptables';
    caseName = 'Case 22';
  } else if (msg.includes('Etat fin')) {
    routeKey = 'etat_fin';
    caseName = 'Case 24';
  } else if (msg.includes('Editeur') || msg.includes('editeur')) {
    routeKey = 'editeur';
    caseName = 'Case 44';
  } else if (msg.includes('Leadsheet')) {
    routeKey = 'leadsheet';
    caseName = 'Case 45';
  } else if (msg.includes('Revue analytique')) {
    routeKey = 'revue_analytique';
    caseName = 'Case 46';
  } else if (msg.includes('Plan_audit')) {
    routeKey = 'plan_audit';
    caseName = 'Case 48';
  } else if (
    msg.includes('Modélisation design') ||
    msg.includes('Modelisation design') ||
    msg.includes('modélisation design') ||
    msg.includes('modelisation design')
  ) {
    routeKey = 'modelisation_designer';
    caseName = 'Case 51';
  } else if (
    msg.includes('Programme de travail') ||
    msg.includes('/Programme de travail') ||
    msg.includes('programme de travail')
  ) {
    routeKey = 'programme_travail';
    caseName = 'Case 49';
  } else if (msg.includes('Data analyst') || msg.includes('Data Analyst')) {
    routeKey = 'data_analyst_aleatoire_simple';
    caseName = 'Case 50';
  } else if (msg.includes('Template_table_unicolonne')) {
    routeKey = 'template_table_unicolonne';
    caseName = 'Case 35';
  } else if (msg.includes('Template_table_simple')) {
    routeKey = 'template_table_simple';
    caseName = 'Case 36';
  } else if (msg.includes('Template_table_etape_de_mission')) {
    routeKey = 'template_table_etape_de_mission';
    caseName = 'Case 37';
  } else if (msg.includes('Template_table_feuille_couverture_test_audit')) {
    routeKey = 'template_table_feuille_couverture_test_audit';
    caseName = 'Case 38';
  } else if (msg.includes('Template_table_frap')) {
    routeKey = 'template_table_frap';
    caseName = 'Case 39';
  } else if (msg.includes('Template_table_synthèses_frap')) {
    routeKey = 'template_table_syntheses_frap';
    caseName = 'Case 40';
  } else if (msg.includes('Template_table_rapport_provisoire')) {
    routeKey = 'template_table_rapport_provisoire';
    caseName = 'Case 41';
  } else if (msg.includes('Template_table_rapport_final')) {
    routeKey = 'template_table_rapport_final';
    caseName = 'Case 42';
  } else if (msg.includes('Template_table_suivi_recos')) {
    routeKey = 'template_table_suivi_recos';
    caseName = 'Case 43';
  } else if (msg.includes('Design')) {
    routeKey = 'design';
    caseName = 'Case 2';
  } else if (msg.includes('n8n_doc')) {
    routeKey = 'n8n_doc';
    caseName = 'Case 3';
  } else if (msg.includes('Htlm_processor')) {
    routeKey = 'htlm_processor';
    caseName = 'Case 4';
  } else if (msg.includes('Algorithme')) {
    routeKey = 'algorithme';
    caseName = 'Case 6';
  } else if (msg.includes('Visualisation')) {
    routeKey = 'visualisation';
    caseName = 'Case 7';
  } else if (msg.includes('Document')) {
    routeKey = 'document';
    caseName = 'Case 9';
  } else if (msg.includes('Database')) {
    routeKey = 'database_endpoint';
    caseName = 'Case 10';
  } else if (!msg.includes('Command') && !msg.includes('command') && !msg.includes('/')) {
    routeKey = 'notification';
    caseName = 'Case 8';
  }

  return {
    endpoint: resolveEndpointFromRouteKey(routeKey, customBaseUrl),
    caseName,
    routeKey,
  };
}

function resolveEndpointFromRouteKey(routeKey: string, customBaseUrl?: string): string {
  const base = normalizeBaseWebhookUrl(customBaseUrl);
  const defaultTemplate = process.env.N8N_MULTI_WORKFLOW_ENDPOINT?.trim() || `${base}/template`;

  switch (routeKey) {
    case 'design':
      return `${base}/integration_windows`;
    case 'n8n_doc':
      return `${base}/n8n_doc`;
    case 'htlm_processor':
      return `${base}/htlm_processor`;
    case 'database_endpoint':
      return `${base}/integration_database`;
    case 'cia_cours':
      return `${base}/cia_cours_gemini`;
    case 'cia_qcm':
      return `${base}/qcm_cia_gemini`;
    case 'cia_synthese':
      return `${base}/synthese_cia_gemini`;
    case 'algorithme':
      return `${base}/algorithme`;
    case 'visualisation':
      return `${base}/visualisation`;
    case 'notification':
      return SENTINEL_NOTIFICATION;
    case 'document':
      return `${base}/integration_document`;
    case 'implementation_modelisation':
      return `${base}/implementation_modelisation`;
    case 'implementation_programme_controle':
      return `${base}/implementation_programme_controle`;
    case 'implementation_cartographie':
      return `${base}/implementation_cartographie`;
    case 'programme_controle_comptes':
      return `${base}/programme_controle_comptes`;
    case 'revue_manager':
      return `${base}/revue_manager`;
    case 'lead_balance':
      return SENTINEL_LEAD_BALANCE;
    case 'regles_comptables':
      return `${base}/regles_comptables`;
    case 'recos_revision':
      return `${base}/recos_revision`;
    case 'etat_fin':
      return SENTINEL_ETAT_FIN;
    case 'editeur':
      return SENTINEL_EDITEUR;
    case 'leadsheet':
      return `${base}/leadsheet`;
    case 'revue_analytique':
      return `${base}/revue_analytique`;
    case 'plan_audit':
      return `${base}/plan_audit`;
    case 'modelisation_designer':
      return `${base}/modelisation_designer`;
    case 'programme_travail':
      return defaultTemplate;
    case 'data_analyst_aleatoire_simple':
      return SENTINEL_DATA_ANALYST;
    case 'recos_controle_interne':
      return `${base}/recos_contrôle_interne_comptable`;
    case 'recos_revision_comptes':
      return `${base}/recos_revision_compte`;
    case 'rapport_synthese_cac':
      return `${base}/rapport_synthese_cac`;
    case 'methodo_audit':
      return `${base}/methodo_audit`;
    case 'guide_des_commandes':
      return `${base}/guide_des_commandes`;
    case 'guide_intelligent':
      return `${base}/guide_intelligent`;
    case 'guide_menu_contextuel':
      return `${base}/guide_menu_contextuel`;
    case 'guide_produit':
      return `${base}/guide_produit`;
    case 'methodo_revision':
      return `${base}/methodo_revision`;
    case 'heatmap_risque':
      return `${base}/heatmap_risque`;
    case 'template_table_unicolonne':
    case 'template_table_simple':
    case 'template_table_etape_de_mission':
    case 'template_table_feuille_couverture_test_audit':
    case 'template_table_frap':
    case 'template_table_syntheses_frap':
    case 'template_table_rapport_provisoire':
    case 'template_table_rapport_final':
    case 'template_table_suivi_recos':
      return SENTINEL_TEMPLATE_TABLE;
    default:
      return defaultTemplate;
  }
}

function cleanCell(value: unknown): string {
  if (value === null || value === undefined) return '-';
  if (Array.isArray(value)) {
    const joined = value.map((v) => String(v ?? '').trim()).filter(Boolean).join(', ');
    return joined ? joined.replace(/\|/g, '\\|') : '-';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value).replace(/\|/g, '\\|');
  }
  const text = String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  return text || '-';
}

function isModelisationDesignKey(key: string): boolean {
  const norm = key
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[[\]\s_-]+/g, ' ')
    .trim();
  return norm === 'modelisation design' || norm === 'design modelisation';
}

function normalizeColToken(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getObjectEntryCaseInsensitive(obj: Record<string, unknown>, targetKey: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  if (targetKey in obj) return obj[targetKey];
  const normTarget = normalizeColToken(targetKey);
  const foundKey = Object.keys(obj).find((k) => normalizeColToken(k) === normTarget);
  return foundKey ? obj[foundKey] : undefined;
}

function findDesignLevelValue(designObj: Record<string, unknown>, levelNum: number): unknown {
  const regex = new RegExp(`^\\[?\\s*niveau\\s*${levelNum}\\s*\\]?$`, 'i');
  const key = Object.keys(designObj).find((k) => regex.test(k.trim()));
  return key ? designObj[key] : undefined;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRiskCellClass(colName: string, cellValue: string): string {
  const normCol = normalizeColToken(colName);
  const isRiskColumn =
    normCol.includes('critic') ||
    normCol.includes('probab') ||
    normCol.includes('impact') ||
    normCol.includes('priorit') ||
    normCol.includes('niveau');
  if (!isRiskColumn) return '';

  const normVal = normalizeColToken(cellValue);
  if (
    normVal.includes('critique') ||
    normVal.includes('eleve') ||
    /\bforte?\b/.test(normVal) ||
    normVal.includes('high') ||
    normVal.includes('(p1)')
  ) {
    return 'eaudit-cell-risk-high';
  }
  if (
    normVal.includes('moyen') ||
    normVal.includes('modere') ||
    normVal.includes('medium') ||
    normVal.includes('(p2)') ||
    normVal.includes('(p3)')
  ) {
    return 'eaudit-cell-risk-med';
  }
  if (
    normVal.includes('faible') ||
    normVal.includes('mineur') ||
    normVal.includes('low') ||
    normVal.includes('(p4)')
  ) {
    return 'eaudit-cell-risk-low';
  }
  return '';
}

function buildColumnPathsFromDesignSpec(designSpec: Record<string, unknown>): {
  pathMap: Map<string, string[]>;
  orderedNormKeys: string[];
} {
  const pathMap = new Map<string, string[]>();
  const orderedNormKeys: string[] = [];

  const registerPath = (leafName: string, path: string[]) => {
    const norm = normalizeColToken(leafName);
    if (!norm) return;
    if (!pathMap.has(norm)) {
      orderedNormKeys.push(norm);
    }
    pathMap.set(norm, path.filter(Boolean));
  };

  const designBlocks: Record<string, unknown>[] = [];
  if (findDesignLevelValue(designSpec, 1) !== undefined) {
    designBlocks.push(designSpec);
  } else {
    Object.values(designSpec).forEach((val) => {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        designBlocks.push(val as Record<string, unknown>);
      }
    });
  }

  designBlocks.forEach((block) => {
    const rawL1 = findDesignLevelValue(block, 1);
    const l1 = Array.isArray(rawL1)
      ? String(rawL1[0] || '').trim()
      : typeof rawL1 === 'string'
        ? rawL1.trim()
        : '';
    const rawL2 = findDesignLevelValue(block, 2);
    const rawL3 = findDesignLevelValue(block, 3);
    const rawL4 = findDesignLevelValue(block, 4);
    const rawCovered = getObjectEntryCaseInsensitive(block, 'Colonnes couvertes');

    if (Array.isArray(rawL2)) {
      rawL2.forEach((item2) => {
        const name2 = String(item2 ?? '').trim();
        if (!name2) return;
        const children3 =
          rawL3 && typeof rawL3 === 'object' && !Array.isArray(rawL3)
            ? getObjectEntryCaseInsensitive(rawL3 as Record<string, unknown>, name2)
            : undefined;

        if (Array.isArray(children3) && children3.length > 0) {
          children3.forEach((item3) => {
            const name3 = String(item3 ?? '').trim();
            if (!name3) return;
            const children4 =
              rawL4 && typeof rawL4 === 'object' && !Array.isArray(rawL4)
                ? getObjectEntryCaseInsensitive(rawL4 as Record<string, unknown>, name3)
                : undefined;

            if (Array.isArray(children4) && children4.length > 0) {
              children4.forEach((item4) => {
                const name4 = String(item4 ?? '').trim();
                if (name4) registerPath(name4, [l1, name2, name3, name4]);
              });
            } else {
              registerPath(name3, [l1, name2, name3]);
            }
          });
        } else {
          registerPath(name2, [l1, name2]);
        }
      });
    } else if (rawL2 && typeof rawL2 === 'object') {
      Object.entries(rawL2 as Record<string, unknown>).forEach(([group2, children]) => {
        if (Array.isArray(children)) {
          children.forEach((leaf) => {
            const leafName = String(leaf ?? '').trim();
            if (leafName) registerPath(leafName, [l1, group2.trim(), leafName]);
          });
        }
      });
    }

    if (Array.isArray(rawCovered)) {
      rawCovered.forEach((colItem) => {
        const colName = String(colItem ?? '').trim();
        if (!colName) return;
        const norm = normalizeColToken(colName);
        if (!pathMap.has(norm)) {
          registerPath(colName, l1 ? [l1, colName] : [colName]);
        }
      });
    }
  });

  return { pathMap, orderedNormKeys };
}

function convertDesignTableToHtml(
  data: Record<string, unknown>[],
  designSpec: Record<string, unknown>,
): string {
  if (!Array.isArray(data) || data.length === 0) {
    return '\n\n*Aucune donnée disponible*\n\n';
  }

  const rawColumns = Object.keys(data[0]);
  const { pathMap, orderedNormKeys } = buildColumnPathsFromDesignSpec(designSpec);

  const rawColByNorm = new Map<string, string>();
  rawColumns.forEach((col) => {
    rawColByNorm.set(normalizeColToken(col), col);
  });

  const firstCoveredIdx = rawColumns.findIndex((c) => pathMap.has(normalizeColToken(c)));
  const leadingUncovered = firstCoveredIdx > 0 ? rawColumns.slice(0, firstCoveredIdx) : [];
  const usedNorms = new Set<string>(leadingUncovered.map((c) => normalizeColToken(c)));
  const finalColumns: Array<{ rawKey: string; path: string[] }> = [];

  const formatLeafDisplay = (col: string) =>
    normalizeColToken(col) === 'no'
      ? 'N°'
      : col.charAt(0).toUpperCase() + col.slice(1).replace(/_/g, ' ');

  leadingUncovered.forEach((col) => {
    finalColumns.push({ rawKey: col, path: [formatLeafDisplay(col)] });
  });

  orderedNormKeys.forEach((norm) => {
    const matchedRaw = rawColByNorm.get(norm);
    if (matchedRaw && !usedNorms.has(norm)) {
      usedNorms.add(norm);
      finalColumns.push({
        rawKey: matchedRaw,
        path: pathMap.get(norm) || [formatLeafDisplay(matchedRaw)],
      });
    }
  });

  rawColumns.forEach((col) => {
    const norm = normalizeColToken(col);
    if (!usedNorms.has(norm)) {
      usedNorms.add(norm);
      finalColumns.push({
        rawKey: col,
        path: pathMap.get(norm) || [formatLeafDisplay(col)],
      });
    }
  });

  const colCount = finalColumns.length;
  const maxDepth = Math.max(1, ...finalColumns.map((c) => c.path.length));
  const occupied: boolean[][] = Array.from({ length: maxDepth }, () =>
    Array(colCount).fill(false),
  );

  let theadHtml = '';
  for (let r = 0; r < maxDepth; r++) {
    let rowHtml = '';
    for (let c = 0; c < colCount; c++) {
      if (occupied[r][c]) continue;
      const path = finalColumns[c].path;
      if (r >= path.length) continue;

      const label = path[r];
      const isLeaf = r === path.length - 1;
      const rowspan = isLeaf ? maxDepth - r : 1;
      let colspan = 1;

      if (!isLeaf) {
        const prefix = path.slice(0, r + 1).join('\u0000');
        for (let c2 = c + 1; c2 < colCount; c2++) {
          if (occupied[r][c2]) break;
          const p2 = finalColumns[c2].path;
          if (p2.length <= r + 1) break;
          if (p2.slice(0, r + 1).join('\u0000') !== prefix) break;
          colspan++;
        }
      }

      for (let rr = r; rr < r + rowspan; rr++) {
        for (let cc = c; cc < c + colspan; cc++) {
          occupied[rr][cc] = true;
        }
      }

      const attrs =
        (colspan > 1 ? ` colspan="${colspan}"` : '') +
        (rowspan > 1 ? ` rowspan="${rowspan}"` : '');
      rowHtml += `<th${attrs}>${escapeHtml(label)}</th>`;
    }
    theadHtml += `<tr>${rowHtml}</tr>`;
  }

  let tbodyHtml = '';
  data.forEach((row) => {
    let rowCellsHtml = '';
    finalColumns.forEach(({ rawKey }) => {
      const value = row ? row[rawKey] : undefined;
      const rawStr =
        value === null || value === undefined || String(value).trim() === ''
          ? '-'
          : String(value).trim();
      const riskClass = rawStr !== '-' ? getRiskCellClass(rawKey, rawStr) : '';
      const classAttr = riskClass ? ` class="${riskClass}"` : '';
      const safeText = escapeHtml(rawStr).replace(/\r?\n/g, '<br/>');
      rowCellsHtml += `<td${classAttr}>${safeText}</td>`;
    });
    tbodyHtml += `<tr>${rowCellsHtml}</tr>`;
  });

  return `\n\n<table class="eaudit-design-table min-w-full" data-design-table="true"><thead>${theadHtml}</thead><tbody>${tbodyHtml}</tbody></table>\n\n`;
}

function convertHeaderTableToMarkdown(
  data: Record<string, unknown>,
  tableIndex: number,
): string {
  const entries = Object.entries(data);
  if (tableIndex === 0) {
    const lines = ['| Rubrique | Description |', '| --- | --- |'];
    for (const [k, v] of entries) {
      const label = k.charAt(0).toUpperCase() + k.slice(1);
      lines.push(`| **${cleanCell(label)}** | ${cleanCell(v)} |`);
    }
    return `${lines.join('\n')}\n\n`;
  }

  if (entries.length === 1) {
    const [k, v] = entries[0];
    const headerText = k.charAt(0).toUpperCase() + k.slice(1);
    const valText = String(v ?? '')
      .replace(/\\n/g, '\n')
      .replace(/\n/g, ' <br/> ')
      .replace(/\|/g, '\\|')
      .trim();
    return `| **${headerText}** |\n| --- |\n| ${valText || '-'} |\n\n`;
  }

  const lines = ['| Rubrique | Description |', '| --- | --- |'];
  for (const [k, v] of entries) {
    const label = k.charAt(0).toUpperCase() + k.slice(1);
    lines.push(`| **${cleanCell(label)}** | ${cleanCell(v)} |`);
  }
  return `${lines.join('\n')}\n\n`;
}

function convertArrayTableToMarkdown(
  title: string,
  rows: Record<string, unknown>[],
): string {
  if (!Array.isArray(rows) || rows.length === 0) {
    return title ? `### ${title}\n\n*Aucune donnée disponible*\n\n` : '';
  }
  const firstRow = rows[0];
  if (!firstRow || typeof firstRow !== 'object') {
    return '';
  }
  const columns = Object.keys(firstRow);
  const headers = columns.map(
    (c) => c.charAt(0).toUpperCase() + c.slice(1).replace(/_/g, ' '),
  );
  const lines: string[] = [];
  if (title) {
    lines.push(`### ${title}\n`);
  }
  lines.push(`| ${headers.join(' | ')} |`);
  lines.push(`| ${columns.map(() => '---').join(' | ')} |`);
  for (const row of rows) {
    lines.push(`| ${columns.map((col) => cleanCell(row[col])).join(' | ')} |`);
  }
  return `${lines.join('\n')}\n\n`;
}

function detectTableType(tableKey: string, tableData: unknown): 'header' | 'data_array' | 'unknown' {
  if (Array.isArray(tableData)) {
    if (
      tableData.length === 1 &&
      tableData[0] &&
      typeof tableData[0] === 'object' &&
      !Array.isArray(tableData[0])
    ) {
      const firstKeys = Object.keys(tableData[0] as Record<string, unknown>);
      const looksLikeSingleBlock =
        tableKey.toLowerCase().includes('table 0') ||
        tableKey.toLowerCase().includes('table 1') ||
        tableKey.toLowerCase().includes('table 2') ||
        tableKey.toLowerCase().includes('table 4') ||
        firstKeys.some((k) =>
          /objectifs|résultats des tests|resultats des tests|client|etape de mission|signature/i.test(k),
        );
      if (looksLikeSingleBlock && !firstKeys.some((k) => /^n[°o]?$/i.test(k))) {
        return 'header';
      }
    }
    return 'data_array';
  }
  if (tableData && typeof tableData === 'object') {
    return 'header';
  }
  return 'unknown';
}

function convertDocumentType5ToMarkdown(docObj: Record<string, unknown>): string {
  const pageKeys = Object.keys(docObj).filter((k) => /^page\s+\d+/i.test(k) || k === 'Page 1');
  const pages = pageKeys.length > 0 ? pageKeys.map((k) => docObj[k] as Record<string, unknown>) : [docObj];
  let md = '';

  pages.forEach((page, pIdx) => {
    if (!page || typeof page !== 'object') return;
    if (pages.length > 1) {
      md += `### Page ${page['[Page]'] ?? pIdx + 1}\n\n`;
    }

    const meta = page.metadonnees_document;
    if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
      md += convertHeaderTableToMarkdown(meta as Record<string, unknown>, 0);
    }

    const tableEntete = page['[Table entete]'] || page['Table entete'];
    if (Array.isArray(tableEntete)) {
      md += convertArrayTableToMarkdown('En-tête du document', tableEntete as Record<string, unknown>[]);
    }

    const formuleAppel = page.formule_appel;
    if (typeof formuleAppel === 'string' && formuleAppel.trim()) {
      md += `**${formuleAppel.trim()}**\n\n`;
    }

    const corps = page.corps_lettre;
    if (corps && typeof corps === 'object' && !Array.isArray(corps)) {
      Object.values(corps as Record<string, unknown>).forEach((para) => {
        if (typeof para === 'string' && para.trim()) {
          md += `${para.trim()}\n\n`;
        }
      });
    } else if (typeof corps === 'string' && corps.trim()) {
      md += `${corps.trim()}\n\n`;
    }

    const signataire = page.signataire;
    if (signataire && typeof signataire === 'object' && !Array.isArray(signataire)) {
      md += convertHeaderTableToMarkdown(signataire as Record<string, unknown>, 1);
    }
  });

  return md.trim() || `\`\`\`json\n${JSON.stringify(docObj, null, 2)}\n\`\`\``;
}

function convertStructuredDataToMarkdown(data: Record<string, unknown>): string {
  if ('Tableau entete' in data && 'Tableau processus' in data) {
    let md = '';
    const entete = data['Tableau entete'];
    if (entete && typeof entete === 'object' && !Array.isArray(entete)) {
      md += convertHeaderTableToMarkdown(entete as Record<string, unknown>, 0);
    }
    const processus = data['Tableau processus'];
    if (Array.isArray(processus)) {
      md += convertArrayTableToMarkdown('', processus as Record<string, unknown>[]);
    }
    return md;
  }

  const mainKey =
    Object.keys(data).find((key) => {
      const low = key.toLowerCase();
      return (
        low.includes('etape') ||
        low.includes('mission') ||
        low.includes('programme') ||
        low.includes('recos') ||
        low.includes('tableau')
      );
    }) || Object.keys(data)[0];

  const mainVal = mainKey ? data[mainKey] : null;

  // Type 5: Document (ex. Lettre de mission par Page 1)
  if (
    mainVal &&
    typeof mainVal === 'object' &&
    !Array.isArray(mainVal) &&
    ('Page 1' in (mainVal as Record<string, unknown>) ||
      'metadonnees_document' in (mainVal as Record<string, unknown>) ||
      'corps_lettre' in (mainVal as Record<string, unknown>))
  ) {
    return convertDocumentType5ToMarkdown(mainVal as Record<string, unknown>);
  }

  if (!Array.isArray(mainVal)) {
    return `\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\``;
  }

  let designSpec: Record<string, unknown> | null = null;
  const rootDesignKey = Object.keys(data).find((k) => isModelisationDesignKey(k));
  if (
    rootDesignKey &&
    data[rootDesignKey] &&
    typeof data[rootDesignKey] === 'object' &&
    !Array.isArray(data[rootDesignKey])
  ) {
    designSpec = data[rootDesignKey] as Record<string, unknown>;
  }

  let md = '';
  const items = mainVal as Record<string, unknown>[];

  if (items.length === 1 && typeof items[0] === 'object' && items[0] !== null) {
    const firstEl = items[0];
    const keys = Object.keys(firstEl);
    const inlineDesignKey = keys.find((k) => isModelisationDesignKey(k));
    if (
      !designSpec &&
      inlineDesignKey &&
      firstEl[inlineDesignKey] &&
      typeof firstEl[inlineDesignKey] === 'object' &&
      !Array.isArray(firstEl[inlineDesignKey])
    ) {
      designSpec = firstEl[inlineDesignKey] as Record<string, unknown>;
    }

    const tableKeys = keys.filter((k) => /^table\s+\d+/i.test(k));
    if (tableKeys.length > 0) {
      tableKeys.sort(
        (a, b) => Number(a.match(/\d+/)?.[0] || 0) - Number(b.match(/\d+/)?.[0] || 0),
      );
      tableKeys.forEach((tk, idx) => {
        const val = firstEl[tk];
        const tType = detectTableType(tk, val);
        if (tType === 'header') {
          const obj = Array.isArray(val) ? (val[0] as Record<string, unknown>) : (val as Record<string, unknown>);
          md += convertHeaderTableToMarkdown(obj, idx);
        } else if (tType === 'data_array') {
          if (designSpec) {
            md += convertDesignTableToHtml(val as Record<string, unknown>[], designSpec);
          } else {
            const label = tk.replace(/^table\s+\d+\s*-?\s*/i, '').trim();
            md += convertArrayTableToMarkdown(label, val as Record<string, unknown>[]);
          }
        }
      });
      return md.trim();
    }
  }

  if (!designSpec) {
    for (const entry of items) {
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const dk = Object.keys(entry).find((k) => isModelisationDesignKey(k));
        if (dk && entry[dk] && typeof entry[dk] === 'object' && !Array.isArray(entry[dk])) {
          designSpec = entry[dk] as Record<string, unknown>;
          break;
        }
      }
    }
  }

  items.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const key = Object.keys(entry)[0];
    if (!key) return;
    if (isModelisationDesignKey(key) && designSpec) return;

    const val = entry[key];
    const tType = detectTableType(key, val);
    if (tType === 'header') {
      const obj = Array.isArray(val) ? (val[0] as Record<string, unknown>) : (val as Record<string, unknown>);
      md += convertHeaderTableToMarkdown(obj, idx);
    } else if (tType === 'data_array') {
      if (designSpec) {
        md += convertDesignTableToHtml(val as Record<string, unknown>[], designSpec);
      } else {
        const label = key.replace(/^table\s+\d+\s*-?\s*/i, '').trim();
        md += convertArrayTableToMarkdown(label, val as Record<string, unknown>[]);
      }
    }
  });

  return md.trim();
}

function buildTemplateTableMarkdown(routeKey: string): string {
  const templates: Record<string, Record<string, unknown>> = {
    template_table_unicolonne: {
      'Etape mission - Flowise': [{ 'table 1': [{ Table_unicolonne: '' }] }],
    },
    template_table_simple: {
      'Etape mission - audit': [
        {
          'table 1': Array.from({ length: 10 }, (_, i) => ({
            No: i + 1,
            'Colonne A': '',
            'Colonne B': '',
            'Colonne C': '',
            'Colonne D': '',
            'Colonne E': '',
          })),
        },
      ],
    },
    template_table_etape_de_mission: {
      'Etape mission - preparation': [
        {
          'table 1': {
            'Etape de mission': '',
            Norme: ' ',
            Méthode: '',
            Reference: 'Etape-001',
          },
        },
        {
          'table 2': Array.from({ length: 10 }, (_, i) => ({
            No: i + 1,
            'Colonne A': '',
            'Colonne B': '',
            'Colonne C': '',
            'Colonne D': '',
            'Colonne E': '',
          })),
        },
      ],
    },
    template_table_feuille_couverture_test_audit: {
      'Etape mission - Feuille couverture': [
        {
          'table 1': {
            'Etape de mission': 'Feuille couverture',
            Norme: ' ',
            Méthode: '',
            Reference: 'Feuille couverture-001',
          },
        },
        { 'table 2': { OBJECTIFS: '' } },
        {
          'table 3': Array.from({ length: 10 }, (_, i) => ({
            No: i + 1,
            Domaines: '',
            Transaction: '',
            'Solde Théorique': '',
            'Solde Physique': '',
            Ecart: '',
            Assertion: '',
            CTR1: '',
            'CTR 2': '',
            'CTR 3': '',
            Description: '',
            Conclusion: '',
          })),
        },
      ],
    },
    template_table_frap: {
      'Etape mission - Frap': [
        {
          'table 1': {
            'Etape de mission': 'Frap',
            Norme: '14.3 Évaluation des constats',
            Méthode: "Méthode des constats d'audit par les risques critiques",
            Reference: 'Frap-001',
          },
        },
        { 'table 2': { Intitule: '' } },
        { 'table 3': { Observation: '' } },
        { 'table 4': { Constat: '' } },
        { 'table 5': { Risque: '' } },
        { 'table 6': { Recommendation: '' } },
      ],
    },
    template_table_syntheses_frap: {
      'Etape mission - Synthèse': [
        {
          'table 1': {
            'Etape de mission': 'Synthèse',
            Norme: '',
            Méthode: '',
            Reference: 'Synthèse-001',
          },
        },
        {
          'table 2': Array.from({ length: 10 }, (_, i) => ({
            no: i + 1,
            Intitule: '',
            Observation: '',
            Constat: '',
            Risque: '',
            Recommandation: '',
          })),
        },
      ],
    },
    template_table_rapport_provisoire: {
      'Etape mission - Rapport provisoire': [
        {
          'table 1': {
            'Etape de mission': 'Rapport provisoire',
            Norme: ' ',
            Méthode: '',
            Reference: 'Rapport provisoire-001',
          },
        },
        {
          'table 2': Array.from({ length: 10 }, (_, i) => ({
            no: i + 1,
            Intitule: '',
            Observation: '',
            Constat: '',
            Risque: '',
            Recommandation: '',
            'Commentaire audite': '',
            'Commentaire auditeur': '',
          })),
        },
      ],
    },
    template_table_rapport_final: {
      'Etape mission - Rapport final': [
        {
          'table 1': {
            'Etape de mission': 'Rapport final',
            Norme: ' ',
            Méthode: '',
            Reference: 'Rapport final-001',
          },
        },
        {
          'table 2': Array.from({ length: 10 }, (_, i) => ({
            no: i + 1,
            Intitule: '',
            Observation: '',
            Constat: '',
            Risque: '',
            Recommandation: '',
            'Commentaire audite': '',
            'Commentaire auditeur': '',
            'Plan action': '',
            Responsable: '',
            Delai: '',
          })),
        },
      ],
    },
    template_table_suivi_recos: {
      'Etape mission - Suivis des recos': [
        {
          'table 1': {
            'Etape de mission': 'Suivis des recos',
            Norme: ' ',
            Méthode: '',
            Reference: 'Suivis des recos-001',
          },
        },
        {
          'table 2': Array.from({ length: 10 }, (_, i) => ({
            no: i + 1,
            Intitule: '',
            Observation: '',
            Constat: '',
            Risque: '',
            Recommandation: '',
            'Commentaire audite': '',
            'Commentaire auditeur': '',
            'Plan action': '',
            Responsable: '',
            Delai: '',
            'Evaluation Risque': '',
          })),
        },
      ],
    },
  };

  const template = templates[routeKey];
  if (!template) return `**Erreur**: Template non trouvé pour ${routeKey}`;
  return convertStructuredDataToMarkdown(template);
}

function cleanJsonStringBlock(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith('`json')) {
    cleaned = cleaned.slice(5);
  }
  cleaned = cleaned
    .replace(/^```json\s*/gm, '')
    .replace(/```\s*$/gm, '')
    .replace(/^`+/, '')
    .replace(/`+$/, '')
    .trim();
  return cleaned;
}

export function normalizeN8nResponse(
  rawResult: unknown,
  endpoint: string,
): N8nExecutionResult {
  if (!rawResult) {
    return {
      content: `⚠️ Le workflow n8n (\`${endpoint}\`) a renvoyé une réponse vide.`,
      metadata: { format: 'empty', endpoint },
    };
  }

  let result: unknown = rawResult;

  // Unwrap response.body[0].data
  if (
    result &&
    typeof result === 'object' &&
    !Array.isArray(result) &&
    'response' in result
  ) {
    const resp = (result as { response?: { body?: Array<{ data?: unknown }> } })
      .response;
    if (
      resp &&
      Array.isArray(resp.body) &&
      resp.body.length > 0 &&
      resp.body[0]?.data
    ) {
      result = [{ data: resp.body[0].data }];
    }
  }

  // Format 7: Methodo Revision wrapped in [CADRAGE PEDAGOGIQUE]
  if (Array.isArray(result) && result.length > 0) {
    const cadrageSec = (result as Record<string, unknown>[]).find(
      (item) =>
        item &&
        typeof item === 'object' &&
        Object.keys(item).some((k) => k.includes('CADRAGE') || k.includes('PEDAGOGIQUE')),
    );
    if (cadrageSec) {
      const sectionKey = Object.keys(cadrageSec).find(
        (k) => k.includes('CADRAGE') || k.includes('PEDAGOGIQUE'),
      );
      if (sectionKey) {
        const sectionData = cadrageSec[sectionKey];
        if (
          Array.isArray(sectionData) &&
          sectionData.length > 0 &&
          sectionData[0] &&
          typeof sectionData[0] === 'object' &&
          'Sous-section' in sectionData[0] &&
          'Sub-items' in sectionData[0]
        ) {
          return {
            content: `__METHODO_REVISION_ACCORDION__${JSON.stringify(sectionData)}`,
            metadata: { format: 'methodo_revision_accordion', endpoint },
          };
        }
      }
    }
  }

  // Direct Sous-section / Sub-items array
  if (
    Array.isArray(result) &&
    result.length > 0 &&
    result[0] &&
    typeof result[0] === 'object' &&
    'Sous-section' in result[0] &&
    'Sub-items' in result[0]
  ) {
    const firstSection = String((result[0] as Record<string, unknown>)['Sous-section'] || '');
    const low = firstSection.toLowerCase();
    if (
      firstSection.includes('AA') ||
      firstSection.includes('Rapprochements') ||
      firstSection.includes('Cadrage') ||
      low.includes('contrôle')
    ) {
      return {
        content: `__METHODO_REVISION_ACCORDION__${JSON.stringify(result)}`,
        metadata: { format: 'methodo_revision_accordion', endpoint },
      };
    }
    const isMethodoAudit = low.includes('étape') || low.includes('etape');
    return {
      content: isMethodoAudit
        ? `__CIA_METHODO_ACCORDION__${JSON.stringify(result)}`
        : `__CIA_ACCORDION__${JSON.stringify(result)}`,
      metadata: {
        format: isMethodoAudit ? 'cia_methodo_accordion' : 'cia_accordion',
        endpoint,
      },
    };
  }

  // Format 6: CIA QCM
  if (
    Array.isArray(result) &&
    result.length > 0 &&
    result[0] &&
    typeof result[0] === 'object' &&
    'Etape mission - CIA' in result[0]
  ) {
    return {
      content: `__CIA_QCM_ACCORDION__${JSON.stringify(result)}`,
      metadata: { format: 'cia_qcm_accordion', endpoint },
    };
  }

  // Format 7: Guide des commandes
  if (
    Array.isArray(result) &&
    result.length > 0 &&
    result[0] &&
    typeof result[0] === 'object' &&
    'data' in result[0] &&
    Array.isArray((result[0] as Record<string, unknown>).data)
  ) {
    const inner = (result[0] as { data: unknown[] }).data;
    if (
      inner.length > 0 &&
      inner[0] &&
      typeof inner[0] === 'object' &&
      'Sous-section' in inner[0] &&
      'Sub-items' in inner[0]
    ) {
      return {
        content: `__GUIDE_COMMANDES_ACCORDION__${JSON.stringify(result)}`,
        metadata: { format: 'guide_commandes_accordion', endpoint },
      };
    }
  }

  // Array[0] with markdown or output (`json / ```json)
  if (Array.isArray(result) && result.length > 0) {
    const firstItem = result[0] as Record<string, unknown>;
    if (firstItem && typeof firstItem === 'object') {
      if (typeof firstItem.markdown === 'string') {
        return {
          content: firstItem.markdown,
          metadata: { format: 'markdown_response', endpoint, totalItems: result.length },
        };
      }
      if (typeof firstItem.output === 'string') {
        const out = firstItem.output.trim();
        if (out.includes('```json') || out.startsWith('`json')) {
          try {
            const parsed = JSON.parse(cleanJsonStringBlock(out)) as Record<string, unknown>;
            if (parsed && typeof parsed === 'object' && 'Sous-section' in parsed) {
              const dataArray = Array.isArray(parsed) ? parsed : [parsed];
              const firstSection = String(
                (dataArray[0] as Record<string, unknown>)['Sous-section'] || '',
              ).toLowerCase();
              const isMethodoAudit =
                firstSection.includes('étape') ||
                firstSection.includes('etape') ||
                firstSection.includes('rôle');
              return {
                content: isMethodoAudit
                  ? `__CIA_METHODO_ACCORDION__${JSON.stringify(dataArray)}`
                  : `__CIA_ACCORDION__${JSON.stringify(dataArray)}`,
                metadata: {
                  format: isMethodoAudit ? 'cia_methodo_accordion' : 'cia_accordion',
                  endpoint,
                },
              };
            }
            if (parsed && typeof parsed === 'object' && 'Etape mission - CIA' in parsed) {
              const dataArray = Array.isArray(parsed) ? parsed : [parsed];
              return {
                content: `__CIA_QCM_ACCORDION__${JSON.stringify(dataArray)}`,
                metadata: { format: 'cia_qcm_accordion', endpoint },
              };
            }
            result = [{ data: parsed }];
          } catch {
            return {
              content: out,
              metadata: { format: 'array_output', endpoint },
            };
          }
        } else {
          return {
            content: out,
            metadata: { format: 'array_output', endpoint },
          };
        }
      }
    }
  }

  // Array[0].data -> structured tables / Type 1-5
  if (Array.isArray(result) && result.length > 0) {
    const firstItem = result[0] as Record<string, unknown>;
    if (
      firstItem &&
      typeof firstItem === 'object' &&
      'data' in firstItem &&
      firstItem.data &&
      typeof firstItem.data === 'object'
    ) {
      return {
        content: convertStructuredDataToMarkdown(
          firstItem.data as Record<string, unknown>,
        ),
        metadata: {
          format: 'programme_travail_data_array',
          endpoint,
          totalItems: result.length,
        },
      };
    }
  }

  // Object formats
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    const obj = result as Record<string, unknown>;
    if (typeof obj.markdown === 'string') {
      return {
        content: obj.markdown,
        metadata: { format: 'markdown_response', endpoint },
      };
    }
    if (Array.isArray(obj.tables)) {
      const md = (obj.tables as Array<{ markdown?: string }>)
        .map((t) => t?.markdown || '')
        .filter((s) => s.trim().length > 0)
        .join('\n\n---\n\n');
      return {
        content: md || '⚠️ Aucune table reçue.',
        metadata: {
          format: 'tables_array',
          endpoint,
          tablesCount: obj.tables.length,
        },
      };
    }
    if (typeof obj.output === 'string') {
      const out = obj.output.trim();
      if (out.includes('```json') || out.startsWith('`json')) {
        try {
          const parsed = JSON.parse(cleanJsonStringBlock(out)) as Record<string, unknown>;
          return {
            content: convertStructuredDataToMarkdown(parsed),
            metadata: { format: 'structured_output_json', endpoint },
          };
        } catch {
          return {
            content: out,
            metadata: { format: 'direct_output', endpoint },
          };
        }
      }
      return {
        content: out,
        metadata: { format: 'direct_output', endpoint },
      };
    }
    if (obj.data && typeof obj.data === 'object') {
      return {
        content: convertStructuredDataToMarkdown(obj.data as Record<string, unknown>),
        metadata: { format: 'structured_data', endpoint },
      };
    }
    // Direct Type 1-5 root object (ex: { "Etape mission - Programme": [...] })
    const hasEtapeRoot = Object.keys(obj).some((k) =>
      /etape|mission|programme|recos|tableau/i.test(k),
    );
    if (hasEtapeRoot) {
      return {
        content: convertStructuredDataToMarkdown(obj),
        metadata: { format: 'structured_root', endpoint },
      };
    }
  }

  return {
    content:
      typeof result === 'string'
        ? result
        : `\`\`\`json\n${JSON.stringify(result, null, 2)}\n\`\`\``,
    metadata: { format: 'fallback', endpoint },
  };
}

export async function executeN8nCommand(
  userMessage: string,
  customBaseUrl?: string,
): Promise<N8nExecutionResult> {
  const routing = getN8nEndpointWithInfo(userMessage, customBaseUrl);
  const { endpoint, caseName, routeKey } = routing;

  if (endpoint === SENTINEL_NOTIFICATION) {
    return {
      content:
        '| Notification |\n| --- |\n| Merci d’exécuter les commandes prévues dans le bouton **Démarrer** ou via le panneau **Commandes générées** à gauche. Vous pouvez aussi saisir une instruction structurée (`[Command] = ...`). |',
      metadata: { format: 'local_notification', caseName, routeKey },
    };
  }

  if (endpoint === SENTINEL_TEMPLATE_TABLE) {
    return {
      content: buildTemplateTableMarkdown(routeKey),
      metadata: { format: 'local_template', caseName, routeKey },
    };
  }

  if (endpoint === SENTINEL_LEAD_BALANCE) {
    return {
      content:
        '| Lead_balance |\n| --- |\n| Module Lead Sheet / Balance prêt. Importez votre Balance Générale ou sélectionnez un cycle dans **Démarrer → E-revision**. |',
      metadata: { format: 'local_lead_balance', caseName, routeKey },
    };
  }

  if (endpoint === SENTINEL_ETAT_FIN) {
    return {
      content:
        '| Etat_fin |\n| --- |\n| Module États Financiers SYSCOHADA prêt. Utilisez **Démarrer → E-Syscohada révisé** pour générer une liasse fiscale. |',
      metadata: { format: 'local_etat_fin', caseName, routeKey },
    };
  }

  if (endpoint === SENTINEL_EDITEUR) {
    return {
      content: '| Editeur |\n| --- |\n| Éditeur de tables E-audit prêt. |',
      metadata: { format: 'local_editeur', caseName, routeKey },
    };
  }

  if (endpoint === SENTINEL_DATA_ANALYST) {
    return {
      content:
        '| E-Data Analyst |\n| --- |\n| Module d’échantillonnage audit prêt. Sélectionnez une méthode depuis **Démarrer → E-Data analyst** pour paramétrer `[Nb lignes]`, `[Colonne cible]` ou `[Intervalle]`. |',
      metadata: { format: 'local_data_analyst', caseName, routeKey },
    };
  }

  const controller = new AbortController();
  const timeoutMs = 5 * 60 * 1000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const payload =
    routeKey === 'methodo_audit'
      ? { output: userMessage }
      : { question: userMessage };

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return {
        content: `🌐 **Erreur de connexion n8n**\n\nEndpoint ciblé : \`${endpoint}\`\n\n**Détail :** \`HTTP ${response.status} ${response.statusText}${errorText ? ` - ${errorText.slice(0, 300)}` : ''}\`\n\n*Astuce : vérifiez que le workflow correspondant est actif sur votre instance n8n, ou testez un modèle local depuis **Démarrer → Bibliothèque → Template**.*`,
        metadata: {
          format: 'error',
          endpoint,
          status: response.status,
          caseName,
          routeKey,
        },
      };
    }

    const buffer = await response.arrayBuffer();
    const text = new TextDecoder('utf-8').decode(buffer);
    if (!text.trim()) {
      return {
        content: `⚠️ Le workflow n8n (\`${endpoint}\`) a renvoyé une réponse vide.`,
        metadata: { format: 'empty', endpoint, caseName, routeKey },
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }

    const normalized = normalizeN8nResponse(parsed, endpoint);
    return {
      content: normalized.content,
      metadata: { ...normalized.metadata, caseName, routeKey },
    };
  } catch (err) {
    clearTimeout(timeoutId);
    const detail = err instanceof Error ? err.message : String(err);
    return {
      content: `🌐 **Erreur de connexion n8n**\n\nEndpoint ciblé : \`${endpoint}\`\n\n**Détail :** \`${detail}\`\n\n*Astuce : vérifiez que le serveur n8n est joignable et que le workflow ciblé est activé.*`,
      metadata: {
        format: 'error',
        endpoint,
        error: detail,
        caseName,
        routeKey,
      },
    };
  }
}
