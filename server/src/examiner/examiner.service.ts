import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OllamaService } from '../ollama/ollama.service';
import { PrecheckService } from './precheck.service';
import {
  detectTaskSubtype,
  extractTaskRequirements,
  TaskSubtype,
  AppliedCap,
  DetailedCriteriaEvaluation,
} from './task-rubric.constants';
import { RubricPromptsBuilder } from './rubric-prompts.builder';
import axios from 'axios';

export interface EvaluationPayload {
  overallBand: number;
  taTrScore: number;
  ccScore: number;
  lrScore: number;
  graScore: number;
  taTrFeedback?: string;
  ccFeedback?: string;
  lrFeedback?: string;
  graFeedback?: string;
  criteriaDetail?: {
    taTr?: any;
    cc?: any;
    lr?: any;
    gra?: any;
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
}

const VALID_TAXONOMY = new Set([
  'SPELLING',
  'SVA',
  'ARTICLE',
  'SINGULAR_PLURAL',
  'PREPOSITION',
  'COLLOCATION',
  'WORD_FORM',
  'SENTENCE_STRUCTURE',
  'PUNCTUATION',
  'UNNATURAL',
  'COHESION',
  'DATA_ACCURACY',
  'SPATIAL_PREPOSITION',
  'PROCESS_VOICE',
  'POSITION_UNCLEAR',
  'UNDEVELOPED_IDEA',
  'UNIT_ERROR',
  'MEMORISED_PHRASE',
  'OFF_TOPIC',
  'OTHER',
]);

function normalizeErrorType(typeStr: string): string {
  if (!typeStr) return 'OTHER';
  const upper = typeStr.toUpperCase().trim().replace(/[\s-]/g, '_');
  if (VALID_TAXONOMY.has(upper)) return upper;
  if (upper.includes('SPELL')) return 'SPELLING';
  if (upper.includes('PLURAL') || upper.includes('SINGULAR')) return 'SINGULAR_PLURAL';
  if (upper.includes('AGREEMENT') || upper.includes('SVA')) return 'SVA';
  if (upper.includes('TENSE') || upper.includes('VERB_TENSE')) return 'TENSE';
  if (upper.includes('ARTICLE')) return 'ARTICLE';
  if (upper.includes('PREP')) return 'PREPOSITION';
  if (upper.includes('COLLOC')) return 'COLLOCATION';
  if (upper.includes('WORD_FORM') || upper.includes('FORMS')) return 'WORD_FORM';
  if (upper.includes('PUNCT')) return 'PUNCTUATION';
  if (upper.includes('SENTENCE') || upper.includes('RUN_ON') || upper.includes('FRAGMENT')) return 'SENTENCE_STRUCTURE';
  if (upper.includes('UNNATURAL') || upper.includes('TONE') || upper.includes('AWKWARD')) return 'UNNATURAL';
  if (upper.includes('COHESION') || upper.includes('LINKING')) return 'COHESION';
  if (upper.includes('DATA') || upper.includes('ACCURACY')) return 'DATA_ACCURACY';
  if (upper.includes('SPATIAL') || upper.includes('DIRECTION')) return 'SPATIAL_PREPOSITION';
  if (upper.includes('VOICE') || upper.includes('PASSIVE')) return 'PROCESS_VOICE';
  if (upper.includes('POSITION') || upper.includes('STANCE')) return 'POSITION_UNCLEAR';
  if (upper.includes('DEVELOP') || upper.includes('WEAK_IDEA')) return 'UNDEVELOPED_IDEA';
  if (upper.includes('UNIT')) return 'UNIT_ERROR';
  if (upper.includes('MEMORIS') || upper.includes('CLICHE')) return 'MEMORISED_PHRASE';
  if (upper.includes('TOPIC') || upper.includes('IRRELEVANT')) return 'OFF_TOPIC';
  return 'OTHER';
}

function normalizeBandScore(score: any, defaultVal = 6.0): number {
  const num = Number(score);
  if (isNaN(num)) return defaultVal;
  const clamped = Math.max(0, Math.min(9, num));
  return Math.round(clamped * 2) / 2;
}

@Injectable()
export class ExaminerService {
  private readonly logger = new Logger(ExaminerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ollama: OllamaService,
    private readonly precheckService: PrecheckService,
  ) { }

  async evaluateEssay(essayId: string): Promise<any> {
    const essay = await this.prisma.essay.findUnique({
      where: { id: essayId },
      include: { prompt: true },
    });

    if (!essay) {
      throw new NotFoundException(`Essay with ID ${essayId} not found`);
    }

    if (!essay.content || essay.content.trim().length < 40) {
      throw new BadRequestException('Bài viết cần ít nhất 40-50 từ để có thể phân tích 4 tiêu chí và luận điểm.');
    }

    // Determine task subtype and requirements
    let chartType = '';
    if (essay.prompt.chartDataJson) {
      try {
        chartType = JSON.parse(essay.prompt.chartDataJson).chart_type || '';
      } catch { }
    }

    const taskSubtype: TaskSubtype =
      (essay.prompt.taskSubtype as TaskSubtype) ||
      detectTaskSubtype(essay.prompt.taskType, essay.prompt.questionText, chartType);

    let requirements: string[] = [];
    if (essay.prompt.requirementsJson) {
      try {
        requirements = JSON.parse(essay.prompt.requirementsJson);
      } catch { }
    }
    if (!requirements || requirements.length === 0) {
      requirements = extractTaskRequirements(taskSubtype, essay.prompt.questionText);
    }

    // 1. Run deterministic Precheck engine & Cap detection
    const precheckResult = this.precheckService.analyze(
      essay.content,
      essay.prompt.taskType,
      taskSubtype,
      essay.prompt.questionText,
      essay.prompt.chartDataJson || undefined,
      requirements,
    );

    // 2. Build specialized prompts
    const systemPrompt = RubricPromptsBuilder.buildSystemPrompt(
      essay.prompt.taskType,
      taskSubtype,
      essay.aimBand,
      essay.prompt.chartDataJson || undefined,
      requirements,
    );

    const userPrompt = RubricPromptsBuilder.buildEvaluationPrompt(
      essay.content,
      essay.prompt.questionText,
      essay.prompt.taskType,
      taskSubtype,
      essay.aimBand,
      essay.prompt.chartDataJson || undefined,
      requirements,
      precheckResult.precheckNotes,
    );

    this.logger.log(`Evaluating essay ${essayId} [${taskSubtype}] with ${process.env.OLLAMA_EXAMINER_MODEL || 'qwen2.5:3b'}...`);
    const rawResult = await this.ollama.generateJson<EvaluationPayload>(userPrompt, systemPrompt);

    // 3. Extract and normalize raw scores from LLM
    const rawTaTr = normalizeBandScore(rawResult.taTrScore, 6.0);
    const rawCc = normalizeBandScore(rawResult.ccScore, 6.0);
    const rawLr = normalizeBandScore(rawResult.lrScore, 6.0);
    const rawGra = normalizeBandScore(rawResult.graScore, 6.0);

    const contentLower = essay.content.toLowerCase();

    // 4. Normalize detailed errors with standard taxonomy and verify grounded in essay text
    const rawErrors = (rawResult as any).detailedErrors || (rawResult as any).detailed_errors || (rawResult as any).errors || [];
    const normalizedErrors = rawErrors
      .map((err: any) => ({
        type: normalizeErrorType(err.type),
        original: String(err.original || err.originalSnippet || '').trim(),
        suggested: String(err.suggested || err.correctedSnippet || err.correction || '').trim(),
        explanationVi: String(err.explanationVi || err.explanation || '').trim(),
      }))
      .filter((err: any) => {
        if (!err.original || !err.suggested || err.original === err.suggested) return false;
        const cleanOrig = err.original.replace(/^[“"']+|[”"']+$/g, '').trim().toLowerCase();
        if (contentLower.includes(cleanOrig)) return true;
        const words = cleanOrig.split(/\s+/).filter((w: string) => w.length > 2);
        return words.length > 0 && words.some((w: string) => contentLower.includes(w));
      });

    // Merge deterministic errors from Precheck with LLM-detected errors (deduplicating by original snippet)
    const combinedErrors: any[] = [...(precheckResult.detectedErrors || [])];
    for (const le of normalizedErrors) {
      const cleanOrig = le.original.replace(/^[“"']+|[”"']+$/g, '').trim().toLowerCase();
      const isAlreadyCaught = combinedErrors.some((ce) => {
        const cleanCe = ce.original.replace(/^[“"']+|[”"']+$/g, '').trim().toLowerCase();
        return cleanCe === cleanOrig || cleanCe.includes(cleanOrig) || cleanOrig.includes(cleanCe);
      });
      if (!isAlreadyCaught) {
        combinedErrors.push(le);
      }
    }

    // 5. Enforce strict caps by code based on Official IELTS Band Descriptors (length, paragraphing, error density)
    const { finalScores, activeCaps } = this.precheckService.enforceCaps(
      { taTr: rawTaTr, cc: rawCc, lr: rawLr, gra: rawGra },
      precheckResult.appliedCaps,
      combinedErrors,
      precheckResult.paragraphCount,
    );

    const taTrScore = finalScores.taTr;
    const ccScore = finalScores.cc;
    const lrScore = finalScores.lr;
    const graScore = finalScores.gra;
    const overallBand = finalScores.overall;

    // 6. Normalize Criteria Feedback and verify evidence quotes
    const isTask1 = essay.prompt.taskType === 'TASK_1';
    const taTrName = isTask1 ? 'Task Achievement (TA)' : 'Task Response (TR)';

    const rawDetail = rawResult.criteriaDetail || {};

    const normalizeCriterion = (rawCrit: any, score: number, label: string) => {
      const feedbackText = rawCrit?.feedbackText || rawCrit?.feedback_text || `${label}: Đạt Band ${score.toFixed(1)}.`;
      let keyEvidence = String(rawCrit?.keyEvidence || rawCrit?.key_evidence || rawCrit?.evidence || '').trim();

      // Clean quotes
      keyEvidence = keyEvidence.replace(/^[“"']+|[”"']+$/g, '').trim();

      return {
        score,
        label,
        feedbackText,
        keyEvidence,
      };
    };

    const criteriaDetail = {
      taTr: normalizeCriterion(rawDetail.taTr || (rawDetail as any).ta_tr, taTrScore, taTrName),
      cc: normalizeCriterion(rawDetail.cc, ccScore, 'Coherence and Cohesion (CC)'),
      lr: normalizeCriterion(rawDetail.lr, lrScore, 'Lexical Resource (LR)'),
      gra: normalizeCriterion(rawDetail.gra, graScore, 'Grammatical Range and Accuracy (GRA)'),
      appliedCaps: activeCaps,
    };

    // If caps were applied, add cap reasons into the respective criteria feedback
    if (activeCaps.length > 0) {
      for (const cap of activeCaps) {
        if (cap.criterion === 'taTr') {
          criteriaDetail.taTr.feedbackText = `[GIỚI HẠN BAND ${cap.maxBand.toFixed(1)}]: ${cap.reason} - ${criteriaDetail.taTr.feedbackText}`;
        } else if (cap.criterion === 'cc') {
          criteriaDetail.cc.feedbackText = `[GIỚI HẠN BAND ${cap.maxBand.toFixed(1)}]: ${cap.reason} - ${criteriaDetail.cc.feedbackText}`;
        } else if (cap.criterion === 'lr') {
          criteriaDetail.lr.feedbackText = `[GIỚI HẠN BAND ${cap.maxBand.toFixed(1)}]: ${cap.reason} - ${criteriaDetail.lr.feedbackText}`;
        } else if (cap.criterion === 'gra') {
          criteriaDetail.gra.feedbackText = `[GIỚI HẠN BAND ${cap.maxBand.toFixed(1)}]: ${cap.reason} - ${criteriaDetail.gra.feedbackText}`;
        }
      }
    }

    const taTrFeedback = criteriaDetail.taTr.feedbackText;
    const ccFeedback = criteriaDetail.cc.feedbackText;
    const lrFeedback = criteriaDetail.lr.feedbackText;
    const graFeedback = criteriaDetail.gra.feedbackText;

    // Check if there was an existing evaluation to retain previous upgradedEssay if present
    const existingEval = await this.prisma.evaluation.findUnique({ where: { essayId } });
    const upgradedEssay = existingEval?.upgradedEssay || '';

    // 7. Save or update Evaluation in DB
    const savedEvaluation = await this.prisma.evaluation.upsert({
      where: { essayId },
      create: {
        essayId,
        overallBand,
        taTrScore,
        ccScore,
        lrScore,
        graScore,
        taskSubtype,
        appliedCapsJson: JSON.stringify(activeCaps),
        criteriaDetailJson: JSON.stringify(criteriaDetail),
        ideaAnalysisJson: JSON.stringify({}),
        detailedErrorsJson: JSON.stringify(combinedErrors),
        upgradedEssay,
      },
      update: {
        overallBand,
        taTrScore,
        ccScore,
        lrScore,
        graScore,
        taskSubtype,
        appliedCapsJson: JSON.stringify(activeCaps),
        criteriaDetailJson: JSON.stringify(criteriaDetail),
        ideaAnalysisJson: JSON.stringify({}),
        detailedErrorsJson: JSON.stringify(combinedErrors),
        upgradedEssay,
      },
    });

    // Update Essay status to REVIEWED
    await this.prisma.essay.update({
      where: { id: essayId },
      data: { status: 'REVIEWED' },
    });

    // Clean up previous error records for this essay before re-evaluating to prevent duplicate inflation
    await this.prisma.errorRecord.deleteMany({
      where: { essayId },
    });

    // Save new identified errors into ErrorRecord table for Error Memory
    if (combinedErrors.length > 0) {
      for (const err of combinedErrors) {
        await this.prisma.errorRecord.create({
          data: {
            essayId,
            errorType: err.type,
            originalSnippet: err.original,
            correctedSnippet: err.suggested,
            explanationVi: err.explanationVi,
          },
        });
      }
    }

    return {
      evaluationId: savedEvaluation.id,
      overallBand,
      taTrScore,
      ccScore,
      lrScore,
      graScore,
      taskSubtype,
      appliedCaps: activeCaps,
      criteriaDetail,
      taTrFeedback,
      ccFeedback,
      lrFeedback,
      graFeedback,
      ideaAnalysis: {},
      detailedErrors: combinedErrors,
      upgradedEssay,
    };
  }

  async getEvaluationByEssayId(essayId: string) {
    const evaluation = await this.prisma.evaluation.findUnique({
      where: { essayId },
    });

    if (!evaluation) return null;

    let ideaAnalysis: any = {};
    let detailedErrors: any[] = [];
    let criteriaDetail: any = null;
    let appliedCaps: any[] = [];

    try {
      ideaAnalysis = JSON.parse(evaluation.ideaAnalysisJson);
    } catch { }
    try {
      detailedErrors = JSON.parse(evaluation.detailedErrorsJson);
    } catch { }
    try {
      if (evaluation.criteriaDetailJson) {
        criteriaDetail = JSON.parse(evaluation.criteriaDetailJson);
      }
    } catch { }
    try {
      if (evaluation.appliedCapsJson) {
        appliedCaps = JSON.parse(evaluation.appliedCapsJson);
      }
    } catch { }

    return {
      id: evaluation.id,
      essayId: evaluation.essayId,
      overallBand: evaluation.overallBand,
      taTrScore: evaluation.taTrScore,
      ccScore: evaluation.ccScore,
      lrScore: evaluation.lrScore,
      graScore: evaluation.graScore,
      taskSubtype: evaluation.taskSubtype,
      appliedCaps,
      criteriaDetail,
      ideaAnalysis,
      detailedErrors,
      upgradedEssay: evaluation.upgradedEssay,
      createdAt: evaluation.createdAt,
    };
  }

  async generateUpgradedEssay(essayId: string): Promise<{ upgradedEssay: string }> {
    // Tắt tạo bài nâng cấp theo yêu cầu người dùng để tiết kiệm token và tài nguyên AI
    this.logger.log(`Skipping upgraded essay generation for ${essayId} to conserve AI resources.`);
    return { upgradedEssay: '' };
  }
}

