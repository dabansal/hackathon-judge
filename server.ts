import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { runHackathonEvaluation, runJudgeFollowUp } from './server/geminiEvaluator.ts';
import {
  addFileToUploadSession,
  createUploadSession,
  getSessionFile,
  getUploadSessionMeta,
  removeFileFromUploadSession,
} from './server/uploadSessions.ts';
import type { SubmissionPayload } from './src/types/evaluation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/', 'application/pdf'];
const MAX_BINARY_FILES = 6;
const MAX_TEXT_FILES = 15;
const MAX_SINGLE_FILE_BYTES = 18 * 1024 * 1024; // 18 MB per attachment

function formatApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; code?: string };
  const rawMessage = e?.message || 'Unexpected error during evaluation.';
  const status = typeof e?.status === 'number' ? e.status : 500;

  if (rawMessage.includes('GEMINI_API_KEY')) {
    return { status: 500, message: rawMessage };
  }
  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Check your key in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota exceeded. Wait a moment or check quota in Settings > Secrets.',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: `Evaluation request rejected: ${rawMessage}`,
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: rawMessage };
}

function validateSubmission(body: unknown): { valid: true; data: SubmissionPayload } | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }
  const payload = body as Partial<SubmissionPayload>;

  const projectName = typeof payload.projectName === 'string' ? payload.projectName.trim() : '';
  const teamName = typeof payload.teamName === 'string' ? payload.teamName.trim() : '';
  const targetPersona = typeof payload.targetPersona === 'string' ? payload.targetPersona.trim() : '';
  const pitchSummary = typeof payload.pitchSummary === 'string' ? payload.pitchSummary.trim() : '';

  if (!projectName || projectName.length > 140) {
    return { valid: false, error: 'Project name is required (max 140 characters).' };
  }
  if (!targetPersona || targetPersona.length > 300) {
    return { valid: false, error: 'Target user / named role is required (max 300 characters).' };
  }
  if (!pitchSummary || pitchSummary.length > 6000) {
    return { valid: false, error: 'Pitch summary is required (max 6,000 characters).' };
  }

  const textArtifacts = Array.isArray(payload.textArtifacts) ? payload.textArtifacts : [];
  const binaryArtifacts = Array.isArray(payload.binaryArtifacts) ? payload.binaryArtifacts : [];

  if (textArtifacts.length > MAX_TEXT_FILES) {
    return { valid: false, error: `Maximum ${MAX_TEXT_FILES} code/text artifacts allowed per submission.` };
  }
  if (binaryArtifacts.length > MAX_BINARY_FILES) {
    return { valid: false, error: `Maximum ${MAX_BINARY_FILES} media/PDF artifacts allowed per submission.` };
  }

  for (const t of textArtifacts) {
    if (!t || typeof t.filename !== 'string' || typeof t.content !== 'string') {
      return { valid: false, error: 'Invalid code/text artifact entry.' };
    }
    if (t.content.length > 120000) {
      return { valid: false, error: `Text artifact "${t.filename}" exceeds 120 KB limit.` };
    }
  }

  for (const b of binaryArtifacts) {
    if (
      !b ||
      typeof b.filename !== 'string' ||
      typeof b.mimeType !== 'string' ||
      typeof b.base64Data !== 'string'
    ) {
      return { valid: false, error: 'Invalid multimodal attachment entry.' };
    }
    const allowedMime = ALLOWED_MIME_PREFIXES.some((prefix) => b.mimeType.startsWith(prefix));
    if (!allowedMime) {
      return { valid: false, error: `Unsupported file MIME type for "${b.filename}": ${b.mimeType}` };
    }
    if (typeof b.sizeBytes === 'number' && b.sizeBytes > MAX_SINGLE_FILE_BYTES) {
      return { valid: false, error: `Attachment "${b.filename}" exceeds the 18 MB limit.` };
    }
  }

  return {
    valid: true,
    data: {
      projectName,
      teamName,
      targetPersona,
      pitchSummary,
      demoUrl: typeof payload.demoUrl === 'string' ? payload.demoUrl.trim().slice(0, 400) : undefined,
      repoUrl: typeof payload.repoUrl === 'string' ? payload.repoUrl.trim().slice(0, 400) : undefined,
      textArtifacts,
      binaryArtifacts,
    },
  };
}

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  if (process.env.NODE_ENV !== 'production') {
    return 3000;
  }
  return Number(process.env.PORT) || 3000;
}

async function startServer() {
  const app = express();
  const PORT = resolvePort();

  app.use(express.json({ limit: '45mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/evaluate', async (req, res) => {
    const check = validateSubmission(req.body);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    try {
      const result = await runHackathonEvaluation(check.data);
      res.json(result);
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      console.error('[evaluate] error:', formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/followup', async (req, res) => {
    const body = req.body as { previousInteractionId?: unknown; question?: unknown };
    const previousInteractionId =
      typeof body?.previousInteractionId === 'string' ? body.previousInteractionId.trim() : '';
    const question = typeof body?.question === 'string' ? body.question.trim() : '';

    if (!previousInteractionId) {
      res.status(400).json({ error: 'Missing interaction context ID for follow-up.' });
      return;
    }
    if (!question || question.length > 2000) {
      res.status(400).json({ error: 'Follow-up question is required (max 2,000 characters).' });
      return;
    }

    try {
      const result = await runJudgeFollowUp(previousInteractionId, question);
      res.json(result);
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      console.error('[followup] error:', formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/upload-sessions', (_req, res) => {
    const session = createUploadSession();
    res.status(201).json({
      ...session,
      appUrl: process.env.APP_URL || '',
    });
  });

  app.get('/api/upload-sessions/:code', (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!/^[A-Za-z0-9_-]{4,32}$/.test(code)) {
      res.status(400).json({ error: 'Invalid upload session code.' });
      return;
    }
    const meta = getUploadSessionMeta(code);
    if (!meta) {
      res.status(404).json({ error: 'Upload session not found or expired.' });
      return;
    }
    res.json(meta);
  });

  app.get('/api/upload-sessions/:code/files/:fileId', (req, res) => {
    const code = String(req.params.code || '').trim();
    const fileId = String(req.params.fileId || '').trim();
    const file = getSessionFile(code, fileId);
    if (!file) {
      res.status(404).json({ error: 'Uploaded file not found or session expired.' });
      return;
    }
    res.json({ file });
  });

  app.post('/api/upload-sessions/:code/files', (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!/^[A-Za-z0-9_-]{4,32}$/.test(code)) {
      res.status(400).json({ error: 'Invalid upload session code.' });
      return;
    }

    const body = req.body as {
      filename?: unknown;
      mode?: unknown;
      language?: unknown;
      kind?: unknown;
      mimeType?: unknown;
      sizeBytes?: unknown;
      textContent?: unknown;
      base64Data?: unknown;
      senderName?: unknown;
    };

    const filename = typeof body?.filename === 'string' ? body.filename.trim().slice(0, 180) : '';
    const mode = body?.mode === 'text' || body?.mode === 'binary' ? body.mode : null;
    const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim() : 'application/octet-stream';
    const senderName = typeof body?.senderName === 'string' ? body.senderName.trim().slice(0, 80) : undefined;

    if (!filename || !mode) {
      res.status(400).json({ error: 'Filename and upload mode are required.' });
      return;
    }

    if (mode === 'text') {
      const textContent = typeof body.textContent === 'string' ? body.textContent : '';
      if (!textContent.trim()) {
        res.status(400).json({ error: 'Text document content cannot be empty.' });
        return;
      }
      if (textContent.length > 120000) {
        res.status(400).json({ error: `"${filename}" exceeds the 120 KB text limit.` });
        return;
      }
      const saved = addFileToUploadSession(code, {
        filename,
        mode: 'text',
        language: typeof body.language === 'string' ? body.language.slice(0, 32) : 'text',
        mimeType,
        sizeBytes: Buffer.byteLength(textContent, 'utf8'),
        textContent,
        senderName,
      });
      if (!saved.ok) {
        res.status(saved.status).json({ error: saved.error });
        return;
      }
      res.status(201).json({ file: saved.meta });
      return;
    }

    const base64Data = typeof body.base64Data === 'string' ? body.base64Data : '';
    const sizeBytes = typeof body.sizeBytes === 'number' ? body.sizeBytes : Math.floor((base64Data.length * 3) / 4);
    const kind =
      body.kind === 'image' || body.kind === 'document' || body.kind === 'video' || body.kind === 'audio'
        ? body.kind
        : null;

    if (!base64Data || !kind) {
      res.status(400).json({ error: 'Binary upload requires valid file data and kind.' });
      return;
    }
    const allowedMime = ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix));
    if (!allowedMime) {
      res.status(400).json({ error: `Unsupported file type (${mimeType}).` });
      return;
    }
    if (sizeBytes > MAX_SINGLE_FILE_BYTES) {
      res.status(400).json({ error: `"${filename}" exceeds the 18 MB upload limit.` });
      return;
    }

    const saved = addFileToUploadSession(code, {
      filename,
      mode: 'binary',
      kind,
      mimeType,
      sizeBytes,
      base64Data,
      senderName,
    });
    if (!saved.ok) {
      res.status(saved.status).json({ error: saved.error });
      return;
    }
    res.status(201).json({ file: saved.meta });
  });

  app.delete('/api/upload-sessions/:code/files/:fileId', (req, res) => {
    const code = String(req.params.code || '').trim();
    const fileId = String(req.params.fileId || '').trim();
    const removed = removeFileFromUploadSession(code, fileId);
    if (!removed) {
      res.status(404).json({ error: 'File or session not found.' });
      return;
    }
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Verdict server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
