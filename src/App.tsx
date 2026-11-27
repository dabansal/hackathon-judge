import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { ArtifactIntakeForm } from './components/ArtifactIntakeForm.tsx';
import { CompareView } from './components/CompareView.tsx';
import { EvaluationProgress } from './components/EvaluationProgress.tsx';
import { EvaluationReportView } from './components/EvaluationReportView.tsx';
import { GuideReferenceView } from './components/GuideReferenceView.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { MobileQrUploadPage } from './components/MobileQrUploadPage.tsx';
import { Sidebar, type WorkspaceTab } from './components/Sidebar.tsx';
import type {
  DecisionsReport,
  EvaluationRecord,
  FollowUpMessage,
  QualitativeAudit,
  SubmissionPayload,
} from './types/evaluation.ts';

const STORAGE_KEY = 'verdict_gemini4_evaluations_v1';

function loadStoredEvaluations(): EvaluationRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EvaluationRecord[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [uploadSessionCode, setUploadSessionCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('upload')?.trim() || '';
    return /^[A-Za-z0-9_-]{4,32}$/.test(code) ? code : null;
  });
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('evaluate');
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>(() => loadStoredEvaluations());
  const [activeEvaluationId, setActiveEvaluationId] = useState<string | null>(null);
  const [compareSelection, setCompareSelection] = useState<string[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluatingMeta, setEvaluatingMeta] = useState<{
    projectName: string;
    artifactCount: number;
  } | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(evaluations));
    } catch {
      // Ignore storage quota issues
    }
  }, [evaluations]);

  const activeEvaluation =
    evaluations.find((ev) => ev.id === activeEvaluationId) ?? null;

  const handleEvaluateSubmission = async (payload: SubmissionPayload) => {
    setEvalError(null);
    setIsEvaluating(true);
    setEvaluatingMeta({
      projectName: payload.projectName,
      artifactCount: payload.textArtifacts.length + payload.binaryArtifacts.length,
    });

    try {
      const resp = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as {
        interactionId?: string;
        compositeScore?: number;
        decisions?: DecisionsReport;
        audit?: QualitativeAudit;
        latencyMs?: { decisions: number; audit: number; total: number };
        evaluatedAt?: string;
        error?: string;
      };

      if (!resp.ok || !data.decisions || !data.audit) {
        throw new Error(data.error || 'Evaluation failed on the server.');
      }

      const newRecord: EvaluationRecord = {
        id: `eval-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        evaluatedAt: data.evaluatedAt || new Date().toISOString(),
        interactionId: data.interactionId || '',
        compositeScore: data.compositeScore ?? 0,
        submission: {
          projectName: payload.projectName,
          teamName: payload.teamName,
          targetPersona: payload.targetPersona,
          pitchSummary: payload.pitchSummary,
          demoUrl: payload.demoUrl,
          repoUrl: payload.repoUrl,
          artifactSummary: [
            ...payload.textArtifacts.map((t) => ({
              filename: t.filename,
              kind: t.language,
              sizeLabel: `${t.content.length.toLocaleString()} chars`,
            })),
            ...payload.binaryArtifacts.map((b) => ({
              filename: b.filename,
              kind: b.kind,
              sizeLabel: `${(b.sizeBytes / 1024).toFixed(1)} KB`,
            })),
          ],
        },
        decisions: data.decisions,
        audit: data.audit,
        latencyMs: data.latencyMs || { decisions: 0, audit: 0, total: 0 },
        followUps: [],
      };

      setEvaluations((prev) => [newRecord, ...prev]);
      setActiveEvaluationId(newRecord.id);
      setActiveTab('evaluate');
    } catch (err: unknown) {
      setEvalError(err instanceof Error ? err.message : 'Unable to complete evaluation.');
    } finally {
      setIsEvaluating(false);
      setEvaluatingMeta(null);
    }
  };

  const handleOpenEvaluation = (id: string) => {
    setActiveEvaluationId(id);
    setActiveTab('evaluate');
    setEvalError(null);
  };

  const handleStartNewEvaluation = () => {
    setActiveEvaluationId(null);
    setActiveTab('evaluate');
    setEvalError(null);
  };

  const handleDeleteEvaluation = (id: string) => {
    setEvaluations((prev) => prev.filter((item) => item.id !== id));
    if (activeEvaluationId === id) {
      setActiveEvaluationId(null);
    }
  };

  const handleAppendFollowUp = (
    recordId: string,
    nextInteractionId: string,
    messages: FollowUpMessage[],
  ) => {
    setEvaluations((prev) =>
      prev.map((ev) =>
        ev.id === recordId
          ? {
              ...ev,
              interactionId: nextInteractionId,
              followUps: [...ev.followUps, ...messages],
            }
          : ev,
      ),
    );
  };

  const handleCompareSelected = (ids: string[]) => {
    setCompareSelection(ids);
    setActiveTab('compare');
  };

  const breadcrumbLeaf =
    activeTab === 'evaluate'
      ? activeEvaluation
        ? activeEvaluation.submission.projectName
        : 'Evaluate Artifact'
      : activeTab === 'leaderboard'
        ? 'Leaderboard'
        : activeTab === 'compare'
          ? 'Compare Ideas'
          : 'Builder Guide';

  if (uploadSessionCode) {
    return (
      <MobileQrUploadPage
        sessionCode={uploadSessionCode}
        onExitToWorkbench={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('upload');
          window.history.replaceState({}, '', url.pathname + url.search);
          setUploadSessionCode(null);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setEvalError(null);
        }}
        evaluations={evaluations}
        activeEvaluationId={activeEvaluationId}
        onOpenEvaluation={handleOpenEvaluation}
        onStartNewEvaluation={handleStartNewEvaluation}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb trail left, single primary CTA right */}
        <header className="h-14 px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 whitespace-nowrap shrink-0">Gemini 4 Hackathon</span>
            <span className="text-slate-300 shrink-0">/</span>
            <span className="font-medium text-slate-900 truncate">{breadcrumbLeaf}</span>
          </div>

          <button
            type="button"
            onClick={handleStartNewEvaluation}
            className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Evaluation
          </button>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {activeTab === 'evaluate' && (
            <>
              {isEvaluating && evaluatingMeta ? (
                <EvaluationProgress
                  projectName={evaluatingMeta.projectName}
                  artifactCount={evaluatingMeta.artifactCount}
                />
              ) : activeEvaluation ? (
                <EvaluationReportView
                  record={activeEvaluation}
                  onBackToForm={handleStartNewEvaluation}
                  onAppendFollowUp={handleAppendFollowUp}
                />
              ) : (
                <ArtifactIntakeForm
                  onSubmit={handleEvaluateSubmission}
                  isEvaluating={isEvaluating}
                  errorMessage={evalError}
                />
              )}
            </>
          )}

          {activeTab === 'leaderboard' && (
            <LeaderboardView
              evaluations={evaluations}
              onOpenEvaluation={handleOpenEvaluation}
              onDeleteEvaluation={handleDeleteEvaluation}
              onStartNewEvaluation={handleStartNewEvaluation}
              onCompareSelected={handleCompareSelected}
            />
          )}

          {activeTab === 'compare' && (
            <CompareView
              evaluations={evaluations}
              initialSelectedIds={compareSelection}
              onOpenEvaluation={handleOpenEvaluation}
              onStartNewEvaluation={handleStartNewEvaluation}
            />
          )}

          {activeTab === 'guide' && <GuideReferenceView />}
        </main>
      </div>
    </div>
  );
}
