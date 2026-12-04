import React, { useState, useEffect } from 'react';
import { Essay } from '../types';
import {
  Award,
  AlertTriangle,
  ArrowLeft,
  Check,
  Bookmark,
  Star,
  LogOut,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface EvaluationResultProps {
  essay: Essay;
  evaluation: any;
  onBackToEditor: () => void;
  onOpenNotebookModal: (text: string, meaning?: string) => void;
  onCloseToPrompts?: () => void;
}

export const EvaluationResult: React.FC<EvaluationResultProps> = ({
  essay,
  evaluation,
  onBackToEditor,
  onOpenNotebookModal,
  onCloseToPrompts,
}) => {
  const [savedErrorIndexes, setSavedErrorIndexes] = useState<number[]>([]);

  const {
    overallBand = 6.0,
    taTrScore = 6.0,
    ccScore = 6.0,
    lrScore = 6.0,
    graScore = 6.0,
    taskSubtype,
    appliedCaps = [],
    criteriaDetail,
    detailedErrors = [],
  } = evaluation;

  const isTask1 = essay.prompt.taskType === 'TASK_1';
  const taTrLabel = isTask1 ? 'Task Achievement (TA)' : 'Task Response (TR)';

  const activeCaps = appliedCaps.length > 0 ? appliedCaps : (criteriaDetail?.appliedCaps || []);

  const getSubtypeBadge = () => {
    const st = taskSubtype || essay.prompt.taskSubtype || '';
    if (st === 'TASK1_MAP') return { label: '📍 Bản Đồ (Map Changes)', color: 'bg-amber-100 text-amber-900 border-amber-400' };
    if (st === 'TASK1_PROCESS') return { label: '⚙️ Quy Trình (Process Diagram)', color: 'bg-blue-100 text-blue-900 border-blue-400' };
    if (st === 'TASK1_MIXED') return { label: '📊 Biểu Đồ Kết Hợp (Mixed Charts)', color: 'bg-purple-100 text-purple-900 border-purple-400' };
    if (st === 'TASK1_DATA') return { label: '📈 Biểu Đồ Số Liệu (Data Chart)', color: 'bg-emerald-100 text-emerald-900 border-emerald-400' };
    if (st === 'T2_OPINION') return { label: '💭 Dạng Opinion (Agree / Disagree)', color: 'bg-indigo-100 text-indigo-900 border-indigo-400' };
    if (st === 'T2_DISCUSSION') return { label: '⚖️ Dạng Discussion (Both Views)', color: 'bg-teal-100 text-teal-900 border-teal-400' };
    if (st === 'T2_ADV_DISADV') return { label: '⚖️ Ưu & Nhược Điểm (Adv / Disadv)', color: 'bg-sky-100 text-sky-900 border-sky-400' };
    if (st === 'T2_PROBLEM_SOLUTION') return { label: '💡 Nguyên Nhân & Giải Pháp (Problem-Solution)', color: 'bg-orange-100 text-orange-900 border-orange-400' };
    if (st === 'T2_TWO_PART') return { label: '❓ Câu Hỏi Kép (Two-Part Question)', color: 'bg-rose-100 text-rose-900 border-rose-400' };
    return { label: isTask1 ? '📊 IELTS Writing Task 1' : '✍️ IELTS Writing Task 2', color: 'bg-slate-100 text-slate-800 border-slate-300' };
  };

  const subtypeInfo = getSubtypeBadge();

  // Celebration confetti on mount
  useEffect(() => {
    try {
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#F59E0B', '#10B981', '#3B82F6', '#EF4444', '#8B5CF6'],
      });
    } catch {
      // ignore
    }
  }, []);

  const handleSaveErrorToNotebook = (idx: number, suggested: string, explanation: string) => {
    onOpenNotebookModal(suggested, explanation);
    if (!savedErrorIndexes.includes(idx)) {
      setSavedErrorIndexes((prev) => [...prev, idx]);
    }
  };

  // Helper to extract clean evidence
  const getEvidence = (crit: any): string => {
    if (!crit) return '';
    if (crit.keyEvidence) return String(crit.keyEvidence).trim();
    if (Array.isArray(crit.evidenceQuotes) && crit.evidenceQuotes.length > 0) {
      return String(crit.evidenceQuotes[0]).trim();
    }
    return '';
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 space-y-6 animate-pop-in">
      {/* Top Navigation Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBackToEditor}
            className="btn-neo-secondary px-4 py-2 text-xs flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4 stroke-[3]" />
            <span>Quay Lại Chỉnh Sửa Bài</span>
          </button>
          {onCloseToPrompts && (
            <button
              onClick={onCloseToPrompts}
              className="px-3.5 py-2 text-xs flex items-center gap-1.5 rounded-xl border-2 border-retro-border bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold shadow-neo-sm active:translate-y-0.5 transition-all"
              title="Đóng kết quả và quay về Kho Đề Thi"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Về Kho Đề Thi</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-xs font-black px-3 py-1 rounded-full border-2 shadow-neo-sm ${subtypeInfo.color}`}>
            {subtypeInfo.label}
          </span>
          <span className="text-xs font-bold px-3 py-1 rounded-full border-2 border-retro-border bg-amber-100 text-amber-900 shadow-neo-sm">
            ★ MỤC TIÊU: BAND {essay.aimBand.toFixed(1)}
          </span>
        </div>
      </div>

      {/* Active Official Caps Banner */}
      {activeCaps.length > 0 && (
        <div className="p-4 rounded-2xl border-2 border-red-500 bg-red-50 text-red-950 space-y-2 shadow-neo-sm">
          <div className="flex items-center gap-2 font-black text-xs text-red-900 uppercase tracking-wide">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>⚠️ Giới Hạn Điểm Chính Thức Của Giám Khảo (Official Examiner Caps Applied):</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-xs text-red-800 font-medium">
            {activeCaps.map((c: any, i: number) => (
              <li key={i}>
                <span className="font-extrabold text-red-900">[{c.rule}]: </span>
                <span>{c.reason} </span>
                <span className="font-black text-red-950 underline">(Trần điểm tối đa: Band {c.maxBand.toFixed(1)})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Score Hero Card */}
      <div className="card-neo p-6 bg-white relative overflow-hidden">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border-2 border-retro-border">
              <Award className="w-4 h-4" />
              <span>KẾT QUẢ ĐÁNH GIÁ CHUẨN IELTS EXAMINER</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              {essay.prompt.title}
            </h1>
            <p className="text-xs text-slate-600 max-w-xl">
              Bài làm đã được chấm điểm khắt khe theo 4 tiêu chí chuẩn IELTS của Hội đồng khảo thí Cambridge với hệ thống Precheck logic và model cục bộ.
            </p>
          </div>

          {/* Overall Band Badge */}
          <div className="flex flex-col items-center justify-center bg-slate-50 p-5 rounded-3xl border-3 border-retro-border shadow-neo min-w-[170px] transform hover:scale-105 transition-transform">
            <span className="text-[10px] font-pixel font-bold text-slate-500 uppercase tracking-wider">
              OVERALL BAND
            </span>
            <div className="text-5xl font-black text-[#285737] my-1 font-sans">
              {overallBand.toFixed(1)}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-amber-600 font-extrabold">
              <Star className="w-3.5 h-3.5 fill-amber-500 stroke-none" />
              <span>Aim: Band {essay.aimBand.toFixed(1)}</span>
            </div>
          </div>
        </div>

        {/* 4 Criteria Scores Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 pt-6 border-t-2 border-retro-border">
          {/* Criterion 1: TA / TR */}
          <div className="bg-slate-50 p-4 rounded-2xl border-2 border-retro-border border-l-6 border-l-emerald-500 shadow-neo-sm space-y-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
              <span className="text-xs font-black text-slate-800">{taTrLabel}</span>
              <span className="text-sm font-black text-white px-2.5 py-0.5 rounded-lg bg-emerald-600 border border-slate-900 shadow-xs">
                {taTrScore.toFixed(1)}
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {criteriaDetail?.taTr?.feedbackText || 'Đánh giá mức độ hoàn thành nhiệm vụ và chiều sâu lập luận.'}
            </p>
            {getEvidence(criteriaDetail?.taTr) && (
              <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs text-slate-700 italic border-l-3 border-l-emerald-500">
                <span className="font-extrabold not-italic text-[10px] text-slate-500 block mb-0.5">🔍 Dẫn chứng trực tiếp từ bài:</span>
                "{getEvidence(criteriaDetail?.taTr)}"
              </div>
            )}
          </div>

          {/* Criterion 2: CC */}
          <div className="bg-slate-50 p-4 rounded-2xl border-2 border-retro-border border-l-6 border-l-sky-500 shadow-neo-sm space-y-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
              <span className="text-xs font-black text-slate-800">Coherence & Cohesion (CC)</span>
              <span className="text-sm font-black text-white px-2.5 py-0.5 rounded-lg bg-sky-600 border border-slate-900 shadow-xs">
                {ccScore.toFixed(1)}
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {criteriaDetail?.cc?.feedbackText || 'Đánh giá tính mạch lạc, bố cục chia đoạn và từ nối liên kết.'}
            </p>
            {getEvidence(criteriaDetail?.cc) && (
              <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs text-slate-700 italic border-l-3 border-l-sky-500">
                <span className="font-extrabold not-italic text-[10px] text-slate-500 block mb-0.5">🔍 Dẫn chứng liên kết / từ nối:</span>
                "{getEvidence(criteriaDetail?.cc)}"
              </div>
            )}
          </div>

          {/* Criterion 3: LR */}
          <div className="bg-slate-50 p-4 rounded-2xl border-2 border-retro-border border-l-6 border-l-amber-500 shadow-neo-sm space-y-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
              <span className="text-xs font-black text-slate-800">Lexical Resource (LR)</span>
              <span className="text-sm font-black text-white px-2.5 py-0.5 rounded-lg bg-amber-600 border border-slate-900 shadow-xs">
                {lrScore.toFixed(1)}
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {criteriaDetail?.lr?.feedbackText || 'Đánh giá vốn từ vựng học thuật, độ chuẩn xác và collocations.'}
            </p>
            {getEvidence(criteriaDetail?.lr) && (
              <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs text-slate-700 italic border-l-3 border-l-amber-500">
                <span className="font-extrabold not-italic text-[10px] text-slate-500 block mb-0.5">🔍 Từ vựng ghi nhận:</span>
                "{getEvidence(criteriaDetail?.lr)}"
              </div>
            )}
          </div>

          {/* Criterion 4: GRA */}
          <div className="bg-slate-50 p-4 rounded-2xl border-2 border-retro-border border-l-6 border-l-indigo-500 shadow-neo-sm space-y-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
              <span className="text-xs font-black text-slate-800">Grammar Range & Accuracy (GRA)</span>
              <span className="text-sm font-black text-white px-2.5 py-0.5 rounded-lg bg-indigo-600 border border-slate-900 shadow-xs">
                {graScore.toFixed(1)}
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {criteriaDetail?.gra?.feedbackText || 'Đánh giá độ phong phú và chính xác của cấu trúc câu phức.'}
            </p>
            {getEvidence(criteriaDetail?.gra) && (
              <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs text-slate-700 italic border-l-3 border-l-indigo-500">
                <span className="font-extrabold not-italic text-[10px] text-slate-500 block mb-0.5">🔍 Cấu trúc câu ghi nhận:</span>
                "{getEvidence(criteriaDetail?.gra)}"
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Visual Side-by-Side Error Comparison (ĐỐI CHIẾU LỖI TRỰC QUAN 2 BÊN) */}
      <div className="card-neo p-5 bg-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-retro-border pb-3">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <span>🔍 Đối Chiếu Lỗi Sai Trực Quan ({detailedErrors.length} điểm cần sửa)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              So sánh trực quan hai bên giữa cách bạn đã viết và cách viết chuẩn học thuật IELTS để khắc phục ngay.
            </p>
          </div>
        </div>

        {detailedErrors.length === 0 ? (
          <div className="p-6 text-center text-xs text-emerald-800 bg-emerald-50 rounded-2xl border-2 border-emerald-300 font-bold">
            🎉 Tuyệt vời! Không phát hiện lỗi ngữ pháp hay từ vựng nghiêm trọng nào trong bài viết của bạn.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {detailedErrors.map((err: any, idx: number) => {
              const isSaved = savedErrorIndexes.includes(idx);

              return (
                <div key={idx} className="p-4 rounded-2xl border-2 border-retro-border bg-slate-50/60 space-y-3 shadow-neo-sm">
                  {/* 2 Columns: Bạn Đã Viết vs Sửa Chuẩn Xác */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Left Column: Original */}
                    <div className="p-3.5 bg-red-50/90 rounded-xl border-2 border-red-200 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-black text-red-700">
                        <span>❌ BẠN ĐÃ VIẾT:</span>
                        <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-red-200 text-red-900 border border-red-300">
                          {err.type || 'LỖI SAI'}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-red-900 line-through decoration-red-500 decoration-2 font-mono">
                        "{err.original}"
                      </div>
                    </div>

                    {/* Right Column: Suggested */}
                    <div className="p-3.5 bg-emerald-50/90 rounded-xl border-2 border-emerald-300 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-black text-emerald-800">
                        <span> SỬA CHUẨN HỌC THUẬT:</span>
                        <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-900 border border-emerald-400">
                          IELTS Standard
                        </span>
                      </div>
                      <div className="text-xs font-black text-emerald-900 font-mono">
                        "{err.suggested}"
                      </div>
                    </div>
                  </div>

                  {/* Bottom explanation & save button */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-200">
                    <p className="text-xs text-slate-700 font-medium">
                      <span className="font-bold text-slate-900">💡 Giải thích: </span>
                      {err.explanationVi}
                    </p>
                    <button
                      onClick={() => handleSaveErrorToNotebook(idx, err.suggested, err.explanationVi)}
                      className={`px-3 py-1.5 text-xs flex items-center gap-1.5 whitespace-nowrap self-end sm:self-auto rounded-xl border-2 border-retro-border shadow-neo-sm font-bold transition-all ${isSaved ? 'bg-emerald-100 text-emerald-800' : 'bg-white hover:bg-ivory'
                        }`}
                      title="Lưu vào Sổ tay để ôn lại trong Flashcards"
                    >
                      {isSaved ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Bookmark className="w-3.5 h-3.5" />}
                      <span>{isSaved ? 'Đã Lưu Sổ Tay' : 'Lưu Sổ Tay'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
