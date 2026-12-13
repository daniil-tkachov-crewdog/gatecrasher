// Text of an uploaded CV (PDF or DOCX), used by AI to tailor the CV and fill application forms.
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';

const MAX_CHARS = 50_000;

/** Plain text of a PDF or DOCX file. Throws if the file cannot be read. */
export async function extractCvText(body: Uint8Array, contentType: 'application/pdf' | string): Promise<string> {
  let text: string;
  if (contentType === 'application/pdf') {
    const pdf = await getDocumentProxy(new Uint8Array(body));
    text = (await extractText(pdf, { mergePages: true })).text;
  } else {
    text = (await mammoth.extractRawText({ buffer: Buffer.from(body) })).value;
  }
  return text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_CHARS);
}
