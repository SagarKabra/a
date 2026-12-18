import type { IncomingMessage, ServerResponse } from 'http';
import { buildCombinedRatesWorkbook } from '../../src/server/excel.ts';
import type { CarrierRateResult } from '../../src/shared/types.ts';
import { validateShipmentQuery } from '../../src/shared/validation.ts';

interface ApiRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(data: unknown): void;
  send(data: unknown): void;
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
  if (!query || !Array.isArray(body.results)) {
    res
      .status(400)
      .json({ error: 'Valid query and results array are required for export.' });
    return;
  }

  try {
    const buffer = await buildCombinedRatesWorkbook(
      query,
      body.results as CarrierRateResult[]
    );
    const filename = `shipping-rates-${query.originCode}-${query.destinationCode}-${query.containerSize}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(buffer);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to build Excel workbook.',
    });
  }
}
