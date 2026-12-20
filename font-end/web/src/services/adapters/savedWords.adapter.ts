import { getStoredSession } from '@/services/api/httpClient';
import { dictionaryAiApi } from '@/services/api/dictionaryAi.api';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import type { SavedWordRecord, VocabularyItem, WordSourceType } from '@/types/models';

export function savedWordKey(sourceType: WordSourceType | undefined, id: number): string {
  return `${sourceType ?? 'oxford_3000'}:${id}`;
}

export const SAVED_WORDS_STORAGE_KEY = 'lexitag:v1:saved-words';
export const SAVED_WORDS_EVENT = 'lexitag:saved-words-changed';

let mutationSeq = 0;
const inFlightWrites = new Set<Promise<unknown>>();

function trackWrite(promise: Promise<unknown>): void {
  inFlightWrites.add(promise);
  void promise.finally(() => {
    inFlightWrites.delete(promise);
  });
}

function readStorage(): SavedWordRecord[] {
  try {
    const raw = window.localStorage.getItem(SAVED_WORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedWordRecord[]) : [];
  } catch {
    return [];
  }
}

function writeStorage(items: SavedWordRecord[]): void {
  try {
    window.localStorage.setItem(SAVED_WORDS_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(SAVED_WORDS_EVENT));
  } catch {
    // Ignore private-mode / quota errors safely
  }
}

export const savedWordsAdapter = {
  list(): SavedWordRecord[] {
    return readStorage();
  },

  isSaved(vocabularyId: number, sourceType: WordSourceType = 'oxford_3000'): boolean {
    const key = savedWordKey(sourceType, vocabularyId);
    return readStorage().some((item) => savedWordKey(item.sourceType, item.vocabularyId) === key);
  },

  async syncFromServer(): Promise<SavedWordRecord[]> {
    if (!getStoredSession()?.accessToken) {
      return readStorage();
    }
    try {
      if (inFlightWrites.size > 0) {
        await Promise.allSettled(Array.from(inFlightWrites));
      }
      const seqAtStart = mutationSeq;
      const serverItems = await vocabularyApi.listSavedWords();
      if (mutationSeq !== seqAtStart) {
        return readStorage();
      }

      const localItems = readStorage();
      if (serverItems.length === 0 && localItems.length > 0) {
        await Promise.allSettled(
          localItems.map((item) =>
            item.sourceType === 'ai_extension'
              ? dictionaryAiApi.saveExtendedWord(item.vocabularyId)
              : vocabularyApi.saveWord(item.vocabularyId),
          ),
        );
        return localItems;
      }

      writeStorage(serverItems);
      return serverItems;
    } catch {
      return readStorage();
    }
  },

  toggle(word: VocabularyItem): { saved: boolean; items: SavedWordRecord[] } {
    mutationSeq += 1;
    const sourceType: WordSourceType = word.sourceType ?? 'oxford_3000';
    const targetKey = savedWordKey(sourceType, word.id);
    const current = readStorage();
    const exists = current.some(
      (item) => savedWordKey(item.sourceType, item.vocabularyId) === targetKey,
    );
    const next = exists
      ? current.filter(
          (item) => savedWordKey(item.sourceType, item.vocabularyId) !== targetKey,
        )
      : [
          {
            vocabularyId: word.id,
            extendedVocabularyId: sourceType === 'ai_extension' ? word.id : null,
            sourceType,
            word: word.word,
            cefrLevel: word.cefrLevel,
            estimatedCefr: word.estimatedCefr ?? word.cefrLevel,
            partOfSpeech: word.partOfSpeech,
            phonetic: word.phonetic,
            vietnameseMeaning: word.vietnameseMeaning,
            savedAt: new Date().toISOString(),
          },
          ...current,
        ];
    writeStorage(next);

    if (getStoredSession()?.accessToken) {
      const req =
        sourceType === 'ai_extension'
          ? exists
            ? dictionaryAiApi.unsaveExtendedWord(word.id).catch(() => undefined)
            : dictionaryAiApi.saveExtendedWord(word.id).catch(() => undefined)
          : exists
            ? vocabularyApi.unsaveWord(word.id).catch(() => undefined)
            : vocabularyApi.saveWord(word.id).catch(() => undefined);
      trackWrite(req);
    }

    return { saved: !exists, items: next };
  },

  clear(): void {
    mutationSeq += 1;
    writeStorage([]);
  },
};
