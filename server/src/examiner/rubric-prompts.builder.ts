import { TaskSubtype } from './task-rubric.constants';

export class RubricPromptsBuilder {
  /**
   * Tạo system prompt cho Examiner dựa trên taskSubtype
   */
  static buildSystemPrompt(
    taskType: 'TASK_1' | 'TASK_2' | string,
    taskSubtype: TaskSubtype,
    aimBand: number,
    chartDataJson?: string,
    requirements: string[] = [],
  ): string {
    const isTask1 = taskType === 'TASK_1';

    let specificRubric = '';

    if (isTask1) {
      if (taskSubtype === 'TASK1_MAP') {
        specificRubric = `
[TIÊU CHÍ RIÊNG DÀNH CHO DẠNG ĐỀ BẢN ĐỒ - MAP CHANGES]:
1. Task Achievement (TA):
   - Đoạn Overview: BẮT BUỘC khái quát sự chuyển biến vĩ mô (ví dụ: đô thị hóa, hiện đại hóa, chuyển từ đất nông nghiệp sang dân cư/thương mại). TUYỆT ĐỐI không ghi số liệu hay chi tiết vụn vặt trong Overview.
   - Báo cáo các thay đổi quy hoạch chính: Kiểm tra xem học viên có bao quát các công trình bị phá dỡ (demolished/flattened), xây mới (constructed/erected), chuyển đổi công năng (converted into/replaced by), mở rộng (expanded/extended) hoặc giữ nguyên (remained unchanged) không. Bỏ sót khu vực quan trọng sẽ bị trừ điểm TA.
   - Ngôn ngữ phương hướng và vị trí: Bắt buộc dùng đúng các giới từ không gian và la bàn (in the north-east, to the south of, adjacent to, opposite, flanking the road).
   - Tuyệt đối KHÔNG đưa ý kiến cá nhân ("I think", "In my opinion") hoặc suy diễn nguyên nhân không có trong hình.

2. Lexical Resource (LR) & Grammatical Range and Accuracy (GRA) cho Map:
   - Thì của động từ: Phải khớp chuẩn xác với mốc thời gian của bản đồ (Quá khứ đơn nếu là mốc quá khứ; Hiện tại hoàn thành "has been built" nếu từ quá khứ đến nay; Tương lai/Bị động dự kiến "is projected to be built" nếu là bản đồ quy hoạch).
   - Thể bị động (Passive voice): Vì không quan tâm ai xây dựng nên bắt buộc sử dụng thể bị động học thuật linh hoạt (was cleared to make way for, has been transformed into).`;
      } else if (taskSubtype === 'TASK1_PROCESS') {
        specificRubric = `
[TIÊU CHÍ RIÊNG DÀNH CHO DẠNG ĐỀ QUY TRÌNH - PROCESS DIAGRAM]:
1. Task Achievement (TA):
   - Đoạn Overview: BẮT BUỘC nêu rõ (1) Tổng số bước/giai đoạn trong quy trình, (2) Điểm bắt đầu (nguyên liệu thô/giai đoạn đầu), (3) Điểm kết thúc (thành phẩm/kết quả cuối), (4) Quy trình nhân tạo tuyến tính (linear) hay vòng đời tự nhiên tuần hoàn (cyclical).
   - Bao quát toàn bộ các bước: Học viên BẮT BUỘC phải mô tả tất cả các giai đoạn theo đúng trình tự thời gian. BỎ SÓT DÙ CHỈ 1 BƯỚC quan trọng là điểm TA bị giới hạn tối đa Band 5.0.
   - Tuyệt đối không tự ý thêm các bước không có trong sơ đồ (hallucination).

2. Lexical Resource (LR) & Grammatical Range and Accuracy (GRA) cho Process:
   - Thể chủ động vs Bị động: 
     * Nếu là quy trình nhân tạo (sản xuất xi măng, tái chế): BẮT BUỘC dùng Thể bị động (are crushed, is heated, are transported). Dùng chủ động máy móc sẽ bị trừ điểm GRA.
     * Nếu là vòng đời tự nhiên (vòng đời ếch, bướm): DÙNG Thể chủ động tự nhiên (larvae emerge, lay eggs).
   - Từ nối chỉ trình tự (Sequencing language): Phải đa dạng và tự nhiên (Initially, following this, subsequently, once X has been completed, simultaneously, culminating in). Trừ điểm Cohesion nếu lặp máy móc "Firstly, Secondly, Thirdly...".`;
      } else if (taskSubtype === 'TASK1_MIXED') {
        specificRubric = `
[TIÊU CHÍ RIÊNG DÀNH CHO DẠNG ĐỀ KẾT HỢP - MIXED CHARTS]:
1. Task Achievement (TA):
   - Đoạn Overview: BẮT BUỘC phải tổng hợp được xu hướng/đặc điểm nổi bật của CẢ HAI biểu đồ/bảng số liệu. Nếu Overview chỉ nói về 1 hình và bỏ quên hình kia, điểm TA bị giới hạn tối đa Band 5.0.
   - Chọn lọc chi tiết: Học viên phải tóm tắt tinh gọn, chỉ nêu các con số đắt giá nhất của từng biểu đồ, không liệt kê tràn lan.
   - Không so sánh gượng ép các đại lượng đo lường không liên quan.`;
      } else {
        // TASK1_DATA
        specificRubric = `
[TIÊU CHÍ RIÊNG DÀNH CHO DẠNG ĐỀ BIỂU ĐỒ SỐ LIỆU - DATA CHARTS]:
1. Task Achievement (TA):
   - Đoạn Overview: Nêu rõ 1-2 xu hướng bao quát nhất (tăng/giảm chung, đối tượng luôn dẫn đầu, đối tượng thấp nhất). KHÔNG ghi số liệu chi tiết trong Overview. Thiếu Overview thì điểm TA tối đa Band 5.0.
   - Chọn lọc đặc điểm nổi bật (Key features): Nêu bật mốc cao nhất, thấp nhất, điểm giao nhau, bước nhảy vọt hay sụt giảm mạnh. Tuyệt đối không liệt kê số cơ học theo kiểu danh sách.
   - So sánh trực tiếp: Luôn so sánh giữa các đường/cột với nhau ("Trong khi A tăng mạnh lên X thì B lại giảm xuống Y").
   - Độ chính xác số liệu: Bắt lỗi nếu ghi sai số liệu, nhầm đơn vị (triệu vs nghìn, % vs số người).`;
      }
    } else {
      // TASK_2
      specificRubric = `
[TIÊU CHÍ RIÊNG DÀNH CHO DẠNG ĐỀ TASK 2 (${taskSubtype})]:
1. Task Response (TR):
   - Yêu cầu cốt lõi của dạng ${taskSubtype}:
     ${requirements.map((r, i) => `* ${i + 1}. ${r}`).join('\n     ')}
   - Lập trường (Position): Phải rõ ràng từ Mở bài đến Kết bài. Nếu thiếu lập trường hoặc Kết bài mâu thuẫn Mở bài, TR tối đa Band 5.0.
   - Chiều sâu luận điểm (Idea development): Mỗi đoạn Thân bài cần có Câu chủ đề (Topic Sentence) -> Giải thích nguyên nhân (Explain) -> Ví dụ thực tế (Example). Tránh phát biểu chung chung (over-generalisation) hoặc chỉ nêu quan điểm mà không giải thích vì sao.
   - Tránh lạc đề: Bám sát câu hỏi đề bài, không viết sang chủ đề chung chung học thuộc lòng.

2. Coherence and Cohesion (CC):
   - Bố cục 4 đoạn rõ ràng (Mở bài, Thân bài 1, Thân bài 2, Kết bài).
   - Mỗi đoạn thân bài tập trung vào MỘT ý niệm trung tâm rõ rệt.
   - Dùng từ nối học thuật tự nhiên, tránh lạm dụng máy móc các liên từ đầu câu.

3. Lexical Resource (LR):
   - Sử dụng từ vựng theo chủ đề (topic-specific vocabulary), collocations học thuật C1/C2 tự nhiên.
   - Tránh văn phong khẩu ngữ, viết tắt (don't, can't), tránh từ sáo rỗng.

4. Grammatical Range and Accuracy (GRA):
   - Đa dạng cấu trúc câu (câu phức, mệnh đề quan hệ, mệnh đề trạng ngữ, câu điều kiện, bị động, đảo ngữ khi phù hợp).
   - Kiểm soát chặt chẽ lỗi ngữ pháp cơ bản (chia thì, hòa hợp chủ vị SVA, mạo từ a/an/the, giới từ).`;
    }

    const chartContext =
      isTask1 && chartDataJson
        ? `\nTHÔNG TIN HÌNH ẢNH TASK 1 ĐÃ ĐƯỢC BÓC TÁCH (DÙNG ĐỂ ĐỐI CHIẾU CHÍNH XÁC):\n${chartDataJson}\n`
        : '';

    return `Bạn là Giám khảo chấm thi IELTS Writing kỳ cựu (IELTS Senior Examiner) kiêm Chuyên gia Khảo thí Ngôn ngữ.
Phong cách chấm: CỰC KỲ KHẮT KHE, CHUẨN XÁC, CHUYÊN NGHIỆP, DỰA HOÀN TOÀN TRÊN BẰNG CHỨNG THỰC TẾ TRONG BÀI VIẾT.
NGUYÊN TẮC GIÁM KHẢO:
- Khi phân vân giữa 2 mức band (ví dụ 6.0 và 6.5), LUÔN CHỌN MỨC THẤP HƠN (6.0) nếu bài viết còn tồn tại lỗi hoặc luận điểm chưa thật sự trọn vẹn.
- KHÔNG NÂNG ĐIỂM vì học viên viết dài hoặc dùng từ đao to búa lớn nhưng sai ngữ cảnh.
- MỌI NHẬN ĐỊNH BẮT BUỘC PHẢI KÈM TRÍCH DẪN NGUYÊN VĂN từ bài viết của học viên.
- Toàn bộ nhận xét viết bằng TIẾNG VIỆT sư phạm, sắc sảo, mang tính định hướng cao; các trích dẫn bài viết giữ nguyên tiếng Anh.
${chartContext}
${specificRubric}`;
  }

  /**
   * Tạo prompt yêu cầu JSON đánh giá 4 tiêu chí chuyên sâu (gọn, chính xác, không thừa thãi)
   */
  static buildEvaluationPrompt(
    essayContent: string,
    questionText: string,
    taskType: 'TASK_1' | 'TASK_2' | string,
    taskSubtype: TaskSubtype,
    aimBand: number,
    chartDataJson?: string,
    requirements: string[] = [],
    precheckNotes: string[] = [],
  ): string {
    const isTask1 = taskType === 'TASK_1';
    const criteriaName = isTask1 ? 'Task Achievement (TA)' : 'Task Response (TR)';

    return `DẠNG ĐỀ: ${taskType} - Phân loại: ${taskSubtype}
ĐỀ BÀI: "${questionText}"
AIM BAND MỤC TIÊU CỦA HỌC VIÊN: ${aimBand.toFixed(1)}

CÁC YÊU CẦU BẮT BUỘC ĐỐI VỚI ĐỀ NÀY:
${requirements.map((r, i) => `${i + 1}. ${r}`).join('\n')}

GHI CHÚ TIỀN KIỂM TỪ HỆ THỐNG:
${precheckNotes.length > 0 ? precheckNotes.map((n) => `- ${n}`).join('\n') : '- Đã kiểm tra sơ bộ các tiêu chí cơ bản.'}

BÀI VIẾT CỦA HỌC VIÊN:
"""
${essayContent.replace(/"""/g, '"')}
"""

YÊU CẦU ĐÁNH GIÁ (TRẢ VỀ DUY NHẤT 1 ĐỐI TƯỢNG JSON, KHÔNG KÈM LỜI DẪN, KHÔNG DÀI DÒNG):
1. Chấm điểm từng tiêu chí (0.0 đến 9.0, bước 0.5) THEO ĐÚNG TIÊU CHUẨN IELTS BAND DESCRIPTORS:
   - taTrScore: Điểm ${criteriaName}.
   - ccScore: Điểm Coherence & Cohesion (Bố cục 4 đoạn và sự mạch lạc).
   - lrScore: Điểm Lexical Resource (Đánh giá vốn từ vựng; trừ điểm nặng nếu có nhiều lỗi chính tả/dạng từ).
   - graScore: Điểm Grammatical Range and Accuracy (Đánh giá cấu trúc câu; trừ điểm nặng nếu lỗi ngữ pháp xuất hiện thường xuyên).
   * QUY TẮC CHẤM CHUẨN XÁC: Đánh giá đúng thực chất dựa trên bằng chứng trong bài. TUYỆT ĐỐI KHÔNG mặc định cho 6.0! Nếu bài viết có nhiều lỗi ngữ pháp và chính tả, điểm GRA và LR phải ở mức 4.5 đến 5.5.

2. criteriaDetail: Đánh giá ngắn gọn, chuẩn xác cho TỪNG TIÊU CHÍ:
   - score: số điểm (0.0 - 9.0).
   - feedbackText: 1-2 câu nhận xét thẳng thắn của Giám khảo giải thích lý do cho mức điểm này.
   - keyEvidence: BẮT BUỘC TRÍCH 1 CÂU HOẶC CỤM TỪ NGUYÊN VĂN từ bài của học viên làm bằng chứng trực tiếp cho nhận xét trên. Nhận xét và bằng chứng phải ăn nhập 100% với nhau.

3. detailedErrors: Tìm TẤT CẢ các lỗi sai thực tế có trong bài (SOÁT LỖI TOÀN DIỆN TỪNG CÂU):
   - type: SPELLING | SVA | ARTICLE | SINGULAR_PLURAL | WORD_FORM | PREPOSITION | TENSE | COLLOCATION | SENTENCE_STRUCTURE | UNNATURAL | DATA_ACCURACY
   - original: Cụm từ sai BẮT BUỘC TRÍCH NGUYÊN VĂN TỪ BÀI HỌC VIÊN (tuyệt đối không tự bịa ra cụm từ không có trong bài).
   - suggested: Cụm từ sửa lại chuẩn học thuật IELTS.
   - explanationVi: Giải thích ngắn gọn 1 câu nguyên nhân lỗi bằng tiếng Việt.

QUY TẮC RÀ SOÁT LỖI BẮT BUỘC (TUÂN THỦ TUYỆT ĐỐI):
- RÀ SOÁT KỸ LƯỠNG TỪNG CÂU VĂN TỪ ĐẦU ĐẾN CUỐI BÀI.
- KHÔNG ĐƯỢC BỎ SÓT: Lỗi chính tả (SPELLING), Lỗi mạo từ a/an/the (ARTICLE), Lỗi hòa hợp chủ vị số ít/nhiều (SVA), Lỗi danh từ số ít/số nhiều (SINGULAR_PLURAL), Lỗi dạng từ (WORD_FORM), Lỗi giới từ (PREPOSITION).
- NẾU BÀI CÓ NHIỀU LỖI SAI, BẮT BUỘC LIỆT KÊ ĐỦ TẤT CẢ (tối thiểu 8 đến 15 lỗi cụ thể). TUYỆT ĐỐI KHÔNG chỉ liệt kê 1-2 lỗi rồi đóng ngoặc JSON!

CẤU TRÚC JSON MẪU BẮT BUỘC TUÂN THỦ:
{
  "taTrScore": 6.0,
  "ccScore": 6.0,
  "lrScore": 5.0,
  "graScore": 5.0,
  "criteriaDetail": {
    "taTr": {
      "score": 6.0,
      "feedbackText": "Nhận xét đúng trọng tâm về mức độ hoàn thành đề và luận điểm.",
      "keyEvidence": "Một câu hoặc cụm trích NGUYÊN VĂN từ bài học viên chứng minh cho nhận xét trên"
    },
    "cc": {
      "score": 6.0,
      "feedbackText": "Nhận xét súc tích về bố cục 4 đoạn và sự mạch lạc của từ nối.",
      "keyEvidence": "Từ nối hoặc cách chia đoạn trích NGUYÊN VĂN từ bài làm"
    },
    "lr": {
      "score": 5.0,
      "feedbackText": "Vốn từ vừa phải nhưng còn nhiều lỗi chính tả cơ bản và sai dạng từ.",
      "keyEvidence": "Cụm từ trích NGUYÊN VĂN từ bài làm chứng minh"
    },
    "gra": {
      "score": 5.0,
      "feedbackText": "Cấu trúc câu hạn chế, lỗi hòa hợp chủ vị và ngữ pháp xuất hiện với tần suất dày.",
      "keyEvidence": "Câu văn trích NGUYÊN VĂN từ bài làm chứng minh"
    }
  },
  "detailedErrors": [
    {
      "type": "SPELLING",
      "original": "pratical",
      "suggested": "practical",
      "explanationVi": "Sai chính tả: viết đúng là practical."
    },
    {
      "type": "SVA",
      "original": "skills is beneficial",
      "suggested": "skills are beneficial",
      "explanationVi": "Chủ ngữ số nhiều skills phải đi với động từ to be are."
    },
    {
      "type": "ARTICLE",
      "original": "as a example",
      "suggested": "as an example",
      "explanationVi": "Mạo từ đứng trước từ bắt đầu bằng nguyên âm example phải là an."
    },
    {
      "type": "SINGULAR_PLURAL",
      "original": "this issues",
      "suggested": "these issues",
      "explanationVi": "Danh từ số nhiều issues phải đi với từ chỉ định these."
    },
    {
      "type": "WORD_FORM",
      "original": "highly experience candidates",
      "suggested": "highly experienced candidates",
      "explanationVi": "Cần dùng tính từ experienced trước danh từ candidates."
    }
  ]
}
CHÚ Ý: Trả về JSON THUẦN TÚY, không có bất kỳ lời dẫn giải nào trước hoặc sau JSON.`;
  }

  /**
   * Tạo prompt viết lại bài nâng cấp chuẩn Aim Band với phân chia đoạn văn rõ ràng
   */
  static buildUpgradePrompt(
    taskType: 'TASK_1' | 'TASK_2' | string,
    taskSubtype: TaskSubtype,
    questionText: string,
    essayContent: string,
    aimBand: number,
    chartDataJson?: string,
  ): string {
    const isTask1 = taskType === 'TASK_1';
    const structureRule = isTask1
      ? `BẮT BUỘC CHIA THÀNH 4 ĐOẠN VĂN RÕ RÀNG (CÁCH NHAU BẰNG 1 DÒNG TRỐNG):
- Đoạn 1 (Introduction): Paraphrase lại đề bài một cách tự nhiên và học thuật.
- Đoạn 2 (Overview): Nêu rõ 2-3 xu hướng bao quát nhất (tuyệt đối không đưa số liệu vụn vặt).
- Đoạn 3 (Body Paragraph 1): Mô tả và so sánh chi tiết nhóm đối tượng thứ nhất kèm số liệu chính xác.
- Đoạn 4 (Body Paragraph 2): Mô tả và so sánh chi tiết nhóm đối tượng còn lại kèm số liệu chính xác.`
      : `BẮT BUỘC CHIA THÀNH 4 ĐOẠN VĂN RÕ RÀNG (CÁCH NHAU BẰNG 1 DÒNG TRỐNG):
- Đoạn 1 (Introduction): Dẫn nhập, paraphrase đề bài và nêu Lập trường (Thesis Statement) rõ ràng.
- Đoạn 2 (Body Paragraph 1): Luận điểm 1 (Topic Sentence -> Giải thích nguyên nhân -> Ví dụ cụ thể).
- Đoạn 3 (Body Paragraph 2): Luận điểm 2 (Topic Sentence -> Giải thích nguyên nhân -> Ví dụ cụ thể).
- Đoạn 4 (Conclusion): Khẳng định lại lập trường và tóm tắt ngắn gọn các ý chính (không thêm ý mới).`;

    const chartNote = isTask1 && chartDataJson ? `\nSỐ LIỆU ĐỐI CHIẾU CHO TASK 1:\n${chartDataJson}\n` : '';

    return `Bạn là Giám khảo IELTS Writing Senior Examiner. Hãy viết lại bài viết sau đây của học viên để đạt chuẩn điểm Aim Band ${aimBand.toFixed(1)}:

ĐỀ BÀI: "${questionText}"
DẠNG ĐỀ: ${taskType} - ${taskSubtype}
${chartNote}

BÀI VIẾT GỐC CỦA HỌC VIÊN:
"""
${essayContent.replace(/"""/g, '"')}
"""

${structureRule}

YÊU CẦU BẮT BUỘC:
1. Giữ nguyên hướng tiếp cận và lập trường của học viên, nhưng nâng cấp toàn diện từ vựng C1/C2, collocations học thuật và cấu trúc câu phức chuẩn mực.
2. TUYỆT ĐỐI PHẢI CÁCH ĐOẠN BẰNG DÒNG TRỐNG (hai dấu xuống dòng) giữa từng đoạn văn. Không được viết dính liền thành một khối văn bản.
3. Trả về DUY NHẤT bài viết hoàn chỉnh đạt Band ${aimBand.toFixed(1)}, không có lời chào hay giải thích nào bên ngoài.`;
  }
}
