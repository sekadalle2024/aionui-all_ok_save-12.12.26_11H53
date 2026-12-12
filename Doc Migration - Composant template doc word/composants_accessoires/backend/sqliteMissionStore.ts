import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ParsedBaseTable } from '../src/data/missionStepsFormatData';
import type { MissionStepDocumentData } from '../src/types/missionStepDocument';
import type { WorkflowNatureId, WorkflowTreeNode } from '../src/types/workflow';
import {
  buildBlankServiceAuditWorkflowRoot,
  collectDocumentsWithNatureFromServiceAuditRoot,
  mergeSharedSectionIntoServiceAuditRoot,
  normalizeCollaboratorLabel,
  type ServiceAuditShareRecord,
} from '../src/utils/serviceAuditWorkflowOps';

export interface PersistedMissionStepRecord {
  nodeId: string;
  stepLabel: string;
  conversationId: string;
  messageId: string;
  tables: ParsedBaseTable[];
  document: MissionStepDocumentData | null;
  markdown: string;
  sourceFile: string | null;
  parserEngine: string | null;
  updatedAt: number;
  updatedBy: string;
}

const DB_PATH = path.resolve(process.cwd(), 'aionui.db');

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA user_version = 17;

    CREATE TABLE IF NOT EXISTS mission_step_tables (
      node_id TEXT PRIMARY KEY,
      step_label TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      message_id TEXT NOT NULL,
      tables_json TEXT NOT NULL,
      document_json TEXT,
      markdown TEXT NOT NULL,
      source_file TEXT,
      parser_engine TEXT,
      updated_at INTEGER NOT NULL,
      updated_by TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      msg_id TEXT,
      type TEXT NOT NULL,
      content TEXT NOT NULL,
      position TEXT,
      status TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT,
      resource_id TEXT,
      details TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_workflow_trees (
      user_email TEXT NOT NULL,
      root_id TEXT NOT NULL,
      user_signature TEXT NOT NULL,
      client_name TEXT NOT NULL,
      tree_json TEXT NOT NULL,
      word_bodies_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_email, root_id)
    );

    CREATE TABLE IF NOT EXISTS workflow_documents (
      id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      root_id TEXT NOT NULL,
      nature_id TEXT NOT NULL,
      exercice_label TEXT NOT NULL,
      dossier_label TEXT NOT NULL,
      collection_label TEXT NOT NULL,
      collaborator_label TEXT,
      title TEXT NOT NULL,
      drive_id TEXT NOT NULL,
      source_doc_format TEXT,
      word_body TEXT NOT NULL,
      node_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_email, root_id, id)
    );

    CREATE INDEX IF NOT EXISTS idx_workflow_documents_user_nature
      ON workflow_documents (user_email, nature_id);

    CREATE TABLE IF NOT EXISTS service_audit_shares (
      id TEXT PRIMARY KEY,
      sender_email TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_signature TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      exercice_label TEXT NOT NULL,
      dossier_label TEXT NOT NULL,
      nature_id TEXT NOT NULL,
      collaborator_label TEXT NOT NULL,
      shared_node_labels_json TEXT NOT NULL,
      documents_count INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);

  const columns = db
    .prepare(`PRAGMA table_info(mission_step_tables)`)
    .all() as Array<{ name: string }>;
  if (!columns.some((col) => col.name === 'document_json')) {
    db.exec(`ALTER TABLE mission_step_tables ADD COLUMN document_json TEXT;`);
  }

  dbInstance = db;
  return db;
}

export function tablesToMarkdownServer(tables: ParsedBaseTable[]): string {
  return tables
    .map((tbl) => {
      const headers = tbl.headers.length > 0 ? tbl.headers : ['Information'];
      const cleanCell = (v: string) =>
        String(v ?? '')
          .replace(/\|/g, '\\|')
          .replace(/\r?\n/g, ' <br/> ')
          .trim();

      const headerLine = `| ${headers.map(cleanCell).join(' | ')} |`;
      const sepLine = `| ${headers.map(() => '---').join(' | ')} |`;
      const rowLines = tbl.rows.map(
        (r) => `| ${headers.map((_, idx) => cleanCell(r[idx] ?? '')).join(' | ')} |`
      );
      return `### ${tbl.title}\n\n${[headerLine, sepLine, ...rowLines].join('\n')}`;
    })
    .join('\n\n');
}

export function saveStepTablesToServerSqlite(input: {
  nodeId: string;
  stepLabel: string;
  conversationId?: string;
  messageId?: string;
  tables: ParsedBaseTable[];
  document?: MissionStepDocumentData | null;
  preserveExistingDocument?: boolean;
  sourceFile?: string | null;
  parserEngine?: string | null;
  updatedBy?: string;
  action?: string;
}): PersistedMissionStepRecord {
  const db = getDb();
  const now = Date.now();
  const convId = input.conversationId || 'conv_tres_2026_mission';
  const msgId =
    input.messageId || `msg_${input.nodeId.replace(/^(user|team)-/, '')}`;
  const updatedBy = input.updatedBy || 'user_admin_oha';
  const markdown = tablesToMarkdownServer(input.tables);
  const tablesJson = JSON.stringify(input.tables);
  const docJson = input.document ? JSON.stringify(input.document) : null;

  const upsertStep = db.prepare(`
    INSERT INTO mission_step_tables (
      node_id, step_label, conversation_id, message_id,
      tables_json, document_json, markdown, source_file, parser_engine,
      updated_at, updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(node_id) DO UPDATE SET
      step_label = excluded.step_label,
      conversation_id = excluded.conversation_id,
      message_id = excluded.message_id,
      tables_json = excluded.tables_json,
      document_json = CASE
        WHEN ? = 1 THEN COALESCE(excluded.document_json, mission_step_tables.document_json)
        ELSE excluded.document_json
      END,
      markdown = excluded.markdown,
      source_file = COALESCE(excluded.source_file, mission_step_tables.source_file),
      parser_engine = COALESCE(excluded.parser_engine, mission_step_tables.parser_engine),
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by
  `);

  upsertStep.run(
    input.nodeId,
    input.stepLabel,
    convId,
    msgId,
    tablesJson,
    docJson,
    markdown,
    input.sourceFile ?? null,
    input.parserEngine ?? null,
    now,
    updatedBy,
    input.preserveExistingDocument !== false ? 1 : 0
  );

  const messagePayload = JSON.stringify({
    content: markdown,
    type: 'text',
    n8nData: {
      workflowId: convId,
      executionId: `exec_sqlite_${now}`,
      nodeId: input.nodeId,
      sourceFile: input.sourceFile ?? undefined,
      documentData: input.document ?? undefined,
    },
  });

  const upsertMsg = db.prepare(`
    INSERT INTO messages (id, conversation_id, msg_id, type, content, position, status, created_at)
    VALUES (?, ?, ?, 'text', ?, 'left', 'finish', ?)
    ON CONFLICT(id) DO UPDATE SET
      content = excluded.content,
      created_at = excluded.created_at
  `);
  upsertMsg.run(msgId, convId, msgId, messagePayload, now);

  const insertAudit = db.prepare(`
    INSERT INTO audit_log (id, user_id, action, resource_type, resource_id, details, created_at)
    VALUES (?, ?, ?, 'mission_step', ?, ?, ?)
  `);
  insertAudit.run(
    `audit_${now}_${Math.random().toString(36).slice(2, 8)}`,
    updatedBy,
    input.action || 'import_mission_step_doc',
    input.nodeId,
    JSON.stringify({
      stepLabel: input.stepLabel,
      tablesCount: input.tables.length,
      blocksCount: input.document?.blocks?.length ?? 0,
      sourceFile: input.sourceFile ?? null,
      parserEngine: input.parserEngine ?? null,
    }),
    now
  );

  return {
    nodeId: input.nodeId,
    stepLabel: input.stepLabel,
    conversationId: convId,
    messageId: msgId,
    tables: input.tables,
    document: input.document ?? null,
    markdown,
    sourceFile: input.sourceFile ?? null,
    parserEngine: input.parserEngine ?? null,
    updatedAt: now,
    updatedBy,
  };
}

export function listPersistedStepTablesFromServerSqlite(): PersistedMissionStepRecord[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT node_id, step_label, conversation_id, message_id, tables_json, document_json,
           markdown, source_file, parser_engine, updated_at, updated_by
    FROM mission_step_tables
    ORDER BY updated_at DESC
  `);
  const rows = stmt.all() as Array<{
    node_id: string;
    step_label: string;
    conversation_id: string;
    message_id: string;
    tables_json: string;
    document_json: string | null;
    markdown: string;
    source_file: string | null;
    parser_engine: string | null;
    updated_at: number;
    updated_by: string;
  }>;

  const out: PersistedMissionStepRecord[] = [];
  for (const r of rows) {
    try {
      const tables = JSON.parse(r.tables_json) as ParsedBaseTable[];
      let parsedDoc: MissionStepDocumentData | null = null;
      if (r.document_json) {
        try {
          parsedDoc = JSON.parse(r.document_json) as MissionStepDocumentData;
        } catch {
          parsedDoc = null;
        }
      }
      if ((Array.isArray(tables) && tables.length > 0) || parsedDoc) {
        out.push({
          nodeId: r.node_id,
          stepLabel: r.step_label,
          conversationId: r.conversation_id,
          messageId: r.message_id,
          tables: Array.isArray(tables) ? tables : [],
          document: parsedDoc,
          markdown: r.markdown,
          sourceFile: r.source_file,
          parserEngine: r.parser_engine,
          updatedAt: r.updated_at,
          updatedBy: r.updated_by,
        });
      }
    } catch {
      // ignore malformed JSON row
    }
  }
  return out;
}

const SERVICE_AUDIT_ROOT_ID = 'root-service-audit-risques';

function normalizeEmail(raw?: string | null): string {
  const clean = (raw || 'ohada.finance@gmail.com').trim().toLowerCase();
  return clean || 'ohada.finance@gmail.com';
}

function deriveSignatureFromEmail(email: string, fallback = 'OHA'): string {
  if (fallback && fallback.trim()) return fallback.trim().toUpperCase().slice(0, 6);
  const local = email.split('@')[0] || 'OHA';
  return local.replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'OHA';
}

const DEFAULT_DIRECTORY_USERS = [
  { email: 'ohada.finance@gmail.com', signature: 'OHA', name: 'Admin Audit (OHA)' },
  { email: 'sek.dai@banqueatlantique.umoa', signature: 'SEK', name: 'Chef de mission (SEK)' },
  { email: 'dal.audit@banqueatlantique.umoa', signature: 'DAL', name: 'Auditeur Senior (DAL)' },
  { email: 'jfk.audit@banqueatlantique.umoa', signature: 'JFK', name: 'Auditeur (JFK)' },
  { email: 'tak.audit@banqueatlantique.umoa', signature: 'TAK', name: 'Superviseur (TAK)' },
];

export interface ServiceAuditUserWorkflowSnapshot {
  userEmail: string;
  userSignature: string;
  clientName: string;
  tree: WorkflowTreeNode;
  wordBodies: Record<string, string>;
  docsByNature: Record<string, number>;
  totalDocuments: number;
  updatedAt: number;
  incomingShares: ServiceAuditShareRecord[];
  outgoingShares: ServiceAuditShareRecord[];
  knownUsers: Array<{ email: string; signature: string; name: string }>;
}

function computeDocsByNature(
  db: DatabaseSync,
  userEmail: string
): { docsByNature: Record<string, number>; totalDocuments: number } {
  const rows = db
    .prepare(
      `SELECT nature_id, COUNT(*) AS cnt
       FROM workflow_documents
       WHERE user_email = ? AND root_id = ?
       GROUP BY nature_id`
    )
    .all(userEmail, SERVICE_AUDIT_ROOT_ID) as Array<{ nature_id: string; cnt: number }>;
  const docsByNature: Record<string, number> = {};
  let totalDocuments = 0;
  for (const r of rows) {
    const count = Number(r.cnt) || 0;
    docsByNature[r.nature_id] = count;
    totalDocuments += count;
  }
  return { docsByNature, totalDocuments };
}

function listKnownDirectoryUsers(
  db: DatabaseSync
): Array<{ email: string; signature: string; name: string }> {
  const map = new Map<string, { email: string; signature: string; name: string }>();
  for (const u of DEFAULT_DIRECTORY_USERS) {
    map.set(u.email.toLowerCase(), u);
  }
  const dbRows = db
    .prepare(
      `SELECT user_email, user_signature FROM user_workflow_trees WHERE root_id = ?`
    )
    .all(SERVICE_AUDIT_ROOT_ID) as Array<{ user_email: string; user_signature: string }>;
  for (const r of dbRows) {
    const em = normalizeEmail(r.user_email);
    if (!map.has(em)) {
      map.set(em, {
        email: em,
        signature: deriveSignatureFromEmail(em, r.user_signature),
        name: `${em} (${deriveSignatureFromEmail(em, r.user_signature)})`,
      });
    }
  }
  return Array.from(map.values());
}

export function listServiceAuditSharesForUser(userEmailRaw: string): {
  incomingShares: ServiceAuditShareRecord[];
  outgoingShares: ServiceAuditShareRecord[];
} {
  const db = getDb();
  const userEmail = normalizeEmail(userEmailRaw);
  const toRecord = (r: {
    id: string;
    sender_email: string;
    sender_name: string;
    sender_signature: string;
    recipient_email: string;
    exercice_label: string;
    dossier_label: string;
    nature_id: string;
    collaborator_label: string;
    shared_node_labels_json: string;
    documents_count: number;
    status: string;
    created_at: number;
  }): ServiceAuditShareRecord => {
    let labels: string[] = [];
    try {
      const parsed = JSON.parse(r.shared_node_labels_json);
      if (Array.isArray(parsed)) labels = parsed.map(String);
    } catch {
      labels = [];
    }
    return {
      id: r.id,
      senderEmail: r.sender_email,
      senderName: r.sender_name,
      senderSignature: r.sender_signature,
      recipientEmail: r.recipient_email,
      exerciceLabel: r.exercice_label,
      dossierLabel: r.dossier_label,
      natureId: r.nature_id as WorkflowNatureId,
      collaboratorLabel: r.collaborator_label,
      sharedNodeLabels: labels,
      documentsCount: Number(r.documents_count) || 0,
      createdAt: Number(r.created_at) || Date.now(),
      status: r.status === 'pending' ? 'pending' : 'merged',
    };
  };

  const incomingRows = db
    .prepare(
      `SELECT id, sender_email, sender_name, sender_signature, recipient_email,
              exercice_label, dossier_label, nature_id, collaborator_label,
              shared_node_labels_json, documents_count, status, created_at
       FROM service_audit_shares
       WHERE recipient_email = ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(userEmail) as Parameters<typeof toRecord>[0][];

  const outgoingRows = db
    .prepare(
      `SELECT id, sender_email, sender_name, sender_signature, recipient_email,
              exercice_label, dossier_label, nature_id, collaborator_label,
              shared_node_labels_json, documents_count, status, created_at
       FROM service_audit_shares
       WHERE sender_email = ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(userEmail) as Parameters<typeof toRecord>[0][];

  return {
    incomingShares: incomingRows.map(toRecord),
    outgoingShares: outgoingRows.map(toRecord),
  };
}

export function getServiceAuditWorkflowForUser(input: {
  userEmail: string;
  userSignature?: string;
  clientName?: string;
}): ServiceAuditUserWorkflowSnapshot {
  const db = getDb();
  const userEmail = normalizeEmail(input.userEmail);
  const sig = deriveSignatureFromEmail(userEmail, input.userSignature);
  const clientName = (input.clientName || 'Banque Atlantique UMOA').trim();

  const row = db
    .prepare(
      `SELECT user_email, user_signature, client_name, tree_json, word_bodies_json, updated_at
       FROM user_workflow_trees
       WHERE user_email = ? AND root_id = ?`
    )
    .get(userEmail, SERVICE_AUDIT_ROOT_ID) as
    | {
        user_email: string;
        user_signature: string;
        client_name: string;
        tree_json: string;
        word_bodies_json: string;
        updated_at: number;
      }
    | undefined;

  if (!row) {
    const initialTree = buildBlankServiceAuditWorkflowRoot(sig, userEmail);
    const now = Date.now();
    db.prepare(
      `INSERT INTO user_workflow_trees (
        user_email, root_id, user_signature, client_name, tree_json, word_bodies_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(userEmail, SERVICE_AUDIT_ROOT_ID, sig, clientName, JSON.stringify(initialTree), '{}', now);

    const { docsByNature, totalDocuments } = computeDocsByNature(db, userEmail);
    const { incomingShares, outgoingShares } = listServiceAuditSharesForUser(userEmail);

    return {
      userEmail,
      userSignature: sig,
      clientName,
      tree: initialTree,
      wordBodies: {},
      docsByNature,
      totalDocuments,
      updatedAt: now,
      incomingShares,
      outgoingShares,
      knownUsers: listKnownDirectoryUsers(db),
    };
  }

  let parsedTree: WorkflowTreeNode;
  try {
    parsedTree = JSON.parse(row.tree_json) as WorkflowTreeNode;
    if (!parsedTree || parsedTree.id !== SERVICE_AUDIT_ROOT_ID) {
      parsedTree = buildBlankServiceAuditWorkflowRoot(row.user_signature || sig, userEmail);
    }
  } catch {
    parsedTree = buildBlankServiceAuditWorkflowRoot(row.user_signature || sig, userEmail);
  }

  let parsedWordBodies: Record<string, string> = {};
  try {
    const wb = JSON.parse(row.word_bodies_json) as Record<string, string>;
    if (wb && typeof wb === 'object') parsedWordBodies = wb;
  } catch {
    parsedWordBodies = {};
  }

  const { docsByNature, totalDocuments } = computeDocsByNature(db, userEmail);
  const { incomingShares, outgoingShares } = listServiceAuditSharesForUser(userEmail);

  return {
    userEmail,
    userSignature: row.user_signature || sig,
    clientName: row.client_name || clientName,
    tree: parsedTree,
    wordBodies: parsedWordBodies,
    docsByNature,
    totalDocuments,
    updatedAt: Number(row.updated_at) || Date.now(),
    incomingShares,
    outgoingShares,
    knownUsers: listKnownDirectoryUsers(db),
  };
}

export function saveServiceAuditWorkflowForUser(input: {
  userEmail: string;
  userSignature?: string;
  clientName?: string;
  tree: WorkflowTreeNode;
  wordBodies?: Record<string, string>;
  action?: string;
}): ServiceAuditUserWorkflowSnapshot {
  const db = getDb();
  const userEmail = normalizeEmail(input.userEmail);
  const sig = deriveSignatureFromEmail(userEmail, input.userSignature);
  const clientName = (input.clientName || 'Banque Atlantique UMOA').trim();
  const now = Date.now();
  const safeWordBodies = input.wordBodies && typeof input.wordBodies === 'object' ? input.wordBodies : {};
  const indexedDocs = collectDocumentsWithNatureFromServiceAuditRoot(input.tree, safeWordBodies);

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO user_workflow_trees (
        user_email, root_id, user_signature, client_name, tree_json, word_bodies_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_email, root_id) DO UPDATE SET
        user_signature = excluded.user_signature,
        client_name = excluded.client_name,
        tree_json = excluded.tree_json,
        word_bodies_json = excluded.word_bodies_json,
        updated_at = excluded.updated_at`
    ).run(
      userEmail,
      SERVICE_AUDIT_ROOT_ID,
      sig,
      clientName,
      JSON.stringify(input.tree),
      JSON.stringify(safeWordBodies),
      now
    );

    db.prepare(`DELETE FROM workflow_documents WHERE user_email = ? AND root_id = ?`).run(
      userEmail,
      SERVICE_AUDIT_ROOT_ID
    );

    const insertDoc = db.prepare(
      `INSERT INTO workflow_documents (
        id, user_email, root_id, nature_id, exercice_label, dossier_label,
        collection_label, collaborator_label, title, drive_id, source_doc_format,
        word_body, node_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const doc of indexedDocs) {
      insertDoc.run(
        doc.documentId,
        userEmail,
        SERVICE_AUDIT_ROOT_ID,
        doc.natureId,
        doc.exerciceLabel,
        doc.dossierLabel,
        doc.collectionLabel,
        doc.collaboratorLabel,
        doc.title,
        doc.driveId,
        doc.sourceDocFormat,
        doc.wordBody,
        JSON.stringify(doc.nodeSnapshot),
        now
      );
    }

    db.prepare(
      `INSERT INTO audit_log (id, user_id, action, resource_type, resource_id, details, created_at)
       VALUES (?, ?, ?, 'service_audit_workflow', ?, ?, ?)`
    ).run(
      `audit_${now}_${Math.random().toString(36).slice(2, 8)}`,
      userEmail,
      input.action || 'save_service_audit_workflow',
      SERVICE_AUDIT_ROOT_ID,
      JSON.stringify({ docsCount: indexedDocs.length }),
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getServiceAuditWorkflowForUser({ userEmail, userSignature: sig, clientName });
}

export function resetServiceAuditWorkflowForUser(input: {
  userEmail: string;
  userSignature?: string;
  clientName?: string;
}): ServiceAuditUserWorkflowSnapshot {
  const userEmail = normalizeEmail(input.userEmail);
  const sig = deriveSignatureFromEmail(userEmail, input.userSignature);
  const clientName = (input.clientName || 'Banque Atlantique UMOA').trim();
  const blankTree = buildBlankServiceAuditWorkflowRoot(sig, userEmail);

  return saveServiceAuditWorkflowForUser({
    userEmail,
    userSignature: sig,
    clientName,
    tree: blankTree,
    wordBodies: {},
    action: 'reset_service_audit_workflow',
  });
}

export function createServiceAuditShareAndMerge(input: {
  senderEmail: string;
  senderName?: string;
  senderSignature?: string;
  recipientEmail: string;
  exerciceLabel: string;
  dossierLabel: string;
  natureId: WorkflowNatureId;
  collaboratorLabel?: string;
  sharedNodes: WorkflowTreeNode[];
  wordBodies?: Record<string, string>;
  clientName?: string;
}): {
  share: ServiceAuditShareRecord;
  recipientSnapshot: ServiceAuditUserWorkflowSnapshot;
  collaboratorNodeId: string;
} {
  const db = getDb();
  const senderEmail = normalizeEmail(input.senderEmail);
  const recipientEmail = normalizeEmail(input.recipientEmail);
  const senderSig = deriveSignatureFromEmail(senderEmail, input.senderSignature);
  const collabLabel = normalizeCollaboratorLabel(
    input.collaboratorLabel || input.senderSignature || input.senderName || senderSig
  );
  const senderName = (input.senderName || collabLabel).trim();
  const clientName = (input.clientName || 'Banque Atlantique UMOA').trim();

  // Charger (ou initialiser) l'arbre Workflow service audit & risques du destinataire
  const currentRecipient = getServiceAuditWorkflowForUser({
    userEmail: recipientEmail,
    clientName,
  });

  const merged = mergeSharedSectionIntoServiceAuditRoot(currentRecipient.tree, {
    exerciceLabel: input.exerciceLabel,
    dossierLabel: input.dossierLabel,
    natureId: input.natureId,
    collaboratorLabel: collabLabel,
    senderEmail,
    sharedNodes: input.sharedNodes,
    wordBodies: input.wordBodies,
  });

  const nextRecipientWordBodies: Record<string, string> = {
    ...currentRecipient.wordBodies,
    ...merged.copiedWordBodies,
  };

  const recipientSnapshot = saveServiceAuditWorkflowForUser({
    userEmail: recipientEmail,
    userSignature: currentRecipient.userSignature,
    clientName: currentRecipient.clientName,
    tree: merged.root,
    wordBodies: nextRecipientWordBodies,
    action: 'receive_service_audit_share',
  });

  const now = Date.now();
  const shareId = `sar_shr_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const sharedLabels = input.sharedNodes.map((n) => n.label);
  const documentsCount = input.sharedNodes.reduce((acc, n) => {
    const countWalk = (node: WorkflowTreeNode): number =>
      (node.nodeType === 'document' ? 1 : 0) +
      (node.children?.reduce((s, c) => s + countWalk(c), 0) ?? 0);
    return acc + countWalk(n);
  }, 0);

  db.prepare(
    `INSERT INTO service_audit_shares (
      id, sender_email, sender_name, sender_signature, recipient_email,
      exercice_label, dossier_label, nature_id, collaborator_label,
      shared_node_labels_json, documents_count, payload_json, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'merged', ?)`
  ).run(
    shareId,
    senderEmail,
    senderName,
    senderSig,
    recipientEmail,
    input.exerciceLabel,
    input.dossierLabel,
    input.natureId,
    collabLabel,
    JSON.stringify(sharedLabels),
    documentsCount,
    JSON.stringify({
      sharedNodes: input.sharedNodes,
      wordBodies: input.wordBodies || {},
    }),
    now
  );

  db.prepare(
    `INSERT INTO audit_log (id, user_id, action, resource_type, resource_id, details, created_at)
     VALUES (?, ?, 'share_service_audit_workflow', 'service_audit_share', ?, ?, ?)`
  ).run(
    `audit_${now}_${Math.random().toString(36).slice(2, 8)}`,
    senderEmail,
    shareId,
    JSON.stringify({
      recipientEmail,
      exerciceLabel: input.exerciceLabel,
      dossierLabel: input.dossierLabel,
      collaboratorLabel: collabLabel,
      sharedLabels,
      documentsCount,
    }),
    now
  );

  const share: ServiceAuditShareRecord = {
    id: shareId,
    senderEmail,
    senderName,
    senderSignature: senderSig,
    recipientEmail,
    exerciceLabel: input.exerciceLabel,
    dossierLabel: input.dossierLabel,
    natureId: input.natureId,
    collaboratorLabel: collabLabel,
    sharedNodeLabels: sharedLabels,
    documentsCount,
    createdAt: now,
    status: 'merged',
  };

  return {
    share,
    recipientSnapshot,
    collaboratorNodeId: merged.collaboratorNodeId,
  };
}

