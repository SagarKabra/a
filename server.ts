import 'dotenv/config';
import express from 'express';
import path from 'path';
import { MAJOR_PORTS } from './src/data/ports.ts';
import {
  CARRIER_REGISTRY,
  clearSessionCredentials,
  getConnectorStatuses,
  searchMultiCarrierRates,
  setSessionCredentials,
} from './src/server/carriers.ts';
import {
  buildCombinedRatesWorkbook,
  buildTariffTemplateWorkbook,
  parseImportedTariffBuffer,
} from './src/server/excel.ts';
import { getLiveFxRates } from './src/server/fx.ts';
import { validateShipmentQuery } from './src/shared/validation.ts';
import type {
  CarrierId,
  ContractTariffRow,
} from './src/shared/types.ts';

const app = express();
const PORT = 3000;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '6mb' }));

const VALID_CARRIER_IDS = new Set<string>(CARRIER_REGISTRY.map((c) => c.carrierId));

// Searchable seaport directory endpoint
app.get('/api/ports', (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  if (!q) {
    res.json({ ports: MAJOR_PORTS });
    return;
  }
  const filtered = MAJOR_PORTS.filter(
    (p) =>
      p.code.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.country.toLowerCase().includes(q) ||
      (p.region ?? '').toLowerCase().includes(q)
  );
  res.json({ ports: filtered });
});

// Live ECB/Frankfurter currency exchange snapshot
app.get('/api/fx', async (_req, res) => {
  const fx = await getLiveFxRates();
  res.json({ fx });
});

// List carrier connector configuration statuses (never returns secrets)
app.get('/api/connectors', (_req, res) => {
  res.json({ connectors: getConnectorStatuses() });
});

// Store session-only in-memory credentials for a carrier
app.post('/api/connectors/:carrierId', (req, res) => {
  const { carrierId } = req.params;
  if (!VALID_CARRIER_IDS.has(carrierId)) {
    res.status(400).json({ error: 'Unknown carrier ID' });
    return;
  }
  const { clientId, clientSecret, apiKey, customerCode } = req.body ?? {};
  setSessionCredentials(carrierId as CarrierId, {
    clientId: typeof clientId === 'string' ? clientId : undefined,
    clientSecret: typeof clientSecret === 'string' ? clientSecret : undefined,
    apiKey: typeof apiKey === 'string' ? apiKey : undefined,
    customerCode: typeof customerCode === 'string' ? customerCode : undefined,
  });
  res.json({ connectors: getConnectorStatuses() });
});

// Clear session credentials for a carrier
app.delete('/api/connectors/:carrierId', (req, res) => {
  const { carrierId } = req.params;
  if (!VALID_CARRIER_IDS.has(carrierId)) {
    res.status(400).json({ error: 'Unknown carrier ID' });
    return;
  }
  clearSessionCredentials(carrierId as CarrierId);
  res.json({ connectors: getConnectorStatuses() });
});

// Fetch live API + matched contract tariff rates across all carriers with FX conversion
app.post('/api/rates/search', async (req, res) => {
  const { query: rawQuery, contractTariffs } = req.body ?? {};
  const query = validateShipmentQuery(rawQuery);
  if (!query) {
    res.status(400).json({ error: 'Invalid origin/destination UN/LOCODE or shipment parameters.' });
    return;
  }

  const safeTariffs: ContractTariffRow[] = Array.isArray(contractTariffs)
    ? contractTariffs.slice(0, 500)
    : [];

  try {
    const { results, fx } = await searchMultiCarrierRates(query, safeTariffs);
    res.json({ query, results, fx, fetchedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to query carrier rates.',
    });
  }
});

// Export combined comparison table as formatted .xlsx workbook with booking hyperlinks
app.post('/api/rates/export', async (req, res) => {
  const { query: rawQuery, results } = req.body ?? {};
  const query = validateShipmentQuery(rawQuery);
  if (!query || !Array.isArray(results)) {
    res.status(400).json({ error: 'Valid query and results array are required for export.' });
    return;
  }

  try {
    const buffer = await buildCombinedRatesWorkbook(query, results);
    const filename = `shipping-rates-${query.originCode}-${query.destinationCode}-${query.containerSize}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to build Excel workbook.',
    });
  }
});

// Download blank contract rate sheet template (.xlsx)
app.get('/api/tariffs/template', async (_req, res) => {
  try {
    const buffer = await buildTariffTemplateWorkbook();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="carrier-contract-rate-template.xlsx"'
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate template.',
    });
  }
});

// Parse uploaded .xlsx or .csv contract rate sheet
app.post('/api/tariffs/import', async (req, res) => {
  const { fileName, base64 } = req.body ?? {};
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
    res.json({ rows, count: rows.length });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not parse uploaded rate sheet.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CargoRate Hub running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
