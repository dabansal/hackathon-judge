import crypto from 'node:crypto';

export interface SessionUploadedFileMeta {
  id: string;
  filename: string;
  mode: 'text' | 'binary';
  language?: string;
  kind?: 'image' | 'document' | 'video' | 'audio';
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  senderName?: string;
}

export interface SessionUploadedFile extends SessionUploadedFileMeta {
  textContent?: string;
  base64Data?: string;
}

interface UploadSessionRecord {
  code: string;
  createdAt: number;
  expiresAt: number;
  files: SessionUploadedFile[];
}

const SESSION_TTL_MS = 45 * 60 * 1000; // 45 minutes
const MAX_FILES_PER_SESSION = 12;
const MAX_SESSIONS = 200;

const sessions = new Map<string, UploadSessionRecord>();

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [code, record] of sessions.entries()) {
    if (record.expiresAt <= now) {
      sessions.delete(code);
    }
  }
  if (sessions.size > MAX_SESSIONS) {
    const oldest = [...sessions.values()].sort((a, b) => a.createdAt - b.createdAt);
    for (const item of oldest.slice(0, sessions.size - MAX_SESSIONS)) {
      sessions.delete(item.code);
    }
  }
}

export function createUploadSession(): { code: string; expiresAt: string } {
  pruneExpiredSessions();
  const code = crypto.randomBytes(6).toString('base64url');
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  sessions.set(code, {
    code,
    createdAt: now,
    expiresAt,
    files: [],
  });

  return {
    code,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

export function getUploadSessionMeta(code: string): {
  code: string;
  expiresAt: string;
  files: SessionUploadedFileMeta[];
} | null {
  pruneExpiredSessions();
  const rec = sessions.get(code);
  if (!rec) return null;

  return {
    code: rec.code,
    expiresAt: new Date(rec.expiresAt).toISOString(),
    files: rec.files.map(({ textContent: _t, base64Data: _b, ...meta }) => meta),
  };
}

export function getSessionFile(code: string, fileId: string): SessionUploadedFile | null {
  pruneExpiredSessions();
  const rec = sessions.get(code);
  if (!rec) return null;
  return rec.files.find((f) => f.id === fileId) ?? null;
}

export function addFileToUploadSession(
  code: string,
  file: Omit<SessionUploadedFile, 'id' | 'uploadedAt'>,
): { ok: true; meta: SessionUploadedFileMeta } | { ok: false; status: number; error: string } {
  pruneExpiredSessions();
  const rec = sessions.get(code);
  if (!rec) {
    return {
      ok: false,
      status: 404,
      error: 'Upload session not found or expired. Scan a fresh QR code from the evaluation screen.',
    };
  }
  if (rec.files.length >= MAX_FILES_PER_SESSION) {
    return {
      ok: false,
      status: 400,
      error: `This QR upload session has reached the maximum of ${MAX_FILES_PER_SESSION} files.`,
    };
  }

  const saved: SessionUploadedFile = {
    ...file,
    id: `qrfile-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    uploadedAt: new Date().toISOString(),
  };
  rec.files.push(saved);

  const { textContent: _t, base64Data: _b, ...meta } = saved;
  return { ok: true, meta };
}

export function removeFileFromUploadSession(code: string, fileId: string): boolean {
  pruneExpiredSessions();
  const rec = sessions.get(code);
  if (!rec) return false;
  const before = rec.files.length;
  rec.files = rec.files.filter((f) => f.id !== fileId);
  return rec.files.length < before;
}
