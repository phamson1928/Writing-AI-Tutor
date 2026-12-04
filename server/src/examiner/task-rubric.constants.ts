export type Task1Subtype = 'TASK1_DATA' | 'TASK1_MAP' | 'TASK1_PROCESS' | 'TASK1_MIXED';
export type Task2Subtype =
  | 'T2_OPINION'
  | 'T2_DISCUSSION'
  | 'T2_ADV_DISADV'
  | 'T2_PROBLEM_SOLUTION'
  | 'T2_TWO_PART'
  | 'T2_HYBRID';

export type TaskSubtype = Task1Subtype | Task2Subtype;

export interface AppliedCap {
  rule: string;
  criterion: 'taTr' | 'cc' | 'lr' | 'gra' | 'overall';
  maxBand: number;
  reason: string;
}

export interface CriterionFeedback {
  score: number;
  label: string;
  evidenceQuotes: string[];
  strengths: string[];
  weaknesses: string[];
  whyNotHigher: string;
  howToReachNextBand: string;
  feedbackText: string;
}

export interface DetailedCriteriaEvaluation {
  taTr: CriterionFeedback;
  cc: CriterionFeedback;
  lr: CriterionFeedback;
  gra: CriterionFeedback;
  appliedCaps: AppliedCap[];
}

/**
 * Tự động phát hiện taskSubtype từ questionText và chartData
 */
export function detectTaskSubtype(
  taskType: 'TASK_1' | 'TASK_2' | string,
  questionText: string,
  chartType?: string,
): TaskSubtype {
  const lowerQ = (questionText || '').toLowerCase();
  const lowerChart = (chartType || '').toLowerCase();

  if (taskType === 'TASK_1') {
    if (
      lowerChart.includes('map') ||
      lowerQ.includes('map') ||
      lowerQ.includes('plan of') ||
      lowerQ.includes('development of') ||
      lowerQ.includes('layout')
    ) {
      return 'TASK1_MAP';
    }
    if (
      lowerChart.includes('process') ||
      lowerChart.includes('diagram') ||
      lowerChart.includes('flow') ||
      lowerChart.includes('life cycle') ||
      lowerQ.includes('process') ||
      lowerQ.includes('how ') ||
      lowerQ.includes('life cycle') ||
      lowerQ.includes('stages') ||
      lowerQ.includes('manufacture') ||
      lowerQ.includes('produced')
    ) {
      return 'TASK1_PROCESS';
    }
    if (
      lowerChart.includes('mixed') ||
      lowerChart.includes('and') ||
      (lowerQ.includes('table') && (lowerQ.includes('chart') || lowerQ.includes('graph'))) ||
      (lowerQ.includes('pie chart') && lowerQ.includes('bar chart'))
    ) {
      return 'TASK1_MIXED';
    }
    return 'TASK1_DATA';
  }

  // TASK_2 detection based on question structure
  const hasDiscussBoth =
    lowerQ.includes('discuss both views') ||
    lowerQ.includes('discuss both these views') ||
    lowerQ.includes('discuss both sides');

  const hasOutweigh =
    lowerQ.includes('outweigh') ||
    lowerQ.includes('more advantages than disadvantages') ||
    lowerQ.includes('more benefits than drawbacks');

  const hasAdvDisadv =
    lowerQ.includes('advantages and disadvantages') ||
    lowerQ.includes('benefits and drawbacks') ||
    lowerQ.includes('pros and cons') ||
    lowerQ.includes('positive and negative');

  const hasProblemSolution =
    (lowerQ.includes('causes') || lowerQ.includes('problems') || lowerQ.includes('reasons') || lowerQ.includes('why')) &&
    (lowerQ.includes('solutions') || lowerQ.includes('measures') || lowerQ.includes('how to solve') || lowerQ.includes('can be done') || lowerQ.includes('how can'));

  const hasOpinion =
    lowerQ.includes('to what extent do you agree') ||
    lowerQ.includes('do you agree or disagree') ||
    lowerQ.includes('what is your opinion') ||
    lowerQ.includes('is this a positive or negative');

  // Check two question marks or explicit two-part questions
  const questionMarksCount = (questionText.match(/\?/g) || []).length;

  if (hasDiscussBoth) return 'T2_DISCUSSION';
  if (hasOutweigh || hasAdvDisadv) return 'T2_ADV_DISADV';
  if (hasProblemSolution) return 'T2_PROBLEM_SOLUTION';
  if (questionMarksCount >= 2 && !hasOpinion) return 'T2_TWO_PART';
  if (hasOpinion) return 'T2_OPINION';

  return 'T2_OPINION';
}

/**
 * Trích xuất danh sách các yêu cầu bắt buộc (requirements) của đề bài Task 2 / Task 1
 */
export function extractTaskRequirements(
  subtype: TaskSubtype,
  questionText: string,
): string[] {
  switch (subtype) {
    case 'TASK1_DATA':
      return [
        'Chọn lọc và báo cáo các đặc điểm nổi bật nhất (Key features: điểm cao nhất, thấp nhất, mốc biến động mạnh).',
        'So sánh trực tiếp các đối tượng/nhóm số liệu có liên quan.',
        'Đoạn Overview rõ ràng tóm tắt 1-2 xu hướng chung lớn nhất, TUYỆT ĐỐI không ghi số liệu chi tiết trong Overview.',
        'Trích dẫn số liệu chính xác kèm đơn vị đo lường tương ứng.',
      ];
    case 'TASK1_MAP':
      return [
        'Overview khái quát sự chuyển mình tổng thể của địa điểm (đô thị hóa, hiện đại hóa, thay đổi từ công nghiệp sang dân cư...).',
        'Bao quát tất cả các thay đổi quy hoạch chính (công trình xây mới, phá dỡ, chuyển đổi công năng, mở rộng hoặc giữ nguyên).',
        'Sử dụng ngôn ngữ phương hướng và vị trí không gian chính xác (Bắc, Nam, Đông, Tây, đối diện, kế cận).',
        'Sử dụng thể bị động (passive voice) chuẩn mực và chia thì chuẩn xác theo mốc thời gian của bản đồ.',
      ];
    case 'TASK1_PROCESS':
      return [
        'Overview nêu rõ tổng số bước/giai đoạn, điểm bắt đầu, điểm kết thúc và tính chất quy trình (tuần hoàn hay tuyến tính).',
        'Mô tả đầy đủ tất cả các giai đoạn theo đúng trình tự thời gian, KHÔNG bỏ sót bước nào.',
        'Sử dụng thể bị động (passive voice) cho quy trình nhân tạo / thể chủ động cho vòng đời tự nhiên.',
        'Sử dụng đa dạng các từ nối chỉ trình tự (initially, subsequently, once X has been..., following this, culminating in).',
      ];
    case 'TASK1_MIXED':
      return [
        'Đoạn Overview BẮT BUỘC khái quát được đặc điểm chính của CẢ HAI biểu đồ/bảng số liệu.',
        'Chọn lọc dữ liệu tinh gọn từ từng biểu đồ, tránh liệt kê chi tiết quá tải.',
        'Không so sánh gượng ép các đại lượng có đơn vị đo hoàn toàn khác nhau.',
      ];
    case 'T2_OPINION': {
      const lower = questionText.toLowerCase();
      const hasComparison =
        lower.includes('instead of') ||
        lower.includes('more than') ||
        lower.includes('rather than') ||
        lower.includes('better than');
      const reqs = [
        'Thể hiện lập trường (position) rõ ràng, dứt khoát ngay từ đoạn Mở bài.',
        'Duy trì lập trường nhất quán xuyên suốt từ Mở bài, các đoạn Thân bài đến Kết bài (không đổi ý ở Kết bài).',
        'Phát triển 2 luận điểm chính có chiều sâu theo chuỗi nhân quả (Causal Chain: A ➔ B ➔ C), có giải thích nguyên nhân và ví dụ thực tế.',
      ];
      if (hasComparison) {
        reqs.push('BẮT BUỘC so sánh đối ứng trực tiếp giữa hai vế trong đề bài (giải thích tại sao vế A lại ưu tiên hơn vế B hoặc vì sao không nên thay thế vế B).');
      }
      reqs.push('Kết bài khẳng định lại lập trường và tổng kết ngắn gọn các lý do chính.');
      return reqs;
    }
    case 'T2_DISCUSSION':
      return [
        'Phân tích công bằng, đầy đủ cả hai quan điểm đối lập nhau (mỗi quan điểm một đoạn Thân bài riêng).',
        'Nêu rõ ý kiến/lập trường cá nhân của người viết (ngay tại Mở bài hoặc Thân bài và khẳng định lại ở Kết bài).',
        'Phát triển các lập luận ủng hộ cho từng quan điểm kèm giải thích và ví dụ cụ thể.',
      ];
    case 'T2_ADV_DISADV':
      return [
        'Phân tích cả hai mặt: Mặt Lợi ích (Advantages) và Mặt Bất lợi (Disadvantages).',
        questionText.toLowerCase().includes('outweigh')
          ? 'BẮT BUỘC đưa ra phán quyết rõ ràng: Mặt nào chiếm ưu thế hơn (Outweigh) và bảo vệ lập luận này nhất quán.'
          : 'Phân tích khách quan và cân bằng giữa lợi ích và tác hại.',
        'Mỗi luận điểm đều có dẫn chứng và phân tích cụ thể.',
      ];
    case 'T2_PROBLEM_SOLUTION':
      return [
        'Phân tích chi tiết các nguyên nhân gốc rễ (Causes) hoặc vấn đề phát sinh (Problems).',
        'Đề xuất các giải pháp (Solutions/Measures) khả thi và trực tiếp đối ứng với các nguyên nhân/vấn đề đã nêu.',
        'Giải thích cách thức thực thi và hiệu quả của từng giải pháp.',
      ];
    case 'T2_TWO_PART':
      return [
        'Trả lời trực tiếp và đầy đủ CẢ HAI câu hỏi được đặt ra trong đề bài.',
        'Phân bổ dung lượng cân bằng: dành riêng một đoạn Thân bài cho Câu hỏi 1 và một đoạn Thân bài cho Câu hỏi 2.',
        'Mỗi câu trả lời đều có giải thích nguyên nhân và minh chứng cụ thể.',
      ];
    case 'T2_HYBRID':
      return [
        'Đáp ứng trọn vẹn mọi yêu cầu và câu hỏi kết hợp trong đề bài.',
        'Xác định lập trường rõ ràng và nhất quán.',
        'Triển khai các luận điểm có giải thích và ví dụ cụ thể.',
      ];
    default:
      return [
        'Trả lời đầy đủ tất cả các phần của đề bài.',
        'Lập trường rõ ràng, nhất quán.',
        'Luận điểm được phát triển có giải thích và dẫn chứng.',
      ];
  }
}
