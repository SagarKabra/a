import type { IncomingMessage, ServerResponse } from 'http';
import { MAJOR_PORTS } from '../src/data/ports.ts';

interface ApiRequest extends IncomingMessage {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(data: unknown): void;
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawQ = req.query?.q;
  const q = String(Array.isArray(rawQ) ? rawQ[0] : (rawQ ?? '')).trim().toLowerCase();
  if (!q) {
    res.status(200).json({ ports: MAJOR_PORTS });
    return;
  }

  const filtered = MAJOR_PORTS.filter(
    (p) =>
      p.code.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.country.toLowerCase().includes(q) ||
      (p.region ?? '').toLowerCase().includes(q)
  );
  res.status(200).json({ ports: filtered });
}
