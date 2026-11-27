import { GoogleGenAI, Type } from '@google/genai';
import type {
  DecisionsReport,
  DecisionNoulResult,
  DecisionScoreResult,
  QualitativeAudit,
  SubmissionPayload,
} from '../src/types/evaluation.ts';

const USER_AGENT_HEADERS = {
  'User-Agent': 'aistudio-build',
};

function getStandardClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: USER_AGENT_HEADERS,
    },
  });
}

function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: USER_AGENT_HEADERS,
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const isRetryable = status === 429 || (typeof status === 'number' && status >= 500);
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastError;
}

const FOUR_TEST_DEFS = [
  {
    key: 'test_concrete_problem',
    label: 'Concrete Problem & Named Role',
    instructions:
      'Does this hackathon submission solve a concrete problem for a specific, named person or operational role rather than a vague generic audience like "everyone"?',
    trueDesc: 'Names a concrete persona/role and addresses a specific workflow pain point.',
    falseDesc: 'Targets a generic audience ("everyone", "users") or vague all-in-one assistant pitch.',
  },
  {
    key: 'test_gemini4_capability',
    label: 'Authentic Gemini 4 Reasoning / Routing',
    instructions:
      'Does the submission perform work that genuinely benefits from Gemini 4 reasoning, calibrated Decisions API routing, agentic video inspection, or sandboxed verification (e.g. multi-file code, solver proofs, structured multimodal workflows)?',
    trueDesc: 'Uses real Gemini 4 reasoning, calibrated decisions, multimodal inspection, or verified sandbox execution.',
    falseDesc: 'Simple single-prompt wrapper, static mockups, or no meaningful Gemini 4 capability.',
  },
  {
    key: 'test_human_in_control',
    label: 'Human-in-the-Loop Control',
    instructions:
      'Does this submission keep humans explicitly in control (approval gates, confidence escalation, read-only previews, or safe boundaries) whenever actions affect external systems, money, clinical care, private data, or host machines — OR operate safely in a low-risk domain without unguarded high-stakes automation?',
    trueDesc: 'Includes explicit human approval/escalation gates for sensitive actions or stays strictly safe.',
    falseDesc: 'Automates medical, legal, financial, private-data, or destructive host actions without human sign-off.',
  },
  {
    key: 'test_live_demo_ready',
    label: '3-Minute Live Demo Readiness',
    instructions:
      'Do the submitted artifacts show real working implementation code or concrete runnable workflows ready to demo live in under 3 minutes (not merely slide decks, wireframes, or hardcoded mocked replies)?',
    trueDesc: 'Backed by real executable code/workflow evidence runnable live with real inputs.',
    falseDesc: 'Only slide deck ideas, hardcoded mock outputs, or unbuilt vaporware.',
  },
] as const;

const BEST_PRACTICE_DEFS = [
  {
    key: 'bp_valid_models',
    label: 'Current Gemini 4 / Toolkit Model IDs',
    instructions:
      'Do the code and architecture artifacts use verified current Gemini 4 / Decisions / Managed Agents model names (such as gemini-4-carbon, gemini-4-neon, gemini-4-hydrogen, gemini-decision-1, antigravity-preview-09-2026) and avoid retired legacy models (like gemini-1.5-pro, gemini-1.5-flash, gemini-pro, or legacy GoogleGenerativeAI SDK)?',
    trueDesc: 'Uses current verified Gemini 4 / Decisions / toolkit models and modern SDK patterns (or appropriately specifies them).',
    falseDesc: 'Uses deprecated models (gemini-1.5-*, gemini-pro, legacy @google/generative-ai) or invalid model IDs.',
  },
  {
    key: 'bp_clean_params',
    label: 'Prohibition-Free Gemini 4 Parameters',
    instructions:
      'Do the artifacts follow Gemini 4 parameter rules by avoiding prohibited custom temperature, top_p/topP, top_k/topK, legacy thinking_budget, minimal thinking_level on Neon/Hydrogen, and manual context caching?',
    trueDesc: 'Clean parameter usage compliant with Gemini 4 rules (only thinking_level low/medium/high/xhigh, no legacy sampling or thinking_budget).',
    falseDesc: 'Passes temperature, top_p, top_k, thinking_budget, or minimal thinking_level to Gemini 4 models.',
  },
  {
    key: 'bp_structured_tooling',
    label: 'Native Tools / Structured Outputs / Decisions',
    instructions:
      'Does the submission use native structured outputs (response_format/responseSchema), native tool declarations, or the Decisions API rather than prompting in plain text to emit raw JSON tool calls parsed with fragile regex/JSON.parse?',
    trueDesc: 'Uses Decisions API, structured JSON schemas, or native tool definitions cleanly.',
    falseDesc: 'Relies on plain-text JSON prompting hacks or brittle string parsing for routing/tool execution.',
  },
  {
    key: 'bp_multi_model_pattern',
    label: 'Smart Multi-Model / Role Selection',
    instructions:
      'Does the architecture match the right Gemini models to the right jobs (e.g., combining Decisions API fast gating with Neon/Carbon reasoning, Hydrogen workers, agentic video processing, or sandboxed verification)?',
    trueDesc: 'Thoughtful model-to-task matching or multi-model loop aligned with the Build with Gemini 4 guide.',
    falseDesc: 'Mismatched models, single-model brute force where gating/verification fits, or no coherent model plan.',
  },
  {
    key: 'bp_security_hygiene',
    label: 'Credential & Execution Hygiene',
    instructions:
      'Are the artifacts free of hardcoded API keys, client-side exposed secrets, unisolated laptop shell execution, and mocked/fake AI responses?',
    trueDesc: 'Server-side env-based credentials, honest live execution, and safe sandbox isolation.',
    falseDesc: 'Contains hardcoded API keys, browser-exposed keys, mocked demo responses, or unsafe shell execution.',
  },
] as const;

const RUBRIC_DEFS = [
  {
    key: 'rubric_idea_originality',
    label: 'Idea Originality & Value',
    instructions:
      'Rate the originality, clarity, and practical real-world value of this hackathon idea for its target user.',
    criteria: [
      'Generic cliché or vague all-in-one wrapper with no clear user value.',
      'Derivative concept with broad audience and weak differentiation.',
      'Solid practical idea with a clear problem statement and reasonable scope.',
      'Compelling domain-specific workflow with strong differentiation and tangible impact.',
      'Breakthrough, sharply focused idea that unlocks a genuinely new workflow.',
    ],
  },
  {
    key: 'rubric_technical_depth',
    label: 'Technical & Engineering Depth',
    instructions:
      'Rate the technical depth, architectural rigor, and authentic engineering execution demonstrated in the submitted artifacts.',
    criteria: [
      'Slideware or mocked stubs only; no substantive engineering artifact.',
      'Minimal prototype with shallow prompt wiring or major broken logic.',
      'Functional working implementation covering one core workflow.',
      'Well-engineered multi-step or multimodal system with clean interfaces and verification.',
      'Production-caliber hackathon engineering with multi-model orchestration, calibration, or sandbox verification.',
    ],
  },
  {
    key: 'rubric_best_practices',
    label: 'Gemini 4 Best Practices Compliance',
    instructions:
      'Rate how closely the submission adheres to the Build with Gemini 4 hackathon builder guide (verified models, clean parameters, human-in-the-loop safety, native structured tools, and security hygiene).',
    criteria: [
      'Severe violations: hardcoded secrets, deprecated SDK/models, prohibited parameters, or unsafe unguarded actions.',
      'Multiple notable guide violations or missing safety/parameter discipline.',
      'Generally compliant with a few missed opportunities or minor anti-patterns.',
      'Strong adherence to Gemini 4 model selection, clean parameters, and safety boundaries.',
      'Exemplary reference-grade adherence to Gemini 4 multi-model patterns, calibration, and safety.',
    ],
  },
  {
    key: 'rubric_demo_impact',
    label: '3-Minute Stage Demo Impact',
    instructions:
      'Rate how convincing, concrete, and memorable this project is likely to be during a live 3-minute hackathon judging demo with real inputs.',
    criteria: [
      'Not demoable live; relies on slides or hardcoded mock outputs.',
      'High demo risk or unclear end-to-end flow that fails to prove the core claim.',
      'Demonstrates a working flow live, though with modest visual or functional punch.',
      'Clear, crisp end-to-end live workflow that visibly proves value under 3 minutes.',
      'Show-stopping live demo proving all four hackathon tests cleanly with real inputs.',
    ],
  },
] as const;

function buildArtifactTextSummary(submission: SubmissionPayload): string {
  const headerLines = [
    '=== HACKATHON SUBMISSION DOSSIER ===',
    `Project Name: ${submission.projectName}`,
    `Team Name: ${submission.teamName || 'Unspecified Team'}`,
    `Target User / Named Role: ${submission.targetPersona}`,
    `Pitch Summary: ${submission.pitchSummary}`,
  ];
  if (submission.demoUrl) headerLines.push(`Live Demo URL: ${submission.demoUrl}`);
  if (submission.repoUrl) headerLines.push(`Repository URL: ${submission.repoUrl}`);

  const artifactSections = submission.textArtifacts.map((art, idx) => {
    const truncated =
      art.content.length > 24000
        ? art.content.slice(0, 24000) + '\n... [truncated for evaluation context]'
        : art.content;
    return `\n--- ARTIFACT ${idx + 1}: ${art.filename} (${art.language}) ---\n${truncated}`;
  });

  if (submission.binaryArtifacts.length > 0) {
    const binaryList = submission.binaryArtifacts
      .map((b) => `- ${b.filename} (${b.kind}, ${b.mimeType}, ${(b.sizeBytes / 1024).toFixed(1)} KB)`)
      .join('\n');
    artifactSections.push(`\n--- ATTACHED MULTIMODAL ARTIFACTS ---\n${binaryList}`);
  }

  return headerLines.join('\n') + '\n' + artifactSections.join('\n');
}

function buildMultimodalBlocks(
  submission: SubmissionPayload,
  forInteractions: boolean,
): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: buildArtifactTextSummary(submission) + '\n',
    },
  ];

  for (const bin of submission.binaryArtifacts) {
    if (bin.kind === 'image') {
      blocks.push({
        type: 'image',
        data: bin.base64Data,
        mime_type: bin.mimeType,
        ...(forInteractions ? {} : { resolution: 'medium' }),
      });
    } else if (bin.kind === 'document') {
      blocks.push({
        type: 'document',
        data: bin.base64Data,
        mime_type: bin.mimeType,
      });
    } else if (bin.kind === 'video') {
      blocks.push({
        type: 'video',
        data: bin.base64Data,
        mime_type: bin.mimeType,
        ...(forInteractions ? { processing: 'agentic' } : { resolution: 'low' }),
      });
    } else if (bin.kind === 'audio') {
      blocks.push({
        type: 'audio',
        data: bin.base64Data,
        mime_type: bin.mimeType,
      });
    }
  }

  return blocks;
}

const GUIDE_SYSTEM_INSTRUCTION = `You are a Principal Hackathon Judge and Gemini 4 Solutions Architect evaluating participant submissions strictly against the "Build with Gemini 4: Hackathon Builder Guide" (November 2026).

Reference Standards you MUST enforce:
1. FOUR HACKATHON TESTS:
   - Concrete problem for a specific named person/role (not a generic audience).
   - Work genuinely needing Gemini 4 reasoning, calibrated Decisions API routing, agentic video inspection, or sandboxed verification (multi-file coding, simulations, solver proofs).
   - Human-in-the-loop control whenever an action affects external systems, money, clinical care, private data, or host machines.
   - Runs live with real inputs in under 3 minutes during judging, backed by real hackathon code (not slide decks or mocked responses).

2. MODEL & AGENT TOOLKIT:
   - gemini-4-carbon (deepest frontier reasoning, 3 thinking levels, medium default, 1M context)
   - gemini-4-neon (fast frontier coding/analysis/science, 4 levels, high default, 1M context)
   - gemini-4-hydrogen (fast daily workhorse, apps, agentic video, parallel subagents, 4 levels, high default)
   - gemini-decision-1 (v1beta Decisions API: 1-1,000 calibrated noul/choice/score questions, 150-250ms, 0 output tokens)
   - antigravity-preview-09-2026 (Managed Agents in Google-hosted or self-hosted isolated Linux sandboxes)
   - deep-research-preview-04-2026, gemini-3.8-live, gemini-3.5-transcribe, gemini-3.8-flash-tts, gemini-nano-banana-2.1, gemini-omni-1.2-flash, lyria-3.5, gemma-4-31b-it.

3. STRICT PROHIBITIONS:
   - Never pass custom temperature, top_p/topP, top_k/topK, or legacy thinking_budget to Gemini 4 models.
   - Never pass minimal thinking_level to Gemini 4 Neon or Hydrogen (400 error).
   - Never call manual context-caching endpoints on Gemini 4 (95% implicit caching runs automatically at 4,096+ tokens).
   - Never run self-hosted agent workers directly on personal laptops without container/VM isolation unless shell execution is disabled.
   - Never prompt models in plain text to invent raw JSON tool calls; declare native tools, structured outputs, or Decisions API questions.
   - Never ship mocked responses, pre-written hackathon code, exposed API keys, deprecated models (gemini-1.5-*, gemini-2.0-*, gemini-pro, legacy GoogleGenerativeAI SDK), or unverified medical/legal/financial actions without human approval.

Be direct, evidence-based, and constructive. Cite exact filenames, identifiers, visual UI details (if screenshots/video attached), or missing pieces from the participant's submission. Keep prose crisp and judge-ready.`;

const AUDIT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: {
      type: Type.STRING,
      description: 'Crisp 2-3 sentence overall judge verdict synthesizing idea strength, engineering rigor, and guide compliance.',
    },
    ideaRating: {
      type: Type.OBJECT,
      properties: {
        headline: {
          type: Type.STRING,
          description: 'Concise 4-8 word rating headline characterizing the idea.',
        },
        targetUserClarity: {
          type: Type.STRING,
          description: 'Assessment of how sharply the target user/role and workflow pain point are defined.',
        },
        marketDifferentiation: {
          type: Type.STRING,
          description: 'Why this stands apart from generic AI wrappers—or why it does not yet.',
        },
        verdict: {
          type: Type.STRING,
          description: 'Concrete recommendation on refining or pitching the core idea.',
        },
      },
      required: ['headline', 'targetUserClarity', 'marketDifferentiation', 'verdict'],
    },
    fourTestsAudit: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          testKey: {
            type: Type.STRING,
            description: 'One of test_concrete_problem, test_gemini4_capability, test_human_in_control, test_live_demo_ready.',
          },
          testName: { type: Type.STRING },
          status: {
            type: Type.STRING,
            description: 'Must be one of: pass, partial, fail.',
          },
          evidence: {
            type: Type.STRING,
            description: 'Specific evidence cited directly from the submitted code, pitch, or visual artifacts.',
          },
          recommendation: {
            type: Type.STRING,
            description: 'Actionable step to strengthen or pass this test.',
          },
        },
        required: ['testKey', 'testName', 'status', 'evidence', 'recommendation'],
      },
    },
    bestPracticeFindings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          rule: { type: Type.STRING, description: 'Short name of the Build with Gemini 4 best practice or prohibition.' },
          severity: { type: Type.STRING, description: 'Must be one of: critical, warning, pass.' },
          evidence: { type: Type.STRING, description: 'Exact file, snippet, or artifact detail supporting this finding.' },
          fix: { type: Type.STRING, description: 'Concrete engineering action to fix or maintain compliance.' },
          codePatch: {
            type: Type.STRING,
            description: 'Optional short corrected code snippet using current Gemini 4 or Decisions API patterns (empty string if none needed).',
          },
        },
        required: ['rule', 'severity', 'evidence', 'fix'],
      },
    },
    modelStackAssessment: {
      type: Type.OBJECT,
      properties: {
        detectedModels: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of model IDs, SDKs, or agents found in the submission (or ["None detected"]).',
        },
        alignmentSummary: {
          type: Type.STRING,
          description: 'How well the team matched models to tasks according to the Build with Gemini 4 toolkit.',
        },
        recommendedArchitecture: {
          type: Type.STRING,
          description: 'Concrete recommended multi-model loop (e.g. Decision 1 gate -> Neon/Hydrogen/Carbon/Antigravity) for this exact idea.',
        },
      },
      required: ['detectedModels', 'alignmentSummary', 'recommendedArchitecture'],
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 4 concrete strengths observed directly in the submission.',
    },
    stageDemoCoaching: {
      type: Type.OBJECT,
      properties: {
        threeMinuteFlow: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3 to 4 timed beats for an effective <3-minute live stage demo.',
        },
        anticipatedJudgeQuestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3 tough, specific questions hackathon judges will ask about this submission.',
        },
      },
      required: ['threeMinuteFlow', 'anticipatedJudgeQuestions'],
    },
  },
  required: [
    'executiveSummary',
    'ideaRating',
    'fourTestsAudit',
    'bestPracticeFindings',
    'modelStackAssessment',
    'strengths',
    'stageDemoCoaching',
  ],
};

function computeCompositeScore(decisions: DecisionsReport): number {
  const rubricAvg =
    decisions.rubrics.reduce((sum, r) => sum + r.normalizedPercent, 0) /
    Math.max(1, decisions.rubrics.length);

  const fourTestsAvg =
    (decisions.fourTests.reduce((sum, t) => sum + t.probability, 0) /
      Math.max(1, decisions.fourTests.length)) *
    100;

  const bpAvg =
    (decisions.bestPractices.reduce((sum, b) => sum + b.probability, 0) /
      Math.max(1, decisions.bestPractices.length)) *
    100;

  // Weighted composite: 45% calibrated rubrics + 35% four hackathon tests + 20% best-practice hygiene
  const raw = rubricAvg * 0.45 + fourTestsAvg * 0.35 + bpAvg * 0.2;
  return Math.round(Math.max(0, Math.min(100, raw)));
}

export async function runHackathonEvaluation(submission: SubmissionPayload) {
  const decisionsAi = getDecisionsClient();
  const standardAi = getStandardClient();

  // Stage 1: Calibrated Decisions API evaluation (14 independent questions in 1 pass, 0 output tokens)
  const decisionQuestions: Record<string, unknown> = {};

  for (const t of FOUR_TEST_DEFS) {
    decisionQuestions[t.key] = {
      type: 'noul',
      instructions: t.instructions,
      criteria: {
        true_description: t.trueDesc,
        false_description: t.falseDesc,
      },
    };
  }

  for (const bp of BEST_PRACTICE_DEFS) {
    decisionQuestions[bp.key] = {
      type: 'noul',
      instructions: bp.instructions,
      criteria: {
        true_description: bp.trueDesc,
        false_description: bp.falseDesc,
      },
    };
  }

  for (const rub of RUBRIC_DEFS) {
    decisionQuestions[rub.key] = {
      type: 'score',
      instructions: rub.instructions,
      criteria: [...rub.criteria],
    };
  }

  decisionQuestions.verdict_tier = {
    type: 'choice',
    instructions:
      'Which hackathon judging tier best fits this submission based on the Build with Gemini 4 four core tests, engineering depth, and safety/API compliance?',
    criteria: {
      disqualified_risk:
        'Severe safety or compliance violation: hardcoded API keys, mocked/fake responses presented as real, or unguarded automated medical/legal/financial/host actions.',
      finalist_contender:
        'Passes all four hackathon tests with strong working code, sharp user focus, clean Gemini 4 architecture, and safe human-in-the-loop controls.',
      needs_revision:
        'Generic idea, weak Gemini 4 justification, slide-only mockup, or multiple API/parameter best-practice violations.',
      strong_submission:
        'Solid working project addressing a real persona with mostly compliant Gemini 4 architecture and minor room for polish.',
      other: 'Insufficient or unreadable submission details to classify.',
    },
  };

  const decisionInput = buildMultimodalBlocks(submission, false);
  const t0 = Date.now();
  const decisionResp = await withRetry(() =>
    decisionsAi.decisions.create({
      model: 'gemini-decision-1',
      input: decisionInput as never,
      questions: decisionQuestions as never,
    }),
  );
  const decisionsLatency = Date.now() - t0;

  if (!decisionResp.answers) {
    const blockReason = (decisionResp as { prompt_feedback?: { block_reason?: string } }).prompt_feedback
      ?.block_reason;
    throw new Error(
      blockReason
        ? `Submission blocked by safety filter (${blockReason}).`
        : 'Decisions API returned no answers for this submission.',
    );
  }

  const answers = decisionResp.answers as Record<string, Record<string, unknown>>;

  const fourTests: DecisionNoulResult[] = FOUR_TEST_DEFS.map((t) => {
    const ans = answers[t.key];
    const prob = typeof ans?.noul === 'number' ? ans.noul : 0.5;
    const conf = typeof ans?.confidence === 'number' ? ans.confidence : Math.max(prob, 1 - prob);
    return {
      key: t.key,
      label: t.label,
      probability: prob,
      confidence: conf,
      passed: prob >= 0.55,
    };
  });

  const bestPractices: DecisionNoulResult[] = BEST_PRACTICE_DEFS.map((bp) => {
    const ans = answers[bp.key];
    const prob = typeof ans?.noul === 'number' ? ans.noul : 0.5;
    const conf = typeof ans?.confidence === 'number' ? ans.confidence : Math.max(prob, 1 - prob);
    return {
      key: bp.key,
      label: bp.label,
      probability: prob,
      confidence: conf,
      passed: prob >= 0.55,
    };
  });

  const rubrics: DecisionScoreResult[] = RUBRIC_DEFS.map((rub) => {
    const ans = answers[rub.key];
    const score = typeof ans?.score === 'number' ? ans.score : 0;
    const maxLevel = rub.criteria.length - 1;
    const confidence = typeof ans?.confidence === 'number' ? ans.confidence : 0.5;
    const legend = (ans?.legend as Record<string, string>) ?? {};
    const probabilities = (ans?.probabilities as Record<string, number>) ?? {};
    const sortedEntries = Object.entries(probabilities).sort(([, a], [, b]) => b - a);
    const topKey = sortedEntries[0]?.[0] ?? '0';
    return {
      key: rub.key,
      label: rub.label,
      score,
      maxLevel,
      normalizedPercent: Math.round((score / Math.max(1, maxLevel)) * 100),
      confidence,
      topLevelIndex: Number(topKey),
      topLevelLabel: legend[topKey] ?? rub.criteria[Number(topKey)] ?? '',
      legend,
      probabilities,
    };
  });

  const tierAns = answers.verdict_tier;
  const tierChoice = typeof tierAns?.choice === 'string' ? tierAns.choice : 'other';
  const tierConf = typeof tierAns?.confidence === 'number' ? tierAns.confidence : 0.5;
  const tierProbs = (tierAns?.probabilities as Record<string, number>) ?? {};

  const securityCheck = bestPractices.find((b) => b.key === 'bp_security_hygiene');
  const humanControlCheck = fourTests.find((t) => t.key === 'test_human_in_control');
  const needsHumanEscalation =
    tierConf < 0.75 ||
    tierChoice === 'disqualified_risk' ||
    (securityCheck ? securityCheck.probability < 0.45 : false) ||
    (humanControlCheck ? humanControlCheck.probability < 0.45 : false);

  const usageObj = (decisionResp as { usage?: { total_input_tokens?: number; total_output_tokens?: number } })
    .usage;

  const decisionsReport: DecisionsReport = {
    model: 'gemini-decision-1',
    latencyMs: decisionsLatency,
    totalInputTokens: usageObj?.total_input_tokens ?? 0,
    totalOutputTokens: usageObj?.total_output_tokens ?? 0,
    fourTests,
    bestPractices,
    rubrics,
    verdictTier: {
      choice: tierChoice,
      confidence: tierConf,
      probabilities: tierProbs,
      needsHumanEscalation,
    },
  };

  const compositeScore = computeCompositeScore(decisionsReport);

  // Stage 2: Deep qualitative critique & code audit via Interactions API (gemini-4-hydrogen)
  const interactionInput = buildMultimodalBlocks(submission, true);
  interactionInput.push({
    type: 'text',
    text: `\n=== CALIBRATED DECISIONS API SIGNALS (gemini-decision-1) ===\n${JSON.stringify(
      {
        verdictTier: decisionsReport.verdictTier.choice,
        verdictConfidence: Number(decisionsReport.verdictTier.confidence.toFixed(2)),
        fourTests: decisionsReport.fourTests.map((t) => ({
          key: t.key,
          prob: Number(t.probability.toFixed(2)),
        })),
        bestPractices: decisionsReport.bestPractices.map((b) => ({
          key: b.key,
          prob: Number(b.probability.toFixed(2)),
        })),
        rubrics: decisionsReport.rubrics.map((r) => ({
          key: r.key,
          score: Number(r.score.toFixed(2)),
          max: r.maxLevel,
        })),
      },
      null,
      2,
    )}\n\nEvaluate all submitted artifacts thoroughly and return the structured JSON judging dossier.`,
  });

  const t1 = Date.now();
  const interaction = await withRetry(() =>
    standardAi.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction: GUIDE_SYSTEM_INSTRUCTION,
      input: [
        {
          type: 'user_input',
          content: interactionInput,
        },
      ] as never,
      generation_config: {
        thinking_level: 'high',
      },
      response_format: AUDIT_RESPONSE_SCHEMA as never,
    }),
  );
  const auditLatency = Date.now() - t1;

  let jsonStr = '';
  const steps = (interaction as { steps?: Array<{ type: string; content?: Array<{ type: string; text?: string }> }> })
    .steps;
  if (Array.isArray(steps)) {
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i];
      if (step.type === 'model_output') {
        const textPart = step.content?.find((c) => c.type === 'text' && c.text);
        if (textPart?.text) {
          jsonStr = textPart.text.trim();
          break;
        }
      }
    }
  }
  if (!jsonStr && interaction.output_text) {
    jsonStr = interaction.output_text.trim();
  }

  let audit: QualitativeAudit;
  try {
    audit = JSON.parse(jsonStr) as QualitativeAudit;
  } catch {
    const match = jsonStr.match(/```json\s*([\s\S]*?)\s*```/) || jsonStr.match(/(\{[\s\S]*\})/);
    if (!match) {
      throw new Error('Failed to parse structured evaluation JSON from Gemini 4 Hydrogen.');
    }
    audit = JSON.parse(match[1]) as QualitativeAudit;
  }

  return {
    interactionId: interaction.id ?? '',
    compositeScore,
    decisions: decisionsReport,
    audit,
    latencyMs: {
      decisions: decisionsLatency,
      audit: auditLatency,
      total: decisionsLatency + auditLatency,
    },
    evaluatedAt: new Date().toISOString(),
  };
}

export async function runJudgeFollowUp(previousInteractionId: string, question: string) {
  const standardAi = getStandardClient();

  const interaction = await withRetry(() =>
    standardAi.interactions.create({
      model: 'gemini-4-hydrogen',
      previous_interaction_id: previousInteractionId,
      system_instruction: GUIDE_SYSTEM_INSTRUCTION,
      input: question,
      generation_config: {
        thinking_level: 'medium',
      },
    }),
  );

  let answerText = '';
  const steps = (interaction as { steps?: Array<{ type: string; content?: Array<{ type: string; text?: string }> }> })
    .steps;
  if (Array.isArray(steps)) {
    for (const step of steps) {
      if (step.type === 'model_output') {
        for (const c of step.content ?? []) {
          if (c.type === 'text' && c.text) {
            answerText += c.text;
          }
        }
      }
    }
  }
  if (!answerText && interaction.output_text) {
    answerText = interaction.output_text;
  }

  return {
    interactionId: interaction.id ?? previousInteractionId,
    answer: answerText.trim(),
  };
}
