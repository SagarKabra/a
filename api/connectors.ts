import type { IncomingMessage, ServerResponse } from 'http';
import { getConnectorStatuses } from '../src/server/carriers.ts';

interface ApiRequest extends IncomingMessage {
  method?: string;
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
  res.status(200).json({ connectors: getConnectorStatuses() });
}
