export type CatBodyShape = 'slim' | 'normal' | 'chubby';
export type CatFurPattern = 'solid' | 'tabby' | 'calico' | 'tuxedo';
export type CatEyeStyle = 'round' | 'happy' | 'wink' | 'sleepy';
export type CatAccessory = 'none' | 'glasses_round' | 'glasses_square' | 'sunglasses' | 'bow' | 'beanie' | 'headphones';

export interface CatAvatarConfig {
  body: CatBodyShape;
  pattern: CatFurPattern;
  furColor: string;
  eyeStyle: CatEyeStyle;
  eyeColor: string;
  accessory: CatAccessory;
  bgColor: string;
}

export const DEFAULT_CAT_AVATAR: CatAvatarConfig = {
  body: 'normal',
  pattern: 'tabby',
  furColor: '#FF9F38',
  eyeStyle: 'round',
  eyeColor: '#2B2B2B',
  accessory: 'glasses_round',
  bgColor: '#DDF4FF',
};

export const CAT_BODY_OPTIONS: Array<{ id: CatBodyShape; label: string; desc: string }> = [
  { id: 'slim', label: 'Gầy', desc: 'Thanh mảnh, lanh lợi' },
  { id: 'normal', label: 'Vừa', desc: 'Cân đối giống Mimi' },
  { id: 'chubby', label: 'Béo', desc: 'Mũm mĩm, đáng yêu' },
];

export const CAT_PATTERN_OPTIONS: Array<{ id: CatFurPattern; label: string }> = [
  { id: 'solid', label: 'Trơn' },
  { id: 'tabby', label: 'Sọc mướp' },
  { id: 'calico', label: 'Tam thể' },
  { id: 'tuxedo', label: 'Nhị thể' },
];

export const CAT_FUR_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#FF9F38', label: 'Cam Mimi' },
  { hex: '#F6E7D1', label: 'Kem sữa' },
  { hex: '#94A3B8', label: 'Xám tro' },
  { hex: '#334155', label: 'Đen mun' },
  { hex: '#A97142', label: 'Nâu sô-cô-la' },
  { hex: '#FFFFFF', label: 'Trắng tinh' },
  { hex: '#F9A8D4', label: 'Hồng pastel' },
  { hex: '#C4B5FD', label: 'Tím lavender' },
];

export const CAT_EYE_STYLES: Array<{ id: CatEyeStyle; label: string }> = [
  { id: 'round', label: 'Long lanh' },
  { id: 'happy', label: 'Cười tít' },
  { id: 'wink', label: 'Nháy mắt' },
  { id: 'sleepy', label: 'Ngái ngủ' },
];

export const CAT_EYE_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#2B2B2B', label: 'Đen nhánh' },
  { hex: '#0284C7', label: 'Xanh dương' },
  { hex: '#16A34A', label: 'Xanh lá' },
  { hex: '#D97706', label: 'Hổ phách' },
  { hex: '#9333EA', label: 'Tím mộng mơ' },
  { hex: '#E11D48', label: 'Hồng ruby' },
];

export const CAT_ACCESSORY_OPTIONS: Array<{ id: CatAccessory; label: string }> = [
  { id: 'none', label: 'Không đeo' },
  { id: 'glasses_round', label: 'Kính tròn' },
  { id: 'glasses_square', label: 'Kính vuông' },
  { id: 'sunglasses', label: 'Kính râm' },
  { id: 'bow', label: 'Nơ cổ' },
  { id: 'beanie', label: 'Mũ len' },
  { id: 'headphones', label: 'Tai nghe' },
];

export const CAT_BG_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#DDF4FF', label: 'Xanh trời' },
  { hex: '#FFE4F0', label: 'Hồng phấn' },
  { hex: '#FEF3C7', label: 'Vàng kem' },
  { hex: '#DCFCE7', label: 'Xanh mint' },
  { hex: '#EDE9FE', label: 'Tím nhạt' },
  { hex: '#FFEDD5', label: 'Cam đào' },
  { hex: '#E2E8F0', label: 'Xám mây' },
  { hex: '#1E293B', label: 'Đêm xanh' },
];

function darkenHex(hex: string, amount = 0.2): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#64748B';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function randomCatAvatar(): CatAvatarConfig {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    body: pick(CAT_BODY_OPTIONS).id,
    pattern: pick(CAT_PATTERN_OPTIONS).id,
    furColor: pick(CAT_FUR_COLORS).hex,
    eyeStyle: pick(CAT_EYE_STYLES).id,
    eyeColor: pick(CAT_EYE_COLORS).hex,
    accessory: pick(CAT_ACCESSORY_OPTIONS).id,
    bgColor: pick(CAT_BG_COLORS).hex,
  };
}

export function buildCatAvatarSvg(config: CatAvatarConfig): string {
  const { body, pattern, furColor, eyeStyle, eyeColor, accessory, bgColor } = config;
  const stroke = '#2B2B2B';
  const stripeColor = furColor.toLowerCase() === '#334155' ? '#1E293B' : darkenHex(furColor, 0.24);
  const earInner = '#FBCFE8';

  const bodyMetrics = {
    slim: { headRx: 52, headRy: 48, headY: 112, bodyRx: 40, bodyRy: 44, eyeDx: 21, earOffset: 30, earSpread: 52 },
    normal: { headRx: 60, headRy: 52, headY: 110, bodyRx: 50, bodyRy: 46, eyeDx: 24, earOffset: 34, earSpread: 58 },
    chubby: { headRx: 69, headRy: 57, headY: 112, bodyRx: 64, bodyRy: 50, eyeDx: 27, earOffset: 38, earSpread: 64 },
  }[body];

  const { headRx, headRy, headY, bodyRx, bodyRy, eyeDx, earOffset, earSpread } = bodyMetrics;
  const leftEyeX = 100 - eyeDx;
  const rightEyeX = 100 + eyeDx;
  const eyeY = headY + 2;

  const patternLayer = (() => {
    if (pattern === 'tabby') {
      return `
        <path d="M90 ${headY - headRy + 4} Q100 ${headY - headRy + 19} 110 ${headY - headRy + 4}" fill="none" stroke="${stripeColor}" stroke-width="5" stroke-linecap="round"/>
        <path d="M77 ${headY - headRy + 10} Q84 ${headY - headRy + 21} 88 ${headY - headRy + 10}" fill="none" stroke="${stripeColor}" stroke-width="4" stroke-linecap="round"/>
        <path d="M112 ${headY - headRy + 10} Q116 ${headY - headRy + 21} 123 ${headY - headRy + 10}" fill="none" stroke="${stripeColor}" stroke-width="4" stroke-linecap="round"/>
        <path d="M${100 - headRx + 5} ${headY - 4} H${100 - headRx + 17}" stroke="${stripeColor}" stroke-width="4" stroke-linecap="round"/>
        <path d="M${100 + headRx - 17} ${headY - 4} H${100 + headRx - 5}" stroke="${stripeColor}" stroke-width="4" stroke-linecap="round"/>
      `;
    }
    if (pattern === 'calico') {
      return `
        <ellipse cx="${100 - headRx * 0.48}" cy="${headY - headRy * 0.46}" rx="20" ry="15" fill="#EA580C" opacity="0.88"/>
        <ellipse cx="${100 + headRx * 0.52}" cy="${headY - headRy * 0.3}" rx="17" ry="18" fill="#334155" opacity="0.85"/>
        <ellipse cx="${100 - bodyRx * 0.35}" cy="178" rx="16" ry="12" fill="#EA580C" opacity="0.82"/>
      `;
    }
    if (pattern === 'tuxedo') {
      return `
        <path d="M100 ${headY + 4} Q83 ${headY + 14} ${75} ${headY + headRy - 2} Q100 ${headY + headRy + 4} 125 ${headY + headRy - 2} Q117 ${headY + 14} 100 ${headY + 4} Z" fill="#FFFFFF"/>
        <ellipse cx="100" cy="182" rx="${bodyRx * 0.52}" ry="28" fill="#FFFFFF"/>
      `;
    }
    return '';
  })();

  const eyesLayer = (() => {
    if (eyeStyle === 'happy') {
      return `
        <path d="M${leftEyeX - 10} ${eyeY + 3} Q${leftEyeX} ${eyeY - 10} ${leftEyeX + 10} ${eyeY + 3}" fill="none" stroke="${eyeColor}" stroke-width="5" stroke-linecap="round"/>
        <path d="M${rightEyeX - 10} ${eyeY + 3} Q${rightEyeX} ${eyeY - 10} ${rightEyeX + 10} ${eyeY + 3}" fill="none" stroke="${eyeColor}" stroke-width="5" stroke-linecap="round"/>
      `;
    }
    if (eyeStyle === 'wink') {
      return `
        <circle cx="${leftEyeX}" cy="${eyeY}" r="9.5" fill="${eyeColor}"/>
        <circle cx="${leftEyeX - 3}" cy="${eyeY - 3}" r="3.2" fill="#FFFFFF"/>
        <path d="M${rightEyeX - 10} ${eyeY + 2} Q${rightEyeX} ${eyeY - 8} ${rightEyeX + 10} ${eyeY + 2}" fill="none" stroke="${eyeColor}" stroke-width="5" stroke-linecap="round"/>
      `;
    }
    if (eyeStyle === 'sleepy') {
      return `
        <circle cx="${leftEyeX}" cy="${eyeY + 2}" r="8.5" fill="${eyeColor}"/>
        <circle cx="${leftEyeX - 2.5}" cy="${eyeY}" r="2.5" fill="#FFFFFF"/>
        <path d="M${leftEyeX - 10} ${eyeY - 3} Q${leftEyeX} ${eyeY + 1} ${leftEyeX + 10} ${eyeY - 3}" fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="round"/>
        <circle cx="${rightEyeX}" cy="${eyeY + 2}" r="8.5" fill="${eyeColor}"/>
        <circle cx="${rightEyeX - 2.5}" cy="${eyeY}" r="2.5" fill="#FFFFFF"/>
        <path d="M${rightEyeX - 10} ${eyeY - 3} Q${rightEyeX} ${eyeY + 1} ${rightEyeX + 10} ${eyeY - 3}" fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="round"/>
      `;
    }
    return `
      <circle cx="${leftEyeX}" cy="${eyeY}" r="10" fill="${eyeColor}"/>
      <circle cx="${leftEyeX - 3}" cy="${eyeY - 3.5}" r="3.4" fill="#FFFFFF"/>
      <circle cx="${leftEyeX + 3.5}" cy="${eyeY + 3.5}" r="1.4" fill="#FFFFFF"/>
      <circle cx="${rightEyeX}" cy="${eyeY}" r="10" fill="${eyeColor}"/>
      <circle cx="${rightEyeX - 3}" cy="${eyeY - 3.5}" r="3.4" fill="#FFFFFF"/>
      <circle cx="${rightEyeX + 3.5}" cy="${eyeY + 3.5}" r="1.4" fill="#FFFFFF"/>
    `;
  })();

  const accessoryLayer = (() => {
    if (accessory === 'glasses_round') {
      return `
        <g fill="none" stroke="#1E293B" stroke-width="4">
          <circle cx="${leftEyeX}" cy="${eyeY}" r="15" fill="rgba(255,255,255,0.22)"/>
          <circle cx="${rightEyeX}" cy="${eyeY}" r="15" fill="rgba(255,255,255,0.22)"/>
          <path d="M${leftEyeX + 15} ${eyeY} Q100 ${eyeY - 4} ${rightEyeX - 15} ${eyeY}"/>
          <path d="M${leftEyeX - 15} ${eyeY - 1} L${100 - headRx} ${eyeY - 6}"/>
          <path d="M${rightEyeX + 15} ${eyeY - 1} L${100 + headRx} ${eyeY - 6}"/>
        </g>
      `;
    }
    if (accessory === 'glasses_square') {
      return `
        <g fill="none" stroke="#0F172A" stroke-width="4.2" stroke-linejoin="round">
          <rect x="${leftEyeX - 16}" y="${eyeY - 13}" width="32" height="25" rx="6" fill="rgba(255,255,255,0.2)"/>
          <rect x="${rightEyeX - 16}" y="${eyeY - 13}" width="32" height="25" rx="6" fill="rgba(255,255,255,0.2)"/>
          <path d="M${leftEyeX + 16} ${eyeY - 2} H${rightEyeX - 16}"/>
        </g>
      `;
    }
    if (accessory === 'sunglasses') {
      return `
        <g stroke="#0F172A" stroke-width="3.5" stroke-linejoin="round">
          <path d="M${leftEyeX - 18} ${eyeY - 10} H${leftEyeX + 16} L${leftEyeX + 12} ${eyeY + 11} Q${leftEyeX} ${eyeY + 15} ${leftEyeX - 14} ${eyeY + 10} Z" fill="#1E293B"/>
          <path d="M${rightEyeX - 16} ${eyeY - 10} H${rightEyeX + 18} L${rightEyeX + 14} ${eyeY + 10} Q${rightEyeX} ${eyeY + 15} ${rightEyeX - 12} ${eyeY + 11} Z" fill="#1E293B"/>
          <path d="M${leftEyeX + 16} ${eyeY - 5} H${rightEyeX - 16}" fill="none"/>
          <path d="M${leftEyeX - 10} ${eyeY - 6} L${leftEyeX - 4} ${eyeY + 2}" stroke="rgba(255,255,255,0.55)" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M${rightEyeX - 8} ${eyeY - 6} L${rightEyeX - 2} ${eyeY + 2}" stroke="rgba(255,255,255,0.55)" stroke-width="2.5" stroke-linecap="round"/>
        </g>
      `;
    }
    if (accessory === 'bow') {
      const bowY = headY + headRy - 1;
      return `
        <g stroke="${stroke}" stroke-width="3" stroke-linejoin="round">
          <path d="M100 ${bowY} L80 ${bowY - 11} Q75 ${bowY} 80 ${bowY + 11} Z" fill="#FF4B4B"/>
          <path d="M100 ${bowY} L120 ${bowY - 11} Q125 ${bowY} 120 ${bowY + 11} Z" fill="#FF4B4B"/>
          <circle cx="100" cy="${bowY}" r="5.5" fill="#FFC800"/>
        </g>
      `;
    }
    if (accessory === 'beanie') {
      const hatTop = headY - headRy - 18;
      const brimY = headY - headRy + 12;
      return `
        <g stroke="${stroke}" stroke-width="3.5" stroke-linejoin="round">
          <path d="M${100 - headRx * 0.78} ${brimY} Q100 ${hatTop - 16} ${100 + headRx * 0.78} ${brimY} Z" fill="#1CB0F6"/>
          <rect x="${100 - headRx * 0.84}" y="${brimY - 6}" width="${headRx * 1.68}" height="15" rx="7" fill="#1899D6"/>
          <circle cx="100" cy="${hatTop - 4}" r="9" fill="#FFC800"/>
        </g>
      `;
    }
    if (accessory === 'headphones') {
      return `
        <g>
          <path d="M${100 - headRx - 2} ${eyeY - 2} Q100 ${headY - headRy - 26} ${100 + headRx + 2} ${eyeY - 2}" fill="none" stroke="#1E293B" stroke-width="9" stroke-linecap="round"/>
          <rect x="${100 - headRx - 11}" y="${eyeY - 16}" width="18" height="32" rx="9" fill="#FF9600" stroke="${stroke}" stroke-width="3.5"/>
          <rect x="${100 + headRx - 7}" y="${eyeY - 16}" width="18" height="32" rx="9" fill="#FF9600" stroke="${stroke}" stroke-width="3.5"/>
        </g>
      `;
    }
    return '';
  })();

  const mouthY = eyeY + 18;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
    <rect width="200" height="200" rx="100" fill="${bgColor}"/>
    <defs>
      <clipPath id="catHeadClip">
        <ellipse cx="100" cy="${headY}" rx="${headRx}" ry="${headRy}"/>
      </clipPath>
      <clipPath id="catBodyClip">
        <ellipse cx="100" cy="184" rx="${bodyRx}" ry="${bodyRy}"/>
      </clipPath>
    </defs>

    <!-- Ears -->
    <g stroke="${stroke}" stroke-width="4" stroke-linejoin="round">
      <path d="M${100 - earSpread} ${headY - 14} L${100 - earOffset - 16} ${headY - headRy - 18} L${100 - earOffset + 12} ${headY - headRy + 8} Z" fill="${furColor}"/>
      <path d="M${100 + earSpread} ${headY - 14} L${100 + earOffset + 16} ${headY - headRy - 18} L${100 + earOffset - 12} ${headY - headRy + 8} Z" fill="${furColor}"/>
    </g>
    <path d="M${100 - earSpread + 9} ${headY - 18} L${100 - earOffset - 12} ${headY - headRy - 6} L${100 - earOffset + 5} ${headY - headRy + 9} Z" fill="${earInner}"/>
    <path d="M${100 + earSpread - 9} ${headY - 18} L${100 + earOffset + 12} ${headY - headRy - 6} L${100 + earOffset - 5} ${headY - headRy + 9} Z" fill="${earInner}"/>

    <!-- Body -->
    <ellipse cx="100" cy="184" rx="${bodyRx}" ry="${bodyRy}" fill="${furColor}" stroke="${stroke}" stroke-width="4"/>
    <g clip-path="url(#catBodyClip)">${pattern === 'tuxedo' ? `<ellipse cx="100" cy="182" rx="${bodyRx * 0.52}" ry="28" fill="#FFFFFF"/>` : pattern === 'calico' ? `<ellipse cx="${100 - bodyRx * 0.35}" cy="178" rx="16" ry="12" fill="#EA580C" opacity="0.85"/>` : ''}</g>

    <!-- Head -->
    <ellipse cx="100" cy="${headY}" rx="${headRx}" ry="${headRy}" fill="${furColor}" stroke="${stroke}" stroke-width="4"/>
    <g clip-path="url(#catHeadClip)">${patternLayer}</g>
    <ellipse cx="100" cy="${headY}" rx="${headRx}" ry="${headRy}" fill="none" stroke="${stroke}" stroke-width="4"/>

    <!-- Rosy Cheeks -->
    <ellipse cx="${leftEyeX - 11}" cy="${eyeY + 13}" rx="8.5" ry="5" fill="#FB7185" opacity="0.45"/>
    <ellipse cx="${rightEyeX + 11}" cy="${eyeY + 13}" rx="8.5" ry="5" fill="#FB7185" opacity="0.45"/>

    <!-- Eyes -->
    ${eyesLayer}

    <!-- Nose & Mouth -->
    <path d="M95 ${mouthY - 5} H105 L100 ${mouthY + 1} Z" fill="#FB7185" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M100 ${mouthY + 1} Q94 ${mouthY + 9} 88 ${mouthY + 5} M100 ${mouthY + 1} Q106 ${mouthY + 9} 112 ${mouthY + 5}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/>

    <!-- Whiskers -->
    <g stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" opacity="0.72">
      <line x1="${100 - headRx + 14}" y1="${eyeY + 10}" x2="${100 - headRx - 6}" y2="${eyeY + 6}"/>
      <line x1="${100 - headRx + 14}" y1="${eyeY + 16}" x2="${100 - headRx - 5}" y2="${eyeY + 18}"/>
      <line x1="${100 + headRx - 14}" y1="${eyeY + 10}" x2="${100 + headRx + 6}" y2="${eyeY + 6}"/>
      <line x1="${100 + headRx - 14}" y1="${eyeY + 16}" x2="${100 + headRx + 5}" y2="${eyeY + 18}"/>
    </g>

    <!-- Accessory -->
    ${accessoryLayer}
  </svg>`;
}

export function catAvatarToDataUrl(config: CatAvatarConfig): string {
  const svg = buildCatAvatarSvg(config);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
