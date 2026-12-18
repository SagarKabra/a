import type {
  CarrierConnectorStatus,
  CarrierId,
  CarrierRateResult,
  ContainerSize,
  ContractTariffRow,
  CurrencyCode,
  FxRatesSnapshot,
  ShipmentQuery,
  SurchargeBreakdown,
} from '../shared/types';

export interface SafeFetchResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  isMissingApiEndpoint: boolean;
}

export async function safeJsonFetch<T>(
  url: string,
  init?: RequestInit
): Promise<SafeFetchResult<T>> {
  try {
    const resp = await fetch(url, init);
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const rawText = await resp.text();
    const looksJson =
      contentType.includes('application/json') ||
      rawText.trimStart().startsWith('{') ||
      rawText.trimStart().startsWith('[');

    let parsed: T | null = null;
    if (looksJson && rawText.trim().length > 0) {
      try {
        parsed = JSON.parse(rawText) as T;
      } catch {
        parsed = null;
      }
    }

    const isStaticNotFound =
      resp.status === 404 ||
      (!looksJson &&
        /the page could not be found|not found|<!doctype html/i.test(rawText));

    if (!resp.ok || !parsed) {
      const apiErr =
        parsed && typeof parsed === 'object' && 'error' in parsed
          ? String((parsed as { error?: unknown }).error ?? '')
          : '';
      const cleanText = rawText.replace(/<[^>]*>/g, ' ').trim().slice(0, 140);
      return {
        ok: false,
        status: resp.status,
        data: null,
        error: apiErr || cleanText || `HTTP ${resp.status}`,
        isMissingApiEndpoint: isStaticNotFound,
      };
    }

    return {
      ok: true,
      status: resp.status,
      data: parsed,
      error: null,
      isMissingApiEndpoint: false,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
      isMissingApiEndpoint: false,
    };
  }
}

const FALLBACK_USD_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  INR: 84.5,
  GBP: 0.79,
};

let clientFxCache: FxRatesSnapshot | null = null;
let clientFxExpiresAt = 0;

export async function getClientFxRates(): Promise<FxRatesSnapshot> {
  const now = Date.now();
  if (clientFxCache && now < clientFxExpiresAt) {
    return clientFxCache;
  }
  try {
    const resp = await fetch(
      'https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,INR,GBP',
      { signal: AbortSignal.timeout(4500) }
    );
    if (!resp.ok) throw new Error(`FX HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      date?: string;
      rates?: Record<string, number>;
    };
    const rates: Record<CurrencyCode, number> = {
      USD: 1,
      EUR: Number(data.rates?.EUR) > 0 ? Number(data.rates?.EUR) : FALLBACK_USD_RATES.EUR,
      INR: Number(data.rates?.INR) > 0 ? Number(data.rates?.INR) : FALLBACK_USD_RATES.INR,
      GBP: Number(data.rates?.GBP) > 0 ? Number(data.rates?.GBP) : FALLBACK_USD_RATES.GBP,
    };
    clientFxCache = {
      base: 'USD',
      rates,
      source: 'frankfurter_live',
      updatedAt: data.date ? `${data.date} (ECB)` : new Date().toISOString().slice(0, 10),
    };
    clientFxExpiresAt = now + 30 * 60 * 1000;
    return clientFxCache;
  } catch {
    return {
      base: 'USD',
      rates: { ...FALLBACK_USD_RATES },
      source: 'cached_fallback',
      updatedAt: new Date().toISOString().slice(0, 10),
    };
  }
}

export function getFallbackConnectors(): CarrierConnectorStatus[] {
  return [
    {
      carrierId: 'maersk',
      carrierName: 'Maersk',
      carrierCode: 'MAEU',
      supportsDirectRateApi: true,
      apiAuthMethod: 'OAuth 2.0 Bearer + Consumer-Key',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://www.maersk.com/digital-services/data-integrations/api',
      bookingUrl: 'https://www.maersk.com/instantPrice',
      capabilitiesSummary: 'Spot / Contract Pricing, Offers Locations (UN/LOCODE), DCSA Schedules',
      notes: 'Requires Maersk Developer account linked to an active customer code.',
    },
    {
      carrierId: 'hlag',
      carrierName: 'Hapag-Lloyd',
      carrierCode: 'HLCU',
      supportsDirectRateApi: true,
      apiAuthMethod: 'OAuth 2.0 Bearer + Client-ID',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://api-portal.hlag.com/',
      bookingUrl: 'https://www.hapag-lloyd.com/en/online-business/quotation/quick-quotes.html',
      capabilitiesSummary: 'Offers API (Quick Quotes & Spot), Contract Specs, Schedules',
      notes: 'Self-service developer portal with Client ID & Secret.',
    },
    {
      carrierId: 'cma',
      carrierName: 'CMA CGM',
      carrierCode: 'CMDU',
      supportsDirectRateApi: true,
      apiAuthMethod: 'OAuth 2.0 Client Credentials',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://api-portal.cma-cgm.com/',
      bookingUrl: 'https://www.cma-cgm.com/ebusiness/pricing/instant-quote',
      capabilitiesSummary: 'SpotOn Pricing, Public Tariffs, DCSA Schedules & Track',
      notes: 'API access tied to approved CMA CGM eBusiness partner code.',
    },
    {
      carrierId: 'msc',
      carrierName: 'MSC',
      carrierCode: 'MSCU',
      supportsDirectRateApi: true,
      apiAuthMethod: 'OAuth 2.0 Client Credentials',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://developerportal.msc.com/api-catalogue',
      bookingUrl: 'https://www.msc.com/en/solutions/digital-solutions/instant-quote',
      capabilitiesSummary: 'DCSA Booking, Track & Trace, Enterprise Rate Integration',
      notes: 'Automated rate endpoints require signed commercial MSC agreement.',
    },
    {
      carrierId: 'evergreen',
      carrierName: 'Evergreen (ShipmentLink)',
      carrierCode: 'EGLV',
      supportsDirectRateApi: true,
      apiAuthMethod: 'API Key + ShipmentLink User ID',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://www.shipmentlink.com/_ec/APIPORTAL_Home',
      bookingUrl: 'https://www.shipmentlink.com/',
      capabilitiesSummary: 'DCSA Track & Trace, Contract Rate Lookup',
      notes: 'Geared toward registered ShipmentLink contract customers.',
    },
    {
      carrierId: 'one',
      carrierName: 'ONE (Ocean Network Express)',
      carrierCode: 'ONEY',
      supportsDirectRateApi: true,
      apiAuthMethod: 'OAuth 2.0 + HS256 JWT + ApiKeyAuth',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://www.one-line.com/en',
      bookingUrl: 'https://www.one-line.com/en/standard-page/one-quote',
      capabilitiesSummary: 'Contract Rate Simulation API, ONE Quote, Schedules',
      notes: 'Container shipping line (separate from Onego breakbulk chartering).',
    },
    {
      carrierId: 'onego',
      carrierName: 'Onego Shipping (onego.nl)',
      carrierCode: 'ONEGO',
      supportsDirectRateApi: false,
      apiAuthMethod: 'Chartering Desk / Rate Sheet',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://www.onego.nl/',
      bookingUrl: 'https://www.onego.nl/',
      capabilitiesSummary: 'Breakbulk, Dry Cargo & Multi-Purpose Chartering',
      notes: 'Breakbulk/project charter operator without a public container API; import quotes via Rate Sheet.',
    },
    {
      carrierId: 'wanhai',
      carrierName: 'Wan Hai Lines',
      carrierCode: 'WHLC',
      supportsDirectRateApi: false,
      apiAuthMethod: 'e-Service Portal / EDI / Rate Sheet',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://www.wanhai.com/views/Main.xhtml',
      bookingUrl: 'https://www.wanhai.com/views/Main.xhtml',
      capabilitiesSummary: 'Intra-Asia & Trans-Pacific Container e-Service',
      notes: 'No self-service open quote API; use Contract Rate Sheet import or direct e-Service link.',
    },
    {
      carrierId: 'cosco',
      carrierName: 'COSCO Shipping',
      carrierCode: 'COSU',
      supportsDirectRateApi: true,
      apiAuthMethod: 'COP API Key + OAuth2/JWT',
      configured: false,
      credentialSource: 'none',
      devPortalUrl: 'https://api.lines.coscoshipping.com/service',
      bookingUrl: 'https://elines.coscoshipping.com/ebusiness/',
      capabilitiesSummary: 'COP Live Freight Rates, Route Inquiry, SynCon Hub',
      notes: 'Requires approved COSCO Open Platform (COP) developer key.',
    },
  ];
}

function emptyBreakdown(): SurchargeBreakdown {
  return {
    baseOceanFreight: null,
    bafFuel: null,
    lssLowSulfur: null,
    originThc: null,
    destinationThc: null,
    docFee: null,
    sealFee: null,
    specialCargoFee: null,
  };
}

function convertValue(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  fx: FxRatesSnapshot
): number {
  if (from === to) return Math.round(amount * 100) / 100;
  const fromPerUsd = fx.rates[from] || 1;
  const toPerUsd = fx.rates[to] || 1;
  return Math.round(amount * (toPerUsd / fromPerUsd) * 100) / 100;
}

function computeSpecialCargoFeeUsd(query: ShipmentQuery): number {
  let fee = 0;
  if (query.cargoNature === 'HAZARDOUS') fee += 250;
  if (query.cargoNature === 'REEFER') fee += 180;
  if (query.cargoNature === 'OOG') fee += 450;
  if (query.grossWeightKg > 24000) fee += 150;
  return fee;
}

export async function computeFallbackSearch(
  query: ShipmentQuery,
  tariffs: ContractTariffRow[]
): Promise<{ results: CarrierRateResult[]; fx: FxRatesSnapshot }> {
  const fx = await getClientFxRates();
  const connectors = getFallbackConnectors();
  const o = query.originCode.trim().toUpperCase();
  const d = query.destinationCode.trim().toUpperCase();

  const results: CarrierRateResult[] = connectors.map((meta) => {
    const matched = tariffs.find(
      (row) =>
        row.carrierId === meta.carrierId &&
        row.originCode.trim().toUpperCase() === o &&
        row.destinationCode.trim().toUpperCase() === d &&
        row.containerSize === query.containerSize
    );

    if (matched) {
      const srcCurr = matched.currency || 'USD';
      const targetCurr = query.currency;
      const fxMult =
        srcCurr === targetCurr
          ? 1
          : (fx.rates[targetCurr] || 1) / (fx.rates[srcCurr] || 1);

      const originThcRaw = query.includeLocalCharges ? matched.originThc : 0;
      const destThcRaw = query.includeLocalCharges ? matched.destinationThc : 0;
      const docRaw = query.includeLocalCharges ? matched.docFee : 0;
      const sealRaw = query.includeLocalCharges ? matched.sealFee : 0;

      const baseConv = convertValue(matched.baseOceanFreight, srcCurr, targetCurr, fx);
      const bafConv = convertValue(matched.bafFuel, srcCurr, targetCurr, fx);
      const lssConv = convertValue(matched.lssLowSulfur, srcCurr, targetCurr, fx);
      const oThcConv = convertValue(originThcRaw, srcCurr, targetCurr, fx);
      const dThcConv = convertValue(destThcRaw, srcCurr, targetCurr, fx);
      const docConv = convertValue(docRaw, srcCurr, targetCurr, fx);
      const sealConv = convertValue(sealRaw, srcCurr, targetCurr, fx);
      const extraConv =
        convertValue(matched.extraSurcharges, srcCurr, targetCurr, fx) +
        convertValue(computeSpecialCargoFeeUsd(query), 'USD', targetCurr, fx);

      const totalPerContainer =
        Math.round(
          (baseConv +
            bafConv +
            lssConv +
            oThcConv +
            dThcConv +
            docConv +
            sealConv +
            extraConv) *
            100
        ) / 100;

      const originalTotal =
        matched.baseOceanFreight +
        matched.bafFuel +
        matched.lssLowSulfur +
        originThcRaw +
        destThcRaw +
        docRaw +
        sealRaw +
        matched.extraSurcharges;

      return {
        carrierId: meta.carrierId,
        carrierName: meta.carrierName,
        carrierCode: meta.carrierCode,
        rateStatus: 'contract_sheet',
        sourceLabel:
          srcCurr !== targetCurr ? `Contract (${srcCurr}→${targetCurr})` : 'Contract Sheet',
        serviceLoop: matched.serviceType || 'Direct',
        originCode: o,
        destinationCode: d,
        containerSize: query.containerSize,
        quantity: query.quantity,
        currency: targetCurr,
        originalCurrency: srcCurr,
        originalTotal,
        fxRateApplied: fxMult,
        breakdown: {
          baseOceanFreight: baseConv,
          bafFuel: bafConv,
          lssLowSulfur: lssConv,
          originThc: oThcConv,
          destinationThc: dThcConv,
          docFee: docConv,
          sealFee: sealConv,
          specialCargoFee: extraConv,
        },
        totalPerContainer,
        totalShipmentCost: Math.round(totalPerContainer * query.quantity * 100) / 100,
        transitDays: matched.transitDays,
        freeDaysDemurrage: matched.freeDays,
        validUntil: matched.validUntil || null,
        bookingUrl: meta.bookingUrl,
        devPortalUrl: meta.devPortalUrl,
        diagnosticMessage: matched.notes,
      };
    }

    return {
      carrierId: meta.carrierId,
      carrierName: meta.carrierName,
      carrierCode: meta.carrierCode,
      rateStatus: meta.supportsDirectRateApi ? 'credentials_needed' : 'portal_quote_only',
      sourceLabel: meta.supportsDirectRateApi ? 'API Key Needed' : 'Portal / Rate Sheet',
      serviceLoop: '—',
      originCode: o,
      destinationCode: d,
      containerSize: query.containerSize,
      quantity: query.quantity,
      currency: query.currency,
      breakdown: emptyBreakdown(),
      totalPerContainer: null,
      totalShipmentCost: null,
      transitDays: null,
      freeDaysDemurrage: null,
      validUntil: null,
      bookingUrl: meta.bookingUrl,
      devPortalUrl: meta.devPortalUrl,
      diagnosticMessage: meta.supportsDirectRateApi
        ? `Connect ${meta.carrierName} API credentials or import a contract rate sheet.`
        : meta.notes,
    };
  });

  results.sort((a, b) => {
    if (a.totalShipmentCost !== null && b.totalShipmentCost !== null) {
      return a.totalShipmentCost - b.totalShipmentCost;
    }
    if (a.totalShipmentCost !== null) return -1;
    if (b.totalShipmentCost !== null) return 1;
    return a.carrierName.localeCompare(b.carrierName);
  });

  return { results, fx };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetText(value: string | undefined | null): string {
  const s = String(value ?? '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function buildFallbackExcelSpreadsheetXml(
  query: ShipmentQuery,
  results: CarrierRateResult[]
): Blob {
  const headers = [
    'Carrier',
    'Book / Quote Link',
    'Source',
    'Service Loop',
    'Origin',
    'Destination',
    'Container',
    'Qty',
    'Currency',
    'Base Freight',
    'BAF / Fuel',
    'LSS',
    'Origin THC',
    'Dest THC',
    'Doc & Seal',
    'Special Cargo',
    'Total / Container',
    'Total Shipment',
    'Transit (Days)',
    'Free Days',
    'Valid Until',
    'Notes',
  ];

  const stringCell = (val: string) =>
    `<Cell><Data ss:Type="String">${escapeXml(sanitizeSheetText(val))}</Data></Cell>`;
  const numOrDashCell = (val: number | null) =>
    typeof val === 'number' && Number.isFinite(val)
      ? `<Cell><Data ss:Type="Number">${val}</Data></Cell>`
      : `<Cell><Data ss:Type="String">—</Data></Cell>`;

  const dataRows = results
    .map((r) => {
      const docAndSeal =
        r.breakdown.docFee !== null || r.breakdown.sealFee !== null
          ? (r.breakdown.docFee ?? 0) + (r.breakdown.sealFee ?? 0)
          : null;
      return `<Row>${[
        stringCell(r.carrierName),
        `<Cell ss:HRef="${escapeXml(r.bookingUrl)}"><Data ss:Type="String">${escapeXml(
          `Book on ${r.carrierCode}`
        )}</Data></Cell>`,
        stringCell(r.sourceLabel),
        stringCell(r.serviceLoop),
        stringCell(r.originCode),
        stringCell(r.destinationCode),
        stringCell(r.containerSize),
        numOrDashCell(r.quantity),
        stringCell(r.currency),
        numOrDashCell(r.breakdown.baseOceanFreight),
        numOrDashCell(r.breakdown.bafFuel),
        numOrDashCell(r.breakdown.lssLowSulfur),
        numOrDashCell(r.breakdown.originThc),
        numOrDashCell(r.breakdown.destinationThc),
        numOrDashCell(docAndSeal),
        numOrDashCell(r.breakdown.specialCargoFee),
        numOrDashCell(r.totalPerContainer),
        numOrDashCell(r.totalShipmentCost),
        numOrDashCell(r.transitDays),
        numOrDashCell(r.freeDaysDemurrage),
        stringCell(r.validUntil ?? '—'),
        stringCell(r.diagnosticMessage ?? ''),
      ].join('')}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Combined Shipping Rates">
  <Table>
   <Row><Cell><Data ss:Type="String">${escapeXml(
     `CargoRate Hub — ${query.originCode} to ${query.destinationCode} (${query.quantity}x ${query.containerSize}, ${query.currency})`
   )}</Data></Cell></Row>
   <Row>${headers.map((h) => stringCell(h)).join('')}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

  return new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
}

export function buildFallbackTariffTemplateCsv(): Blob {
  const headers = [
    'carrierId',
    'originCode',
    'destinationCode',
    'containerSize',
    'serviceType',
    'currency',
    'baseOceanFreight',
    'bafFuel',
    'lssLowSulfur',
    'originThc',
    'destinationThc',
    'docFee',
    'sealFee',
    'extraSurcharges',
    'transitDays',
    'freeDays',
    'validUntil',
    'notes',
  ];
  const sample = [
    'maersk',
    'INNSA',
    'NLRTM',
    '40HC',
    'Direct',
    'USD',
    '1850',
    '120',
    '45',
    '160',
    '195',
    '50',
    '15',
    '0',
    '22',
    '7',
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    'Sample contract row',
  ];
  return new Blob([`${headers.join(',')}\n${sample.join(',')}\n`], {
    type: 'text/csv;charset=utf-8;',
  });
}

const VALID_CONTAINERS = new Set<string>([
  '20GP',
  '40GP',
  '40HC',
  '45HC',
  '20RF',
  '40RF',
  '20OT',
  '40OT',
  '20FR',
  '40FR',
]);
const VALID_CURRENCIES = new Set<string>(['USD', 'EUR', 'INR', 'GBP']);

export function parseFallbackCsvTariffs(
  fileText: string
): ContractTariffRow[] {
  const connectors = getFallbackConnectors();
  const lines = fileText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim());
  const rows: ContractTariffRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = cols[idx] ?? '';
    });

    const rawCarrier = (rec.carrierId || rec.carrier || rec.Carrier || '')
      .trim()
      .toLowerCase();
    const matchedMeta = connectors.find(
      (c) =>
        c.carrierId === rawCarrier ||
        c.carrierCode.toLowerCase() === rawCarrier ||
        c.carrierName.toLowerCase().includes(rawCarrier)
    );
    if (!matchedMeta) continue;

    const originCode = (rec.originCode || rec.origin || '').trim().toUpperCase();
    const destinationCode = (rec.destinationCode || rec.destination || '')
      .trim()
      .toUpperCase();
    const containerRaw = (rec.containerSize || rec.container || '40HC')
      .trim()
      .toUpperCase();
    if (!originCode || !destinationCode || !VALID_CONTAINERS.has(containerRaw)) {
      continue;
    }

    const currRaw = (rec.currency || 'USD').trim().toUpperCase();
    const currency: CurrencyCode = VALID_CURRENCIES.has(currRaw)
      ? (currRaw as CurrencyCode)
      : 'USD';

    const toNum = (v: string | undefined) => {
      const n = Number(v ?? 0);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };

    rows.push({
      id: `tariff-${matchedMeta.carrierId}-${originCode}-${destinationCode}-${containerRaw}-${i}-${Date.now()}`,
      carrierId: matchedMeta.carrierId as CarrierId,
      carrierName: matchedMeta.carrierName,
      originCode,
      destinationCode,
      containerSize: containerRaw as ContainerSize,
      serviceType: (rec.serviceType || 'Direct').trim(),
      currency,
      baseOceanFreight: toNum(rec.baseOceanFreight),
      bafFuel: toNum(rec.bafFuel),
      lssLowSulfur: toNum(rec.lssLowSulfur),
      originThc: toNum(rec.originThc),
      destinationThc: toNum(rec.destinationThc),
      docFee: toNum(rec.docFee),
      sealFee: toNum(rec.sealFee),
      extraSurcharges: toNum(rec.extraSurcharges),
      transitDays: rec.transitDays ? toNum(rec.transitDays) : null,
      freeDays: rec.freeDays ? toNum(rec.freeDays) : null,
      validUntil: (rec.validUntil || '').trim(),
      notes: (rec.notes || '').trim() || undefined,
    });
  }

  return rows;
}
