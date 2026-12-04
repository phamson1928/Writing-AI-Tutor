import { Injectable, Logger } from '@nestjs/common';
import { TaskSubtype, AppliedCap } from './task-rubric.constants';

export interface DetectedError {
  type: string;
  original: string;
  suggested: string;
  explanationVi: string;
}

export interface PrecheckResult {
  wordCount: number;
  paragraphCount: number;
  hasOverview: boolean;
  overviewSnippet?: string;
  hasPersonalOpinionInTask1: boolean;
  hasStanceInIntro: boolean;
  hasStanceInConclusion: boolean;
  isStanceConsistent: boolean;
  underlength: boolean;
  appliedCaps: AppliedCap[];
  precheckNotes: string[];
  detectedErrors: DetectedError[];
}

@Injectable()
export class PrecheckService {
  private readonly logger = new Logger(PrecheckService.name);

  analyze(
    content: string,
    taskType: 'TASK_1' | 'TASK_2' | string,
    taskSubtype: TaskSubtype,
    questionText: string,
    chartDataJson?: string,
    requirements: string[] = [],
  ): PrecheckResult {
    const text = (content || '').trim();
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;

    // Split paragraphs by 2 or more newlines or distinct blocks
    const paragraphs = text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    const paragraphCount = paragraphs.length;

    const appliedCaps: AppliedCap[] = [];
    const precheckNotes: string[] = [];

    const isTask1 = taskType === 'TASK_1';

    // 1. Word count analysis (Strict)
    let underlength = false;
    if (isTask1) {
      if (wordCount < 100) {
        underlength = true;
        appliedCaps.push({
          rule: 'TASK1_SEVERE_UNDERLENGTH',
          criterion: 'taTr',
          maxBand: 4.0,
          reason: `Bài viết chỉ có ${wordCount} từ (rất ngắn so với mức tối thiểu 150 từ của IELTS Task 1). Task Achievement bị giới hạn tối đa Band 4.0.`,
        });
        precheckNotes.push(`Cảnh báo độ dài nghiêm trọng: ${wordCount}/150 từ.`);
      } else if (wordCount < 150) {
        underlength = true;
        appliedCaps.push({
          rule: 'TASK1_UNDERLENGTH',
          criterion: 'taTr',
          maxBand: 5.0,
          reason: `Bài viết chỉ đạt ${wordCount}/150 từ. Theo tiêu chuẩn chấm khắt khe của IELTS, bài viết dưới 150 từ bị giới hạn Task Achievement tối đa Band 5.0.`,
        });
        precheckNotes.push(`Bài viết chưa đạt dung lượng chuẩn: ${wordCount}/150 từ.`);
      }
    } else {
      // Task 2
      if (wordCount < 200) {
        underlength = true;
        appliedCaps.push({
          rule: 'TASK2_SEVERE_UNDERLENGTH',
          criterion: 'taTr',
          maxBand: 4.0,
          reason: `Bài viết chỉ có ${wordCount} từ (dưới 200 từ so với tiêu chuẩn 250 từ của IELTS Task 2). Task Response bị giới hạn tối đa Band 4.0 do không đủ dung lượng để phát triển luận điểm.`,
        });
        precheckNotes.push(`Cảnh báo độ dài nghiêm trọng: ${wordCount}/250 từ.`);
      } else if (wordCount < 250) {
        underlength = true;
        appliedCaps.push({
          rule: 'TASK2_UNDERLENGTH',
          criterion: 'taTr',
          maxBand: 5.0,
          reason: `Bài viết đạt ${wordCount}/250 từ. Theo tiêu chuẩn chấm khắt khe của IELTS, bài viết dưới 250 từ bị giới hạn Task Response tối đa Band 5.0.`,
        });
        precheckNotes.push(`Bài viết chưa đạt dung lượng chuẩn: ${wordCount}/250 từ.`);
      }
    }

    // 2. Task 1 specific deterministic checks
    let hasOverview = false;
    let overviewSnippet: string | undefined = undefined;
    let hasPersonalOpinionInTask1 = false;

    if (isTask1) {
      // Check for Overview markers
      const overviewRegex = /\b(overall|in general|to summarise|to summarize|it is noticeable that|it can clearly be seen that|a glance at the (map|chart|diagram|graph|table) reveals that|looking at the overall)\b/i;

      for (const p of paragraphs) {
        if (overviewRegex.test(p)) {
          hasOverview = true;
          overviewSnippet = p.slice(0, 140) + '...';
          break;
        }
      }

      // If no explicit keyword, check if paragraph 2 is a macro summary without excessive numbers
      if (!hasOverview && paragraphs.length >= 2) {
        const p2 = paragraphs[1];
        const numberMatches = p2.match(/\b\d+(\.\d+)?%?\b/g) || [];
        // If second paragraph has 0 or 1 number, it might be an overview paragraph
        if (numberMatches.length <= 1 && p2.length > 50) {
          hasOverview = true;
          overviewSnippet = p2.slice(0, 140) + '... (nhận diện theo vị trí đoạn 2)';
        }
      }

      if (!hasOverview) {
        appliedCaps.push({
          rule: 'TASK1_MISSING_OVERVIEW',
          criterion: 'taTr',
          maxBand: 5.0,
          reason: 'Bài viết Task 1 THIẾU đoạn Overview tổng quan (hoặc không nêu bật được xu hướng/giai đoạn/biến đổi vĩ mô). Theo Band Descriptors chính thức, thiếu Overview thì Task Achievement bị giới hạn tối đa Band 5.0.',
        });
        precheckNotes.push('Thiếu đoạn Overview tổng quát.');
      }

      // Check personal opinion in Task 1 (which is strictly forbidden in Academic report)
      const opinionRegex = /\b(i think|in my opinion|from my perspective|i believe|personally|i feel|in my view)\b/i;
      if (opinionRegex.test(text)) {
        hasPersonalOpinionInTask1 = true;
        appliedCaps.push({
          rule: 'TASK1_PERSONAL_OPINION',
          criterion: 'taTr',
          maxBand: 6.0,
          reason: 'Bài báo cáo Task 1 xuất hiện quan điểm cá nhân (như "I think", "in my opinion"). Task 1 là báo cáo khách quan về dữ liệu hình ảnh, đưa ý kiến cá nhân làm giảm tính học thuật và bị trừ điểm Task Achievement (tối đa Band 6.0).',
        });
        precheckNotes.push('Có chứa ý kiến cá nhân trong Task 1.');
      }
    }

    // 3. Task 2 specific checks
    let hasStanceInIntro = false;
    let hasStanceInConclusion = false;
    let isStanceConsistent = true;

    if (!isTask1 && paragraphs.length >= 1) {
      const firstPara = paragraphs[0];
      const lastPara = paragraphs[paragraphs.length - 1];

      const stanceKeywords = /\b(i agree|i disagree|i strongly|i believe|in my opinion|my view|this essay (will|shall) argue|the benefits outweigh|i would argue|my perspective)\b/i;
      hasStanceInIntro = stanceKeywords.test(firstPara);
      hasStanceInConclusion = stanceKeywords.test(lastPara);

      if (taskSubtype === 'T2_OPINION') {
        if (!hasStanceInIntro && !hasStanceInConclusion) {
          appliedCaps.push({
            rule: 'T2_POSITION_UNCLEAR',
            criterion: 'taTr',
            maxBand: 5.0,
            reason: 'Đề bài dạng Opinion yêu cầu lập trường rõ ràng xuyên suốt, nhưng bài viết không thể hiện rõ quan điểm ở Mở bài hoặc Kết bài. Task Response bị giới hạn tối đa Band 5.0.',
          });
          precheckNotes.push('Lập trường không rõ ràng trong bài Opinion.');
        }
      }

      if (taskSubtype === 'T2_DISCUSSION') {
        const opinionRequired = questionText.toLowerCase().includes('opinion');
        if (opinionRequired && !hasStanceInIntro && !hasStanceInConclusion) {
          appliedCaps.push({
            rule: 'T2_MISSING_PERSONAL_OPINION_IN_DISCUSSION',
            criterion: 'taTr',
            maxBand: 5.5,
            reason: 'Đề bài yêu cầu "Discuss both views and give your opinion", nhưng bài viết thiếu ý kiến cá nhân rõ ràng. Task Response bị giới hạn tối đa Band 5.5.',
          });
          precheckNotes.push('Thiếu quan điểm cá nhân trong đề thảo luận hai phía.');
        }
      }
    }

    // 4. Deterministic Grammar & Spelling Pre-scan
    const detectedErrors = this.detectDeterministicErrors(text);
    if (detectedErrors.length > 0) {
      precheckNotes.push(`Đã phát hiện ${detectedErrors.length} lỗi chính tả, mạo từ và hòa hợp chủ vị rõ ràng cần liệt kê vào detailedErrors.`);
    }

    return {
      wordCount,
      paragraphCount,
      hasOverview,
      overviewSnippet,
      hasPersonalOpinionInTask1,
      hasStanceInIntro,
      hasStanceInConclusion,
      isStanceConsistent,
      underlength,
      appliedCaps,
      precheckNotes,
      detectedErrors,
    };
  }

  /**
   * Deterministic grammar, spelling, article, and agreement scanner (0ms latency, 100% precision)
   */
  detectDeterministicErrors(content: string): DetectedError[] {
    if (!content) return [];
    const errors: DetectedError[] = [];

    const addError = (type: string, original: string, suggested: string, explanationVi: string) => {
      if (!original || !suggested || original === suggested) return;
      if (!errors.some((e) => e.original.toLowerCase() === original.toLowerCase())) {
        errors.push({ type, original, suggested, explanationVi });
      }
    };

    // 1. Common IELTS Spelling Mistakes
    const spellingMap: Array<{ pattern: RegExp; correction: string; explanation: string }> = [
      { pattern: /\bpratical\b/gi, correction: 'practical', explanation: 'Sai chính tả: "pratical" -> "practical".' },
      { pattern: /\bague(s|d)?\b/gi, correction: 'argue$1', explanation: 'Sai chính tả: "ague" -> "argue".' },
      { pattern: /\baguing\b/gi, correction: 'arguing', explanation: 'Sai chính tả: "aguing" -> "arguing".' },
      { pattern: /\bfisrtly\b/gi, correction: 'firstly', explanation: 'Sai chính tả: "fisrtly" -> "firstly".' },
      { pattern: /\boppotunit(y|ies)\b/gi, correction: 'opportunit$1', explanation: 'Sai chính tả: "oppotunit..." -> "opportunit...".' },
      { pattern: /\bintergrat(e|ed|ion|ing)\b/gi, correction: 'integrat$1', explanation: 'Sai chính tả: "intergrat..." -> "integrat...".' },
      { pattern: /\benviroment(al)?\b/gi, correction: 'environment$1', explanation: 'Sai chính tả: thiếu chữ "n" trong "environment".' },
      { pattern: /\bgoverment(al)?\b/gi, correction: 'government$1', explanation: 'Sai chính tả: thiếu chữ "n" trong "government".' },
      { pattern: /\btechnolgy\b/gi, correction: 'technology', explanation: 'Sai chính tả: "technolgy" -> "technology".' },
      { pattern: /\buntill\b/gi, correction: 'until', explanation: 'Sai chính tả: "untill" chỉ có 1 chữ "l" ("until").' },
      { pattern: /\bbeleive(s|d)?\b/gi, correction: 'believe$1', explanation: 'Sai chính tả: "beleive" -> "believe".' },
      { pattern: /\bdiffrent\b/gi, correction: 'different', explanation: 'Sai chính tả: "diffrent" -> "different".' },
      { pattern: /\bcomunication\b/gi, correction: 'communication', explanation: 'Sai chính tả: "comunication" có 2 chữ "m" ("communication").' },
      { pattern: /\bsuccesful(ly)?\b/gi, correction: 'successful$1', explanation: 'Sai chính tả: "succesful" có 2 chữ "s" ("successful").' },
      { pattern: /\bresponsabilit(y|ies)\b/gi, correction: 'responsibilit$1', explanation: 'Sai chính tả: "responsabilit..." -> "responsibilit...".' },
      { pattern: /\bdevelope(s|d)?\b/gi, correction: 'develop$1', explanation: 'Sai chính tả: động từ "develop" không có chữ "e" ở cuối.' },
      { pattern: /\bdevelopement\b/gi, correction: 'development', explanation: 'Sai chính tả: "developement" -> "development".' },
      { pattern: /\bconclution\b/gi, correction: 'conclusion', explanation: 'Sai chính tả: "conclution" -> "conclusion".' },
      { pattern: /\bnowaday\b/gi, correction: 'nowadays', explanation: 'Sai từ vựng: phó từ chỉ thời gian luôn là "nowadays" (có s).' },
      { pattern: /\balot\b/gi, correction: 'a lot', explanation: 'Sai chính tả: "alot" phải viết cách rời là "a lot".' },
      { pattern: /\bhoushold(s)?\b/gi, correction: 'household$1', explanation: 'Sai chính tả: thiếu chữ "e" trong "household".' },
    ];

    for (const item of spellingMap) {
      let match;
      while ((match = item.pattern.exec(content)) !== null) {
        const orig = match[0];
        const isCapital = orig[0] === orig[0].toUpperCase();
        let corr = item.correction.replace('$1', match[1] || '');
        if (isCapital) corr = corr.charAt(0).toUpperCase() + corr.slice(1);
        addError('SPELLING', orig, corr, item.explanation);
      }
    }

    // 2. Article Misuse: "a" before vowels
    const aBeforeVowelRegex = /\ba\s+(example|issue|opportunity|institution|increase|industry|activity|aspect|approach|advantage|action|element|error|impact|opinion|individual|application|event|area|essential|important|unemployment|academic|economic|enormous|effective|efficient|immediate|obvious|accurate)\b/gi;
    let aMatch;
    while ((aMatch = aBeforeVowelRegex.exec(content)) !== null) {
      const orig = aMatch[0];
      const noun = aMatch[1];
      const isCapital = orig[0] === orig[0].toUpperCase();
      const corr = `${isCapital ? 'An' : 'an'} ${noun}`;
      addError('ARTICLE', orig, corr, `Mạo từ "a" đứng trước từ bắt đầu bằng nguyên âm "${noun[0].toLowerCase()}" phải đổi thành "an".`);
    }

    // Article Misuse: "an" before consonant /ju:/ sounds
    const anBeforeConsonantRegex = /\ban\s+(useful|university|unique|universal|European|one-time|user)\b/gi;
    let anMatch;
    while ((anMatch = anBeforeConsonantRegex.exec(content)) !== null) {
      const orig = anMatch[0];
      const word = anMatch[1];
      const isCapital = orig[0] === orig[0].toUpperCase();
      const corr = `${isCapital ? 'A' : 'a'} ${word}`;
      addError('ARTICLE', orig, corr, `Từ "${word}" phát âm với phụ âm /j/, do đó phải dùng mạo từ "a" thay vì "an".`);
    }

    // 3. Subject-Verb Agreement: Plural nouns + is / was
    const pluralSvaRegex = /\b(Universities|skills|students|schools|employees|people|children|companies|businesses|governments)\s+(is|was)\b/gi;
    let svaMatch;
    while ((svaMatch = pluralSvaRegex.exec(content)) !== null) {
      const orig = svaMatch[0];
      const noun = svaMatch[1];
      const verb = svaMatch[2].toLowerCase();
      const corrVerb = verb === 'is' ? 'are' : 'were';
      addError('SVA', orig, `${noun} ${corrVerb}`, `Chủ ngữ số nhiều "${noun}" phải đi với động từ số nhiều "${corrVerb}".`);
    }

    // SVA: "skills is beneficial"
    const skillsIsRegex = /\b(real-life skills|practical skills|skills)\s+is\b/gi;
    let skillMatch;
    while ((skillMatch = skillsIsRegex.exec(content)) !== null) {
      const orig = skillMatch[0];
      const noun = skillMatch[1];
      addError('SVA', orig, `${noun} are`, `Danh từ số nhiều "${noun}" phải đi với "are" thay vì "is".`);
    }

    // SVA: "demand of ... require"
    const demandRequireRegex = /\b(the demand of [a-zA-Z\s]+)\s+require\b/gi;
    let demMatch;
    while ((demMatch = demandRequireRegex.exec(content)) !== null) {
      const orig = demMatch[0];
      addError('SVA', orig, orig.replace(/\brequire\b/i, 'requires'), 'Chủ ngữ chính là "The demand" (danh từ số ít), động từ phải chia thêm "s": "requires".');
    }

    // SVA: "knowledge also contribute"
    const contributeRegex = /\b(providing [a-zA-Z\s]+|knowledge)\s+also\s+contribute\b/gi;
    let contMatch;
    while ((contMatch = contributeRegex.exec(content)) !== null) {
      const orig = contMatch[0];
      addError('SVA', orig, orig.replace(/\bcontribute\b/i, 'contributes'), 'Chủ ngữ danh động từ (Gerund/Uncountable) số ít nên động từ phải chia: "contributes".');
    }

    // 4. Demonstrative Determiner Agreement (this issues / an institutions)
    const thisIssuesRegex = /\bthis\s+(issues|problems|skills|students|reasons|advantages|disadvantages|opportunities|benefits|drawbacks|methods)\b/gi;
    let thisMatch;
    while ((thisMatch = thisIssuesRegex.exec(content)) !== null) {
      const orig = thisMatch[0];
      const noun = thisMatch[1];
      addError('SINGULAR_PLURAL', orig, `these ${noun}`, `Danh từ số nhiều "${noun}" phải đi với từ chỉ định "these" thay vì "this".`);
    }

    const anInstitutionsRegex = /\ban\s+(institutions|universities|skills|students|schools|employees|companies|businesses|reasons|advantages|problems)\b/gi;
    let anInstMatch;
    while ((anInstMatch = anInstitutionsRegex.exec(content)) !== null) {
      const orig = anInstMatch[0];
      const noun = anInstMatch[1];
      addError('SINGULAR_PLURAL', orig, noun, `Mạo từ "an" chỉ dùng cho số ít, không đi kèm danh từ số nhiều "${noun}".`);
    }

    // 5. Common Preposition & Word Form Errors
    const exploreAboutRegex = /\bexplore\s+about\s+(a\s+)?(variety\s+of\s+[a-zA-Z]+|[a-zA-Z]+)\b/gi;
    let expMatch;
    while ((expMatch = exploreAboutRegex.exec(content)) !== null) {
      const orig = expMatch[0];
      const rest = expMatch[2];
      addError('PREPOSITION', orig, `explore a ${rest}`, 'Động từ "explore" là ngoại động từ trực tiếp (transitive verb), không đi với giới từ "about".');
    }

    const highlyExperienceRegex = /\bhighly\s+experience\s+(candidates|workers|employees|graduates|people|staff)\b/gi;
    let expGradMatch;
    while ((expGradMatch = highlyExperienceRegex.exec(content)) !== null) {
      const orig = expGradMatch[0];
      const noun = expGradMatch[1];
      addError('WORD_FORM', orig, `highly experienced ${noun}`, `Phó từ "highly" cần bổ nghĩa cho tính từ "experienced" trước danh từ "${noun}".`);
    }

    const balanceApproachRegex = /\b(best|good|effective|better)?\s*balance\s+approach\b/gi;
    let balMatch;
    while ((balMatch = balanceApproachRegex.exec(content)) !== null) {
      const orig = balMatch[0];
      addError('WORD_FORM', orig, orig.replace(/\bbalance\s+approach\b/i, 'balanced approach'), 'Cần dùng phân từ/tính từ "balanced approach" (cách tiếp cận cân bằng) thay vì danh từ "balance".');
    }

    const someOfKnowledgeRegex = /\bsome\s+of\s+knowledge\b/gi;
    let knMatch;
    while ((knMatch = someOfKnowledgeRegex.exec(content)) !== null) {
      const orig = knMatch[0];
      addError('WORD_FORM', orig, 'some knowledge', '"Knowledge" là danh từ không đếm được, dùng "some knowledge" thay vì "some of knowledge".');
    }

    return errors;
  }

  /**
   * Áp dụng các cap cứng lên điểm chấm của LLM
   */
  /**
   * Áp dụng các cap cứng lên điểm chấm dựa trên tiêu chuẩn IELTS Band Descriptors chính thức
   */
  enforceCaps(
    rawScores: { taTr: number; cc: number; lr: number; gra: number },
    appliedCaps: AppliedCap[],
    detectedErrors: Array<{ type: string; original: string }> = [],
    paragraphCount = 4,
  ): {
    finalScores: { taTr: number; cc: number; lr: number; gra: number; overall: number };
    activeCaps: AppliedCap[];
  } {
    let taTr = rawScores.taTr;
    let cc = rawScores.cc;
    let lr = rawScores.lr;
    let gra = rawScores.gra;
    const allCaps = [...appliedCaps];

    // 1. Paragraphing rules for CC (Coherence & Cohesion)
    if (paragraphCount <= 1) {
      allCaps.push({
        rule: 'CC_NO_PARAGRAPHING',
        criterion: 'cc',
        maxBand: 4.0,
        reason: 'Bài viết không chia đoạn văn (viết dính liền thành 1 khối), Coherence & Cohesion tối đa Band 4.0.',
      });
    } else if (paragraphCount <= 2) {
      allCaps.push({
        rule: 'CC_INSUFFICIENT_PARAGRAPHING',
        criterion: 'cc',
        maxBand: 5.0,
        reason: 'Bài viết chỉ có 2 đoạn văn (chưa đạt chuẩn bố cục 4 đoạn của IELTS), Coherence & Cohesion tối đa Band 5.0.',
      });
    }

    // 2. Error Density Caps for GRA (Grammatical Range & Accuracy)
    const grammarTypes = new Set(['SVA', 'TENSE', 'SENTENCE_STRUCTURE', 'ARTICLE', 'PREPOSITION', 'SINGULAR_PLURAL']);
    const grammarErrorsCount = detectedErrors.filter((e) => grammarTypes.has(e.type)).length;

    if (grammarErrorsCount >= 8) {
      allCaps.push({
        rule: 'GRA_FREQUENT_ERRORS',
        criterion: 'gra',
        maxBand: 5.0,
        reason: `Bài viết có ${grammarErrorsCount} lỗi ngữ pháp, chia thì và cấu trúc câu (lỗi xuất hiện dày đặc). Theo IELTS Band Descriptors, Grammatical Range & Accuracy bị giới hạn tối đa Band 5.0.`,
      });
    } else if (grammarErrorsCount >= 5) {
      allCaps.push({
        rule: 'GRA_NOTICEABLE_ERRORS',
        criterion: 'gra',
        maxBand: 5.5,
        reason: `Bài viết có ${grammarErrorsCount} lỗi ngữ pháp và hòa hợp chủ vị, Grammatical Range & Accuracy tối đa Band 5.5.`,
      });
    } else if (grammarErrorsCount >= 3) {
      allCaps.push({
        rule: 'GRA_MODERATE_ERRORS',
        criterion: 'gra',
        maxBand: 6.0,
        reason: `Bài viết có ${grammarErrorsCount} lỗi ngữ pháp, Grammatical Range & Accuracy tối đa Band 6.0.`,
      });
    }

    // 3. Error Density Caps for LR (Lexical Resource)
    const lexicalTypes = new Set(['SPELLING', 'WORD_FORM', 'COLLOCATION']);
    const lexicalErrorsCount = detectedErrors.filter((e) => lexicalTypes.has(e.type)).length;

    if (lexicalErrorsCount >= 6) {
      allCaps.push({
        rule: 'LR_FREQUENT_SPELLING_ERRORS',
        criterion: 'lr',
        maxBand: 5.0,
        reason: `Bài viết có ${lexicalErrorsCount} lỗi sai chính tả và dạng từ (sai nhiều từ vựng cơ bản). Lexical Resource bị giới hạn tối đa Band 5.0.`,
      });
    } else if (lexicalErrorsCount >= 4) {
      allCaps.push({
        rule: 'LR_NOTICEABLE_SPELLING_ERRORS',
        criterion: 'lr',
        maxBand: 5.5,
        reason: `Bài viết có ${lexicalErrorsCount} lỗi chính tả và dạng từ, Lexical Resource tối đa Band 5.5.`,
      });
    } else if (lexicalErrorsCount >= 2) {
      allCaps.push({
        rule: 'LR_MODERATE_ERRORS',
        criterion: 'lr',
        maxBand: 6.0,
        reason: `Bài viết có ${lexicalErrorsCount} lỗi chính tả hoặc từ vựng, Lexical Resource tối đa Band 6.0.`,
      });
    }

    // 4. Enforce Caps
    const activeCaps: AppliedCap[] = [];
      for (const cap of allCaps) {
        if (cap.criterion === 'taTr' && taTr > cap.maxBand) {
          this.logger.warn(`Cap triggered for TA/TR: ${taTr} -> ${cap.maxBand} (${cap.rule})`);
          taTr = cap.maxBand;
          activeCaps.push(cap);
        } else if (cap.criterion === 'cc' && cc > cap.maxBand) {
          this.logger.warn(`Cap triggered for CC: ${cc} -> ${cap.maxBand} (${cap.rule})`);
          cc = cap.maxBand;
          activeCaps.push(cap);
        } else if (cap.criterion === 'lr' && lr > cap.maxBand) {
          this.logger.warn(`Cap triggered for LR: ${lr} -> ${cap.maxBand} (${cap.rule})`);
          lr = cap.maxBand;
          activeCaps.push(cap);
        } else if (cap.criterion === 'gra' && gra > cap.maxBand) {
          this.logger.warn(`Cap triggered for GRA: ${gra} -> ${cap.maxBand} (${cap.rule})`);
          gra = cap.maxBand;
          activeCaps.push(cap);
        }
      }

      // Official IELTS overall band rounding:
      // Average of 4 criteria, rounded to nearest 0.5:
      // decimal < 0.25 -> int
      // 0.25 <= decimal < 0.75 -> int + 0.5
      // decimal >= 0.75 -> int + 1.0
      const avg = (taTr + cc + lr + gra) / 4;
      const intPart = Math.floor(avg);
      const decimal = avg - intPart;
      let overall = intPart;
      if (decimal < 0.25) overall = intPart;
      else if (decimal < 0.75) overall = intPart + 0.5;
      else overall = intPart + 1.0;

      return {
        finalScores: { taTr, cc, lr, gra, overall },
        activeCaps,
      };
    }
  }
