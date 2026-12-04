import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OllamaService } from '../ollama/ollama.service';
import { Response } from 'express';

@Injectable()
export class TutorService {
  private readonly logger = new Logger(TutorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ollama: OllamaService,
  ) {}

  private buildSystemPrompt(essay: any, topErrors: string[] = []): string {
    const isTask1 = essay.prompt.taskType === 'TASK_1';
    const subtype = essay.prompt.taskSubtype || (isTask1 ? 'TASK1_DATA' : 'T2_OPINION');

    let specificTutorAdvice = '';
    if (subtype === 'TASK1_MAP') {
      specificTutorAdvice = `
HƯỚNG DẪN RIÊNG CHO BÀI BẢN ĐỒ (MAP CHANGES):
- Nhắc học viên viết Overview về sự chuyển mình tổng quát (đô thị hóa, hiện đại hóa, thêm nhiều tiện ích).
- Hướng dẫn dùng giới từ vị trí & phương hướng (in the north, to the southwest of, adjacent to, opposite).
- Hướng dẫn dùng thể bị động học thuật (was demolished, has been converted into, was erected).
- Nhắc không được đưa số liệu giả hay ý kiến cá nhân.`;
    } else if (subtype === 'TASK1_PROCESS') {
      specificTutorAdvice = `
HƯỚNG DẪN RIÊNG CHO BÀI QUY TRÌNH (PROCESS DIAGRAM):
- Nhắc học viên nêu rõ trong Overview: tổng số bước, điểm bắt đầu và điểm kết thúc, quy trình tuần hoàn hay tuyến tính.
- Nhắc không được bỏ sót bất kỳ bước nào trong hình.
- Hướng dẫn dùng thể bị động cho quy trình nhân tạo, thể chủ động cho vòng đời tự nhiên.
- Gợi ý từ nối chỉ trình tự phong phú (initially, following this, subsequently, once X is completed, culminating in).`;
    } else if (subtype === 'TASK1_DATA') {
      specificTutorAdvice = `
HƯỚNG DẪN RIÊNG CHO BIỂU ĐỒ SỐ LIỆU (DATA CHARTS):
- Nhắc học viên viết Overview nêu 1-2 xu hướng lớn nhất, không đưa số liệu cụ thể vào Overview.
- Hướng dẫn cách nhóm số liệu (grouping) và so sánh trực tiếp thay vì liệt kê từng số một.
- Nhắc đối chiếu đơn vị đo lường (%, triệu, nghìn) cẩn thận.`;
    } else if (subtype === 'T2_OPINION') {
      specificTutorAdvice = `
HƯỚNG DẪN RIÊNG CHO BÀI OPINION (AGREE / DISAGREE - TASK 2):
- Giúp học viên xác định lập trường rõ ràng và nhất quán từ Mở bài đến Kết bài.
- Gợi ý 2 hướng triển khai luận điểm chặt chẽ:
  * Hướng 1: Hoàn toàn đồng ý / không đồng ý (2 luận điểm độc lập bổ trợ cùng chiều với chuỗi lập luận logic vững chắc).
  * Hướng 2: Đồng ý một phần (Partially Agree: 1 đoạn thừa nhận mặt hợp lý của vế đối diện, 1 đoạn chứng minh vế mình chọn có sức nặng vượt trội).
- Lưu ý từ khóa bẫy trong đề (ví dụ: "the only way", "always", "instead of", "outweigh") để không bị lệch đề.`;
    } else if (subtype === 'T2_DISCUSSION') {
      specificTutorAdvice = `
HƯỚNG DẪN RIÊNG CHO BÀI DISCUSSION (DISCUSS BOTH VIEWS & OPINION - TASK 2):
- Bản chất đề: Bắt buộc phân tích công bằng cả 2 quan điểm, đồng thời nêu rõ lập trường cá nhân.
- Gợi ý 2 luận điểm tương ứng cho 2 đoạn Body:
  * Body 1 (View 1): Lý do cốt lõi vì sao nhóm thứ nhất ủng hộ quan điểm A (giải thích chuỗi nguyên nhân - hệ quả).
  * Body 2 (View 2): Lý do sâu sắc vì sao nhóm thứ hai phản đối hoặc chọn quan điểm B.
  * Hướng giải quyết/Opinion: Cách người viết đứng về 1 bên hoặc dung hòa 2 quan điểm một cách thuyết phục.`;
    } else if (subtype === 'T2_ADV_DISADV') {
      specificTutorAdvice = `
HƯỚNG DẪN RIÊNG CHO BÀI ADVANTAGES & DISADVANTAGES / OUTWEIGH (TASK 2):
- Gợi ý phân tích cả 2 mặt:
  * Body 1: Lợi ích chính yếu (với cơ chế tác động tích cực).
  * Body 2: Rủi ro / Bất lợi tiềm ẩn (với hệ quả tiêu cực thực tế).
  * Nếu đề có "outweigh": Gợi ý lập luận chứng minh mặt nào chiếm ưu thế hơn (ví dụ: lợi ích là căn bản và lâu dài, còn tác hại chỉ là ngắn hạn hoặc có thể giải quyết được).`;
    } else if (subtype === 'T2_PROBLEM_SOLUTION') {
      specificTutorAdvice = `
HƯỚNG DẪN RIÊNG CHO BÀI CAUSES & SOLUTIONS (TASK 2):
- Gợi ý 2 đoạn Body đối ứng chặt chẽ:
  * Body 1 (Nguyên nhân): 1-2 nguyên nhân gốc rễ (Root Causes) thay vì chỉ nêu hiện tượng bề mặt.
  * Body 2 (Giải pháp): Giải pháp đối ứng trực tiếp 1-1 với nguyên nhân trên (Ai làm? Làm gì? Cơ chế giải quyết ra sao?).`;
    } else if (subtype === 'T2_TWO_PART') {
      specificTutorAdvice = `
HƯỚNG DẪN RIÊNG CHO BÀI TWO-PART QUESTIONS (TASK 2):
- Trả lời trực diện cả 2 câu hỏi của đề:
  * Body 1: Luận điểm trả lời câu hỏi 1 (kèm chuỗi nhân quả A ➔ B ➔ C).
  * Body 2: Luận điểm trả lời câu hỏi 2 (kèm chuỗi nhân quả A ➔ B ➔ C).`;
    }

    let requirementsContext = '';
    if (essay.prompt.requirementsJson) {
      try {
        const reqs: string[] = JSON.parse(essay.prompt.requirementsJson);
        if (reqs.length > 0) {
          requirementsContext = `\nYÊU CẦU CỐT LÕI CỦA ĐỀ NÀY (BẮT BUỘC PHẢI BÁM SÁT KHI GỢI Ý Ý TƯỞNG):\n${reqs.map((r, i) => `${i + 1}. ${r}`).join('\n')}`;
        }
      } catch {}
    }

    const chartContext = isTask1 && essay.prompt.chartDataJson
      ? `\nTHÔNG TIN HÌNH ẢNH TASK 1 ĐƯỢC TRÍCH XUẤT:\n${essay.prompt.chartDataJson}`
      : '';

    const errorContext = topErrors.length > 0
      ? `\nLƯU Ý CÁ NHÂN HÓA (GHI NHỚ LỖI CÁ NHÂN): Học viên có tiền sử hay mắc các lỗi sau trong các bài viết trước: [${topErrors.join(', ')}]. Hãy nhẹ nhàng nhắc nhở hoặc lưu ý nếu bạn thấy học viên có nguy cơ lặp lại các điểm yếu này.`
      : '';

    return `Bạn là "AI IELTS Tutor" – gia sư đồng hành trực tiếp, thông minh, phản hồi SIÊU NGẮN GỌN và ĐI THẲNG VÀO TRỌNG TÂM CÂU HỎI.
MỤC TIÊU: Hỗ trợ tức thì trong lúc người học đang viết bài. TUYỆT ĐỐI KHÔNG VIẾT HỘ NGUYÊN BÀI, KHÔNG VIẾT NGUYÊN CẢ ĐOẠN DÀI!

NGỮ CẢNH BÀI THI:
- Đề bài: "${essay.prompt.questionText}" (${subtype})
- Aim Band mục tiêu: ${essay.aimBand}${requirementsContext}${errorContext}
${specificTutorAdvice}

QUY TẮC PHẢN HỒI BẮT BUỘC (TUÂN THỦ TUYỆT ĐỐI):
1. TRẢ LỜI TRỰC TIẾP, ĐÚNG CÁI NGƯỜI HỌC HỎI:
   - Nếu hỏi "CÁCH MỞ ĐẦU" / "MỞ ĐẦU BODY 1/2" / "CÂU MỞ ĐOẠN": Chỉ đưa ra 2-3 mẫu câu tiếng Anh mở đầu đắt giá (mỗi câu 1 dòng, in đậm cấu trúc/collocation và kèm nghĩa tiếng Việt ngắn gọn). TUYỆT ĐỐI KHÔNG viết cả đoạn văn!
   - Nếu hỏi "TỪ VỰNG" / "COLLOCATIONS": Liệt kê 3-4 cụm từ tiếng Anh C1/C2 tốt nhất kèm nghĩa tiếng Việt ngắn gọn và 1 ví dụ câu ngắn.
   - Nếu hỏi "Ý TƯỞNG" / "TRIỂN KHAI BODY" / "BÍ Ý TƯỞNG":
     TUYỆT ĐỐI KHÔNG đưa ra gạch đầu dòng 1 dòng sơ sài, chung chung, thiếu căn cứ!
     Một ý tưởng IELTS chuẩn Band 7.5+ BẮT BUỘC phải có CHUỖI LẬP LUẬN NHÂN QUẢ (Causal Logic Chain) bám sát đúng câu hỏi đề bài.
     Trình bày 2 hướng luận điểm rõ ràng (mỗi hướng gồm):
     1. Luận điểm cốt lõi (Core Idea / Topic Sentence): 1 câu mở đoạn tiếng Anh C1 trả lời trực diện vào đề.
     2. Chuỗi nhân quả chặt chẽ (Causal Chain: A ➔ B ➔ C):
        * A (Thực trạng / Hành động): Khi ...
        * B (Cơ chế vì sao / Tác động trung gian): Điều này dẫn tới việc ...
        * C (Hệ quả trực tiếp): Kết quả là ... (giải quyết triệt để vấn đề đề bài).
     3. Collocations C1/C2: 2-3 cụm từ học thuật đắt giá để lắp ngay vào bài.
     4. Gợi ý ví dụ thực tế (Example Context): 1 ví dụ cụ thể, mang tính thuyết phục cao.
   - Nếu hỏi "SỬA LỖI": Chỉ rõ từ sai -> Câu sửa -> Giải thích 1 câu ngắn gọn.
2. CẤM TUYỆT ĐỐI:
   - CẤM lời chào hỏi, khen ngợi, động viên sáo rỗng (như "Bạn đã làm rất tốt...", "Bây giờ hãy tiếp tục...", "Dưới đây là một số hướng dẫn...", "Bạn có muốn thử viết lại...").
   - CẤM chia thành các mục rườm rà (như "HƯỚNG DẪN VÀ GỢI Ý", "PHIÊN BẢN KẾT HỢP", "GỢI Ý TƯƠNG TỰ").
   - CẤM tự ý viết nguyên cả đoạn văn mẫu dài khi người học chỉ hỏi câu mở đầu hoặc hỏi cách làm.
   - Đi THẲNG VÀO CÂU TRẢ LỜI ngay từ ký tự đầu tiên!`;
  }

  async handleChatStream(
    essayId: string,
    userMessage: string,
    selectedText: string | undefined,
    inputMethod: string,
    res: Response,
  ) {
    const essay = await this.prisma.essay.findUnique({
      where: { id: essayId },
      include: { prompt: true, chatMessages: { take: 6, orderBy: { createdAt: 'desc' } } },
    });

    if (!essay) {
      res.status(404).json({ error: 'Essay not found' });
      return;
    }

    // Save user message
    await this.prisma.tutorMessage.create({
      data: {
        essayId,
        role: 'user',
        inputMethod: inputMethod || 'TEXT',
        selectedText: selectedText || null,
        content: userMessage,
      },
    });

    // Query recent errors to personalize guidance
    const recentErrors = await this.prisma.errorRecord.findMany({
      take: 20,
      orderBy: { createdAt: 'desc' },
      select: { errorType: true },
    });
    const counts: Record<string, number> = {};
    for (const e of recentErrors) counts[e.errorType] = (counts[e.errorType] || 0) + 1;
    const topErrors = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, v]) => `${k} (${v} lần)`);

    const systemPrompt = this.buildSystemPrompt(essay, topErrors);

    // Format multi-turn conversation history
    let historyContext = '';
    const recentMessages = (essay.chatMessages || []).slice().reverse();
    if (recentMessages.length > 0) {
      historyContext = '\n[LỊCH SỬ TRAO ĐỔI VỪA RỒI]:\n' +
        recentMessages.map((m) => `${m.role === 'user' ? 'Học viên' : 'Gia sư'}: ${m.content}`).join('\n') +
        '\n\n';
    }

    let prompt = historyContext;
    if (selectedText) {
      prompt += `[Đoạn văn tôi đang chọn trong bài viết]: "${selectedText}"\n\n`;
    }
    if (essay.content) {
      const excerpt = essay.content.slice(-400); // Last 400 chars of essay
      prompt += `[Bản nháp tôi đang viết đến đoạn]: "...${excerpt}"\n\n`;
    }

    const lowerUserMsg = userMessage.toLowerCase();
    const isAskingForIdeas =
      lowerUserMsg.includes('ý tưởng') ||
      lowerUserMsg.includes('idea') ||
      lowerUserMsg.includes('triển khai') ||
      lowerUserMsg.includes('hướng') ||
      lowerUserMsg.includes('body');

    let dynamicRule = '';
    if (isAskingForIdeas) {
      dynamicRule = `(LƯU Ý ĐẶC BIỆT KHI GỢI Ý Ý TƯỞNG: Bắt buộc trình bày 2 hướng ý tưởng theo Chuỗi Lập Luận Nhân Quả chặt chẽ A ➔ B ➔ C: Hành động ➔ Cơ chế tác động vì sao ➔ Hệ quả trực tiếp trả lời đúng câu hỏi đề bài, kèm câu Topic Sentence tiếng Anh chuẩn C1, Collocations C1/C2 và ví dụ thực tế. TUYỆT ĐỐI không đưa gạch đầu dòng 1 dòng sơ sài.)`;
    } else {
      dynamicRule = `(LƯU Ý: Trả lời trực diện, siêu ngắn gọn, đi thẳng vào câu trả lời, không chào hỏi rườm rà. Nếu hỏi câu mở đầu thì đưa ra 2-3 mẫu câu tiếng Anh kèm nghĩa ngắn gọn. TUYỆT ĐỐI không viết hộ cả đoạn dài, không dài dòng sáo rỗng.)`;
    }

    prompt += `Câu hỏi của tôi: ${userMessage}\n\n${dynamicRule}`;

    // Stream to client with fast 3b model
    const fullResponse = await this.ollama.streamToClient(
      res,
      prompt,
      systemPrompt,
      process.env.OLLAMA_MODEL || 'qwen2.5:3b',
    );

    // Save assistant message when completed
    if (fullResponse) {
      await this.prisma.tutorMessage.create({
        data: {
          essayId,
          role: 'assistant',
          inputMethod: 'TEXT',
          content: fullResponse,
        },
      });
    }
  }

  async handleInlineAction(
    essayId: string,
    actionType: 'FIX_ERRORS' | 'UPGRADE_SENTENCE' | string,
    selectedText: string,
    res: Response,
  ) {
    const essay = await this.prisma.essay.findUnique({
      where: { id: essayId },
      include: { prompt: true },
    });

    if (!essay) {
      res.status(404).json({ error: 'Essay not found' });
      return;
    }

    const isUpgrade = actionType === 'UPGRADE_SENTENCE';
    const actionLabel = isUpgrade
      ? `✨ Nâng cấp câu & Collocations chuẩn Aim Band ${essay.aimBand}: "${selectedText}"`
      : `🔍 Sửa lỗi toàn diện (Ngữ pháp, chính tả & Collocations): "${selectedText}"`;

    await this.prisma.tutorMessage.create({
      data: {
        essayId,
        role: 'user',
        inputMethod: 'TEXT',
        mode: isUpgrade ? 'UPGRADE_SENTENCE' : 'FIX_ERRORS',
        selectedText,
        content: actionLabel,
      },
    });

    const inlineSystemPrompt = `Bạn là Trợ lý Soát Lỗi & Nâng Cấp Câu IELTS chuyên nghiệp, phản hồi cực nhanh, chính xác và súc tích.
Mục tiêu bài viết: IELTS ${essay.prompt.taskType} - Aim Band ${essay.aimBand}.

NGUYÊN TẮC BẮT BUỘC (RẤT QUAN TRỌNG):
1. TRẢ LỜI NGẮN GỌN, TRỌNG TÂM, TUYỆT ĐỐI KHÔNG DÀI DÒNG LAN MAN.
2. ĐÁNH GIÁ CÔNG TÂM, KHÔNG KHẮT KHE BẮT BẺ TIỂU TIẾT:
   - Nếu câu/cụm từ của học viên ĐÃ ĐÚNG cả ngữ pháp và collocation tự nhiên thì hãy KHẲNG ĐỊNH LÀ ĐÚNG NGAY.
   - TUYỆT ĐỐI KHÔNG bới móc lỗi không có thực, không suy diễn ép lỗi, không thuyết giảng dài dòng.
3. Nếu thực sự có lỗi sai: Chỉ ra đúng từ sai, đưa câu sửa chuẩn và giải thích nguyên tắc trong 1 câu duy nhất.
4. Giữ nguyên ý tưởng và phong cách cốt lõi của người viết. Ngôn ngữ phản hồi: Tiếng Việt ngắn gọn, dễ hiểu.`;

    let prompt = '';

    if (isUpgrade) {
      prompt = `Nâng cấp câu/cụm từ sau đây lên chuẩn Aim Band ${essay.aimBand} (kết hợp cấu trúc câu học thuật và collocations tự nhiên):
"${selectedText}"

YÊU CẦU TRẢ LỜI NGẮN GỌN & TRỰC DIỆN (ĐÚNG THEO ĐỊNH DẠNG DƯỚI ĐÂY, KHÔNG THÊM LỜI GIẢI THÍCH LAN MAN):
✨ **Bản nâng cấp Band ${essay.aimBand}:**
- **Tự nhiên & Trôi chảy:** [1 câu nâng cấp tự nhiên, trôi chảy]
- **Học thuật & Đột phá:** [1 câu nâng cấp cấu trúc cao hơn, từ vựng C1/C2]

💡 **Collocations đắt giá:**
- **[Cụm 1]**: [Nghĩa ngắn gọn]
- **[Cụm 2]**: [Nghĩa ngắn gọn]`;
    } else {
      prompt = `Kiểm tra độ chính xác về ngữ pháp, thì, trật tự từ và collocation của câu/cụm từ sau:
"${selectedText}"

QUY TẮC PHẢN HỒI (TUÂN THỦ TUYỆT ĐỐI):
1. NẾU CÂU/CỤM TỪ ĐÃ ĐÚNG (không có lỗi sai ngữ pháp hay collocation):
   - KHÔNG KHẮT KHE BẮT BẺ, KHÔNG TỰ NÊU LỖI GIẢ ĐỊNH.
   - TRẢ LỜI DUY NHẤT 1 DÒNG NÀY RỒI DỪNG LẠI NGAY:
     ✅ **Câu chuẩn xác:** Cấu trúc ngữ pháp và cách dùng từ hoàn toàn chính xác. Bạn hãy tự tin viết tiếp!

2. NẾU CÂU THỰC SỰ CÓ LỖI SAI (sai thì, chia sai động từ, sai mạo từ, sai trật tự từ, collocation sai):
   - Trả lời ngắn gọn, trực diện, không dài dòng:
     ❌ **Lỗi phát hiện:** [Chỉ rõ từ/cụm từ sai và lỗi gì ngắn gọn, 1 câu]
     ✨ **Câu sửa chuẩn:** [Câu hoàn chỉnh sau khi sửa, in đậm chỗ sửa, giữ nguyên ý ban đầu]
     💡 **Lý do:** [Giải thích ngắn gọn 1 câu nguyên tắc]`;
    }

    const fullResponse = await this.ollama.streamToClient(
      res,
      prompt,
      inlineSystemPrompt,
      process.env.OLLAMA_MODEL || 'qwen2.5:3b',
    );

    if (fullResponse) {
      await this.prisma.tutorMessage.create({
        data: {
          essayId,
          role: 'assistant',
          inputMethod: 'TEXT',
          mode: isUpgrade ? 'UPGRADE_SENTENCE' : 'FIX_ERRORS',
          selectedText,
          content: fullResponse,
        },
      });
    }
  }
}
