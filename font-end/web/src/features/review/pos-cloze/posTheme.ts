import type { CorePartOfSpeech } from '@/services/api/posPractice.api';

export interface PosVisualMeta {
  code: CorePartOfSpeech;
  labelVi: string;
  labelEn: string;
  shortVi: string;
  pillActive: string;
  pillIdle: string;
  badge: string;
  blankFilled: string;
  cardSurface: string;
  barColor: string;
}

/**
 * Exact LingoQuest Stitch Design System color tokens for all 4 POS states:
 * - Danh từ (n.): Sky Blue (#E0F4FF / #0B6E99 / #84D8FF)
 * - Động từ (v.): Leaf Green (#E5F9D6 / #2B6C00 / #89E219)
 * - Tính từ (adj.): Warm Amber (#FFF2DC / #9A5200 / #FFC800)
 * - Trạng từ (adv.): Playful Violet (#F4E8FF / #6B21A8 / #D8B4FE)
 */
export const POS_THEME: Record<CorePartOfSpeech, PosVisualMeta> = {
  'n.': {
    code: 'n.',
    labelVi: 'Danh từ',
    labelEn: 'Noun',
    shortVi: 'Danh từ (n.)',
    pillActive:
      'bg-[#E0F4FF] text-[#0B6E99] border-[#84D8FF] border-b-4 shadow-xs',
    pillIdle:
      'bg-white text-slate-600 border-[#E5E5E5] hover:bg-[#F7F9F4] hover:border-[#84D8FF]',
    badge: 'bg-[#E0F4FF] text-[#0B6E99] border-[#84D8FF]',
    blankFilled:
      'bg-[#E0F4FF] text-[#0B6E99] border-[#84D8FF] border-b-4',
    cardSurface: 'bg-[#E0F4FF]/65 border-[#84D8FF] text-[#0B6E99]',
    barColor: 'bg-[#1CB0F6]',
  },
  'v.': {
    code: 'v.',
    labelVi: 'Động từ',
    labelEn: 'Verb',
    shortVi: 'Động từ (v.)',
    pillActive:
      'bg-[#E5F9D6] text-[#2B6C00] border-[#89E219] border-b-4 shadow-xs',
    pillIdle:
      'bg-white text-slate-600 border-[#E5E5E5] hover:bg-[#F7F9F4] hover:border-[#89E219]',
    badge: 'bg-[#E5F9D6] text-[#2B6C00] border-[#89E219]',
    blankFilled:
      'bg-[#E5F9D6] text-[#2B6C00] border-[#89E219] border-b-4',
    cardSurface: 'bg-[#E5F9D6]/65 border-[#89E219] text-[#2B6C00]',
    barColor: 'bg-[#58CC02]',
  },
  'adj.': {
    code: 'adj.',
    labelVi: 'Tính từ',
    labelEn: 'Adjective',
    shortVi: 'Tính từ (adj.)',
    pillActive:
      'bg-[#FFF2DC] text-[#9A5200] border-[#FFC800] border-b-4 shadow-xs',
    pillIdle:
      'bg-white text-slate-600 border-[#E5E5E5] hover:bg-[#F7F9F4] hover:border-[#FFC800]',
    badge: 'bg-[#FFF2DC] text-[#9A5200] border-[#FFC800]',
    blankFilled:
      'bg-[#FFF2DC] text-[#9A5200] border-[#FFC800] border-b-4',
    cardSurface: 'bg-[#FFF2DC]/75 border-[#FFC800] text-[#9A5200]',
    barColor: 'bg-[#FF9600]',
  },
  'adv.': {
    code: 'adv.',
    labelVi: 'Trạng từ',
    labelEn: 'Adverb',
    shortVi: 'Trạng từ (adv.)',
    pillActive:
      'bg-[#F4E8FF] text-[#6B21A8] border-[#D8B4FE] border-b-4 shadow-xs',
    pillIdle:
      'bg-white text-slate-600 border-[#E5E5E5] hover:bg-[#F7F9F4] hover:border-[#D8B4FE]',
    badge: 'bg-[#F4E8FF] text-[#6B21A8] border-[#D8B4FE]',
    blankFilled:
      'bg-[#F4E8FF] text-[#6B21A8] border-[#D8B4FE] border-b-4',
    cardSurface: 'bg-[#F4E8FF]/70 border-[#D8B4FE] text-[#6B21A8]',
    barColor: 'bg-[#A55EEA]',
  },
};

export const CORE_POS_ORDER: CorePartOfSpeech[] = ['n.', 'v.', 'adj.', 'adv.'];

export const GRAMMAR_CLUE_LABELS: Record<string, string> = {
  det_adj_NOUN: 'Mạo từ + Tính từ + [Danh từ]',
  compound_NOUN: 'Cụm danh từ ghép (N + [Danh từ])',
  subject_NOUN: 'Danh từ làm chủ ngữ',
  det_or_prep_NOUN: 'Sau mạo từ / giới từ + [Danh từ]',
  modal_or_to_VERB: 'Sau modal verb / to + [Động từ nguyên mẫu]',
  main_clause_VERB: 'Động từ chính của mệnh đề',
  pre_noun_ADJ: '[Tính từ] đứng trước bổ nghĩa danh từ',
  linking_verb_ADJ: 'Sau động từ nối (be/become/sound) + [Tính từ]',
  post_noun_participle_ADJ: 'Tính từ phân từ sau danh từ (associated with...)',
  sentence_initial_ADV: '[Trạng từ] đứng đầu câu trước dấu phẩy',
  adv_modifies_ADJ_or_ADV: '[Trạng từ] bổ nghĩa trước tính từ / trạng từ',
  aux_ADV_verb: 'Trợ động từ + [Trạng từ] + Động từ chính',
  verb_manner_ADV: '[Trạng từ] chỉ cách thức bổ nghĩa động từ',
};

export function formatGrammarClueTag(tag: string | null | undefined): string {
  if (!tag) return 'Cấu trúc ngữ cảnh';
  return GRAMMAR_CLUE_LABELS[tag] ?? tag;
}
