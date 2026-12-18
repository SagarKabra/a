import type { IncomingMessage, ServerResponse } from 'http';
import { parseImportedTariffBuffer } from '../../src/server/excel.ts';

interface ApiRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(data: unknown): void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let body: Record<string, unknown> = {};
  try {
    body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body) as Record<string, unknown>)
        : ((req.body ?? {}) as Record<string, unknown>);
  } catch {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const { fileName, base64 } = body;
  if (typeof fileName !== 'string' || typeof base64 !== 'string') {
    res.status(400).json({ error: 'fileName and base64 file content are required.' });
    return;
  }

  const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > 5 * 1024 * 1024) {
    res.status(400).json({ error: 'Uploaded file must be between 1 byte and 5 MB.' });
    return;
  }

  try {
    const rows = await parseImportedTariffBuffer(buffer, fileName);
    res.status(200).json({ rows, count: rows.length });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not parse uploaded rate sheet.',
    });
  }
}
