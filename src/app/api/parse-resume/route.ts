import { NextResponse } from 'next/server';
import { extractText } from 'unpdf';

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.txt', '.md', '.markdown']);

function getFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please select a resume file to upload.' }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: 'Uploaded file is empty.' }, { status: 400 });
    }

    if (file.size > MAX_RESUME_BYTES) {
      return NextResponse.json({ error: 'Resume file size must not exceed 5 MB.' }, { status: 400 });
    }

    const ext = getFileExtension(file.name);
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: 'Only .pdf, .md, and .txt resume files are supported.' },
        { status: 400 }
      );
    }

    let extracted = '';
    if (ext === '.pdf') {
      const buffer = new Uint8Array(await file.arrayBuffer());
      const result = await extractText(buffer, { mergePages: true });
      extracted = result.text;
    } else {
      extracted = await file.text();
    }

    const cleaned = extracted
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!cleaned) {
      return NextResponse.json(
        {
          error:
            'No readable text could be extracted from this file (if it is a scanned image PDF, please paste the text directly).',
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      text: cleaned.slice(0, 30000),
      charCount: cleaned.length,
      fileName: file.name,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to parse resume. Please paste text directly.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
