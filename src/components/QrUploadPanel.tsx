import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  Maximize2,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import type { BinaryArtifact, TextArtifact } from '../types/evaluation.ts';

interface QrUploadPanelProps {
  onIncomingTextArtifact: (artifact: TextArtifact) => void;
  onIncomingBinaryArtifact: (artifact: BinaryArtifact) => void;
}

interface RemoteFileMeta {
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

export function QrUploadPanel({
  onIncomingTextArtifact,
  onIncomingBinaryArtifact,
}: QrUploadPanelProps) {
  const [sessionCode, setSessionCode] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLargeDataUrl, setQrLargeDataUrl] = useState<string>('');
  const [isInitializing, setIsInitializing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncedCount, setSyncedCount] = useState(0);
  const [lastSyncedName, setLastSyncedName] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isExpandedModalOpen, setIsExpandedModalOpen] = useState(false);

  const importedFileIdsRef = useRef<Set<string>>(new Set());

  const createNewSession = useCallback(async () => {
    setIsInitializing(true);
    setError(null);
    importedFileIdsRef.current = new Set();
    setSyncedCount(0);
    setLastSyncedName(null);

    try {
      const resp = await fetch('/api/upload-sessions', { method: 'POST' });
      const data = (await resp.json()) as {
        code?: string;
        appUrl?: string;
        error?: string;
      };
      if (!resp.ok || !data.code) {
        throw new Error(data.error || 'Could not initialize QR upload session.');
      }

      const origin = window.location.origin;
      const isLocalOrigin =
        origin.includes('localhost') || origin.includes('127.0.0.1');
      const baseUrl =
        !isLocalOrigin
          ? origin
          : data.appUrl && data.appUrl.startsWith('http')
            ? data.appUrl.replace(/\/$/, '')
            : origin;

      const url = `${baseUrl}/?upload=${encodeURIComponent(data.code)}`;
      const [compactQr, largeQr] = await Promise.all([
        QRCode.toDataURL(url, {
          width: 148,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#0f172a', light: '#ffffff' },
        }),
        QRCode.toDataURL(url, {
          width: 320,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#0f172a', light: '#ffffff' },
        }),
      ]);

      setSessionCode(data.code);
      setShareUrl(url);
      setQrDataUrl(compactQr);
      setQrLargeDataUrl(largeQr);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start QR upload session.');
    } finally {
      setIsInitializing(false);
    }
  }, []);

  useEffect(() => {
    void createNewSession();
  }, [createNewSession]);

  // Poll session for incoming files uploaded from phones/tablets
  useEffect(() => {
    if (!sessionCode) return;
    let cancelled = false;

    const pollOnce = async () => {
      try {
        const resp = await fetch(`/api/upload-sessions/${encodeURIComponent(sessionCode)}`);
        if (!resp.ok) return;
        const data = (await resp.json()) as { files?: RemoteFileMeta[] };
        const files = Array.isArray(data.files) ? data.files : [];

        for (const meta of files) {
          if (cancelled || importedFileIdsRef.current.has(meta.id)) continue;
          importedFileIdsRef.current.add(meta.id);

          const fileResp = await fetch(
            `/api/upload-sessions/${encodeURIComponent(sessionCode)}/files/${encodeURIComponent(meta.id)}`,
          );
          if (!fileResp.ok || cancelled) continue;

          const fileData = (await fileResp.json()) as {
            file?: RemoteFileMeta & { textContent?: string; base64Data?: string };
          };
          const full = fileData.file;
          if (!full) continue;

          if (full.mode === 'text' && typeof full.textContent === 'string') {
            onIncomingTextArtifact({
              id: full.id,
              filename: full.filename,
              language: full.language || 'text',
              content: full.textContent,
            });
          } else if (full.mode === 'binary' && typeof full.base64Data === 'string' && full.kind) {
            onIncomingBinaryArtifact({
              id: full.id,
              filename: full.filename,
              mimeType: full.mimeType,
              sizeBytes: full.sizeBytes,
              kind: full.kind,
              base64Data: full.base64Data,
            });
          }

          setSyncedCount((prev) => prev + 1);
          setLastSyncedName(full.filename);
        }
      } catch {
        // Silent retry on next poll tick
      }
    };

    const interval = window.setInterval(() => {
      void pollOnce();
    }, 2200);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [sessionCode, onIncomingTextArtifact, onIncomingBinaryArtifact]);

  const handleCopyUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <>
      <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        {/* Scannable QR Code Frame */}
        <div className="shrink-0 bg-white border border-slate-200 rounded-md p-2 flex items-center justify-center w-[132px] h-[132px]">
          {isInitializing ? (
            <span className="text-xs text-slate-400">Generating...</span>
          ) : qrDataUrl ? (
            <button
              type="button"
              onClick={() => setIsExpandedModalOpen(true)}
              aria-label="Enlarge upload QR code"
              className="block cursor-pointer group relative"
            >
              <img
                src={qrDataUrl}
                alt="QR code to upload hackathon documents from a mobile device"
                className="w-[116px] h-[116px] block"
              />
            </button>
          ) : (
            <span className="text-xs text-rose-600 text-center px-1">Unavailable</span>
          )}
        </div>

        {/* Instructions, Sync Status & Actions */}
        <div className="flex-1 min-w-0 space-y-2.5">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Smartphone className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Scan QR Code to Upload Documents</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              Participants can scan this code from a phone or tablet to send PDFs, screenshots,
              code files, or demo video clips directly into this evaluation.
            </p>
          </div>

          {error && <p className="text-xs text-rose-700">{error}</p>}

          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {syncedCount > 0 ? (
              <span className="text-emerald-700 font-medium">
                {syncedCount} {syncedCount === 1 ? 'document' : 'documents'} synced
                {lastSyncedName ? ` · Latest: ${lastSyncedName}` : ''}
              </span>
            ) : (
              <span>Listening for uploads · Session {sessionCode ?? '—'}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setIsExpandedModalOpen(true)}
              disabled={!qrLargeDataUrl}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Enlarge QR
            </button>

            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              disabled={!shareUrl}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Link
                </>
              )}
            </button>

            {shareUrl && (
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-white border border-slate-200 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Uploader
              </a>
            )}

            <button
              type="button"
              onClick={() => void createNewSession()}
              disabled={isInitializing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isInitializing ? 'animate-spin' : ''}`} />
              New Code
            </button>
          </div>
        </div>
      </div>

      {/* Enlarged QR Modal for Stage / Table Scanning */}
      {isExpandedModalOpen && qrLargeDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged Document Upload QR Code"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setIsExpandedModalOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Scan to Upload Hackathon Documents
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Files uploaded from any phone automatically appear in your evaluation form.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsExpandedModalOpen(false)}
                aria-label="Close enlarged QR modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex justify-center py-2">
              <div className="p-3 bg-white border border-slate-200 rounded-lg">
                <img
                  src={qrLargeDataUrl}
                  alt="Large QR code for uploading hackathon documents"
                  className="w-[260px] h-[260px] block"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono text-slate-600 break-all">
                {shareUrl}
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {syncedCount} {syncedCount === 1 ? 'file' : 'files'} synced
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Copied' : 'Copy Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsExpandedModalOpen(false)}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
