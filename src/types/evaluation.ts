export type ArtifactKind = 'code' | 'document' | 'image' | 'video' | 'audio' | 'pitch';

export interface TextArtifact {
  id: string;
  filename: string;
  language: string;
  content: string;
}

export interface BinaryArtifact {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'document' | 'video' | 'audio';
  base64Data: string;
}

export interface SubmissionPayload {
  projectName: string;
  teamName: string;
  targetPersona: string;
  pitchSummary: string;
  demoUrl?: string;
  repoUrl?: string;
  textArtifacts: TextArtifact[];
  binaryArtifacts: BinaryArtifact[];
}

export interface DecisionNoulResult {
  key: string;
  label: string;
  probability: number;
  confidence: number;
  passed: boolean;
}

export interface DecisionScoreResult {
  key: string;
  label: string;
  score: number;
  maxLevel: number;
  normalizedPercent: number;
  confidence: number;
  topLevelIndex: number;
  topLevelLabel: string;
  legend: Record<string, string>;
  probabilities: Record<string, number>;
}

export interface DecisionChoiceResult {
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
  needsHumanEscalation: boolean;
}

export interface DecisionsReport {
  model: string;
  latencyMs: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  fourTests: DecisionNoulResult[];
  bestPractices: DecisionNoulResult[];
  rubrics: DecisionScoreResult[];
  verdictTier: DecisionChoiceResult;
}

export interface FourTestFinding {
  testKey: string;
  testName: string;
  status: 'pass' | 'partial' | 'fail';
  evidence: string;
  recommendation: string;
}

export interface BestPracticeFinding {
  rule: string;
  severity: 'critical' | 'warning' | 'pass';
  evidence: string;
  fix: string;
  codePatch?: string;
}

export interface QualitativeAudit {
  executiveSummary: string;
  ideaRating: {
    headline: string;
    targetUserClarity: string;
    marketDifferentiation: string;
    verdict: string;
  };
  fourTestsAudit: FourTestFinding[];
  bestPracticeFindings: BestPracticeFinding[];
  modelStackAssessment: {
    detectedModels: string[];
    alignmentSummary: string;
    recommendedArchitecture: string;
  };
  strengths: string[];
  stageDemoCoaching: {
    threeMinuteFlow: string[];
    anticipatedJudgeQuestions: string[];
  };
}

export interface FollowUpMessage {
  id: string;
  role: 'judge' | 'assistant';
  content: string;
  timestamp: string;
}

export interface EvaluationRecord {
  id: string;
  evaluatedAt: string;
  interactionId: string;
  compositeScore: number;
  submission: {
    projectName: string;
    teamName: string;
    targetPersona: string;
    pitchSummary: string;
    demoUrl?: string;
    repoUrl?: string;
    artifactSummary: Array<{
      filename: string;
      kind: string;
      sizeLabel: string;
    }>;
  };
  decisions: DecisionsReport;
  audit: QualitativeAudit;
  latencyMs: {
    decisions: number;
    audit: number;
    total: number;
  };
  followUps: FollowUpMessage[];
}
