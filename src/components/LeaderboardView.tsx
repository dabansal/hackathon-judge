import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Plus, Search, Trash2 } from 'lucide-react';
import { VERDICT_TIER_LABELS } from '../data/guideReference.ts';
import type { EvaluationRecord } from '../types/evaluation.ts';

interface LeaderboardViewProps {
  evaluations: EvaluationRecord[];
  onOpenEvaluation: (id: string) => void;
  onDeleteEvaluation: (id: string) => void;
  onStartNewEvaluation: () => void;
  onCompareSelected: (ids: string[]) => void;
}

type SortField = 'compositeScore' | 'idea' | 'bestPractices' | 'evaluatedAt';

export function LeaderboardView({
  evaluations,
  onOpenEvaluation,
  onDeleteEvaluation,
  onStartNewEvaluation,
  onCompareSelected,
}: LeaderboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('compositeScore');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const toggleCompareId = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluations
      .filter((ev) => {
        if (tierFilter !== 'all' && ev.decisions.verdictTier.choice !== tierFilter) {
          return false;
        }
        if (!q) return true;
        return (
          ev.submission.projectName.toLowerCase().includes(q) ||
          ev.submission.teamName.toLowerCase().includes(q) ||
          ev.submission.targetPersona.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === 'compositeScore') {
          cmp = a.compositeScore - b.compositeScore;
        } else if (sortField === 'idea') {
          const aIdea = a.decisions.rubrics.find((r) => r.key === 'rubric_idea_originality')?.score ?? 0;
          const bIdea = b.decisions.rubrics.find((r) => r.key === 'rubric_idea_originality')?.score ?? 0;
          cmp = aIdea - bIdea;
        } else if (sortField === 'bestPractices') {
          const aBp = a.decisions.rubrics.find((r) => r.key === 'rubric_best_practices')?.score ?? 0;
          const bBp = b.decisions.rubrics.find((r) => r.key === 'rubric_best_practices')?.score ?? 0;
          cmp = aBp - bBp;
        } else {
          cmp = new Date(a.evaluatedAt).getTime() - new Date(b.evaluatedAt).getTime();
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [evaluations, searchQuery, tierFilter, sortField, sortAsc]);

  const handleExportCsv = () => {
    const headers = [
      'Project Name',
      'Team',
      'Target Persona',
      'Composite Score',
      'Verdict Tier',
      'Tier Confidence',
      'Tests Passed',
      'Idea Rubric (0-4)',
      'Technical Rubric (0-4)',
      'Best Practices Rubric (0-4)',
      'Demo Impact Rubric (0-4)',
      'Evaluated At',
    ];
    const rows = filtered.map((ev) => {
      const getRub = (k: string) =>
        (ev.decisions.rubrics.find((r) => r.key === k)?.score ?? 0).toFixed(2);
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      return [
        esc(ev.submission.projectName),
        esc(ev.submission.teamName || ''),
        esc(ev.submission.targetPersona),
        String(ev.compositeScore),
        esc(VERDICT_TIER_LABELS[ev.decisions.verdictTier.choice]?.label ?? ev.decisions.verdictTier.choice),
        ev.decisions.verdictTier.confidence.toFixed(2),
        `${ev.decisions.fourTests.filter((t) => t.passed).length}/4`,
        getRub('rubric_idea_originality'),
        getRub('rubric_technical_depth'),
        getRub('rubric_best_practices'),
        getRub('rubric_demo_impact'),
        ev.evaluatedAt,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `verdict-hackathon-leaderboard.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (evaluations.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center max-w-xl mx-auto my-8">
        <h2 className="text-lg font-semibold text-slate-900">No submissions evaluated yet</h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Evaluate participant code, screenshots, or demo clips to populate the ranked leaderboard
          with calibrated Decisions API scores and compliance verdicts.
        </p>
        <button
          type="button"
          onClick={onStartNewEvaluation}
          className="mt-6 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Evaluate First Submission
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Hackathon Leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ranked submissions scored with calibrated <span className="font-mono text-slate-700">gemini-decision-1</span> rubrics.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedIds.length >= 2 && (
            <button
              type="button"
              onClick={() => onCompareSelected(selectedIds)}
              className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Compare Selected ({selectedIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by project, team, or role..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {[
            { id: 'all', label: 'All Tiers' },
            { id: 'finalist_contender', label: 'Finalists' },
            { id: 'strong_submission', label: 'Strong' },
            { id: 'needs_revision', label: 'Needs Revision' },
            { id: 'disqualified_risk', label: 'Compliance Risk' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTierFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tierFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* High-Density Data Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 pl-4 pr-2 w-10">
                  <span className="sr-only">Compare</span>
                </th>
                <th className="py-3 px-4">Project & Role</th>
                <th className="py-3 px-4">Verdict Tier</th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('compositeScore')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Score
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">4 Tests</th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('idea')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Idea
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('bestPractices')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Best Prac.
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 pl-4 pr-5 text-right w-24">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((ev) => {
                const tierMeta =
                  VERDICT_TIER_LABELS[ev.decisions.verdictTier.choice] ?? VERDICT_TIER_LABELS.other;
                const ideaRub = ev.decisions.rubrics.find((r) => r.key === 'rubric_idea_originality');
                const bpRub = ev.decisions.rubrics.find((r) => r.key === 'rubric_best_practices');
                const passedTests = ev.decisions.fourTests.filter((t) => t.passed).length;
                const isChecked = selectedIds.includes(ev.id);

                const tierToneClass =
                  tierMeta.tone === 'emerald'
                    ? 'text-emerald-700'
                    : tierMeta.tone === 'blue'
                      ? 'text-blue-700'
                      : tierMeta.tone === 'amber'
                        ? 'text-amber-700'
                        : tierMeta.tone === 'rose'
                          ? 'text-rose-700'
                          : 'text-slate-600';

                return (
                  <tr
                    key={ev.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3.5 pl-4 pr-2 align-middle">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleCompareId(ev.id)}
                        aria-label={`Select ${ev.submission.projectName} for comparison`}
                        className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
                      />
                    </td>
                    <td className="py-3.5 px-4 align-middle">
                      <button
                        type="button"
                        onClick={() => onOpenEvaluation(ev.id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                          {ev.submission.projectName}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 max-w-md truncate">
                          {ev.submission.teamName || 'Independent'} · {ev.submission.targetPersona}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                      <div className={`text-xs font-semibold ${tierToneClass}`}>
                        {tierMeta.label}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-400">
                        Conf. {Math.round(ev.decisions.verdictTier.confidence * 100)}%
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-middle text-right font-mono font-semibold tabular-nums text-slate-900">
                      {ev.compositeScore}
                    </td>
                    <td className="py-3.5 px-4 align-middle text-right font-mono tabular-nums text-slate-700">
                      {passedTests}/4
                    </td>
                    <td className="py-3.5 px-4 align-middle text-right font-mono tabular-nums text-slate-700">
                      {(ideaRub?.score ?? 0).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 align-middle text-right font-mono tabular-nums text-slate-700">
                      {(bpRub?.score ?? 0).toFixed(2)}
                    </td>
                    <td className="py-3.5 pl-4 pr-5 align-middle text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenEvaluation(ev.id)}
                          className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEvaluation(ev.id)}
                          aria-label={`Remove ${ev.submission.projectName}`}
                          className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
