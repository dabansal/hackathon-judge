import { useCallback, useRef, useState } from 'react';
import {
  ArrowRight,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SAMPLE_SUBMISSIONS } from '../data/guideReference.ts';
import type { BinaryArtifact, SubmissionPayload, TextArtifact } from '../types/evaluation.ts';
import { QrUploadPanel } from './QrUploadPanel.tsx';

interface ArtifactIntakeFormProps {
  onSubmit: (payload: SubmissionPayload) => void;
  isEvaluating: boolean;
  errorMessage: string | null;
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
  'dockerfile',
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
    go: 'go',
    rs: 'rust',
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

export function ArtifactIntakeForm({
  onSubmit,
  isEvaluating,
  errorMessage,
}: ArtifactIntakeFormProps) {
  const [projectName, setProjectName] = useState('');
  const [teamName, setTeamName] = useState('');
  const [targetPersona, setTargetPersona] = useState('');
  const [pitchSummary, setPitchSummary] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [textArtifacts, setTextArtifacts] = useState<TextArtifact[]>([
    {
      id: 'initial-1',
      filename: 'main.py',
      language: 'python',
      content: '',
    },
  ]);
  const [activeSnippetId, setActiveSnippetId] = useState<string>('initial-1');
  const [binaryArtifacts, setBinaryArtifacts] = useState<BinaryArtifact[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSnippet = textArtifacts.find((t) => t.id === activeSnippetId) ?? textArtifacts[0];

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_SUBMISSIONS.find((s) => s.id === sampleId);
    if (!sample) return;
    setProjectName(sample.payload.projectName);
    setTeamName(sample.payload.teamName);
    setTargetPersona(sample.payload.targetPersona);
    setPitchSummary(sample.payload.pitchSummary);
    setDemoUrl(sample.payload.demoUrl ?? '');
    setRepoUrl(sample.payload.repoUrl ?? '');
    const cloned = sample.payload.textArtifacts.map((a) => ({ ...a }));
    setTextArtifacts(cloned);
    setActiveSnippetId(cloned[0]?.id ?? '');
    setBinaryArtifacts([]);
    setUploadError(null);
  };

  const handleAddSnippet = () => {
    const newId = `snippet-${Date.now()}`;
    const nextNum = textArtifacts.length + 1;
    const item: TextArtifact = {
      id: newId,
      filename: `artifact_${nextNum}.ts`,
      language: 'typescript',
      content: '',
    };
    setTextArtifacts((prev) => [...prev, item]);
    setActiveSnippetId(newId);
  };

  const handleUpdateSnippet = (id: string, patch: Partial<TextArtifact>) => {
    setTextArtifacts((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, ...patch };
        if (patch.filename) {
          updated.language = inferLanguage(patch.filename);
        }
        return updated;
      }),
    );
  };

  const handleRemoveSnippet = (id: string) => {
    setTextArtifacts((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (activeSnippetId === id) {
        setActiveSnippetId(next[0]?.id ?? '');
      }
      return next;
    });
  };

  const handleIncomingQrText = useCallback((artifact: TextArtifact) => {
    setTextArtifacts((prev) => {
      if (prev.some((item) => item.id === artifact.id)) return prev;
      const cleaned =
        prev.length === 1 && prev[0].id === 'initial-1' && !prev[0].content.trim()
          ? []
          : prev;
      return [...cleaned, artifact];
    });
    setActiveSnippetId(artifact.id);
  }, []);

  const handleIncomingQrBinary = useCallback((artifact: BinaryArtifact) => {
    setBinaryArtifacts((prev) => {
      if (prev.some((item) => item.id === artifact.id)) return prev;
      return [...prev.slice(0, 5), artifact];
    });
  }, []);

  const processFiles = async (files: FileList | File[]) => {
    setUploadError(null);
    const list = Array.from(files);

    for (const file of list) {
      if (file.size > 18 * 1024 * 1024) {
        setUploadError(`"${file.name}" exceeds the 18 MB attachment limit.`);
        continue;
      }

      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const isText =
        file.type.startsWith('text/') ||
        file.type === 'application/json' ||
        TEXT_EXTENSIONS.has(ext);

      if (isText) {
        try {
          const text = await file.text();
          const newId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          setTextArtifacts((prev) => {
            // Replace empty initial stub if untouched
            const cleaned =
              prev.length === 1 && prev[0].id === 'initial-1' && !prev[0].content.trim()
                ? []
                : prev;
            return [
              ...cleaned,
              {
                id: newId,
                filename: file.name,
                language: inferLanguage(file.name),
                content: text.slice(0, 115000),
              },
            ];
          });
          setActiveSnippetId(newId);
        } catch {
          setUploadError(`Could not read text file "${file.name}".`);
        }
        continue;
      }

      let kind: BinaryArtifact['kind'] | null = null;
      if (file.type.startsWith('image/')) kind = 'image';
      else if (file.type === 'application/pdf') kind = 'document';
      else if (file.type.startsWith('video/')) kind = 'video';
      else if (file.type.startsWith('audio/')) kind = 'audio';

      if (!kind) {
        setUploadError(
          `Unsupported file "${file.name}". Upload code/markdown files, PNG/JPEG screenshots, PDFs, or MP4/WebM demo clips.`,
        );
        continue;
      }

      try {
        const base64Data = await readFileAsBase64(file);
        const newBin: BinaryArtifact = {
          id: `bin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          kind,
          base64Data,
        };
        setBinaryArtifacts((prev) => [...prev.slice(0, 5), newBin]);
      } catch {
        setUploadError(`Could not encode "${file.name}".`);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedText = textArtifacts.filter((t) => t.content.trim().length > 0);
    onSubmit({
      projectName: projectName.trim(),
      teamName: teamName.trim(),
      targetPersona: targetPersona.trim(),
      pitchSummary: pitchSummary.trim(),
      demoUrl: demoUrl.trim() || undefined,
      repoUrl: repoUrl.trim() || undefined,
      textArtifacts: cleanedText,
      binaryArtifacts,
    });
  };

  const canSubmit =
    !isEvaluating &&
    projectName.trim().length > 0 &&
    targetPersona.trim().length > 0 &&
    pitchSummary.trim().length > 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Intro & Sample Loader Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Evaluate Hackathon Artifact
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Submit code, architecture specs, screenshots, PDFs, or demo video clips. Verdict gates
            every entry with calibrated Decisions API rubrics and runs a deep Gemini 4 best-practices audit.
          </p>
        </div>

        <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
          <span className="text-xs font-medium text-slate-500">Load sample submission</span>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {SAMPLE_SUBMISSIONS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleLoadSample(sample.id)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {sample.id === 'aisleguard'
                  ? 'Strong Multi-Model'
                  : sample.id === 'mediquick'
                    ? 'Policy Violations'
                    : 'Generic Concept'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800 flex items-start justify-between gap-3"
        >
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Two-Column Structured Intake */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Left: Project & Idea Brief */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">01. Project & Idea Brief</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Used to evaluate role specificity, originality, and live demo scope.
            </p>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="projectName"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Project Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="projectName"
                  type="text"
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. AisleGuard Gatekeeper"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="teamName"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Team Name
                </label>
                <input
                  id="teamName"
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Bay 4 Robotics"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="targetPersona"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Specific Target Person or Role <span className="text-rose-600">*</span>
              </label>
              <input
                id="targetPersona"
                type="text"
                required
                value={targetPersona}
                onChange={(e) => setTargetPersona(e.target.value)}
                placeholder="e.g. Cold-chain warehouse floor supervisors"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="pitchSummary"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Idea Pitch & End-to-End Workflow <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="pitchSummary"
                required
                rows={5}
                value={pitchSummary}
                onChange={(e) => setPitchSummary(e.target.value)}
                placeholder="Describe the concrete problem, which Gemini 4 models/agents are used, where humans stay in control, and what runs live in under 3 minutes."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label
                  htmlFor="demoUrl"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Live Demo URL (optional)
                </label>
                <input
                  id="demoUrl"
                  type="url"
                  value={demoUrl}
                  onChange={(e) => setDemoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="repoUrl"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Repository URL (optional)
                </label>
                <input
                  id="repoUrl"
                  type="url"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right: Code & Multimodal Artifacts */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                02. Build Artifacts & Evidence
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Paste or drop source code, runbooks, UI screenshots, PDF specs, or demo MP4 clips.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".ts,.tsx,.js,.jsx,.py,.md,.txt,.json,.yaml,.yml,.sh,.html,.css,.pdf,image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/*"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void processFiles(e.target.files);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />
          </div>

          {/* QR Upload & Drop Zone */}
          <div className="p-5 space-y-5">
            <QrUploadPanel
              onIncomingTextArtifact={handleIncomingQrText}
              onIncomingBinaryArtifact={handleIncomingQrBinary}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void processFiles(e.dataTransfer.files);
                }
              }}
              className={`border border-dashed rounded-lg px-4 py-5 text-center transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/50'
                  : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
              }`}
            >
              <p className="text-sm text-slate-700">
                Drag and drop participant files here, or{' '}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  browse from disk
                </button>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Code (.py, .ts, .js, .md, .json) · Screenshots (PNG, JPEG, WebP) · PDF Decks · Demo Video (MP4, WebM up to 18 MB)
              </p>
            </div>

            {uploadError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                {uploadError}
              </p>
            )}

            {/* Binary Multimodal Attachments List */}
            {binaryArtifacts.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-600">
                  Attached Multimodal Files ({binaryArtifacts.length})
                </div>
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                  {binaryArtifacts.map((bin) => {
                    const Icon =
                      bin.kind === 'image'
                        ? FileImage
                        : bin.kind === 'video'
                          ? FileVideo
                          : FileText;
                    return (
                      <li
                        key={bin.id}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {bin.kind === 'image' ? (
                            <img
                              src={`data:${bin.mimeType};base64,${bin.base64Data}`}
                              alt={bin.filename}
                              className="w-8 h-8 rounded object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-800 truncate">
                              {bin.filename}
                            </div>
                            <div className="text-xs text-slate-500 font-mono tabular-nums">
                              {bin.kind} · {formatBytes(bin.sizeBytes)}
                              {bin.kind === 'video' ? ' · Agentic frame inspection enabled' : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setBinaryArtifacts((prev) => prev.filter((item) => item.id !== bin.id))
                          }
                          aria-label={`Remove ${bin.filename}`}
                          className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Code & Text Artifact Editor */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {textArtifacts.map((item) => {
                    const isSelected = activeSnippet?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveSnippetId(item.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        {item.filename}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleAddSnippet}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add File
                </button>
              </div>

              {activeSnippet && (
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                    <input
                      type="text"
                      value={activeSnippet.filename}
                      onChange={(e) =>
                        handleUpdateSnippet(activeSnippet.id, { filename: e.target.value })
                      }
                      aria-label="Artifact filename"
                      className="text-xs font-mono font-medium text-slate-800 bg-transparent border-b border-transparent focus:border-blue-600 focus:outline-none w-56"
                    />
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {activeSnippet.content.length.toLocaleString()} chars
                      </span>
                      {textArtifacts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSnippet(activeSnippet.id)}
                          aria-label={`Delete ${activeSnippet.filename}`}
                          className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    rows={12}
                    value={activeSnippet.content}
                    onChange={(e) =>
                      handleUpdateSnippet(activeSnippet.id, { content: e.target.value })
                    }
                    placeholder="Paste participant source code, API client setup, architecture README, or live demo runbook..."
                    spellCheck={false}
                    className="w-full p-3.5 text-xs font-mono leading-relaxed text-slate-800 bg-white focus:outline-none resize-y"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Submit Footer */}
          <div className="px-5 py-4 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              Stage 1: <span className="font-mono text-slate-700">gemini-decision-1</span> calibrated rubrics · Stage 2:{' '}
              <span className="font-mono text-slate-700">gemini-4-hydrogen</span> architecture audit
            </div>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Evaluate Submission
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </div>
    </form>
  );
}
