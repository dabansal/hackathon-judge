import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';

interface MobileQrUploadPageProps {
  sessionCode: string;
  onExitToWorkbench: () => void;
}

interface UploadedFileMeta {
  id: string;
  filename: string;
  mode: 'text' | 'binary';
  kind?: 'image' | 'document' | 'video' | 'audio';
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  senderName?: string;
}

const TEXT_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'py',
  'md',
  'txt',
  'json',
  'yaml',
  'yml',
  'sh',
  'html',
  'css',
  'sql',
  'go',
  'rs',
  'java',
  'kt',
  'toml',
]);

function inferLanguage(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    py: 'python',
    md: 'markdown',
    json: 'json',
    sh: 'bash',
    yaml: 'yaml',
    yml: 'yaml',
    html: 'html',
    css: 'css',
  };
  return map[ext] || 'text';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function MobileQrUploadPage({
  sessionCode,
  onExitToWorkbench,
}: MobileQrUploadPageProps) {
  const [sessionState, setSessionState] = useState<'loading' | 'active' | 'expired'>('loading');
  const [files, setFiles] = useState<UploadedFileMeta[]>([]);
  const [senderName, setSenderName] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [snippetFilename, setSnippetFilename] = useState('notes.md');
  const [snippetText, setSnippetText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const resp = await fetch(`/api/upload-sessions/${encodeURIComponent(sessionCode)}`);
      if (!resp.ok) {
        setSessionState('expired');
        return;
      }
      const data = (await resp.json()) as { files?: UploadedFileMeta[] };
      setFiles(Array.isArray(data.files) ? data.files : []);
      setSessionState('active');
    } catch {
      setSessionState('expired');
    }
  }, [sessionCode]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const handleFileSelect = async (selected: FileList | File[]) => {
    const list = Array.from(selected);
    if (list.length === 0) return;

    setIsUploading(true);
    setErrorMessage(null);
    setStatusMessage(null);

    let uploadedCount = 0;

    for (const file of list) {
      if (file.size > 18 * 1024 * 1024) {
        setErrorMessage(`"${file.name}" exceeds the 18 MB limit.`);
        continue;
      }

      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const isText =
        file.type.startsWith('text/') ||
        file.type === 'application/json' ||
        TEXT_EXTENSIONS.has(ext);

      try {
        let payload: Record<string, unknown>;

        if (isText) {
          const textContent = (await file.text()).slice(0, 115000);
          payload = {
            filename: file.name,
            mode: 'text',
            language: inferLanguage(file.name),
            mimeType: file.type || 'text/plain',
            textContent,
            senderName: senderName.trim() || undefined,
          };
        } else {
          let kind: 'image' | 'document' | 'video' | 'audio' | null = null;
          if (file.type.startsWith('image/')) kind = 'image';
          else if (file.type === 'application/pdf') kind = 'document';
          else if (file.type.startsWith('video/')) kind = 'video';
          else if (file.type.startsWith('audio/')) kind = 'audio';

          if (!kind) {
            setErrorMessage(
              `Unsupported file "${file.name}". Upload PDFs, screenshots, videos, or code/markdown files.`,
            );
            continue;
          }

          const base64Data = await readFileAsBase64(file);
          payload = {
            filename: file.name,
            mode: 'binary',
            kind,
            mimeType: file.type,
            sizeBytes: file.size,
            base64Data,
            senderName: senderName.trim() || undefined,
          };
        }

        const resp = await fetch(`/api/upload-sessions/${encodeURIComponent(sessionCode)}/files`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await resp.json()) as { file?: UploadedFileMeta; error?: string };
        if (!resp.ok || !data.file) {
          throw new Error(data.error || `Failed to upload ${file.name}.`);
        }

        setFiles((prev) => [...prev, data.file!]);
        uploadedCount++;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : `Upload failed for ${file.name}.`);
      }
    }

    if (uploadedCount > 0) {
      setStatusMessage(
        `Sent ${uploadedCount} ${uploadedCount === 1 ? 'document' : 'documents'} to the evaluation screen.`,
      );
    }
    setIsUploading(false);
  };

  const handleSendSnippet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snippetText.trim() || isUploading) return;
    setIsUploading(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const name = snippetFilename.trim() || 'notes.md';
      const resp = await fetch(`/api/upload-sessions/${encodeURIComponent(sessionCode)}/files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: name,
          mode: 'text',
          language: inferLanguage(name),
          mimeType: 'text/plain',
          textContent: snippetText,
          senderName: senderName.trim() || undefined,
        }),
      });
      const data = (await resp.json()) as { file?: UploadedFileMeta; error?: string };
      if (!resp.ok || !data.file) {
        throw new Error(data.error || 'Could not send snippet.');
      }
      setFiles((prev) => [...prev, data.file!]);
      setSnippetText('');
      setStatusMessage(`Sent "${data.file.filename}" to the evaluation screen.`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to send text artifact.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (fileId: string) => {
    const resp = await fetch(
      `/api/upload-sessions/${encodeURIComponent(sessionCode)}/files/${encodeURIComponent(fileId)}`,
      { method: 'DELETE' },
    );
    if (resp.ok) {
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="h-14 px-5 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Verdict
        </span>
        <button
          type="button"
          onClick={onExitToWorkbench}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Open Evaluator
        </button>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto p-5 space-y-6">
        {sessionState === 'loading' ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
            Connecting to upload session...
          </div>
        ) : sessionState === 'expired' ? (
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
            <h1 className="text-lg font-semibold text-slate-900">Upload Session Expired</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              This QR code session is no longer active. Scan a fresh QR code on the judge&apos;s
              evaluation screen or open the full evaluator directly.
            </p>
            <button
              type="button"
              onClick={onExitToWorkbench}
              className="mt-2 w-full py-3 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
            >
              Go to Verdict Evaluator
            </button>
          </div>
        ) : (
          <>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Upload Hackathon Documents
              </h1>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                Select PDFs, UI screenshots, source code, or demo video clips. Everything you upload
                syncs straight into the judge&apos;s evaluation form.
              </p>
            </div>

            {statusMessage && (
              <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800"
              >
                {errorMessage}
              </div>
            )}

            {/* Primary Mobile File Picker Card */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <label
                  htmlFor="senderName"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Team or Participant Name (optional)
                </label>
                <input
                  id="senderName"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="e.g. Bay 4 Robotics"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[52px] px-4 py-3.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    Choose Documents or Photos
                  </>
                )}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".ts,.tsx,.js,.jsx,.py,.md,.txt,.json,.yaml,.yml,.sh,.html,.css,.pdf,image/*,video/mp4,video/webm,audio/*"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFileSelect(e.target.files);
                    e.target.value = '';
                  }
                }}
                className="hidden"
              />

              <p className="text-xs text-slate-500 text-center">
                PDF decks · Screenshots & photos · Code & Markdown · MP4/WebM clips (max 18 MB)
              </p>
            </section>

            {/* Quick Text / Code Paste */}
            <form
              onSubmit={handleSendSnippet}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Or Send a Quick Note / Code Snippet
                </h2>
                <input
                  type="text"
                  value={snippetFilename}
                  onChange={(e) => setSnippetFilename(e.target.value)}
                  aria-label="Snippet filename"
                  className="w-28 text-right text-xs font-mono text-slate-600 border-b border-slate-200 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <textarea
                rows={4}
                value={snippetText}
                onChange={(e) => setSnippetText(e.target.value)}
                placeholder="Paste architecture notes, demo URLs, or code..."
                className="w-full p-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={isUploading || !snippetText.trim()}
                className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
              >
                Send Text Document
              </button>
            </form>

            {/* Sent Documents List */}
            <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
              <div className="px-5 py-3.5 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Synced Documents</h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {files.length}
                </span>
              </div>

              {files.length === 0 ? (
                <p className="p-5 text-xs text-slate-500">
                  No documents sent in this session yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {files.map((f) => {
                    const Icon =
                      f.mode === 'text'
                        ? FileCode2
                        : f.kind === 'image'
                          ? FileImage
                          : f.kind === 'video'
                            ? FileVideo
                            : FileText;
                    return (
                      <li
                        key={f.id}
                        className="px-5 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-800 truncate">
                              {f.filename}
                            </div>
                            <div className="text-xs font-mono tabular-nums text-slate-500">
                              {formatBytes(f.sizeBytes)}
                              {f.senderName ? ` · ${f.senderName}` : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDelete(f.id)}
                          aria-label={`Remove ${f.filename}`}
                          className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
