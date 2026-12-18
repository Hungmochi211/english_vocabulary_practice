export type MimiMood =
  | 'hello'
  | 'cheer'
  | 'correct'
  | 'retry'
  | 'think'
  | 'sleep'
  | 'listen'
  | 'read'
  | 'speak'
  | 'write'
  | 'type'
  | 'flashcard'
  | 'dictionary'
  | 'countdown'
  | 'teach'
  | 'streak'
  | 'treasure'
  | 'medal'
  | 'trophy'
  | 'graduate';

export type MimiDuoSceneName = 'highfive' | 'pet' | 'quiz' | 'trophy';

interface MimiMascotProps {
  mood: MimiMood;
  size?: number;
  alt?: string;
  className?: string;
}

export function MimiMascot({
  mood,
  size = 96,
  alt = 'Linh thú Mèo Mimi',
  className = '',
}: MimiMascotProps) {
  return (
    <img
      src={`/mascot/orange/orange-${mood}.svg?v=2`}
      width={size}
      height={size}
      alt={alt}
      loading="lazy"
      draggable={false}
      className={`select-none object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

interface MimiDuoSceneProps {
  scene?: MimiDuoSceneName;
  size?: number;
  alt?: string;
  className?: string;
}

export function MimiDuoScene({
  scene = 'highfive',
  size = 188,
  alt = 'Bạn và Mèo Mimi đập tay cổ vũ',
  className = '',
}: MimiDuoSceneProps) {
  return (
    <img
      src={`/mascot/duo/${scene}.svg?v=2`}
      width={size}
      height={size}
      alt={alt}
      draggable={false}
      className={`select-none object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
