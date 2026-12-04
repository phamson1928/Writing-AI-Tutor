import {
  Injectable,
  OnModuleInit,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OllamaService } from '../ollama/ollama.service';
import {
  detectTaskSubtype,
  extractTaskRequirements,
  TaskSubtype,
} from '../examiner/task-rubric.constants';
import * as fs from 'fs';
import { join } from 'path';

@Injectable()
export class PromptsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ollama: OllamaService,
  ) {}

  async onModuleInit() {
    // Seed default sample prompts if none exist or if only 3 exist
    const count = await this.prisma.topicPrompt.count();
    if (count < 6) {
      const defaultPrompts = [
        {
          taskType: 'TASK_2',
          taskSubtype: 'T2_OPINION',
          title: 'Stepwells & Ancient Heritage Conservation',
          questionText:
            'Many historical buildings and ancient monuments like traditional stepwells are costly to maintain. Some people think that governments should spend money on public infrastructure instead of preserving old buildings. To what extent do you agree or disagree?',
          category: 'Culture',
        },
        {
          taskType: 'TASK_2',
          taskSubtype: 'T2_ADV_DISADV',
          title: 'European Transport Systems & Urban Congestion',
          questionText:
            'The best way to resolve the increasing traffic congestion in modern cities is to provide free public transportation. Discuss the advantages and disadvantages of this proposal and give your opinion.',
          category: 'Transportation',
        },
        {
          taskType: 'TASK_2',
          taskSubtype: 'T2_DISCUSSION',
          title: 'The Psychology of Innovation & Risk-Taking',
          questionText:
            'Some psychologists suggest that highly successful individuals are those willing to make mistakes and take significant risks, while others believe that systematic planning is far more essential. Discuss both views and give your opinion.',
          category: 'Psychology',
        },
        {
          taskType: 'TASK_2',
          taskSubtype: 'T2_ADV_DISADV',
          title: 'Tea Trade and the Industrial Revolution',
          questionText:
            'Global trade and historical consumer goods (such as tea, sugar, and cotton) played a crucial role in economic transformations. Do the benefits of rapid industrialization and global commerce outweigh the drawbacks?',
          category: 'History',
        },
        {
          taskType: 'TASK_2',
          taskSubtype: 'T2_DISCUSSION',
          title: 'Gifted Children and Specialized Education',
          questionText:
            'Some educators argue that exceptionally intelligent or talented children should be taught in specialized schools, while others advocate that they should study alongside children of normal abilities. Discuss both views.',
          category: 'Education',
        },
        {
          taskType: 'TASK_1',
          taskSubtype: 'TASK1_DATA',
          title: 'Energy Production by Source in 1995 and 2005',
          questionText:
            'The pie charts show the proportions of energy produced from different sources in a European country in 1995 and 2005. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
          category: 'Energy',
          chartDataJson: JSON.stringify({
            chart_type: 'Pie charts',
            main_subject: 'Energy production sources in 1995 vs 2005',
            key_trends: ['Coal remained the predominant source', 'Gas significantly increased while Nuclear slightly grew'],
            significant_data_points: ['Coal: 29.8% (1995) to 30.9% (2005)', 'Gas: 29.6% to 30.3%', 'Petro decreased from 29.2% to 19.5%'],
            overview_summary: 'Overall, coal and gas were the primary energy sources throughout both years, while petroleum saw a marked decline.'
          })
        }
      ];

      for (const p of defaultPrompts) {
        const exists = await this.prisma.topicPrompt.findFirst({ where: { title: p.title } });
        if (!exists) {
          const subtype = (p.taskSubtype || detectTaskSubtype(p.taskType, p.questionText)) as TaskSubtype;
          const reqs = extractTaskRequirements(subtype, p.questionText);
          await this.prisma.topicPrompt.create({
            data: {
              ...p,
              taskSubtype: subtype,
              requirementsJson: JSON.stringify(reqs),
            },
          });
        }
      }
    }

    // Backfill any existing prompts that lack taskSubtype or requirementsJson
    const existingPrompts = await this.prisma.topicPrompt.findMany();
    for (const prompt of existingPrompts) {
      if (!prompt.taskSubtype || !prompt.requirementsJson) {
        let chartType = '';
        if (prompt.chartDataJson) {
          try {
            chartType = JSON.parse(prompt.chartDataJson).chart_type || '';
          } catch {}
        }
        const subtype = (prompt.taskSubtype || detectTaskSubtype(prompt.taskType, prompt.questionText, chartType)) as TaskSubtype;
        const reqs = prompt.requirementsJson
          ? JSON.parse(prompt.requirementsJson)
          : extractTaskRequirements(subtype, prompt.questionText);

        await this.prisma.topicPrompt.update({
          where: { id: prompt.id },
          data: {
            taskSubtype: subtype,
            requirementsJson: JSON.stringify(reqs),
          },
        });
      }
    }
  }

  async getAll(category?: string, taskType?: string) {
    const where: any = {};
    if (category && category !== 'ALL') where.category = category;
    if (taskType && taskType !== 'ALL') where.taskType = taskType;

    return this.prisma.topicPrompt.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { essays: true } },
        essays: {
          orderBy: { updatedAt: 'desc' },
          include: {
            evaluation: {
              select: {
                overallBand: true,
                taTrScore: true,
                ccScore: true,
                lrScore: true,
                graScore: true,
              },
            },
          },
        },
      },
    });
  }

  async getById(id: string) {
    const prompt = await this.prisma.topicPrompt.findUnique({
      where: { id },
      include: { essays: true },
    });
    if (!prompt) {
      throw new NotFoundException(`Không tìm thấy đề thi với ID ${id}`);
    }
    return prompt;
  }

  async create(data: {
    taskType: string;
    taskSubtype?: string;
    title: string;
    questionText: string;
    category?: string;
    imageUrl?: string;
    chartDataJson?: string;
    requirementsJson?: string;
  }) {
    let chartType = '';
    if (data.chartDataJson) {
      try {
        chartType = JSON.parse(data.chartDataJson).chart_type || '';
      } catch {}
    }
    const subtype = data.taskSubtype || detectTaskSubtype(data.taskType, data.questionText, chartType);
    const reqs = data.requirementsJson || JSON.stringify(extractTaskRequirements(subtype as any, data.questionText));

    return this.prisma.topicPrompt.create({
      data: {
        taskType: data.taskType,
        taskSubtype: subtype,
        title: data.title,
        questionText: data.questionText,
        category: data.category || 'General',
        imageUrl: data.imageUrl,
        chartDataJson: data.chartDataJson,
        requirementsJson: reqs,
      },
    });
  }

  private resolveUploadPath(relativeOrPath: string): string | null {
    if (!relativeOrPath) return null;
    const cleanName = relativeOrPath
      .replace(/^\/uploads\//, '')
      .replace(/^uploads[\\/]/, '');

    const candidates = [
      relativeOrPath,
      cleanName,
      join(process.cwd(), 'uploads', cleanName),
      join(process.cwd(), 'server', 'uploads', cleanName),
      join(process.cwd(), '..', 'uploads', cleanName),
      join(process.cwd(), '..', 'server', 'uploads', cleanName),
      join(__dirname, '..', '..', 'uploads', cleanName),
      join(__dirname, '..', '..', 'server', 'uploads', cleanName),
      join('C:\\Users\\pson4\\Wrtting-AI-Tutor\\server\\uploads', cleanName),
      join('C:\\Users\\pson4\\Wrtting-AI-Tutor\\uploads', cleanName),
    ];

    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch (e) {
        // ignore
      }
    }
    return null;
  }

  async delete(id: string) {
    const prompt = await this.getById(id);
    if (prompt.imageUrl) {
      const resolved = this.resolveUploadPath(prompt.imageUrl);
      if (resolved && fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
        } catch (e) {
          // ignore
        }
      }
    }

    // Clean up all related essays and their child records cleanly
    const essays = await this.prisma.essay.findMany({
      where: { promptId: id },
      select: { id: true },
    });
    const essayIds = essays.map((e) => e.id);

    return this.prisma.$transaction(async (tx) => {
      if (essayIds.length > 0) {
        await tx.evaluation.deleteMany({ where: { essayId: { in: essayIds } } });
        await tx.tutorMessage.deleteMany({ where: { essayId: { in: essayIds } } });
        await tx.errorRecord.deleteMany({ where: { essayId: { in: essayIds } } });
        await tx.notebookItem.updateMany({ where: { essayId: { in: essayIds } }, data: { essayId: null } });
        await tx.essay.deleteMany({ where: { promptId: id } });
      }
      return tx.topicPrompt.delete({
        where: { id },
      });
    });
  }

  async updateChartData(id: string, chartDataJson: string) {
    return this.prisma.topicPrompt.update({
      where: { id },
      data: { chartDataJson },
    });
  }

  async rescanChart(id: string, newFile?: Express.Multer.File) {
    const prompt = await this.getById(id);

    let imageUrl = prompt.imageUrl;
    let base64 = '';

    if (newFile) {
      imageUrl = `/uploads/${newFile.filename}`;
      const fileBuffer = fs.readFileSync(newFile.path);
      base64 = fileBuffer.toString('base64');
    } else {
      if (!prompt.imageUrl) {
        throw new BadRequestException('Đề thi này không có hình ảnh biểu đồ để quét.');
      }

      if (prompt.imageUrl.startsWith('data:image')) {
        base64 = prompt.imageUrl.split(',')[1] || '';
      } else {
        const resolvedPath = this.resolveUploadPath(prompt.imageUrl);
        if (!resolvedPath) {
          throw new NotFoundException(
            `Không tìm thấy file hình ảnh gốc của đề thi tại: ${prompt.imageUrl}. Vui lòng kiểm tra thư mục uploads.`,
          );
        }
        base64 = fs.readFileSync(resolvedPath).toString('base64');
      }
    }

    if (!base64) {
      throw new BadRequestException('Không thể đọc dữ liệu hình ảnh để phân tích.');
    }

    const chartDataJson = await this.ollama.analyzeTask1Image(
      base64,
      prompt.questionText,
    );

    return this.prisma.topicPrompt.update({
      where: { id },
      data: {
        imageUrl,
        chartDataJson,
      },
    });
  }
}
