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
 * LingoCat Stitch Design System semantic CSS-token classes for all 4 POS states
 * (auto-adapt seamlessly between Light Mode and Dark Mode via :root[data-theme='dark']):
 * - Danh từ (n.): Sky Blue (--lc-pos-n-*)
 * - Động từ (v.): Leaf Green (--lc-pos-v-*)
 * - Tính từ (adj.): Warm Amber (--lc-pos-adj-*)
 * - Trạng từ (adv.): Soft Violet (--lc-pos-adv-*)
 */
export const POS_THEME: Record<CorePartOfSpeech, PosVisualMeta> = {
  'n.': {
    code: 'n.',
    labelVi: 'Danh từ',
    labelEn: 'Noun',
    shortVi: 'Danh từ (n.)',
    pillActive:
      'bg-[var(--lc-pos-n-bg)] text-[var(--lc-pos-n-fg)] border-[var(--lc-pos-n-border)] ring-1 ring-[var(--lc-pos-n-border)]',
    pillIdle:
      'bg-[var(--lc-surface)] text-[var(--lc-text-secondary)] border-[var(--lc-border)] hover:bg-[var(--lc-surface-subtle)] hover:border-[var(--lc-pos-n-border)]',
    badge:
      'bg-[var(--lc-pos-n-bg)] text-[var(--lc-pos-n-fg)] border-[var(--lc-pos-n-border)]',
    blankFilled:
      'bg-[var(--lc-pos-n-bg)] text-[var(--lc-pos-n-fg)] border-[var(--lc-pos-n-border)]',
    cardSurface:
      'bg-[var(--lc-pos-n-bg)] border-[var(--lc-pos-n-border)] text-[var(--lc-pos-n-fg)]',
    barColor: 'bg-[var(--lc-pos-n-bar)]',
  },
  'v.': {
    code: 'v.',
    labelVi: 'Động từ',
    labelEn: 'Verb',
    shortVi: 'Động từ (v.)',
    pillActive:
      'bg-[var(--lc-pos-v-bg)] text-[var(--lc-pos-v-fg)] border-[var(--lc-pos-v-border)] ring-1 ring-[var(--lc-pos-v-border)]',
    pillIdle:
      'bg-[var(--lc-surface)] text-[var(--lc-text-secondary)] border-[var(--lc-border)] hover:bg-[var(--lc-surface-subtle)] hover:border-[var(--lc-pos-v-border)]',
    badge:
      'bg-[var(--lc-pos-v-bg)] text-[var(--lc-pos-v-fg)] border-[var(--lc-pos-v-border)]',
    blankFilled:
      'bg-[var(--lc-pos-v-bg)] text-[var(--lc-pos-v-fg)] border-[var(--lc-pos-v-border)]',
    cardSurface:
      'bg-[var(--lc-pos-v-bg)] border-[var(--lc-pos-v-border)] text-[var(--lc-pos-v-fg)]',
    barColor: 'bg-[var(--lc-pos-v-bar)]',
  },
  'adj.': {
    code: 'adj.',
    labelVi: 'Tính từ',
    labelEn: 'Adjective',
    shortVi: 'Tính từ (adj.)',
    pillActive:
      'bg-[var(--lc-pos-adj-bg)] text-[var(--lc-pos-adj-fg)] border-[var(--lc-pos-adj-border)] ring-1 ring-[var(--lc-pos-adj-border)]',
    pillIdle:
      'bg-[var(--lc-surface)] text-[var(--lc-text-secondary)] border-[var(--lc-border)] hover:bg-[var(--lc-surface-subtle)] hover:border-[var(--lc-pos-adj-border)]',
    badge:
      'bg-[var(--lc-pos-adj-bg)] text-[var(--lc-pos-adj-fg)] border-[var(--lc-pos-adj-border)]',
    blankFilled:
      'bg-[var(--lc-pos-adj-bg)] text-[var(--lc-pos-adj-fg)] border-[var(--lc-pos-adj-border)]',
    cardSurface:
      'bg-[var(--lc-pos-adj-bg)] border-[var(--lc-pos-adj-border)] text-[var(--lc-pos-adj-fg)]',
    barColor: 'bg-[var(--lc-pos-adj-bar)]',
  },
  'adv.': {
    code: 'adv.',
    labelVi: 'Trạng từ',
    labelEn: 'Adverb',
    shortVi: 'Trạng từ (adv.)',
    pillActive:
      'bg-[var(--lc-pos-adv-bg)] text-[var(--lc-pos-adv-fg)] border-[var(--lc-pos-adv-border)] ring-1 ring-[var(--lc-pos-adv-border)]',
    pillIdle:
      'bg-[var(--lc-surface)] text-[var(--lc-text-secondary)] border-[var(--lc-border)] hover:bg-[var(--lc-surface-subtle)] hover:border-[var(--lc-pos-adv-border)]',
    badge:
      'bg-[var(--lc-pos-adv-bg)] text-[var(--lc-pos-adv-fg)] border-[var(--lc-pos-adv-border)]',
    blankFilled:
      'bg-[var(--lc-pos-adv-bg)] text-[var(--lc-pos-adv-fg)] border-[var(--lc-pos-adv-border)]',
    cardSurface:
      'bg-[var(--lc-pos-adv-bg)] border-[var(--lc-pos-adv-border)] text-[var(--lc-pos-adv-fg)]',
    barColor: 'bg-[var(--lc-pos-adv-bar)]',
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
