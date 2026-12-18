import type { IncomingMessage, ServerResponse } from 'http';
import { searchMultiCarrierRates } from '../../src/server/carriers.ts';
import type { ContractTariffRow } from '../../src/shared/types.ts';
import { validateShipmentQuery } from '../../src/shared/validation.ts';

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

  const query = validateShipmentQuery(body.query);
  if (!query) {
    res
      .status(400)
      .json({ error: 'Invalid origin/destination UN/LOCODE or shipment parameters.' });
    return;
  }

  const safeTariffs: ContractTariffRow[] = Array.isArray(body.contractTariffs)
    ? (body.contractTariffs as ContractTariffRow[]).slice(0, 500)
    : [];

  try {
    const { results, fx } = await searchMultiCarrierRates(query, safeTariffs);
    res.status(200).json({ query, results, fx, fetchedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to query carrier rates.',
    });
  }
}
