import type { IncomingMessage, ServerResponse } from 'http';
import { getLiveFxRates } from '../src/server/fx.ts';

interface ApiRequest extends IncomingMessage {
  method?: string;
}

interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(data: unknown): void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const fx = await getLiveFxRates();
    res.status(200).json({ fx });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to fetch exchange rates.',
    });
  }
}
