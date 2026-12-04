export interface TopicPrompt {
  id: string;
  taskType: 'TASK_1' | 'TASK_2';
  taskSubtype?: string;
  title: string;
  questionText: string;
  imageUrl?: string;
  chartDataJson?: string;
  requirementsJson?: string;
  category: string;
  createdAt: string;
  _count?: { essays: number };
  essays?: Array<{
    id: string;
    status: string;
    wordCount: number;
    aimBand: number;
    updatedAt: string;
    evaluation?: {
      overallBand: number;
      taTrScore?: number;
      ccScore?: number;
      lrScore?: number;
      graScore?: number;
    };
  }>;
}

export interface AppliedCap {
  rule: string;
  criterion: string;
  maxBand: number;
  reason: string;
}

export interface CriterionDetail {
  score: number;
  label: string;
  evidenceQuotes: string[];
  strengths: string[];
  weaknesses: string[];
  whyNotHigher: string;
  howToReachNextBand: string;
  feedbackText: string;
}

export interface EvaluationResultData {
  id?: string;
  essayId: string;
  overallBand: number;
  taTrScore: number;
  ccScore: number;
  lrScore: number;
  graScore: number;
  taskSubtype?: string;
  appliedCaps?: AppliedCap[];
  criteriaDetail?: {
    taTr?: CriterionDetail;
    cc?: CriterionDetail;
    lr?: CriterionDetail;
    gra?: CriterionDetail;
    appliedCaps?: AppliedCap[];
  };
  ideaAnalysis: {
    taTrFeedback?: string;
    ccFeedback?: string;
    lrFeedback?: string;
    graFeedback?: string;
    wellDevelopedIdeas: string[];
    weakOrOffTopicIdeas: string[];
    keyMissingIdeas: string[];
    elaborationAdvice: string;
  };
  detailedErrors: Array<{
    type: string;
    original: string;
    suggested: string;
    explanationVi: string;
  }>;
  upgradedEssay: string;
  createdAt?: string;
}

export interface Essay {
  id: string;
  promptId: string;
  prompt: TopicPrompt;
  aimBand: number;
  title?: string;
  content: string;
  wordCount: number;
  status: 'DRAFT' | 'SUBMITTED' | 'REVIEWED';
  timeSpentSeconds?: number;
  createdAt: string;
  updatedAt: string;
  chatMessages?: TutorMessage[];
  evaluations?: any[];
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  inputMethod: 'TEXT' | 'VOICE';
  mode?: string;
  selectedText?: string;
  content: string;
  createdAt: string;
}

export interface NotebookItem {
  id: string;
  essayId?: string;
  type: 'COLLOCATION' | 'VOCABULARY' | 'SENTENCE_STRUCTURE' | 'REFINED_PHRASE';
  originalText: string;
  meaningVi?: string;
  contextExample?: string;
  tags?: string;
  reviewCount?: number;
  masteryLevel?: number;
  nextReviewAt?: string;
  lastReviewedAt?: string;
  createdAt: string;
}

