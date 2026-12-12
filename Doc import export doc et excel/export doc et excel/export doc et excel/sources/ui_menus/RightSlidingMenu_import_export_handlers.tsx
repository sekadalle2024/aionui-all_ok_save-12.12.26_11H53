// Extrait exact des handlers & menus contextuels TreeView issus de src/components/RightSlidingMenu.tsx
// Montre comment brancher les 6 actions d'import et les 6 actions d'export depuis un nœud du TreeView.

import React from 'react';
import {
  BookOpen,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  FileText,
  FileUp,
} from 'lucide-react';
import type { WorkflowTreeNode } from '../../../types/workflow';
import {
  getStepDocumentFromSqlite,
  getStepTablesFromSqlite,
  importMissionStepFromDocFile,
  importMissionStepFromDocReportFile,
  importMissionStepFromExcelFile,
  loadEAuditSqliteDb,
} from '../persistance_sqlite_et_api/eAuditSqliteStore';
import { exportMissionStepToDoc } from '../actions_export/export_word_tables/missionStepDocExporter';
import { exportMissionStepReportToDoc } from '../actions_export/export_word_rapport/missionStepDocReportExporter';
import { exportMissionStepToExcel } from '../actions_export/export_excel/missionStepExcelExporter';

/* -------------------------------------------------------------------------- */
/* 1. HANDLERS IMPORTS / EXPORTS DEPUIS LE MENU CONTEXTUEL TREEVIEW            */
/* -------------------------------------------------------------------------- */

/*
  Refs & états nécessaires dans le composant parent :
  const stepDocInputRef = useRef<HTMLInputElement | null>(null);
  const stepReportDocInputRef = useRef<HTMLInputElement | null>(null);
  const stepExcelInputRef = useRef<HTMLInputElement | null>(null);
  const stepDocTargetNodeRef = useRef<WorkflowTreeNode | null>(null);
  const stepDocTargetOptionsRef = useRef<{
    designMode: 'auto' | 'with-design' | 'without-design';
  }>({ designMode: 'without-design' });
  const [showStepImportSubmenu, setShowStepImportSubmenu] = useState(false);
  const [showStepExportSubmenu, setShowStepExportSubmenu] = useState(false);
  const [isImportingStepDoc, setIsImportingStepDoc] = useState(false);

  const triggerStepDocImportFromMenu = (
    targetNode: WorkflowTreeNode,
    designMode: 'auto' | 'with-design' | 'without-design' = 'without-design'
  ) => {
    stepDocTargetNodeRef.current = targetNode;
    stepDocTargetOptionsRef.current = { designMode };
    stepDocInputRef.current?.click();
  };

  const triggerStepReportDocImportFromMenu = (
    targetNode: WorkflowTreeNode,
    designMode: 'auto' | 'with-design' | 'without-design' = 'without-design'
  ) => {
    stepDocTargetNodeRef.current = targetNode;
    stepDocTargetOptionsRef.current = { designMode };
    stepReportDocInputRef.current?.click();
  };

  const triggerStepExcelImportFromMenu = (
    targetNode: WorkflowTreeNode,
    designMode: 'auto' | 'with-design' | 'without-design' = 'without-design'
  ) => {
    stepDocTargetNodeRef.current = targetNode;
    stepDocTargetOptionsRef.current = { designMode };
    stepExcelInputRef.current?.click();
  };
*/

export function createTreeViewImportExportHandlers(params: {
  session: { client: string; userSignature: string };
  onSqliteSynced?: (detail: string, node?: WorkflowTreeNode, tables?: unknown[]) => void;
  openMissionStepPanel: (node: WorkflowTreeNode, view?: 'tables' | 'document') => void;
  setIsImportingStepDoc: (v: boolean) => void;
}) {
  const handleStepDocFileChange = async (
    file: File,
    targetNode: WorkflowTreeNode,
    importOpts: { designMode: 'auto' | 'with-design' | 'without-design' }
  ) => {
    params.setIsImportingStepDoc(true);
    try {
      const result = await importMissionStepFromDocFile(
        file,
        targetNode,
        params.session.client,
        'user_admin_oha',
        importOpts
      );
      const updatedNode: WorkflowTreeNode = { ...targetNode, sqliteHasData: true };
      params.onSqliteSynced?.(
        `Étape « ${targetNode.label} » importée (.doc · ${result.tables.length} table(s))`,
        updatedNode,
        result.tables
      );
      params.openMissionStepPanel(updatedNode, 'tables');
    } finally {
      params.setIsImportingStepDoc(false);
    }
  };

  const handleStepReportDocFileChange = async (
    file: File,
    targetNode: WorkflowTreeNode,
    importOpts: { designMode: 'auto' | 'with-design' | 'without-design' }
  ) => {
    params.setIsImportingStepDoc(true);
    try {
      const result = await importMissionStepFromDocReportFile(
        file,
        targetNode,
        params.session.client,
        'user_admin_oha',
        importOpts
      );
      const updatedNode: WorkflowTreeNode = { ...targetNode, sqliteHasData: true };
      params.onSqliteSynced?.(
        `Rapport Word « ${targetNode.label} » importé (${result.document?.blocks.length ?? 0} blocs, ${result.tables.length} table(s))`,
        updatedNode,
        result.tables
      );
      params.openMissionStepPanel(updatedNode, 'document');
    } finally {
      params.setIsImportingStepDoc(false);
    }
  };

  const handleStepExcelFileChange = async (
    file: File,
    targetNode: WorkflowTreeNode,
    importOpts: { designMode: 'auto' | 'with-design' | 'without-design' }
  ) => {
    params.setIsImportingStepDoc(true);
    try {
      const result = await importMissionStepFromExcelFile(
        file,
        targetNode,
        params.session.client,
        'user_admin_oha',
        importOpts
      );
      const updatedNode: WorkflowTreeNode = { ...targetNode, sqliteHasData: true };
      params.onSqliteSynced?.(
        `Étape « ${targetNode.label} » importée depuis Excel (${result.tables.length} table(s))`,
        updatedNode,
        result.tables
      );
      params.openMissionStepPanel(updatedNode, 'tables');
    } finally {
      params.setIsImportingStepDoc(false);
    }
  };

  const handleExportStepDocFromMenu = (
    targetNode: WorkflowTreeNode,
    designMode: 'auto' | 'with-design' | 'without-design' = 'auto'
  ) => {
    const db = loadEAuditSqliteDb();
    const { tables } = getStepTablesFromSqlite(db, targetNode, params.session.client);
    const res = exportMissionStepToDoc({
      node: targetNode,
      tables,
      session: params.session,
      designMode,
    });
    params.onSqliteSynced?.(`Export Word Tables : ${res.filename}`);
  };

  const handleExportStepDocReportFromMenu = (
    targetNode: WorkflowTreeNode,
    designMode: 'auto' | 'with-design' | 'without-design' = 'auto'
  ) => {
    const db = loadEAuditSqliteDb();
    const { tables } = getStepTablesFromSqlite(db, targetNode, params.session.client);
    const documentData = getStepDocumentFromSqlite(db, targetNode);
    const res = exportMissionStepReportToDoc({
      node: targetNode,
      tables,
      document: documentData,
      session: params.session,
      designMode,
    });
    params.onSqliteSynced?.(`Export Word Rapport : ${res.filename}`);
  };

  const handleExportStepExcelFromMenu = async (
    targetNode: WorkflowTreeNode,
    designMode: 'auto' | 'with-design' | 'without-design' = 'auto'
  ) => {
    const db = loadEAuditSqliteDb();
    const { tables } = getStepTablesFromSqlite(db, targetNode, params.session.client);
    const res = await exportMissionStepToExcel({
      node: targetNode,
      tables,
      session: params.session,
      designMode,
    });
    params.onSqliteSynced?.(`Export Excel : ${res.filename}`);
  };

  return {
    handleStepDocFileChange,
    handleStepReportDocFileChange,
    handleStepExcelFileChange,
    handleExportStepDocFromMenu,
    handleExportStepDocReportFromMenu,
    handleExportStepExcelFromMenu,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. INPUTS FICHIERS CACHÉS + SOUS-MENUS CONTEXTUELS                         */
/* -------------------------------------------------------------------------- */

export const ReferenceContextImportExportMenuItems: React.FC<{
  showImport: boolean;
  showExport: boolean;
  onToggleImport: () => void;
  onToggleExport: () => void;
  onPickDoc: (mode: 'without-design' | 'with-design') => void;
  onPickReportDoc: (mode: 'without-design' | 'with-design') => void;
  onPickExcel: (mode: 'without-design' | 'with-design') => void;
  onExportDoc: (mode: 'without-design' | 'with-design') => void;
  onExportReportDoc: (mode: 'without-design' | 'with-design') => void;
  onExportExcel: (mode: 'without-design' | 'with-design') => void;
}> = (props) => (
  <>
    <div>
      <button type="button" onClick={props.onToggleImport} className="flex w-full justify-between px-3 py-1.5">
        <span className="flex items-center gap-2"><FileUp className="h-3.5 w-3.5" />Importer étape mission</span>
        <ChevronRight className={`h-3.5 w-3.5 ${props.showImport ? 'rotate-90' : ''}`} />
      </button>
      {props.showImport && (
        <div className="mx-2 my-1 space-y-0.5 rounded-lg border border-slate-800 bg-slate-950 p-1">
          <div className="px-2 py-0.5 text-[9px] font-semibold uppercase text-slate-400">Standard</div>
          <button type="button" onClick={() => props.onPickDoc('without-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <FileText className="h-3.5 w-3.5 text-sky-400" /> Word · Tables (.doc / .docx)
          </button>
          <button type="button" onClick={() => props.onPickReportDoc('without-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <BookOpen className="h-3.5 w-3.5 text-rose-400" /> Word · Rapport (.doc / .docx)
          </button>
          <button type="button" onClick={() => props.onPickExcel('without-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> Excel (.xlsx / .xls)
          </button>
          <div className="my-0.5 border-t border-slate-800" />
          <div className="px-2 py-0.5 text-[9px] font-semibold uppercase text-amber-300">Avec [Modélisation design]</div>
          <button type="button" onClick={() => props.onPickDoc('with-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <FileText className="h-3.5 w-3.5 text-sky-300" /> Word · Tables + Design
          </button>
          <button type="button" onClick={() => props.onPickReportDoc('with-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <BookOpen className="h-3.5 w-3.5 text-rose-300" /> Word · Rapport + Design
          </button>
          <button type="button" onClick={() => props.onPickExcel('with-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" /> Excel + Design (.xlsx)
          </button>
        </div>
      )}
    </div>

    <div>
      <button type="button" onClick={props.onToggleExport} className="flex w-full justify-between px-3 py-1.5">
        <span className="flex items-center gap-2"><FileDown className="h-3.5 w-3.5" />Exporter étape mission</span>
        <ChevronRight className={`h-3.5 w-3.5 ${props.showExport ? 'rotate-90' : ''}`} />
      </button>
      {props.showExport && (
        <div className="mx-2 my-1 space-y-0.5 rounded-lg border border-slate-800 bg-slate-950 p-1">
          <div className="px-2 py-0.5 text-[9px] font-semibold uppercase text-slate-400">Standard</div>
          <button type="button" onClick={() => props.onExportDoc('without-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <FileText className="h-3.5 w-3.5 text-sky-400" /> Word · Tables (.doc)
          </button>
          <button type="button" onClick={() => props.onExportReportDoc('without-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <BookOpen className="h-3.5 w-3.5 text-rose-400" /> Word · Rapport (.doc)
          </button>
          <button type="button" onClick={() => props.onExportExcel('without-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> Excel (.xlsx)
          </button>
          <div className="my-0.5 border-t border-slate-800" />
          <div className="px-2 py-0.5 text-[9px] font-semibold uppercase text-amber-300">Avec [Modélisation design]</div>
          <button type="button" onClick={() => props.onExportDoc('with-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <FileText className="h-3.5 w-3.5 text-sky-300" /> Word · Tables + Design
          </button>
          <button type="button" onClick={() => props.onExportReportDoc('with-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <BookOpen className="h-3.5 w-3.5 text-rose-300" /> Word · Rapport + Design
          </button>
          <button type="button" onClick={() => props.onExportExcel('with-design')} className="flex w-full items-center gap-2 px-2 py-1 text-[11px]">
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" /> Excel + Design (.xlsx)
          </button>
        </div>
      )}
    </div>
  </>
);
