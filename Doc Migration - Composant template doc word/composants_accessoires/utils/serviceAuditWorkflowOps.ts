import { WorkflowNatureId, WorkflowTreeNode } from '../types/workflow';
import { cloneNodeWithFreshIds } from './workflowTreeOps';

export interface ServiceAuditDossierSpec {
  slug: string;
  label: string;
  natureId: WorkflowNatureId;
}

export const SERVICE_AUDIT_EXERCICE_YEARS = ['2025', '2026', '2027'] as const;

export const SERVICE_AUDIT_DOSSIERS_SPEC: ServiceAuditDossierSpec[] = [
  { slug: 'procedures', label: 'Dossier Procedures', natureId: 'service-audit' },
  { slug: 'processus', label: 'Dossier Processus', natureId: 'perm-audit' },
  { slug: 'cartographies', label: 'Dossier cartographies', natureId: 'risk-management' },
  { slug: 'suivi-recos', label: 'Dossier suivi des recos', natureId: 'suivi-recos' },
  { slug: 'rapports-audit', label: 'Dossier rapports audit', natureId: 'ex-audit' },
  { slug: 'plan-audit', label: 'Dossier Plan d’audit', natureId: 'plan-audit' },
  { slug: 'documents', label: 'Dossier Documents', natureId: 'doc-mission' },
];

export function buildBlankServiceAuditWorkflowRoot(
  ownerSignature = 'OHA',
  ownerEmail = 'ohada.finance@gmail.com'
): WorkflowTreeNode {
  const sig = (ownerSignature || 'OHA').toUpperCase().slice(0, 6);
  return {
    id: 'root-service-audit-risques',
    label: 'Workflow service audit & risques',
    nodeType: 'root',
    owner: sig,
    ownerEmail,
    children: SERVICE_AUDIT_EXERCICE_YEARS.map((year) => ({
      id: `sar-ex-${year}`,
      label: `Exercice ${year}`,
      nodeType: 'exercice',
      owner: sig,
      ownerEmail,
      children: SERVICE_AUDIT_DOSSIERS_SPEC.map((dossier) => ({
        id: `sar-${year}-${dossier.slug}`,
        label: dossier.label,
        nodeType: 'nature',
        natureId: dossier.natureId,
        owner: sig,
        ownerEmail,
        children: [1, 2, 3].map((colIdx) => ({
          id: `sar-${year}-${dossier.slug}-col-${colIdx}`,
          label: `Collection ${colIdx}`,
          nodeType: 'collection',
          natureId: dossier.natureId,
          owner: sig,
          ownerEmail,
          children: [],
        })),
      })),
    })),
  };
}

export interface IndexedServiceAuditDocument {
  documentId: string;
  title: string;
  natureId: WorkflowNatureId;
  exerciceLabel: string;
  dossierLabel: string;
  collectionLabel: string;
  collaboratorLabel: string | null;
  driveId: string;
  sourceDocFormat: string;
  wordBody: string;
  nodeSnapshot: WorkflowTreeNode;
}

export interface ServiceAuditShareRecord {
  id: string;
  senderEmail: string;
  senderName: string;
  senderSignature: string;
  recipientEmail: string;
  exerciceLabel: string;
  dossierLabel: string;
  natureId: WorkflowNatureId;
  collaboratorLabel: string;
  sharedNodeLabels: string[];
  documentsCount: number;
  createdAt: number;
  status: 'merged' | 'pending';
}

export function normalizeCollaboratorLabel(raw: string): string {
  const cleaned = (raw || 'COLLAB').trim().replace(/^\[|\]$/g, '');
  if (!cleaned) return 'COLLAB';
  return cleaned.length <= 6 ? cleaned.toUpperCase() : cleaned.slice(0, 24);
}

export function collectWordBodiesForSubtree(
  rootNode: WorkflowTreeNode,
  wordBodies: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (node: WorkflowTreeNode) => {
    if (typeof wordBodies[node.id] === 'string') {
      result[node.id] = wordBodies[node.id];
    }
    node.children?.forEach(walk);
  };
  walk(rootNode);
  return result;
}

export function collectDocumentsWithNatureFromServiceAuditRoot(
  rootNode: WorkflowTreeNode,
  wordBodies: Record<string, string> = {}
): IndexedServiceAuditDocument[] {
  const docs: IndexedServiceAuditDocument[] = [];

  const walk = (
    node: WorkflowTreeNode,
    ctx: {
      exerciceLabel: string;
      dossierLabel: string;
      natureId: WorkflowNatureId;
      collectionLabel: string;
      collaboratorLabel: string | null;
    }
  ) => {
    const nextCtx = { ...ctx };
    if (node.nodeType === 'exercice') {
      nextCtx.exerciceLabel = node.label;
    } else if (node.nodeType === 'nature') {
      nextCtx.dossierLabel = node.label;
      if (node.natureId) nextCtx.natureId = node.natureId;
    } else if (node.nodeType === 'signature') {
      nextCtx.collaboratorLabel = node.label;
    } else if (node.nodeType === 'collection') {
      nextCtx.collectionLabel = node.label;
      if (node.natureId) nextCtx.natureId = node.natureId;
    } else if (node.natureId) {
      nextCtx.natureId = node.natureId;
    }

    if (node.nodeType === 'document') {
      docs.push({
        documentId: node.id,
        title: node.label,
        natureId: node.natureId || nextCtx.natureId || 'doc-mission',
        exerciceLabel: nextCtx.exerciceLabel || 'Exercice 2025',
        dossierLabel: nextCtx.dossierLabel || 'Dossier Documents',
        collectionLabel: nextCtx.collectionLabel || 'Collection 1',
        collaboratorLabel: nextCtx.collaboratorLabel,
        driveId: node.driveId || `1drv_${node.id.slice(0, 10)}`,
        sourceDocFormat: node.sourceDocFormat || 'docx',
        wordBody: wordBodies[node.id] || '',
        nodeSnapshot: node,
      });
    }

    node.children?.forEach((child) => walk(child, nextCtx));
  };

  walk(rootNode, {
    exerciceLabel: 'Exercice 2025',
    dossierLabel: 'Dossier Documents',
    natureId: 'doc-mission',
    collectionLabel: 'Collection 1',
    collaboratorLabel: null,
  });

  return docs;
}

export function cloneSubtreeWithWordBodies(
  node: WorkflowTreeNode,
  sourceWordBodies: Record<string, string>,
  copiedWordBodies: Record<string, string>,
  collaboratorLabel?: string,
  senderEmail?: string
): WorkflowTreeNode {
  const cloned = cloneNodeWithFreshIds(node, collaboratorLabel || node.signature);
  const mapWalk = (orig: WorkflowTreeNode, copy: WorkflowTreeNode) => {
    if (collaboratorLabel && !copy.owner) {
      copy.owner = collaboratorLabel;
    }
    if (senderEmail && !copy.ownerEmail) {
      copy.ownerEmail = senderEmail;
    }
    if (typeof sourceWordBodies[orig.id] === 'string') {
      copiedWordBodies[copy.id] = sourceWordBodies[orig.id];
    }
    if (orig.children?.length && copy.children?.length) {
      orig.children.forEach((origChild, idx) => {
        const copyChild = copy.children![idx];
        if (copyChild) mapWalk(origChild, copyChild);
      });
    }
  };
  mapWalk(node, cloned);
  return cloned;
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Fusionne une section/dossier/collections partagées par un collaborateur dans le noeud racine
 * `Workflow service audit & risques` d'un utilisateur destinataire.
 *
 * Hiérarchie cible obtenue :
 * Workflow service audit & risques
 *   └─ Exercice YYYY
 *       └─ Dossier ZZZZ
 *           ├─ Collection 1 (propre au destinataire)
 *           ├─ [NOM_COLLABORATEUR] (nodeType: 'signature')
 *           │   ├─ Collection 1
 *           │   ├─ Collection 2
 *           │   └─ Collection 3
 */
export function mergeSharedSectionIntoServiceAuditRoot(
  recipientRoot: WorkflowTreeNode,
  params: {
    exerciceLabel: string;
    dossierLabel: string;
    natureId: WorkflowNatureId;
    collaboratorLabel: string;
    senderEmail?: string;
    sharedNodes: WorkflowTreeNode[];
    wordBodies?: Record<string, string>;
  }
): {
  root: WorkflowTreeNode;
  copiedWordBodies: Record<string, string>;
  collaboratorNodeId: string;
  mergedCount: number;
} {
  const collab = normalizeCollaboratorLabel(params.collaboratorLabel);
  const sourceWordBodies = params.wordBodies || {};
  const copiedWordBodies: Record<string, string> = {};
  const clonedNodes = params.sharedNodes.map((n) =>
    cloneSubtreeWithWordBodies(n, sourceWordBodies, copiedWordBodies, collab, params.senderEmail)
  );

  // Déroule si l'utilisateur a sélectionné directement le dossier parent plutôt que ses collections
  const normalizedSharedChildren: WorkflowTreeNode[] = [];
  for (const item of clonedNodes) {
    if (
      (item.nodeType === 'nature' || item.nodeType === 'exercice') &&
      item.children &&
      item.children.length > 0
    ) {
      normalizedSharedChildren.push(...item.children);
    } else {
      normalizedSharedChildren.push(item);
    }
  }

  let collaboratorNodeId = '';
  const rootCopy: WorkflowTreeNode = {
    ...recipientRoot,
    children: [...(recipientRoot.children || [])],
  };

  // 1. Trouver ou créer l'Exercice cible
  let exIdx = rootCopy.children!.findIndex(
    (c) =>
      c.nodeType === 'exercice' &&
      c.label.trim().toLowerCase() === params.exerciceLabel.trim().toLowerCase()
  );
  if (exIdx < 0) {
    const newEx: WorkflowTreeNode = {
      id: makeUid('sar-ex'),
      label: params.exerciceLabel || 'Exercice 2025',
      nodeType: 'exercice',
      children: [],
    };
    rootCopy.children!.push(newEx);
    exIdx = rootCopy.children!.length - 1;
  }

  const targetExercice: WorkflowTreeNode = {
    ...rootCopy.children![exIdx],
    children: [...(rootCopy.children![exIdx].children || [])],
  };

  // 2. Trouver ou créer le Dossier cible dans cet Exercice
  let dossierIdx = targetExercice.children!.findIndex(
    (d) =>
      d.label.trim().toLowerCase() === params.dossierLabel.trim().toLowerCase() ||
      (params.natureId && d.natureId === params.natureId && d.nodeType === 'nature')
  );
  if (dossierIdx < 0) {
    const newDossier: WorkflowTreeNode = {
      id: makeUid('sar-dossier'),
      label: params.dossierLabel || 'Dossier Documents',
      nodeType: 'nature',
      natureId: params.natureId,
      children: [],
    };
    targetExercice.children!.push(newDossier);
    dossierIdx = targetExercice.children!.length - 1;
  }

  const targetDossier: WorkflowTreeNode = {
    ...targetExercice.children![dossierIdx],
    children: [...(targetExercice.children![dossierIdx].children || [])],
  };

  // 3. Trouver ou créer le nœud Collaborateur (nodeType: 'signature') juste avant les collections partagées
  let collabIdx = targetDossier.children!.findIndex(
    (c) =>
      c.nodeType === 'signature' &&
      c.label.trim().toUpperCase() === collab.toUpperCase()
  );

  if (collabIdx < 0) {
    const newCollabNode: WorkflowTreeNode = {
      id: makeUid(`sar-sig-${collab.toLowerCase().replace(/[^a-z0-9]/g, '')}`),
      label: collab,
      nodeType: 'signature',
      signature: collab,
      owner: collab,
      ownerEmail: params.senderEmail,
      natureId: params.natureId,
      children: [],
    };
    targetDossier.children!.push(newCollabNode);
    collabIdx = targetDossier.children!.length - 1;
  }

  const collabNode: WorkflowTreeNode = {
    ...targetDossier.children![collabIdx],
    children: [...(targetDossier.children![collabIdx].children || [])],
  };
  collaboratorNodeId = collabNode.id;

  // 4. Fusionner chaque collection / nœud partagé sous [COLLABORATEUR]
  for (const incoming of normalizedSharedChildren) {
    if (incoming.nodeType === 'collection') {
      const existingColIdx = collabNode.children!.findIndex(
        (c) =>
          c.nodeType === 'collection' &&
          c.label.trim().toLowerCase() === incoming.label.trim().toLowerCase()
      );
      if (existingColIdx >= 0) {
        const existingCol = collabNode.children![existingColIdx];
        const existingChildLabels = new Set(
          (existingCol.children || []).map((ch) => ch.label.trim().toLowerCase())
        );
        const mergedKids = [
          ...(existingCol.children || []),
          ...(incoming.children || []).filter(
            (ch) => !existingChildLabels.has(ch.label.trim().toLowerCase())
          ),
        ];
        collabNode.children![existingColIdx] = {
          ...existingCol,
          children: mergedKids,
        };
      } else {
        collabNode.children!.push(incoming);
      }
    } else {
      collabNode.children!.push(incoming);
    }
  }

  targetDossier.children![collabIdx] = collabNode;
  targetExercice.children![dossierIdx] = targetDossier;
  rootCopy.children![exIdx] = targetExercice;

  return {
    root: rootCopy,
    copiedWordBodies,
    collaboratorNodeId,
    mergedCount: normalizedSharedChildren.length,
  };
}

export function mergeSharedSectionIntoTrees(
  trees: WorkflowTreeNode[],
  params: {
    exerciceLabel: string;
    dossierLabel: string;
    natureId: WorkflowNatureId;
    collaboratorLabel: string;
    senderEmail?: string;
    sharedNodes: WorkflowTreeNode[];
    wordBodies?: Record<string, string>;
  }
): {
  trees: WorkflowTreeNode[];
  copiedWordBodies: Record<string, string>;
  collaboratorNodeId: string;
  mergedCount: number;
} {
  const sarRoot = trees.find((r) => r.id === 'root-service-audit-risques');
  if (!sarRoot) {
    return {
      trees,
      copiedWordBodies: {},
      collaboratorNodeId: '',
      mergedCount: 0,
    };
  }

  const res = mergeSharedSectionIntoServiceAuditRoot(sarRoot, params);
  return {
    trees: trees.map((t) => (t.id === 'root-service-audit-risques' ? res.root : t)),
    copiedWordBodies: res.copiedWordBodies,
    collaboratorNodeId: res.collaboratorNodeId,
    mergedCount: res.mergedCount,
  };
}
