import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, XCircle } from 'lucide-react';
import { VERDICT_TIER_LABELS } from '../data/guideReference.ts';
import type { EvaluationRecord } from '../types/evaluation.ts';

interface CompareViewProps {
  evaluations: EvaluationRecord[];
  initialSelectedIds: string[];
  onOpenEvaluation: (id: string) => void;
  onStartNewEvaluation: () => void;
}

export function CompareView({
  evaluations,
  initialSelectedIds,
  onOpenEvaluation,
  onStartNewEvaluation,
}: CompareViewProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (initialSelectedIds.length >= 2) return initialSelectedIds.slice(0, 3);
    return evaluations.slice(0, 3).map((e) => e.id);
  });

  useEffect(() => {
    if (initialSelectedIds.length >= 2) {
      setSelectedIds(initialSelectedIds.slice(0, 3));
    }
  }, [initialSelectedIds]);

  const activeRecords = selectedIds
    .map((id) => evaluations.find((e) => e.id === id))
    .filter((item): item is EvaluationRecord => Boolean(item));

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  if (evaluations.length < 2) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center max-w-xl mx-auto my-8">
        <h2 className="text-lg font-semibold text-slate-900">
          Evaluate at least two submissions to compare
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Side-by-side comparison aligns Decisions API calibrated probabilities, ordered rubrics,
          and Gemini 4 best-practice compliance across up to three teams.
        </p>
        <button
          type="button"
          onClick={onStartNewEvaluation}
          className="mt-6 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Evaluate Another Submission
        </button>
      </div>
    );
  }

  const rubricKeys = activeRecords[0]?.decisions.rubrics ?? [];
  const fourTestKeys = activeRecords[0]?.decisions.fourTests ?? [];
  const bestPracticeKeys = activeRecords[0]?.decisions.bestPractices ?? [];

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Compare Hackathon Ideas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select up to three evaluated submissions to compare calibrated scores side-by-side.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {evaluations.map((ev) => {
            const active = selectedIds.includes(ev.id);
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => toggleId(ev.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {ev.submission.projectName} ({ev.compositeScore})
              </button>
            );
          })}
        </div>
      </div>

      {activeRecords.length < 2 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-600">
          Select at least two submissions above to render the comparison matrix.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70">
                  <th className="py-4 px-5 text-xs font-medium text-slate-500 w-60">
                    Evaluation Dimension
                  </th>
                  {activeRecords.map((rec) => {
                    const tierMeta =
                      VERDICT_TIER_LABELS[rec.decisions.verdictTier.choice] ??
                      VERDICT_TIER_LABELS.other;
                    return (
                      <th key={rec.id} className="py-4 px-5 align-top border-l border-slate-200">
                        <button
                          type="button"
                          onClick={() => onOpenEvaluation(rec.id)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="text-sm font-semibold text-slate-900 group-hover:text-blue-700">
                            {rec.submission.projectName}
                          </div>
                          <div className="mt-0.5 text-xs font-normal text-slate-500">
                            {rec.submission.teamName || 'Independent'} · {tierMeta.label}
                          </div>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 text-sm">
                {/* Composite Score */}
                <tr className="bg-slate-50/40">
                  <td className="py-3.5 px-5 font-semibold text-slate-900">Composite Score</td>
                  {activeRecords.map((rec) => (
                    <td
                      key={rec.id}
                      className="py-3.5 px-5 border-l border-slate-200 font-mono text-lg font-semibold tabular-nums text-slate-900"
                    >
                      {rec.compositeScore}
                      <span className="text-xs font-normal text-slate-400"> / 100</span>
                    </td>
                  ))}
                </tr>

                {/* Target Persona */}
                <tr>
                  <td className="py-3.5 px-5 text-xs font-medium text-slate-500">
                    Named Role / Persona
                  </td>
                  {activeRecords.map((rec) => (
                    <td
                      key={rec.id}
                      className="py-3.5 px-5 border-l border-slate-200 text-xs text-slate-700 leading-relaxed"
                    >
                      {rec.submission.targetPersona}
                    </td>
                  ))}
                </tr>

                {/* Idea Rating Verdict */}
                <tr>
                  <td className="py-3.5 px-5 text-xs font-medium text-slate-500">
                    Idea Rating Headline
                  </td>
                  {activeRecords.map((rec) => (
                    <td
                      key={rec.id}
                      className="py-3.5 px-5 border-l border-slate-200 text-xs text-slate-800 leading-relaxed"
                    >
                      <div className="font-semibold text-slate-900">
                        {rec.audit.ideaRating.headline}
                      </div>
                      <p className="mt-1 text-slate-600">{rec.audit.ideaRating.verdict}</p>
                    </td>
                  ))}
                </tr>

                {/* Rubrics */}
                {rubricKeys.map((rub) => (
                  <tr key={rub.key}>
                    <td className="py-3 px-5 text-xs font-medium text-slate-700">{rub.label}</td>
                    {activeRecords.map((rec) => {
                      const match = rec.decisions.rubrics.find((r) => r.key === rub.key);
                      const pct = match?.normalizedPercent ?? 0;
                      return (
                        <td
                          key={rec.id}
                          className="py-3 px-5 border-l border-slate-200 font-mono tabular-nums"
                        >
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="font-semibold text-slate-900">
                              {(match?.score ?? 0).toFixed(2)} / {match?.maxLevel ?? 4}
                            </span>
                            <span className="text-slate-500">{pct}%</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full"
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Four Tests */}
                {fourTestKeys.map((test) => (
                  <tr key={test.key}>
                    <td className="py-3 px-5 text-xs font-medium text-slate-700">{test.label}</td>
                    {activeRecords.map((rec) => {
                      const match = rec.decisions.fourTests.find((t) => t.key === test.key);
                      const passed = match?.passed ?? false;
                      return (
                        <td
                          key={rec.id}
                          className="py-3 px-5 border-l border-slate-200 text-xs font-mono tabular-nums"
                        >
                          <span
                            className={`inline-flex items-center gap-1.5 font-sans font-medium ${
                              passed ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {passed ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            {passed ? 'Pass' : 'Fail'}
                          </span>{' '}
                          <span className="text-slate-500">
                            ({Math.round((match?.probability ?? 0) * 100)}%)
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Best Practices */}
                {bestPracticeKeys.map((bp) => (
                  <tr key={bp.key}>
                    <td className="py-3 px-5 text-xs font-medium text-slate-600">{bp.label}</td>
                    {activeRecords.map((rec) => {
                      const match = rec.decisions.bestPractices.find((b) => b.key === bp.key);
                      const passed = match?.passed ?? false;
                      return (
                        <td
                          key={rec.id}
                          className="py-3 px-5 border-l border-slate-200 text-xs font-mono tabular-nums"
                        >
                          <span className={passed ? 'text-emerald-700' : 'text-rose-700'}>
                            {passed ? 'Compliant' : 'Flagged'}
                          </span>{' '}
                          <span className="text-slate-400">
                            ({Math.round((match?.probability ?? 0) * 100)}%)
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
