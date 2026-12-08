import mammoth from 'mammoth';
import { GEMINI_MODEL, getGeminiClient, withRetry } from './geminiClient.ts';

export async function extractResumeRawText(params: {
  fileName: string;
  mimeType: string;
  base64Data?: string;
  plainText?: string;
}): Promise<string> {
  if (params.plainText && params.plainText.trim().length > 0) {
    return params.plainText.trim();
  }

  if (!params.base64Data) {
    throw new Error('No resume content or file bytes provided.');
  }

  const lowerName = params.fileName.toLowerCase();
  const buffer = Buffer.from(params.base64Data, 'base64');

  // Plain text / Markdown
  if (
    params.mimeType === 'text/plain' ||
    params.mimeType === 'text/markdown' ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md')
  ) {
    const text = buffer.toString('utf-8').trim();
    if (!text) throw new Error('Uploaded text resume is empty.');
    return text;
  }

  // DOCX via mammoth
  if (
    params.mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lowerName.endsWith('.docx')
  ) {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value.trim();
    if (!text) {
      throw new Error('Could not extract readable text from the DOCX file.');
    }
    return text;
  }

  // PDF via Gemini multimodal extraction (handles multi-column and scanned PDFs accurately)
  if (params.mimeType === 'application/pdf' || lowerName.endsWith('.pdf')) {
    const ai = getGeminiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: params.base64Data!,
              },
            },
            {
              text: 'Extract the complete verbatim text of this resume accurately, preserving headings, bullet points, dates, projects, skills, certifications, education, and contact details. Return only the extracted resume text without commentary.',
            },
          ],
        },
      })
    );
    const extracted = response.text?.trim();
    if (!extracted) {
      throw new Error('Could not extract text from the uploaded PDF.');
    }
    return extracted;
  }

  throw new Error(
    `Unsupported file format (${params.mimeType || params.fileName}). Please upload a PDF, DOCX, or TXT resume.`
  );
}
