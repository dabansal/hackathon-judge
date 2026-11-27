import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { VERDICT_TIER_LABELS } from '../data/guideReference.ts';
import type { EvaluationRecord, FollowUpMessage } from '../types/evaluation.ts';

interface EvaluationReportViewProps {
  record: EvaluationRecord;
  onBackToForm: () => void;
  onAppendFollowUp: (recordId: string, nextInteractionId: string, messages: FollowUpMessage[]) => void;
}

function formatPercent(prob: number): string {
  return `${Math.round(prob * 100)}%`;
}

function buildMarkdownReport(record: EvaluationRecord): string {
  const tierMeta = VERDICT_TIER_LABELS[record.decisions.verdictTier.choice] ?? VERDICT_TIER_LABELS.other;
  const lines: string[] = [
    `# Hackathon Evaluation Dossier: ${record.submission.projectName}`,
    '',
    `- **Team**: ${record.submission.teamName || 'Unspecified'}`,
    `- **Target Persona**: ${record.submission.targetPersona}`,
    `- **Composite Score**: ${record.compositeScore} / 100`,
    `- **Verdict Tier**: ${tierMeta.label} (Confidence: ${formatPercent(record.decisions.verdictTier.confidence)})`,
    `- **Evaluated At**: ${new Date(record.evaluatedAt).toLocaleString()}`,
    '',
    `## Executive Summary`,
    record.audit.executiveSummary,
    '',
    `## Idea Rating: ${record.audit.ideaRating.headline}`,
    `- **Target User Clarity**: ${record.audit.ideaRating.targetUserClarity}`,
    `- **Differentiation**: ${record.audit.ideaRating.marketDifferentiation}`,
    `- **Verdict**: ${record.audit.ideaRating.verdict}`,
    '',
    `## Four Hackathon Tests (Calibrated Decisions API)`,
    ...record.decisions.fourTests.map(
      (t) => `- **${t.label}**: ${t.passed ? 'PASS' : 'FAIL'} (P=${formatPercent(t.probability)}, Confidence=${formatPercent(t.confidence)})`,
    ),
    '',
    `## Calibrated Rubrics (0-4 Scale)`,
    ...record.decisions.rubrics.map(
      (r) => `- **${r.label}**: ${r.score.toFixed(2)} / ${r.maxLevel} (${r.normalizedPercent}%) — ${r.topLevelLabel}`,
    ),
    '',
    `## Best Practices & Prohibitions Audit`,
    ...record.audit.bestPracticeFindings.map(
      (f) => `- **[${f.severity.toUpperCase()}] ${f.rule}**: ${f.evidence} -> Fix: ${f.fix}`,
    ),
    '',
    `## 3-Minute Live Demo Flow`,
    ...record.audit.stageDemoCoaching.threeMinuteFlow.map((s, idx) => `${idx + 1}. ${s}`),
  ];
  return lines.join('\n');
}

const SUGGESTED_FOLLOWUPS = [
  'Rewrite the core Gemini client snippet so it passes every Build with Gemini 4 prohibition check.',
  'Design a Decisions API gate they can add before their highest-risk user action.',
  'Write a crisp 180-second live demo script that proves all four hackathon tests on stage.',
];

export function EvaluationReportView({
  record,
  onBackToForm,
  onAppendFollowUp,
}: EvaluationReportViewProps) {
  const [copiedMd, setCopiedMd] = useState(false);
  const [copiedPatchIndex, setCopiedPatchIndex] = useState<number | null>(null);
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);

  const tierKey = record.decisions.verdictTier.choice;
  const tierInfo = VERDICT_TIER_LABELS[tierKey] ?? VERDICT_TIER_LABELS.other;

  const tierTextColor =
    tierInfo.tone === 'emerald'
      ? 'text-emerald-700'
      : tierInfo.tone === 'blue'
        ? 'text-blue-700'
        : tierInfo.tone === 'amber'
          ? 'text-amber-700'
          : tierInfo.tone === 'rose'
            ? 'text-rose-700'
            : 'text-slate-700';

  const handleCopyMarkdown = async () => {
    await navigator.clipboard.writeText(buildMarkdownReport(record));
    setCopiedMd(true);
    window.setTimeout(() => setCopiedMd(false), 1800);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeSlug = record.submission.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `verdict-${safeSlug || 'evaluation'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyPatch = async (idx: number, patch: string) => {
    await navigator.clipboard.writeText(patch);
    setCopiedPatchIndex(idx);
    window.setTimeout(() => setCopiedPatchIndex(null), 1800);
  };

  const submitFollowUp = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isAsking || !record.interactionId) return;
    setIsAsking(true);
    setFollowUpError(null);

    try {
      const resp = await fetch('/api/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previousInteractionId: record.interactionId,
          question: trimmed,
        }),
      });
      const data = (await resp.json()) as {
        interactionId?: string;
        answer?: string;
        error?: string;
      };
      if (!resp.ok || !data.answer) {
        throw new Error(data.error || 'Follow-up request failed.');
      }

      const now = new Date().toISOString();
      const newMessages: FollowUpMessage[] = [
        { id: `q-${Date.now()}`, role: 'judge', content: trimmed, timestamp: now },
        { id: `a-${Date.now() + 1}`, role: 'assistant', content: data.answer, timestamp: now },
      ];
      onAppendFollowUp(record.id, data.interactionId || record.interactionId, newMessages);
      setQuestion('');
    } catch (err: unknown) {
      setFollowUpError(err instanceof Error ? err.message : 'Follow-up query failed.');
    } finally {
      setIsAsking(false);
    }
  };

  const testAuditByKey = new Map(record.audit.fourTestsAudit.map((item) => [item.testKey, item]));

  return (
    <div className="space-y-8">
      {/* Top Action & Return Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            New Evaluation
          </button>
          <div className="text-xs text-slate-500 truncate">
            {record.submission.teamName || 'Independent'} · Evaluated{' '}
            {new Date(record.evaluatedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            ·{' '}
            <span className="font-mono tabular-nums">
              Decisions {record.latencyMs.decisions}ms / Audit {(record.latencyMs.audit / 1000).toFixed(1)}s
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedMd ? 'Copied Markdown' : 'Copy Markdown'}
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Executive Verdict Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {record.submission.projectName}
              </h1>
              <span className={`text-sm font-semibold ${tierTextColor}`}>
                {tierInfo.label}
              </span>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">
              {record.audit.executiveSummary}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>
                Target Role: <strong className="font-medium text-slate-700">{record.submission.targetPersona}</strong>
              </span>
              {record.submission.repoUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={record.submission.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    Repository <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
              {record.submission.demoUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={record.submission.demoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    Live Demo <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>
          </div>

          {/* Right Numeric Score Panel */}
          <div className="lg:col-span-4 lg:border-l lg:border-slate-200 lg:pl-6 grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-slate-500">Composite Score</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-4xl font-mono font-semibold tabular-nums text-slate-900">
                  {record.compositeScore}
                </span>
                <span className="text-sm font-mono text-slate-400">/100</span>
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Tier conf. {formatPercent(record.decisions.verdictTier.confidence)}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500">Decisions Gate</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                  {record.decisions.fourTests.filter((t) => t.passed).length}/4
                </span>
                <span className="text-xs text-slate-500">tests</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
                {record.decisions.bestPractices.filter((b) => b.passed).length}/5 checks ·{' '}
                {record.decisions.totalOutputTokens} out tok
              </div>
            </div>
          </div>
        </div>

        {record.decisions.verdictTier.needsHumanEscalation && (
          <div className="px-6 py-3.5 bg-amber-50/80 flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <strong className="font-semibold">Human Judge Review Recommended:</strong> Calibrated
              verdict confidence is{' '}
              <span className="font-mono tabular-nums">
                {formatPercent(record.decisions.verdictTier.confidence)}
              </span>{' '}
              or a critical safety/control boundary check flagged low probability. Verify live with
              the team before finalizing bracket placement.
            </div>
          </div>
        )}
      </section>

      {/* Section 1: Calibrated Idea Rating & Rubric Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Calibrated Rubrics (Decisions API Ordered Scores) */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-6 py-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                01. Calibrated Idea & Execution Rubrics
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Probability-weighted continuous scores from <span className="font-mono">gemini-decision-1</span> (0.00 to 4.00)
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {record.decisions.rubrics.map((rub) => {
              const barColor =
                rub.normalizedPercent >= 75
                  ? 'bg-emerald-600'
                  : rub.normalizedPercent >= 50
                    ? 'bg-blue-600'
                    : rub.normalizedPercent >= 30
                      ? 'bg-amber-600'
                      : 'bg-rose-600';

              return (
                <div key={rub.key} className="px-6 py-4 space-y-2">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-sm font-medium text-slate-900">{rub.label}</span>
                    <div className="flex items-baseline gap-3 font-mono tabular-nums shrink-0">
                      <span className="text-sm font-semibold text-slate-900">
                        {rub.score.toFixed(2)} / {rub.maxLevel}
                      </span>
                      <span className="text-xs text-slate-500">
                        {rub.normalizedPercent}% · conf {formatPercent(rub.confidence)}
                      </span>
                    </div>
                  </div>

                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${barColor} rounded-full transition-all`}
                      style={{ width: `${Math.max(3, rub.normalizedPercent)}%` }}
                    />
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Top calibrated band (Level {rub.topLevelIndex}): {rub.topLevelLabel}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Qualitative Idea Critique */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">02. Idea Rating & Positioning</h2>
            <p className="mt-0.5 text-xs text-slate-500">{record.audit.ideaRating.headline}</p>
          </div>

          <div className="p-6 space-y-4 text-sm">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1">Target User Clarity</div>
              <p className="text-slate-700 leading-relaxed">
                {record.audit.ideaRating.targetUserClarity}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500 mb-1">Market Differentiation</div>
              <p className="text-slate-700 leading-relaxed">
                {record.audit.ideaRating.marketDifferentiation}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500 mb-1">Judge Verdict on the Idea</div>
              <p className="text-slate-900 font-medium leading-relaxed">
                {record.audit.ideaRating.verdict}
              </p>
            </div>

            {record.audit.strengths.length > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-medium text-slate-500 mb-2">Standout Strengths</div>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {record.audit.strengths.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Section 2: Four Hackathon Tests Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            03. Four Hackathon Tests Audit
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Every strong Gemini 4 hackathon project must prove all four tests live during judging.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Hackathon Test</th>
                <th className="py-3 px-4 w-36 text-right">P(Pass)</th>
                <th className="py-3 px-4 w-28">Status</th>
                <th className="py-3 px-6">Cited Evidence & Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {record.decisions.fourTests.map((t) => {
                const finding = testAuditByKey.get(t.key);
                const status = finding?.status ?? (t.passed ? 'pass' : 'fail');
                return (
                  <tr key={t.key} className="align-top">
                    <td className="py-4 px-6 font-medium text-slate-900 w-64">
                      <div>{t.label}</div>
                      <div className="mt-1 text-xs font-mono tabular-nums text-slate-400">
                        Conf. {formatPercent(t.confidence)}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900">
                        {formatPercent(t.probability)}
                      </div>
                      <div className="mt-1.5 h-1.5 w-24 ml-auto bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            t.probability >= 0.7
                              ? 'bg-emerald-600'
                              : t.probability >= 0.45
                                ? 'bg-amber-500'
                                : 'bg-rose-600'
                          }`}
                          style={{ width: `${Math.max(4, Math.round(t.probability * 100))}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      {status === 'pass' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Pass
                        </span>
                      ) : status === 'partial' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Partial
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                          <XCircle className="w-3.5 h-3.5" />
                          Fail
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6 space-y-1.5">
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {finding?.evidence || 'Evaluated from submitted brief and artifacts.'}
                      </p>
                      {finding?.recommendation && (
                        <p className="text-xs text-slate-500">
                          <span className="font-medium text-slate-700">Next step:</span>{' '}
                          {finding.recommendation}
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Best Practices & Prohibitions Audit */}
      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            04. Build with Gemini 4 Best Practices & Prohibitions Audit
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Calibrated compliance gates paired with code-level findings and patch recommendations.
          </p>
        </div>

        {/* 5 Calibrated Compliance Checks Horizontal Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/50">
          {record.decisions.bestPractices.map((bp) => (
            <div key={bp.key} className="p-4">
              <div className="text-xs font-medium text-slate-600 leading-snug">{bp.label}</div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span
                  className={`text-sm font-semibold ${
                    bp.passed ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {bp.passed ? 'Compliant' : 'Flagged'}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  {formatPercent(bp.probability)}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Detailed Itemized Findings */}
        <div className="divide-y divide-slate-200">
          {record.audit.bestPracticeFindings.map((finding, idx) => (
            <div key={idx} className="p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {finding.severity === 'critical' ? (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  ) : finding.severity === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <h3 className="text-sm font-semibold text-slate-900">{finding.rule}</h3>
                </div>
                <span
                  className={`text-xs font-mono font-medium ${
                    finding.severity === 'critical'
                      ? 'text-rose-700'
                      : finding.severity === 'warning'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {finding.severity === 'critical'
                    ? 'Critical Violation'
                    : finding.severity === 'warning'
                      ? 'Warning'
                      : 'Verified Pass'}
                </span>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{finding.evidence}</p>
              <p className="text-xs text-slate-600">
                <strong className="font-semibold text-slate-800">Recommended Fix:</strong> {finding.fix}
              </p>

              {finding.codePatch && finding.codePatch.trim().length > 0 && (
                <div className="mt-2 border border-slate-200 rounded-md overflow-hidden">
                  <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-mono text-slate-500">Suggested Gemini 4 Patch</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyPatch(idx, finding.codePatch!)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {copiedPatchIndex === idx ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3.5 text-xs font-mono text-slate-800 bg-white overflow-x-auto leading-relaxed">
                    <code>{finding.codePatch}</code>
                  </pre>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Model Stack Alignment & 3-Minute Stage Coaching */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              05. Model & Agent Stack Assessment
            </h2>
          </div>
          <div className="p-6 space-y-4 text-sm">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1">
                Detected Models / SDKs
              </div>
              <div className="text-xs font-mono text-slate-800">
                {record.audit.modelStackAssessment.detectedModels.join(' · ') || 'None detected'}
              </div>
            </div>
            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500 mb-1">Toolkit Alignment</div>
              <p className="text-slate-700 leading-relaxed">
                {record.audit.modelStackAssessment.alignmentSummary}
              </p>
            </div>
            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500 mb-1">
                Recommended Multi-Model Loop
              </div>
              <p className="text-slate-800 leading-relaxed">
                {record.audit.modelStackAssessment.recommendedArchitecture}
              </p>
            </div>
          </div>
        </section>

        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              06. 3-Minute Stage Demo & Judge Q&A
            </h2>
          </div>
          <div className="p-6 space-y-5 text-sm">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">
                Recommended Live Demo Flow
              </div>
              <ol className="space-y-2 text-slate-700">
                {record.audit.stageDemoCoaching.threeMinuteFlow.map((beat, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="text-xs font-mono tabular-nums text-slate-400 mt-0.5 shrink-0">
                      0{idx + 1}.
                    </span>
                    <span className="leading-relaxed">{beat}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500 mb-2">
                Anticipated Judge Questions
              </div>
              <ul className="space-y-2 text-slate-700">
                {record.audit.stageDemoCoaching.anticipatedJudgeQuestions.map((q, idx) => (
                  <li key={idx} className="text-sm leading-relaxed">
                    — {q}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* Section 5: Stateful Judge Follow-Up Console (previous_interaction_id) */}
      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            07. Follow-Up Judge Inquiry
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Chained directly to this artifact evaluation via stateful Interactions API context.
          </p>
        </div>

        <div className="p-6 space-y-4">
          {record.followUps.length > 0 && (
            <div className="space-y-4 pb-2">
              {record.followUps.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-4 rounded-md border ${
                    msg.role === 'judge'
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="text-xs font-medium text-slate-500 mb-1.5">
                    {msg.role === 'judge' ? 'Judge Question' : 'Gemini 4 Hydrogen Response'}
                  </div>
                  <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-sans">
                    {msg.content}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {SUGGESTED_FOLLOWUPS.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isAsking}
                onClick={() => void submitFollowUp(prompt)}
                className="px-3 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors text-left cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          {followUpError && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
              {followUpError}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitFollowUp(question);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={isAsking}
              placeholder="Ask a follow-up about this team's architecture, code patches, or judging score..."
              className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="submit"
              disabled={isAsking || !question.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAsking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analyzing
                </>
              ) : (
                <>
                  Ask Follow-Up
                  <Send className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
