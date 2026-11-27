import {
  BookOpen,
  ClipboardCheck,
  Columns3,
  LayoutList,
  Plus,
} from 'lucide-react';
import type { EvaluationRecord } from '../types/evaluation.ts';

export type WorkspaceTab = 'evaluate' | 'leaderboard' | 'compare' | 'guide';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  evaluations: EvaluationRecord[];
  activeEvaluationId: string | null;
  onOpenEvaluation: (id: string) => void;
  onStartNewEvaluation: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: typeof ClipboardCheck }> = [
  { id: 'evaluate', label: 'Evaluate', icon: ClipboardCheck },
  { id: 'leaderboard', label: 'Leaderboard', icon: LayoutList },
  { id: 'compare', label: 'Compare Ideas', icon: Columns3 },
  { id: 'guide', label: 'Builder Guide', icon: BookOpen },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  evaluations,
  activeEvaluationId,
  onOpenEvaluation,
  onStartNewEvaluation,
}: SidebarProps) {
  return (
    <aside className="w-full lg:w-[252px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
        <button
          type="button"
          onClick={() => onSelectTab('evaluate')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Verdict
        </button>
        <button
          type="button"
          onClick={onStartNewEvaluation}
          className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New
        </button>
      </div>

      <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible border-b lg:border-b-0 border-slate-200">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex items-center justify-between gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`w-4 h-4 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                {item.label}
              </span>
              {item.id === 'leaderboard' && evaluations.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {evaluations.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="hidden lg:flex flex-col flex-1 min-h-0 border-t border-slate-200">
        <div className="px-5 pt-4 pb-2 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Recent Evaluations</span>
          {evaluations.length > 0 && (
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {evaluations.length}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-4">
          {evaluations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-slate-400 leading-relaxed">
              Evaluated submissions appear here for instant review and comparison.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {evaluations.slice(0, 12).map((ev) => {
                const isSelected = activeTab === 'evaluate' && activeEvaluationId === ev.id;
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => onOpenEvaluation(ev.id)}
                      className={`w-full text-left px-2.5 py-2.5 rounded-md transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-sm font-medium truncate ${
                            isSelected ? 'text-blue-800' : 'text-slate-800'
                          }`}
                        >
                          {ev.submission.projectName}
                        </span>
                        <span className="text-xs font-mono font-semibold tabular-nums text-slate-900 shrink-0">
                          {ev.compositeScore}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 truncate">
                        {ev.submission.teamName || 'Independent'}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
