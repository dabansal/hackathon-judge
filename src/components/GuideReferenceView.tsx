import {
  FOUR_HACKATHON_TESTS,
  MODEL_TOOLKIT_TABLE,
  PROHIBITIONS_LIST,
} from '../data/guideReference.ts';

export function GuideReferenceView() {
  return (
    <div className="space-y-8 max-w-5xl">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Build with Gemini 4 — Evaluation Standard
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl leading-relaxed">
          Every artifact submitted to Verdict is evaluated directly against the November 2026 Build
          with Gemini 4 hackathon builder guide: the four live judging tests, model toolkit
          alignment, and mandatory API and safety boundaries.
        </p>
      </div>

      {/* Four Hackathon Tests */}
      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            01. The Four Hackathon Tests
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Judges score live working software rather than slide decks. Strong entries prove all four tests end-to-end.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {FOUR_HACKATHON_TESTS.slice(0, 2).map((test) => (
            <div key={test.key} className="p-6">
              <div className="text-xs font-mono text-blue-700 font-semibold">{test.index}</div>
              <h3 className="mt-1 text-sm font-semibold text-slate-900">{test.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{test.description}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {FOUR_HACKATHON_TESTS.slice(2, 4).map((test) => (
            <div key={test.key} className="p-6">
              <div className="text-xs font-mono text-blue-700 font-semibold">{test.index}</div>
              <h3 className="mt-1 text-sm font-semibold text-slate-900">{test.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{test.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Model & Agent Toolkit Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            02. Verified Model & Agent Toolkit
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Winning teams combine two or three specialized models in one loop instead of relying on retired model IDs.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Role in App</th>
                <th className="py-3 px-4">Model / Agent</th>
                <th className="py-3 px-4">Verified Identifier</th>
                <th className="py-3 px-6">When to Use</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {MODEL_TOOLKIT_TABLE.map((row) => (
                <tr key={row.modelId} className="align-top">
                  <td className="py-3.5 px-6 font-medium text-slate-900 whitespace-nowrap">
                    {row.job}
                  </td>
                  <td className="py-3.5 px-4 text-slate-800 whitespace-nowrap">
                    <div>{row.model}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{row.thinkingAndContext}</div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-blue-800 whitespace-nowrap">
                    {row.modelId}
                  </td>
                  <td className="py-3.5 px-6 text-xs text-slate-600 leading-relaxed">
                    {row.whenToUse}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Prohibitions & Safety Boundaries */}
      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            03. Mandatory Prohibitions & Safety Boundaries
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Violations detected in submitted code or workflows trigger automated penalty flags during evaluation.
          </p>
        </div>

        <ul className="divide-y divide-slate-100">
          {PROHIBITIONS_LIST.map((item, idx) => (
            <li key={item.id} className="px-6 py-4 flex items-start gap-4">
              <span className="text-xs font-mono tabular-nums text-rose-700 font-semibold mt-0.5 shrink-0">
                0{idx + 1}.
              </span>
              <div>
                <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
