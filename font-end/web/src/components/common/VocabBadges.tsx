import type { CefrLevel } from '@/types/models';

export type BadgeVariant = 'icon' | 'mini';
export type BadgeSize = 'sm' | 'md';

interface BadgeMeta {
  file: string;
  label: string;
  vi: string;
}

const CEFR_META: Record<CefrLevel, BadgeMeta> = {
  A1: { file: 'A1.svg', label: 'A1', vi: 'Sơ cấp' },
  A2: { file: 'A2.svg', label: 'A2', vi: 'Sơ cấp nâng cao' },
  B1: { file: 'B1.svg', label: 'B1', vi: 'Trung cấp' },
  B2: { file: 'B2.svg', label: 'B2', vi: 'Trung cấp trên' },
};

const POS_META_LIST: Array<{ keys: string[]; meta: BadgeMeta }> = [
  { keys: ['n.', 'n', 'noun'], meta: { file: 'noun.svg', label: 'N', vi: 'Danh từ' } },
  { keys: ['v.', 'v', 'verb', 'auxiliary verb', 'linking verb'], meta: { file: 'verb.svg', label: 'V', vi: 'Động từ' } },
  { keys: ['adj.', 'adj', 'adjective'], meta: { file: 'adjective.svg', label: 'ADJ', vi: 'Tính từ' } },
  { keys: ['adv.', 'adv', 'adverb'], meta: { file: 'adverb.svg', label: 'ADV', vi: 'Trạng từ' } },
  { keys: ['pron.', 'pron', 'pronoun'], meta: { file: 'pronoun.svg', label: 'PRON', vi: 'Đại từ' } },
  { keys: ['prep.', 'prep', 'preposition'], meta: { file: 'preposition.svg', label: 'PREP', vi: 'Giới từ' } },
  { keys: ['number', 'num', 'num.', 'ordinal number'], meta: { file: 'number.svg', label: 'NUM', vi: 'Số từ' } },
  { keys: ['det.', 'det', 'determiner'], meta: { file: 'determiner.svg', label: 'DET', vi: 'Từ hạn định' } },
  { keys: ['exclam.', 'exclam', 'exclamation'], meta: { file: 'exclamation.svg', label: 'EXCLAM', vi: 'Thán từ' } },
  { keys: ['conj.', 'conj', 'conjunction'], meta: { file: 'conjunction.svg', label: 'CONJ', vi: 'Liên từ' } },
  { keys: ['modal v.', 'modal v', 'modal verb', 'modal'], meta: { file: 'modal.svg', label: 'MODAL V', vi: 'Động từ khuyết thiếu' } },
  { keys: ['indefinite article.', 'indefinite article', 'indef art'], meta: { file: 'indefinite.svg', label: 'INDEF ART', vi: 'Mạo từ bất định' } },
  { keys: ['article.', 'article', 'definite article', 'art'], meta: { file: 'article.svg', label: 'ART', vi: 'Mạo từ' } },
  { keys: ['infinitive marker', 'infinitive', 'to'], meta: { file: 'infinitive.svg', label: 'TO', vi: 'Dấu hiệu nguyên mẫu' } },
];

const POS_LOOKUP = new Map<string, BadgeMeta>();
for (const entry of POS_META_LIST) {
  for (const k of entry.keys) {
    POS_LOOKUP.set(k, entry.meta);
  }
}

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'h-[22px]',
  md: 'h-[28px]',
};

export function CefrLevelBadge({
  level,
  variant = 'icon',
  size = 'md',
  className = '',
}: {
  level: CefrLevel | string;
  variant?: BadgeVariant;
  size?: BadgeSize;
  className?: string;
}) {
  const key = String(level || '').trim().toUpperCase() as CefrLevel;
  const meta = CEFR_META[key];

  if (!meta) {
    return (
      <span className={`inline-flex items-center rounded-xl bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800 ${className}`}>
        {level}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center ${className}`}
      title={`${meta.label} · ${meta.vi}`}
    >
      <img
        src={`/icons/vocab-badges/${variant}/${meta.file}`}
        alt={`${meta.label} - ${meta.vi}`}
        className={`${SIZE_CLASSES[size]} w-auto select-none`}
        draggable={false}
      />
      <span className="sr-only">{meta.label}</span>
    </span>
  );
}

export function PartOfSpeechBadge({
  pos,
  variant = 'icon',
  size = 'md',
  className = '',
}: {
  pos: string;
  variant?: BadgeVariant;
  size?: BadgeSize;
  className?: string;
}) {
  const tokens = String(pos || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) return null;

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {tokens.map((token, idx) => {
        const normalized = token.toLowerCase().replace(/\s+/g, ' ').trim();
        const meta = POS_LOOKUP.get(normalized);
        if (!meta) {
          return (
            <span
              key={`${token}-${idx}`}
              className="rounded-xl border-2 border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-bold text-slate-700"
            >
              {token}
            </span>
          );
        }
        return (
          <span
            key={`${token}-${idx}`}
            className="inline-flex shrink-0 items-center"
            title={`${meta.label} · ${meta.vi}`}
          >
            <img
              src={`/icons/vocab-badges/${variant}/${meta.file}`}
              alt={`${meta.label} - ${meta.vi}`}
              className={`${SIZE_CLASSES[size]} w-auto select-none`}
              draggable={false}
            />
            <span className="sr-only">{token}</span>
          </span>
        );
      })}
    </span>
  );
}
