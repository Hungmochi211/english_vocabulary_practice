import { BadRequestException, Injectable } from '@nestjs/common';
import AdmZip from 'adm-zip';
import { XMLParser } from 'fast-xml-parser';

export interface DocxMarkedTerm {
  rawTerm: string;
  contextSentence: string;
  markStyle: 'underline' | 'highlight' | 'bold';
}

export interface DocxParseResult {
  plainText: string;
  markedTerms: DocxMarkedTerm[];
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function extractTextFromNode(node: unknown): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (!node || typeof node !== 'object') return '';
  const rec = node as Record<string, unknown>;
  if ('#text' in rec) {
    return String(rec['#text'] ?? '');
  }
  return '';
}

function detectMarkStyle(rPr: unknown): 'underline' | 'highlight' | 'bold' | null {
  if (!rPr || typeof rPr !== 'object') return null;
  const props = rPr as Record<string, unknown>;

  if ('w:u' in props && props['w:u'] !== undefined) {
    const u = props['w:u'];
    const val = typeof u === 'object' && u !== null ? String((u as Record<string, unknown>)['@_w:val'] ?? 'single') : 'single';
    if (val.toLowerCase() !== 'none') return 'underline';
  }

  if ('w:highlight' in props && props['w:highlight'] !== undefined) {
    const h = props['w:highlight'];
    const val = typeof h === 'object' && h !== null ? String((h as Record<string, unknown>)['@_w:val'] ?? 'yellow') : 'yellow';
    if (val.toLowerCase() !== 'none') return 'highlight';
  }

  if ('w:b' in props && props['w:b'] !== undefined) {
    const b = props['w:b'];
    const val = typeof b === 'object' && b !== null ? String((b as Record<string, unknown>)['@_w:val'] ?? 'true') : 'true';
    if (val !== '0' && val.toLowerCase() !== 'false') return 'bold';
  }

  return null;
}

function findSentenceContaining(paragraph: string, term: string): string {
  const sentences = paragraph
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lowerTerm = term.toLowerCase();
  const matched = sentences.find((s) => s.toLowerCase().includes(lowerTerm));
  return (matched || paragraph).slice(0, 500);
}

@Injectable()
export class DocxHighlightParserService {
  private readonly xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    preserveOrder: true,
    trimValues: false,
  });

  parse(buffer: Buffer): DocxParseResult {
    let xmlContent: string;
    try {
      const zip = new AdmZip(buffer);
      const entry = zip.getEntry('word/document.xml');
      if (!entry) {
        throw new Error('Missing word/document.xml');
      }
      xmlContent = entry.getData().toString('utf-8');
    } catch {
      throw new BadRequestException({
        code: 'CORRUPT_DOCX',
        message: 'Không thể giải mã nội dung văn bản trong tệp DOCX.',
      });
    }

    const ordered = this.xmlParser.parse(xmlContent) as Array<Record<string, unknown>>;
    const paragraphs: string[] = [];
    const markedTerms: DocxMarkedTerm[] = [];

    const visitParagraph = (pChildren: Array<Record<string, unknown>>) => {
      const runs: Array<{ text: string; markStyle: 'underline' | 'highlight' | 'bold' | null }> = [];

      const collectRuns = (nodes: Array<Record<string, unknown>>) => {
        for (const node of nodes) {
          if ('w:r' in node) {
            const rChildren = asArray(node['w:r'] as Record<string, unknown>[]);
            let markStyle: 'underline' | 'highlight' | 'bold' | null = null;
            let text = '';

            for (const child of rChildren) {
              if ('w:rPr' in child) {
                const rPrObj: Record<string, unknown> = {};
                for (const propNode of asArray(child['w:rPr'] as Record<string, unknown>[])) {
                  for (const [k, v] of Object.entries(propNode)) {
                    if (k === ':@') continue;
                    rPrObj[k] = propNode[':@'] ?? v ?? true;
                  }
                }
                markStyle = detectMarkStyle(rPrObj);
              } else if ('w:t' in child) {
                for (const tNode of asArray(child['w:t'] as unknown[])) {
                  text += extractTextFromNode(tNode);
                }
              } else if ('w:tab' in child) {
                text += ' ';
              }
            }

            if (text.length > 0) {
              runs.push({ text, markStyle });
            }
          } else if ('w:hyperlink' in node) {
            collectRuns(asArray(node['w:hyperlink'] as Record<string, unknown>[]));
          } else if ('w:ins' in node) {
            collectRuns(asArray(node['w:ins'] as Record<string, unknown>[]));
          }
        }
      };

      collectRuns(pChildren);

      const paragraphText = runs
        .map((r) => r.text)
        .join('')
        .replace(/\u00A0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!paragraphText) return;
      paragraphs.push(paragraphText);

      // Merge consecutive marked runs with the same style so split XML runs stay intact
      let activeTerm = '';
      let activeStyle: 'underline' | 'highlight' | 'bold' | null = null;

      const flush = () => {
        const cleaned = activeTerm
          .replace(/\u00A0/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
        if (cleaned && activeStyle && cleaned.length <= 80 && cleaned.split(' ').length <= 5) {
          markedTerms.push({
            rawTerm: cleaned,
            contextSentence: findSentenceContaining(paragraphText, cleaned),
            markStyle: activeStyle,
          });
        }
        activeTerm = '';
        activeStyle = null;
      };

      for (const run of runs) {
        if (run.markStyle) {
          if (activeStyle && activeStyle !== run.markStyle) {
            flush();
          }
          activeStyle = run.markStyle;
          activeTerm += run.text;
        } else {
          if (activeTerm) flush();
        }
      }
      if (activeTerm) flush();
    };

    const walk = (nodes: Array<Record<string, unknown>>) => {
      for (const node of nodes) {
        for (const [key, value] of Object.entries(node)) {
          if (key === ':@' || key === '#text') continue;
          if (key === 'w:p') {
            visitParagraph(asArray(value as Record<string, unknown>[]));
          } else if (Array.isArray(value)) {
            walk(value as Array<Record<string, unknown>>);
          }
        }
      }
    };

    walk(ordered);

    return {
      plainText: paragraphs.join('\n').trim(),
      markedTerms,
    };
  }
}
