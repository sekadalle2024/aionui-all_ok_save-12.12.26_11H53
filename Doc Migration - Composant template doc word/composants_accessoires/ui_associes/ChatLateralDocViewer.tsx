import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Folder,
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  Table2,
  X,
} from 'lucide-react';
import {
  buildFormatageDataForNode,
  normalizeWorkflowBaseTables,
  ParsedBaseTable,
  resolveMissionStepClassification,
} from '../data/missionStepsFormatData';
import { ChatContextItemKind, ChatIntegratedItem } from '../types/dossier';
import { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import {
  getStepDocumentFromSqlite,
  getStepTablesFromSqlite,
  loadEAuditSqliteDb,
} from '../utils/eAuditSqliteStore';
import { exportMissionStepReportToDoc } from '../utils/missionStepDocReportExporter';
import {
  buildDefaultMissionStepReportDocument,
  countWordsInDocument,
  syncDocumentWithTables,
} from '../utils/missionStepDocumentModel';
import {
  collectDocumentsInNode,
  findNodeById,
  isNodeLockedOrWithinLockedAncestor,
} from '../utils/workflowTreeOps';
import { MissionStepTableViewer } from './MissionStepTableViewer';

export interface ResolvedNavigableDoc {
  node: WorkflowTreeNode;
  sourceItemId: string;
  containerLabel?: string;
  containerKind: ChatContextItemKind;
}

interface ChatLateralDocViewerProps {
  items: ChatIntegratedItem[];
  activeItemId: string;
  activeDocNodeId: string;
  onSelectDocNodeId: (docId: string, sourceItemId?: string) => void;
  workflowTrees: WorkflowTreeNode[];
  wordBodies: Record<string, string>;
  session: ClientSessionConfig;
  sqliteRefreshNonce: number;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onReattachNode: (node: WorkflowTreeNode, kind: ChatContextItemKind) => void;
  onSqliteSynced?: (
    detail: string,
    node?: WorkflowTreeNode,
    nextTables?: ParsedBaseTable[]
  ) => void;
  onShareStep?: (node: WorkflowTreeNode, tables: ParsedBaseTable[]) => void;
  onClose: () => void;
}

export function resolveNavigableDocumentsForItems(
  items: ChatIntegratedItem[],
  activeItemId: string,
  workflowTrees: WorkflowTreeNode[]
): ResolvedNavigableDoc[] {
  const activeItem = items.find((it) => it.id === activeItemId) ?? items[0];
  if (!activeItem) return [];

  // Si l'utilisateur clique sur un document (parmi plusieurs documents ou éléments),
  // on inclut tous les documents attachés du même message/composer pour permettre < 1/N >.
  const targetItems =
    activeItem.kind === 'document'
      ? items
      : [activeItem];

  const out: ResolvedNavigableDoc[] = [];
  const seenDocIds = new Set<string>();

  for (const item of targetItems) {
    const liveNode = findNodeById(workflowTrees, item.nodeId);
    if (!liveNode) continue;

    if (item.kind === 'document' || liveNode.nodeType === 'document') {
      if (!seenDocIds.has(liveNode.id)) {
        seenDocIds.add(liveNode.id);
        out.push({
          node: liveNode,
          sourceItemId: item.id,
          containerKind: item.kind,
        });
      }
    } else {
      const childDocs = collectDocumentsInNode(liveNode);
      for (const doc of childDocs) {
        if (!seenDocIds.has(doc.id)) {
          seenDocIds.add(doc.id);
          out.push({
            node: doc,
            sourceItemId: item.id,
            containerLabel: liveNode.label,
            containerKind: item.kind,
          });
        }
      }
    }
  }

  return out;
}

export const ChatLateralDocViewer: React.FC<ChatLateralDocViewerProps> = ({
  items,
  activeItemId,
  activeDocNodeId,
  onSelectDocNodeId,
  workflowTrees,
  wordBodies,
  session,
  sqliteRefreshNonce,
  isFullscreen,
  onToggleFullscreen,
  onReattachNode,
  onSqliteSynced,
  onShareStep,
  onClose,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [requestedViewMode, setRequestedViewMode] = useState<
    { mode: 'tables' | 'document'; nonce: number } | undefined
  >(undefined);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const activeItem = useMemo(
    () => items.find((it) => it.id === activeItemId) ?? items[0] ?? null,
    [items, activeItemId]
  );

  const resolvedDocs = useMemo(
    () => resolveNavigableDocumentsForItems(items, activeItemId, workflowTrees),
    [items, activeItemId, workflowTrees]
  );

  const currentIndex = useMemo(() => {
    if (resolvedDocs.length === 0) return -1;
    const idx = resolvedDocs.findIndex((d) => d.node.id === activeDocNodeId);
    return idx >= 0 ? idx : 0;
  }, [resolvedDocs, activeDocNodeId]);

  const currentEntry = currentIndex >= 0 ? resolvedDocs[currentIndex] : null;
  const activeDocNode = currentEntry?.node ?? null;

  useEffect(() => {
    if (!dropdownOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dropdownOpen]);

  // Réinitialiser le mode souhaité lors d'un changement de document (tables par défaut pour étape, document Word pour source avec texte)
  const activeDocId = activeDocNode?.id ?? '';
  const activeWordBody = activeDocId ? wordBodies[activeDocId] : undefined;
  const activeDocIsStep = useMemo(
    () => (activeDocNode ? resolveMissionStepClassification(activeDocNode).isStep : true),
    [activeDocNode]
  );

  const docStats = useMemo(() => {
    if (!activeDocNode) {
      return { extLabel: 'DOCX', wordCount: 0, tablesCount: 0 };
    }
    const fmt = buildFormatageDataForNode(activeDocNode, session.client, '2026');
    const db = loadEAuditSqliteDb(session);
    const loaded = getStepTablesFromSqlite(db, activeDocNode, session.client);
    const tables = normalizeWorkflowBaseTables(loaded.tables);
    const savedDoc = getStepDocumentFromSqlite(db, activeDocNode);
    const docData = savedDoc
      ? syncDocumentWithTables(savedDoc, tables)
      : buildDefaultMissionStepReportDocument(
          activeDocNode,
          tables,
          session.client,
          activeWordBody
        );
    const words = countWordsInDocument(docData, tables);
    const ext = (
      activeDocNode.sourceDocFormat ||
      fmt.sourceDocFormat ||
      'docx'
    ).toUpperCase();
    return {
      extLabel: ext,
      wordCount: words,
      tablesCount: tables.length,
    };
  }, [activeDocNode, session, sqliteRefreshNonce, activeWordBody]);

  const initialDocViewMode: 'tables' | 'document' = useMemo(() => {
    if (!activeDocNode) return 'tables';
    if (!activeDocIsStep && activeWordBody?.trim()) return 'document';
    return 'tables';
  }, [activeDocNode, activeDocIsStep, activeWordBody]);

  const effectiveQuickMode: 'tables' | 'document' =
    requestedViewMode?.mode ?? initialDocViewMode;

  useEffect(() => {
    setRequestedViewMode(undefined);
  }, [activeDocId]);

  const handleStepPrev = () => {
    if (resolvedDocs.length <= 1) return;
    const prevIdx = (currentIndex - 1 + resolvedDocs.length) % resolvedDocs.length;
    const target = resolvedDocs[prevIdx];
    onSelectDocNodeId(target.node.id, target.sourceItemId);
  };

  const handleStepNext = () => {
    if (resolvedDocs.length <= 1) return;
    const nextIdx = (currentIndex + 1) % resolvedDocs.length;
    const target = resolvedDocs[nextIdx];
    onSelectDocNodeId(target.node.id, target.sourceItemId);
  };

  const handleDownloadActiveDoc = () => {
    if (!activeDocNode) return;
    const db = loadEAuditSqliteDb(session);
    const loaded = getStepTablesFromSqlite(db, activeDocNode, session.client);
    const tables = normalizeWorkflowBaseTables(loaded.tables);
    const savedDoc = getStepDocumentFromSqlite(db, activeDocNode);
    const docData = savedDoc
      ? syncDocumentWithTables(savedDoc, tables)
      : buildDefaultMissionStepReportDocument(
          activeDocNode,
          tables,
          session.client,
          wordBodies[activeDocNode.id]
        );
    exportMissionStepReportToDoc({
      node: activeDocNode,
      tables,
      document: docData,
      session,
      designMode: 'auto',
    });
  };

  const isLocked = activeDocNode
    ? isNodeLockedOrWithinLockedAncestor(workflowTrees, activeDocNode.id) ||
      Boolean(activeDocNode.locked)
    : false;

  const DocTypeIcon = activeDocNode
    ? activeDocNode.sourceDocFormat === 'xlsx'
      ? FileSpreadsheet
      : activeDocIsStep
      ? Table2
      : FileText
    : activeItem?.kind === 'collection'
    ? Layers
    : Folder;

  return (
    <section
      aria-label="Aperçu documentaire et tables SQLite"
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col border-t border-slate-200 bg-white lg:border-t-0 lg:border-l lg:border-slate-200"
    >
      {/* En-tête supérieur style panneau documentaire latéral (DOC 7 / DOC 8 / DOC 10 / DOC 12) */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5">
        <div ref={dropdownRef} className="relative min-w-0 flex-1">
          <button
            type="button"
            onClick={() => resolvedDocs.length > 0 && setDropdownOpen((v) => !v)}
            aria-expanded={dropdownOpen}
            title={activeDocNode?.label || activeItem?.label || 'Document'}
            className="flex max-w-full items-center gap-2 text-left group cursor-pointer"
          >
            <DocTypeIcon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span className="truncate text-[13px] font-semibold text-slate-900">
              {activeDocNode
                ? activeDocNode.label
                : activeItem?.label || 'Aucun document'}
            </span>
            {resolvedDocs.length > 0 && (
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            )}
          </button>

          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 pl-6 text-[11px] text-slate-500">
            <span className="font-mono">{docStats.extLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {docStats.wordCount.toLocaleString('fr-FR')} mots
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{docStats.tablesCount} table(s)</span>
            {currentEntry?.containerLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 truncate font-medium text-[#7A1C1C]">
                  {currentEntry.containerKind === 'collection' ? (
                    <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <Folder className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate max-w-[180px]">
                    {currentEntry.containerLabel}
                  </span>
                </span>
              </>
            )}
          </div>

          {dropdownOpen && resolvedDocs.length > 0 && (
            <div
              role="menu"
              aria-label="Naviguer entre les documents intégrés"
              className="absolute top-full left-0 z-50 mt-1.5 max-h-72 w-80 max-w-[90vw] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
            >
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Documents accessibles ({resolvedDocs.length})
              </div>
              {resolvedDocs.map((entry, idx) => {
                const isSelected = entry.node.id === activeDocNode?.id;
                const isStep = resolveMissionStepClassification(entry.node).isStep;
                return (
                  <button
                    key={entry.node.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectDocNodeId(entry.node.id, entry.sourceItemId);
                      setDropdownOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#FAF1F0] font-semibold text-[#7A1C1C]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums w-4 shrink-0">
                        {idx + 1}.
                      </span>
                      {isStep ? (
                        <Table2 className="h-3.5 w-3.5 shrink-0 text-[#7A1C1C]" aria-hidden="true" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate">{entry.node.label}</span>
                        {entry.containerLabel && (
                          <span className="block truncate text-[10px] font-normal text-slate-400">
                            {entry.containerLabel}
                          </span>
                        )}
                      </span>
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#7A1C1C]" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Contrôles droite : Mode Document intégral / Tables · < 1/N > · + · Download · Agrandir · Fermer */}
        <div className="flex shrink-0 items-center gap-1">
          {activeDocNode && (
            <div
              role="group"
              aria-label="Basculer entre les tables et le document intégral"
              className="mr-1 hidden sm:inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() =>
                  setRequestedViewMode((prev) => ({
                    mode: 'tables',
                    nonce: (prev?.nonce ?? 0) + 1,
                  }))
                }
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium whitespace-nowrap cursor-pointer ${
                  effectiveQuickMode === 'tables'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Tables</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setRequestedViewMode((prev) => ({
                    mode: 'document',
                    nonce: (prev?.nonce ?? 0) + 1,
                  }))
                }
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium whitespace-nowrap cursor-pointer ${
                  effectiveQuickMode === 'document'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Document</span>
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={resolvedDocs.length <= 1}
            onClick={handleStepPrev}
            title="Document précédent"
            aria-label="Document précédent"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="px-1 font-mono text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
            {resolvedDocs.length > 0 ? `${currentIndex + 1}/${resolvedDocs.length}` : '0/0'}
          </span>

          <button
            type="button"
            disabled={resolvedDocs.length <= 1}
            onClick={handleStepNext}
            title="Document suivant"
            aria-label="Document suivant"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="mx-1 h-4 w-px bg-slate-200" aria-hidden="true" />

          <button
            type="button"
            disabled={!activeDocNode}
            onClick={() => activeDocNode && onReattachNode(activeDocNode, 'document')}
            title="Ajouter ce document dans la zone de saisie du chat"
            aria-label="Ajouter ce document dans la zone de saisie du chat"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#7A1C1C] disabled:opacity-35 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!activeDocNode}
            onClick={handleDownloadActiveDoc}
            title="Télécharger le document (.doc)"
            aria-label="Télécharger le document"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 cursor-pointer"
          >
            <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={
              isFullscreen
                ? 'Réduire et réafficher le chat à gauche'
                : 'Afficher intégralement en pleine largeur'
            }
            aria-label={
              isFullscreen ? 'Réduire le panneau document' : 'Afficher intégralement'
            }
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
              isFullscreen
                ? 'bg-[#FAF1F0] text-[#7A1C1C]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Fermer le panneau documentaire"
            aria-label="Fermer le panneau documentaire"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Corps : Tables & Document Word SQLite (avec menu contextuel & persistance SQLite v17) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeDocNode ? (
          <MissionStepTableViewer
            key={activeDocNode.id}
            node={activeDocNode}
            session={session}
            isLocked={isLocked}
            embeddedInChat
            flushTop
            compactHeader
            hideSendToChat
            refreshKey={sqliteRefreshNonce}
            wordBodyText={wordBodies[activeDocNode.id]}
            initialViewMode={initialDocViewMode}
            requestedViewMode={requestedViewMode}
            onShareStep={onShareStep}
            onSendStepToChat={(n) => onReattachNode(n, 'document')}
            onSqliteSynced={onSqliteSynced}
            onClose={onClose}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
              {activeItem?.kind === 'collection' ? (
                <Layers className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Folder className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-900">
              {activeItem?.label || 'Conteneur vide'}
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
              Cet élément ({activeItem?.kind === 'collection' ? 'collection documentaire' : 'dossier'}) ne contient encore aucun document exploitable. Ajoutez ou importez des documents dans l&apos;arborescence Workflow pour les consulter ici.
            </p>
          </div>
        )}
      </div>
    </section>
  );
};
