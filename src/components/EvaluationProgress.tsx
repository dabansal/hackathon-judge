import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

interface EvaluationProgressProps {
  projectName: string;
  artifactCount: number;
}

export function EvaluationProgress({ projectName, artifactCount }: EvaluationProgressProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const stage1Complete = elapsedMs > 1800;

  return (
    <div className="max-w-2xl mx-auto my-12 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
      <div className="px-6 py-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Evaluating {projectName || 'Submission'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Inspecting {artifactCount} {artifactCount === 1 ? 'artifact' : 'artifacts'} against Build with Gemini 4 criteria
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500">
          {(elapsedMs / 1000).toFixed(1)}s
        </span>
      </div>

      <div className="p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0">
            {stage1Complete ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Loader2 className="w-4 h-4 text-blue-700 animate-spin" />
            )}
          </div>
          <div>
            <div className="text-sm font-medium text-slate-900">
              01. Calibrated Decisions API Scoring
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Running 14 independent noul, choice, and ordered rubric checks on{' '}
              <span className="font-mono text-slate-700">gemini-decision-1</span> with zero output tokens.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0">
            <Loader2 className="w-4 h-4 text-blue-700 animate-spin" />
          </div>
          <div>
            <div className="text-sm font-medium text-slate-900">
              02. Deep Architecture & Prohibition Audit
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Auditing code patterns, human-in-the-loop safety boundaries, model selection, and 3-minute live demo readiness on{' '}
              <span className="font-mono text-slate-700">gemini-4-hydrogen</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
