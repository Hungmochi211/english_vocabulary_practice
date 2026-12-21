import AdmZip from 'adm-zip';
import { DocxHighlightParserService } from '../../src/modules/reading-import/services/docx-highlight-parser.service';

function createDocxFromParagraphs(paragraphsXml: string): Buffer {
  const zip = new AdmZip();
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        ${paragraphsXml}
      </w:body>
    </w:document>`;
  zip.addFile('word/document.xml', Buffer.from(xml, 'utf-8'));
  return zip.toBuffer();
}

describe('DocxHighlightParserService', () => {
  const parser = new DocxHighlightParserService();

  it('extracts underlined, highlighted, and bold terms with surrounding context sentence and ignores embedded drawings', () => {
    const docx = createDocxFromParagraphs(`
      <w:p>
        <w:r><w:t xml:space="preserve">Governments introduced policies to </w:t></w:r>
        <w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>mitigate</w:t></w:r>
        <w:r><w:t xml:space="preserve"> climate risks in coastal cities. Local groups </w:t></w:r>
        <w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>give up</w:t></w:r>
        <w:r><w:t xml:space="preserve"> outdated methods and build </w:t></w:r>
        <w:r><w:rPr><w:b/></w:rPr><w:t>resilient</w:t></w:r>
        <w:r><w:t xml:space="preserve"> infrastructure.</w:t></w:r>
        <w:r><w:drawing><w:inline/></w:drawing></w:r>
      </w:p>
    `);

    const parsed = parser.parse(docx);

    expect(parsed.plainText).toContain('mitigate');
    expect(parsed.plainText).toContain('give up');
    expect(parsed.markedTerms.map((t) => t.rawTerm)).toEqual(['mitigate', 'give up', 'resilient']);
    expect(parsed.markedTerms[0].contextSentence).toContain('mitigate climate risks');
    expect(parsed.markedTerms[1].contextSentence).toContain('give up');
  });

  it('treats w:u val="none" and w:highlight val="none" as unmarked text', () => {
    const docx = createDocxFromParagraphs(`
      <w:p>
        <w:r><w:rPr><w:u w:val="none"/><w:highlight w:val="none"/></w:rPr><w:t>plain</w:t></w:r>
        <w:r><w:t xml:space="preserve"> sentence here.</w:t></w:r>
      </w:p>
    `);

    const parsed = parser.parse(docx);
    expect(parsed.markedTerms).toEqual([]);
    expect(parsed.plainText).toBe('plain sentence here.');
  });
});
