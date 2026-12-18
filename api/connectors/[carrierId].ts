import type { IncomingMessage, ServerResponse } from 'http';
import {
  CARRIER_REGISTRY,
  clearSessionCredentials,
  getConnectorStatuses,
  setSessionCredentials,
} from '../../src/server/carriers.ts';
import type { CarrierId } from '../../src/shared/types.ts';

interface ApiRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(data: unknown): void;
}

const VALID_CARRIER_IDS = new Set<string>(CARRIER_REGISTRY.map((c) => c.carrierId));

export default function handler(req: ApiRequest, res: ApiResponse) {
  const rawId = req.query?.carrierId;
  const carrierId = Array.isArray(rawId) ? rawId[0] : rawId;

  if (!carrierId || !VALID_CARRIER_IDS.has(carrierId)) {
    res.status(400).json({ error: 'Unknown carrier ID' });
    return;
  }

  if (req.method === 'POST') {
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

    setSessionCredentials(carrierId as CarrierId, {
      clientId: typeof body.clientId === 'string' ? body.clientId : undefined,
      clientSecret: typeof body.clientSecret === 'string' ? body.clientSecret : undefined,
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
      customerCode: typeof body.customerCode === 'string' ? body.customerCode : undefined,
    });
    res.status(200).json({ connectors: getConnectorStatuses() });
    return;
  }

  if (req.method === 'DELETE') {
    clearSessionCredentials(carrierId as CarrierId);
    res.status(200).json({ connectors: getConnectorStatuses() });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
