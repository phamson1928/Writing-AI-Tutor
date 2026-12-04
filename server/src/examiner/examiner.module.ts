import { Module } from '@nestjs/common';
import { ExaminerService } from './examiner.service';
import { ExaminerController } from './examiner.controller';
import { PrecheckService } from './precheck.service';
import { OllamaModule } from '../ollama/ollama.module';

@Module({
  imports: [OllamaModule],
  controllers: [ExaminerController],
  providers: [ExaminerService, PrecheckService],
  exports: [ExaminerService, PrecheckService],
})
export class ExaminerModule {}

