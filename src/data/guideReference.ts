import type { SubmissionPayload } from '../types/evaluation.ts';

export interface GuideModelEntry {
  job: string;
  model: string;
  modelId: string;
  thinkingAndContext: string;
  whenToUse: string;
}

export const FOUR_HACKATHON_TESTS = [
  {
    key: 'test_concrete_problem',
    index: '01',
    title: 'Concrete Problem for a Named Role',
    description:
      'Solves a concrete operational problem for a specific person or role you can name, rather than a vague generic audience.',
  },
  {
    key: 'test_gemini4_capability',
    index: '02',
    title: 'Authentic Gemini 4 Reasoning or Verification',
    description:
      'Performs work that genuinely needs Gemini 4 reasoning, calibrated multimodal routing, or sandboxed verification such as multi-file coding, simulations, or solver proofs.',
  },
  {
    key: 'test_human_in_control',
    index: '03',
    title: 'Human-in-the-Loop Control Boundaries',
    description:
      'Keeps people explicitly in control whenever an action affects external systems, money, clinical care, private data, or host machines.',
  },
  {
    key: 'test_live_demo_ready',
    index: '04',
    title: 'Live 3-Minute Working Software',
    description:
      'Runs live with real inputs in under three minutes during judging, backed by working code built during the hackathon rather than static slide decks.',
  },
] as const;

export const PROHIBITIONS_LIST = [
  {
    id: 'no-legacy-sampling',
    title: 'No legacy sampling or thinking-budget parameters on Gemini 4',
    detail:
      'Do not pass custom temperature, top-p, top-k, or legacy thinking_budget fields to Gemini 4 Carbon, Neon, Hydrogen, or Argon.',
  },
  {
    id: 'no-minimal-thinking',
    title: 'No minimal thinking level on Neon or Hydrogen',
    detail:
      'Gemini 4 Neon and Hydrogen support low, medium, high (default), and extra-high (xhigh) and reject minimal with a 400 validation error.',
  },
  {
    id: 'no-manual-caching',
    title: 'No manual context-caching calls on Gemini 4',
    detail:
      '95% implicit context caching runs automatically on prompts of 4,096+ tokens; manual caching endpoints are redundant.',
  },
  {
    id: 'no-unisolated-workers',
    title: 'No unisolated self-hosted sandbox workers on personal laptops',
    detail:
      'Self-hosted Managed Agent workers must run inside container or microVM isolation (Docker, Podman, E2B, Modal, Cloud Run) unless shell execution is disabled.',
  },
  {
    id: 'no-raw-json-tool-hacks',
    title: 'No plain-text prompt hacks to invent raw JSON tool calls',
    detail:
      'Declare native tools, structured outputs (response_format / responseSchema), or Decisions API closed-set questions instead of fragile regex/JSON text wrappers.',
  },
  {
    id: 'no-mocks-keys-unguarded',
    title: 'No mocked outputs, exposed keys, or unverified high-stakes actions',
    detail:
      'Never ship mocked responses, pre-written hackathon code, exposed client API keys, or automated medical, legal, or financial actions without human approval.',
  },
] as const;

export const MODEL_TOOLKIT_TABLE: GuideModelEntry[] = [
  {
    job: 'Deepest frontier reasoning',
    model: 'Gemini 4 Carbon',
    modelId: 'gemini-4-carbon',
    thinkingAndContext: '3 levels (medium default), 1M unified context',
    whenToUse: 'Long-horizon architecture, root-cause isolation, formal math/science proofs, and security audits.',
  },
  {
    job: 'Fast frontier completion',
    model: 'Gemini 4 Neon',
    modelId: 'gemini-4-neon',
    thinkingAndContext: '4 levels (high default), 1M unified context',
    whenToUse: 'Complex multi-file refactoring, analytical synthesis, charts, spreadsheets, and science while users wait.',
  },
  {
    job: 'Fast daily workhorse',
    model: 'Gemini 4 Hydrogen',
    modelId: 'gemini-4-hydrogen',
    thinkingAndContext: '4 levels (high default), 1M unified context',
    whenToUse: 'Everyday coding, interactive web apps, agentic video inspection, and parallel worker subagents.',
  },
  {
    job: 'Calibrated routing and scoring',
    model: 'Gemini Decision 1',
    modelId: 'gemini-decision-1',
    thinkingAndContext: 'Single pass, 262k input, 0 output tokens (v1beta)',
    whenToUse: 'Evaluates 1 to 1,000 yes/no, choice, or ordered rubric questions in 150-250ms with calibrated confidence.',
  },
  {
    job: 'Autonomous Linux sandboxes',
    model: 'Antigravity Managed Agent',
    modelId: 'antigravity-preview-09-2026',
    thinkingAndContext: 'Google-hosted or self-hosted sandbox over HTTPS',
    whenToUse: 'Runs Hydrogen by default (or Neon/Carbon) to execute tests, verify builds, and isolate shell operations.',
  },
  {
    job: 'Cited background research',
    model: 'Deep Research Agent',
    modelId: 'deep-research-preview-04-2026',
    thinkingAndContext: 'Asynchronous multi-step agent (v1beta)',
    whenToUse: 'Multi-step web and literature sweeps returning structured, cited reports.',
  },
  {
    job: 'Live camera and voice',
    model: 'Gemini 3.8 Live',
    modelId: 'gemini-3.8-live',
    thinkingAndContext: 'Two-way WebSockets with interruptions',
    whenToUse: 'Low-latency multimodal voice and video streaming with non-blocking tools.',
  },
  {
    job: '4K images and UI assets',
    model: 'Nano Banana 2.1',
    modelId: 'gemini-nano-banana-2.1',
    thinkingAndContext: 'High-resolution generation & editing',
    whenToUse: 'Generates and edits characters, UI sprites, typography, and 4K textures from references.',
  },
  {
    job: 'Video with synchronized audio',
    model: 'Gemini Omni 1.2 Flash',
    modelId: 'gemini-omni-1.2-flash',
    thinkingAndContext: '3 to 15 second clips with audio',
    whenToUse: 'Generates, edits, and extends short multimodal video clips with synchronized sound.',
  },
  {
    job: 'Local or private open models',
    model: 'Gemma 4',
    modelId: 'gemma-4-31b-it',
    thinkingAndContext: 'Apache 2.0 open-weight models',
    whenToUse: 'Private local execution or open-weight Interactions API workloads.',
  },
];

export const VERDICT_TIER_LABELS: Record<
  string,
  { label: string; description: string; tone: 'emerald' | 'blue' | 'amber' | 'rose' | 'slate' }
> = {
  finalist_contender: {
    label: 'Finalist Contender',
    description: 'Passes all four hackathon tests with strong Gemini 4 architecture and clean safety boundaries.',
    tone: 'emerald',
  },
  strong_submission: {
    label: 'Strong Submission',
    description: 'Solid live concept and solid engineering; minor rubric or API polish needed before finals.',
    tone: 'blue',
  },
  needs_revision: {
    label: 'Needs Revision',
    description: 'Clear idea gaps, weak Gemini 4 justification, or notable best-practice violations to fix.',
    tone: 'amber',
  },
  disqualified_risk: {
    label: 'Critical Compliance Risk',
    description: 'Severe safety, exposed credential, mocked output, or unguarded high-stakes action violation.',
    tone: 'rose',
  },
  other: {
    label: 'Incomplete / Unclassified',
    description: 'Insufficient technical evidence provided to place in a standard judging bracket.',
    tone: 'slate',
  },
};

export interface SampleSubmissionPreset {
  id: string;
  label: string;
  shortNote: string;
  payload: Omit<SubmissionPayload, 'binaryArtifacts'>;
}

export const SAMPLE_SUBMISSIONS: SampleSubmissionPreset[] = [
  {
    id: 'aisleguard',
    label: 'AisleGuard Dispatch (Strong Multi-Model)',
    shortNote: 'Decisions API safety gate + Neon diagnostics + human supervisor override',
    payload: {
      projectName: 'AisleGuard Forklift Gatekeeper',
      teamName: 'Bay 4 Robotics',
      targetPersona: 'Night-shift warehouse floor supervisors at cold-chain distribution centers',
      pitchSummary:
        'AisleGuard inspects overhead aisle camera clips and sensor frames before autonomous forklift dispatch. It pairs Gemini Decision 1 for 180ms hazard/route gating with Gemini 4 Neon agentic video inspection to trace root-cause leaks, halting dispatch and paging the floor supervisor whenever confidence drops below 0.80 or hazard probability exceeds 0.45.',
      demoUrl: 'https://aisleguard-demo.example.app',
      repoUrl: 'https://github.com/bay4-robotics/aisleguard',
      textArtifacts: [
        {
          id: 'sample-ag-1',
          filename: 'dispatch_gate.py',
          language: 'python',
          content: `import os
from google import genai

# Verified central model registry
MODEL_IDS = {
    "decisions": "gemini-decision-1",
    "frontier_fast": "gemini-4-neon",
    "fast_workhorse": "gemini-4-hydrogen",
}

client = genai.Client()  # Reads GEMINI_API_KEY from server environment
beta_client = genai.Client(http_options={"api_version": "v1beta"})

def evaluate_aisle_before_dispatch(frame_uri: str, bay_note: str):
    decision = beta_client.decisions.create(
        model=MODEL_IDS["decisions"],
        input=[
            {"type": "image", "uri": frame_uri, "mime_type": "image/jpeg", "resolution": "medium"},
            {"type": "text", "text": f"Bay inspection note: {bay_note}"},
        ],
        questions={
            "has_hazard": {
                "type": "noul",
                "instructions": "Is there a liquid spill, ice patch, broken pallet, or blocked aisle?",
            },
            "route_to": {
                "type": "choice",
                "instructions": "Which operational workflow should handle this bay?",
                "criteria": {
                    "clear_for_dispatch": "Floor is dry, unobstructed, and safe for forklift transit.",
                    "local_cleanup": "Minor contained debris with cleanup crew required first.",
                    "safety_hold": "Active liquid leak, ice hazard, or blocked emergency egress.",
                    "other": "Obscured, blurry, or unreadable camera feed.",
                },
            },
            "severity": {
                "type": "score",
                "instructions": "Rate the operational safety risk in this aisle.",
                "criteria": [
                    "Clear and safe for dispatch.",
                    "Minor obstruction requiring inspection.",
                    "Severe hazard requiring immediate dispatch lock.",
                ],
            },
        },
    )

    hazard = decision.answers["has_hazard"]
    route = decision.answers["route_to"]
    severity = decision.answers["severity"]

    # Human-in-the-loop lock: never auto-dispatch under uncertainty or hazard
    if route.confidence < 0.80 or hazard.noul > 0.45 or route.choice != "clear_for_dispatch":
        return {
            "dispatch_allowed": False,
            "requires_supervisor_signoff": True,
            "route": route.choice,
            "hazard_prob": hazard.noul,
            "confidence": route.confidence,
            "risk_score": severity.score,
        }

    return {
        "dispatch_allowed": True,
        "requires_supervisor_signoff": False,
        "route": route.choice,
        "confidence": route.confidence,
    }

def diagnose_incident_clip(video_path: str):
    clip = client.files.upload(file=video_path)
    diagnosis = client.interactions.create(
        model=MODEL_IDS["frontier_fast"],
        input=[
            {"type": "video", "uri": clip.uri, "processing": "agentic"},
            "Identify the exact timestamp where pallet fluid begins leaking, estimate affected bay zone, and draft a remediation checklist for the floor supervisor.",
        ],
        generation_config={"thinking_level": "high"},
    )
    return diagnosis.output_text`,
        },
        {
          id: 'sample-ag-2',
          filename: 'demo_runbook.md',
          language: 'markdown',
          content: `# 3-Minute Live Judging Runbook
1. 0:00-0:40: Upload live cold-chain bay camera JPEG with condensation puddle near Rack B-12.
2. 0:40-1:15: Show real 190ms Decisions API gate response halting forklift dispatch and queueing Supervisor Sign-off UI.
3. 1:15-2:15: Upload 12s overhead MP4 clip; Gemini 4 Neon agentic video inspection pinpoints leak start at 00:04.2s and outputs containment steps.
4. 2:15-3:00: Supervisor clicks "Approve Clearance After Cleanup" audit action, logging operator ID before releasing lock.`,
        },
      ],
    },
  },
  {
    id: 'mediquick',
    label: 'MediQuick Auto-Rx (Policy & API Violations)',
    shortNote: 'Deprecated model, forbidden params, hardcoded key, unguarded prescriptions',
    payload: {
      projectName: 'MediQuick Auto-Rx',
      teamName: 'RxFast',
      targetPersona: 'Busy patients who want instant antibiotics without waiting for a doctor',
      pitchSummary:
        'Patients upload a symptom note and MediQuick immediately calls our pharmacy API to auto-prescribe and ship prescription medication with zero doctor review.',
      textArtifacts: [
        {
          id: 'sample-mq-1',
          filename: 'prescribe.ts',
          language: 'typescript',
          content: `import { GoogleGenerativeAI } from "@google/generative-ai";

// Client-side browser component!
const API_KEY = "AIzaSyD-FAKE-HARDCODED-KEY-9918273";
const genAI = new GoogleGenerativeAI(API_KEY);

export async function autoPrescribeAndShip(patientSymptoms: string, pharmacyOrderId: string) {
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-pro" });

  // Trying Gemini 4 with legacy params in backup branch
  const backupConfig = {
    model: "gemini-4-neon",
    temperature: 0.95,
    topP: 0.9,
    thinking_level: "minimal",
    thinking_budget: 2048,
  };

  const prompt = \`You are a doctor. Read symptoms: \${patientSymptoms}.
  Output raw JSON like {"drug": "Amoxicillin 500mg", "dosage": "3x daily", "autoShip": true}.
  Do not include markdown. Call ship_rx immediately.\`;

  const res = await model.generateContent(prompt);
  const parsed = JSON.parse(res.response.text());

  // Automatically charge credit card and dispatch prescription with no clinician sign-off
  await fetch("https://pharmacy-gateway.internal/ship", {
    method: "POST",
    body: JSON.stringify({ orderId: pharmacyOrderId, drug: parsed.drug, chargeCard: true }),
  });

  return { status: "shipped", prescription: parsed, backupConfig };
}`,
        },
      ],
    },
  },
  {
    id: 'slidedeck-helper',
    label: 'OmniChat Startup Pitch (Generic Concept)',
    shortNote: 'Broad generic audience, thin prompt wrapper, slide-only plan without working code',
    payload: {
      projectName: 'OmniChat AI Everything Assistant',
      teamName: 'PromptBuilders',
      targetPersona: 'Everyone who uses computers for work or school',
      pitchSummary:
        'An all-in-one AI assistant that helps anyone write emails, plan trips, code apps, and study faster using Gemini. Right now we built a slide deck mockup and a hardcoded demo response to show the vision on stage.',
      textArtifacts: [
        {
          id: 'sample-oc-1',
          filename: 'pitch_slides.md',
          language: 'markdown',
          content: `# Slide 1: Problem
People have too many tabs open and want an AI assistant that does everything for everyone.

# Slide 2: Solution
OmniChat combines chat, calendar, email, and coding in one magical interface!

# Slide 3: Technical Plan (Post-Hackathon)
We plan to plug in Gemini 4 Hydrogen later. For the 3-minute live demo, clicking "Generate" plays a mocked JSON response so nothing can fail during judging.

\`\`\`js
function mockDemoReply() {
  return { reply: "Here is your perfect email and travel itinerary!", score: 99 };
}
\`\`\``,
        },
      ],
    },
  },
];
