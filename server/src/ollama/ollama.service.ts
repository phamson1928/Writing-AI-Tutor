import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import axios from 'axios';
import { Response } from 'express';

@Injectable()
export class OllamaService {
  private readonly logger = new Logger(OllamaService.name);
  private host = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
  private textModel = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
  private examinerModel = process.env.OLLAMA_EXAMINER_MODEL || 'qwen2.5:3b';
  private visionModel = process.env.OLLAMA_VISION_MODEL || 'qwen2.5vl:3b';
  private numCtx = parseInt(process.env.OLLAMA_NUM_CTX || '8192', 10);

  // Cloud AI Provider Configuration (OLLAMA | GEMINI)
  private aiProvider = process.env.AI_PROVIDER || 'OLLAMA';
  private geminiApiKey = process.env.GEMINI_API_KEY || '';
  // Default to Gemini Flash Lite model (e.g. gemini-2.0-flash-lite / gemini-2.5-flash-lite)
  private geminiModel = process.env.GEMINI_MODEL || 'gemini-2.0-flash-lite';

  async checkHealth(): Promise<{ online: boolean; models: string[]; activeModel: string }> {
    // If Gemini Cloud is enabled and configured with an API key
    if (this.aiProvider === 'GEMINI' && this.geminiApiKey) {
      return {
        online: true,
        models: [this.geminiModel],
        activeModel: `Gemini: ${this.geminiModel}`,
      };
    }

    try {
      const res = await axios.get(`${this.host}/api/tags`, { timeout: 3000 });
      const models = (res.data.models || []).map((m: any) => m.name);
      return {
        online: true,
        models,
        activeModel: models.includes(this.textModel) ? this.textModel : (models[0] || this.textModel),
      };
    } catch (err: any) {
      this.logger.warn(`Ollama check failed: ${err.message}`);
      return {
        online: false,
        models: [],
        activeModel: this.textModel,
      };
    }
  }

  async streamToClient(
    res: Response,
    prompt: string,
    systemPrompt: string,
    model?: string,
  ): Promise<string> {
    // 1. Try Gemini Cloud first if activated
    if (this.aiProvider === 'GEMINI' && this.geminiApiKey) {
      try {
        return await this.streamGeminiToClient(res, prompt, systemPrompt);
      } catch (geminiErr: any) {
        this.logger.warn(`Gemini stream failed (${geminiErr.message}), falling back to Ollama.`);
      }
    }

    const targetModel = model || this.textModel;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    let fullText = '';
    try {
      const response = await axios.post(
        `${this.host}/api/generate`,
        {
          model: targetModel,
          prompt,
          system: systemPrompt,
          stream: true,
          options: {
            temperature: 0.4,
            num_ctx: this.numCtx,
          },
        },
        {
          responseType: 'stream',
          timeout: 180000,
        },
      );

      return new Promise((resolve, reject) => {
        response.data.on('data', (chunk: Buffer) => {
          const lines = chunk.toString().split('\n').filter((l) => l.trim() !== '');
          for (const line of lines) {
            try {
              const parsed = JSON.parse(line);
              if (parsed.response) {
                fullText += parsed.response;
                res.write(`data: ${JSON.stringify({ text: parsed.response })}\n\n`);
              }
              if (parsed.done) {
                res.write(`data: ${JSON.stringify({ done: true, fullText })}\n\n`);
                res.end();
                resolve(fullText);
              }
            } catch (e) {
              // Ignore line parse errors
            }
          }
        });

        response.data.on('error', (err: any) => {
          this.logger.error(`Stream error: ${err.message}`);
          res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
          res.end();
          reject(err);
        });
      });
    } catch (err: any) {
      this.logger.error(`Ollama stream failed: ${err.message}`);
      res.write(`data: ${JSON.stringify({ error: `Cannot reach Ollama at ${this.host}. Please ensure Ollama is running.` })}\n\n`);
      res.end();
      return '';
    }
  }

  private cleanAndParseJson<T = any>(raw: string): T {
    let cleaned = raw.trim();
    // Strip markdown codeblocks ```json ... ``` or ``` ... ```
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    // Extract between outermost braces
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }

    try {
      return JSON.parse(cleaned) as T;
    } catch (firstErr) {
      // Robust JSON syntax sanitization:
      // 1. Remove trailing commas before } or ]
      let sanitized = cleaned.replace(/,\s*([}\]])/g, '$1');

      // 2. Escape literal unescaped newlines/tabs ONLY within quoted strings
      sanitized = sanitized.replace(/"(?:[^"\\]|\\.)*"/gs, (match) => {
        return match
          .replace(/\n/g, '\\n')
          .replace(/\r/g, '\\r')
          .replace(/\t/g, '\\t');
      });

      try {
        return JSON.parse(sanitized) as T;
      } catch (secondErr) {
        this.logger.error(`Failed to parse LLM JSON after sanitization. Raw: ${cleaned.slice(0, 200)}...`);
        throw secondErr;
      }
    }
  }

  async generateJson<T = any>(prompt: string, systemPrompt: string, model?: string): Promise<T> {
    // 1. Try Gemini Cloud first if activated
    if (this.aiProvider === 'GEMINI' && this.geminiApiKey) {
      try {
        return await this.callGeminiJson<T>(prompt, systemPrompt);
      } catch (geminiErr: any) {
        this.logger.warn(`Gemini generateJson failed (${geminiErr.message}), falling back to Ollama.`);
      }
    }

    // Fast health probe first to fail immediately if Ollama is not running
    try {
      await axios.get(`${this.host}/api/tags`, { timeout: 2500 });
    } catch (e: any) {
      throw new HttpException(
        `Không thể kết nối đến Ollama tại ${this.host}. Vui lòng mở Ollama trên máy tính trước khi chấm bài (hoặc cấu hình GEMINI_API_KEY trong .env).`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const targetModel = model || this.examinerModel || this.textModel;

    try {
      const response = await axios.post(
        `${this.host}/api/generate`,
        {
          model: targetModel,
          prompt,
          system: systemPrompt,
          stream: false,
          format: 'json',
          options: {
            temperature: 0.2,
            num_ctx: this.numCtx,
          },
        },
        { timeout: 180000 },
      );

      return this.cleanAndParseJson<T>(response.data.response);
    } catch (err: any) {
      this.logger.warn(`Primary JSON generation failed (${err.message}). Retrying once with temperature 0.1...`);
      try {
        const retryResponse = await axios.post(
          `${this.host}/api/generate`,
          {
            model: targetModel,
            prompt: `${prompt}\n\nIMPORTANT: Return strictly valid JSON only. No explanation, no codeblocks.`,
            system: systemPrompt,
            stream: false,
            format: 'json',
            options: {
              temperature: 0.1,
              num_ctx: this.numCtx,
            },
          },
          { timeout: 180000 },
        );
        return this.cleanAndParseJson<T>(retryResponse.data.response);
      } catch (retryErr: any) {
        this.logger.error(`Ollama JSON generation retry failed: ${retryErr.message}`);
        throw retryErr;
      }
    }
  }

  async analyzeTask1Image(base64Image: string, questionText: string): Promise<string> {
    // 1. Try Gemini Cloud Vision first if activated
    if (this.aiProvider === 'GEMINI' && this.geminiApiKey) {
      try {
        return await this.callGeminiVision(base64Image, questionText);
      } catch (geminiErr: any) {
        this.logger.warn(`Gemini Vision analysis failed (${geminiErr.message}), falling back to Ollama.`);
      }
    }

    let targetVisionModel = this.visionModel;

    // Probe installed models in Ollama to auto-detect any vision model
    try {
      const tagsRes = await axios.get(`${this.host}/api/tags`, { timeout: 3000 });
      const installedModels: string[] = (tagsRes.data.models || []).map((m: any) => m.name);

      if (!installedModels.includes(targetVisionModel)) {
        // Prioritize modern vision models, fallback to llava
        const found = installedModels.find((m) =>
          m.includes('qwen2.5vl') ||
          m.includes('qwen-vl') ||
          m.includes('gemma3') ||
          m.includes('llava') ||
          m.includes('vision') ||
          m.includes('moondream') ||
          m.includes('minicpm'),
        );

        if (found) {
          targetVisionModel = found;
          this.logger.log(`Using Vision Model: ${targetVisionModel}`);
        } else {
          this.logger.warn(
            `No Vision Model found in Ollama (Installed: ${installedModels.join(', ') || 'none'}). You can install one with 'ollama run qwen2.5vl:3b' or 'ollama run llava'.`,
          );
          return JSON.stringify({
            chart_type: 'Biểu đồ Task 1',
            main_subject: questionText,
            key_trends: ['(Chưa nhận diện tự động do Ollama chưa có Vision Model. Bạn có thể cài qwen2.5vl:3b hoặc llava)'],
            significant_data_points: ['(Bấm nút "Chỉnh sửa số liệu" bên dưới để nhập số liệu hoặc các thay đổi thực tế từ ảnh)'],
            overview_summary: 'Tổng quan số liệu/biến đổi cần được nhập hoặc nhận diện từ hình ảnh.',
            missingVisionModel: true,
            needsManualInput: true,
          });
        }
      }
    } catch (e: any) {
      this.logger.warn(`Could not connect to Ollama to check models: ${e.message}`);
    }

    const prompt = `You are a world-class IELTS Academic Writing Task 1 visual analyst.
Analyze the provided image carefully in conjunction with the question:
Question context: "${questionText}"

TASK INSTRUCTIONS:
First, identify the exact visual category:
1. "Map" (Bản đồ biến đổi/quy hoạch theo thời gian hoặc so sánh hai địa điểm).
2. "Process" (Quy trình sản xuất nhân tạo hoặc vòng đời sinh học tự nhiên).
3. "Mixed charts" (Kết hợp từ 2 biểu đồ/bảng số liệu khác nhau).
4. "Data chart" (Bar chart, Line graph, Pie chart, hoặc Table đơn lẻ).

EXTRACTION RULES BASED ON VISUAL TYPE:
- IF IT IS A MAP:
  * Do NOT hallucinate numerical percentages or axis numbers.
  * Extract spatial timeframes (e.g. 1995 vs Present, or Proposed Plan vs Existing).
  * Identify macro transformation for "key_trends" (e.g. urbanization, industrial to residential, greener recreation).
  * For "significant_data_points", list specific structural & spatial changes with compass directions:
    - What was demolished / cleared?
    - What was newly constructed / added?
    - What was converted into / replaced by what?
    - What was expanded or remained unchanged?
  * Provide an IELTS Band 8+ "overview_summary" summarizing the overarching transformation without minor details.

- IF IT IS A PROCESS:
  * Do NOT hallucinate axis values or monetary amounts.
  * Identify whether it is a man-made linear production or a natural cyclical process.
  * For "key_trends", state total number of stages/steps, initial raw material/stage, and final finished product.
  * For "significant_data_points", list each step in strict chronological sequence (Stage 1: ..., Stage 2: ..., Stage 3: ...) with equipment, actions, and inputs involved.
  * Provide an IELTS Band 8+ "overview_summary" outlining the beginning, intermediate progression, and completion.

- IF IT IS A DATA CHART (Bar, Line, Pie, Table) OR MIXED:
  * Read exact chart titles, axes, measurement units (%, thousands, millions, tonnes, etc.), and categories.
  * For "key_trends", state macro patterns, highest and lowest overall entities, and dramatic rises/drops.
  * For "significant_data_points", list exact key comparative figures with precise units.
  * Provide a standard Band 8+ "overview_summary" capturing the general trends without citing every raw number.

Return STRICTLY a single valid JSON object following this format:
{
  "chart_type": "Bar chart | Line graph | Pie chart | Table | Process | Map | Mixed charts",
  "main_subject": "Precise subject, entities, locations/materials, and timeframes",
  "key_trends": [
    "Overarching trend 1 or macro transformation",
    "Overarching trend 2 or process nature/duration"
  ],
  "significant_data_points": [
    "Specific feature / stage / data point 1",
    "Specific feature / stage / data point 2",
    "Specific feature / stage / data point 3"
  ],
  "overview_summary": "Concise, 1-2 sentence IELTS Band 8+ overview."
}
Return raw JSON ONLY. No markdown wrapper, no conversational explanation.`;

    try {
      const response = await axios.post(
        `${this.host}/api/generate`,
        {
          model: targetVisionModel,
          prompt,
          images: [base64Image],
          stream: false,
          format: 'json',
          options: {
            temperature: 0.1,
            num_ctx: this.numCtx,
          },
        },
        { timeout: 180000 },
      );

      const raw = (response.data.response || '').trim();
      const parsed = this.cleanAndParseJson(raw);
      return JSON.stringify(parsed);
    } catch (err: any) {
      this.logger.warn(`Vision model extraction fallback: ${err.message}. Generating structured template.`);
      return JSON.stringify({
        chart_type: 'Biểu đồ Task 1',
        main_subject: questionText,
        key_trends: ['(Không thể hoàn tất trích xuất tự động qua Vision Model)'],
        significant_data_points: ['(Bấm nút "Chỉnh sửa số liệu" để nhập trực tiếp các mốc/thay đổi từ đề bài)'],
        overview_summary: 'Tổng quan cần được nhập hoặc điều chỉnh theo ảnh đề bài.',
        missingVisionModel: true,
        needsManualInput: true,
      });
    }
  }

  // =========================================================================
  // Google Gemini Cloud Handlers (gemini-2.0-flash-lite / gemini-2.5-flash-lite / gemini-1.5-flash)
  // =========================================================================

  /**
   * Google Gemini Cloud JSON Generator
   */
  private async callGeminiJson<T = any>(prompt: string, systemPrompt: string): Promise<T> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiApiKey}`;

    const payload: any = {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    };

    if (systemPrompt && systemPrompt.trim()) {
      payload.systemInstruction = {
        parts: [{ text: systemPrompt }],
      };
    }

    const response = await axios.post(url, payload, { timeout: 60000 });
    const textPart = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!textPart) {
      throw new Error('Gemini API trả về nội dung rỗng');
    }

    return this.cleanAndParseJson<T>(textPart);
  }

  /**
   * Google Gemini Vision Analyzer (Task 1 Chart/Map/Process Extraction)
   */
  private async callGeminiVision(base64Image: string, questionText: string): Promise<string> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiApiKey}`;

    let mimeType = 'image/jpeg';
    let cleanBase64 = base64Image;
    if (base64Image.startsWith('data:')) {
      const parts = base64Image.split(';base64,');
      mimeType = parts[0].replace('data:', '') || 'image/jpeg';
      cleanBase64 = parts[1] || '';
    }

    const visionPrompt = `You are a world-class IELTS Academic Writing Task 1 visual analyst.
Analyze the provided chart/image carefully in conjunction with the question:
Question context: "${questionText}"

TASK INSTRUCTIONS:
First, identify the exact visual category:
1. "Map" (Bản đồ biến đổi/quy hoạch theo thời gian hoặc so sánh hai địa điểm).
2. "Process" (Quy trình sản xuất nhân tạo hoặc vòng đời sinh học tự nhiên).
3. "Mixed charts" (Kết hợp từ 2 biểu đồ/bảng số liệu khác nhau).
4. "Data chart" (Bar chart, Line graph, Pie chart, hoặc Table đơn lẻ).

EXTRACTION RULES:
- Identify chart_type
- Extract main_subject (Precise subject, locations, timeframes)
- Extract key_trends (Overarching macro trends without minor figures)
- Extract significant_data_points (Specific key comparative numbers/steps with units)
- Provide Band 8+ overview_summary (Concise, 1-2 sentence standard IELTS overview)

Return STRICTLY valid JSON:
{
  "chart_type": "Bar chart | Line graph | Pie chart | Table | Process | Map | Mixed charts",
  "main_subject": "Precise subject and timeframes",
  "key_trends": ["Macro trend 1", "Macro trend 2"],
  "significant_data_points": ["Key data point 1", "Key data point 2", "Key data point 3"],
  "overview_summary": "Concise 1-2 sentence IELTS Band 8+ overview."
}`;

    const payload = {
      contents: [
        {
          role: 'user',
          parts: [
            { text: visionPrompt },
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    };

    const response = await axios.post(url, payload, { timeout: 60000 });
    const textPart = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!textPart) throw new Error('Gemini Vision trả về nội dung rỗng');

    const parsed = this.cleanAndParseJson(textPart);
    return JSON.stringify(parsed);
  }

  /**
   * Google Gemini SSE Stream Generator (Tutor Chat)
   */
  private async streamGeminiToClient(
    res: Response,
    prompt: string,
    systemPrompt: string,
  ): Promise<string> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:streamGenerateContent?alt=sse&key=${this.geminiApiKey}`;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const payload: any = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5 },
    };
    if (systemPrompt && systemPrompt.trim()) {
      payload.systemInstruction = { parts: [{ text: systemPrompt }] };
    }

    let fullText = '';
    const response = await axios.post(url, payload, {
      responseType: 'stream',
      timeout: 120000,
    });

    return new Promise((resolve, reject) => {
      response.data.on('data', (chunk: Buffer) => {
        const lines = chunk.toString().split('\n').filter((l) => l.trim().startsWith('data: '));
        for (const line of lines) {
          try {
            const jsonStr = line.replace(/^data:\s*/, '').trim();
            if (!jsonStr) continue;
            const parsed = JSON.parse(jsonStr);
            const textChunk = parsed?.candidates?.[0]?.content?.parts?.[0]?.text || '';
            if (textChunk) {
              fullText += textChunk;
              res.write(`data: ${JSON.stringify({ text: textChunk })}\n\n`);
            }
          } catch (e) {
            // ignore chunk parse
          }
        }
      });

      response.data.on('end', () => {
        res.write(`data: ${JSON.stringify({ done: true, fullText })}\n\n`);
        res.end();
        resolve(fullText);
      });

      response.data.on('error', (err: any) => {
        this.logger.error(`Gemini stream error: ${err.message}`);
        res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
        res.end();
        reject(err);
      });
    });
  }
}
