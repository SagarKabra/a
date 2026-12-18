import crypto from 'crypto';
import type {
  CarrierConnectorStatus,
  CarrierId,
  CarrierRateResult,
  ContractTariffRow,
  CurrencyCode,
  FxRatesSnapshot,
  ShipmentQuery,
  SurchargeBreakdown,
} from '../shared/types.ts';
import { convertAmount, getConversionMultiplier, getLiveFxRates } from './fx.ts';

interface CarrierMeta {
  carrierId: CarrierId;
  carrierName: string;
  carrierCode: string;
  supportsDirectRateApi: boolean;
  apiAuthMethod: string;
  apiHost: string | null;
  devPortalUrl: string;
  bookingUrl: string;
  capabilitiesSummary: string;
  notes: string;
}

export interface SessionCredentials {
  clientId?: string;
  clientSecret?: string;
  apiKey?: string;
  customerCode?: string;
}

// Strict allowlist of official carrier API hostnames to prevent SSRF
const ALLOWED_API_HOSTS = new Set([
  'api.maersk.com',
  'api.productmanagement.maersk.com',
  'api.hlag.com',
  'apis.cma-cgm.com',
  'api.msc.com',
  'api.shipmentlink.com',
  'api.one-line.com',
  'api.lines.coscoshipping.com',
  'cop.lines.coscoshipping.com',
]);

export const CARRIER_REGISTRY: CarrierMeta[] = [
  {
    carrierId: 'maersk',
    carrierName: 'Maersk',
    carrierCode: 'MAEU',
    supportsDirectRateApi: true,
    apiAuthMethod: 'OAuth 2.0 Bearer + Consumer-Key',
    apiHost: 'api.productmanagement.maersk.com',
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
    apiHost: 'api.hlag.com',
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
    apiHost: 'apis.cma-cgm.com',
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
    apiHost: 'api.msc.com',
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
    apiHost: 'api.shipmentlink.com',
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
    apiHost: 'api.one-line.com',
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
    apiHost: null,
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
    apiHost: null,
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
    apiHost: 'api.lines.coscoshipping.com',
    devPortalUrl: 'https://api.lines.coscoshipping.com/service',
    bookingUrl: 'https://elines.coscoshipping.com/ebusiness/',
    capabilitiesSummary: 'COP Live Freight Rates, Route Inquiry, SynCon Hub',
    notes: 'Requires approved COSCO Open Platform (COP) developer key.',
  },
];

// In-memory session-only credential overrides & OAuth token cache (never persisted to disk)
const sessionVault = new Map<CarrierId, SessionCredentials>();
const oauthTokenCache = new Map<CarrierId, { token: string; expiresAt: number }>();

export function setSessionCredentials(carrierId: CarrierId, creds: SessionCredentials): void {
  oauthTokenCache.delete(carrierId);
  const cleaned: SessionCredentials = {
    clientId: creds.clientId?.trim() || undefined,
    clientSecret: creds.clientSecret?.trim() || undefined,
    apiKey: creds.apiKey?.trim() || undefined,
    customerCode: creds.customerCode?.trim() || undefined,
  };
  if (!cleaned.clientId && !cleaned.clientSecret && !cleaned.apiKey) {
    sessionVault.delete(carrierId);
    return;
  }
  sessionVault.set(carrierId, cleaned);
}

export function clearSessionCredentials(carrierId: CarrierId): void {
  oauthTokenCache.delete(carrierId);
  sessionVault.delete(carrierId);
}

function getEnvCredentials(carrierId: CarrierId): SessionCredentials | null {
  switch (carrierId) {
    case 'maersk':
      if (process.env.MAERSK_CLIENT_ID && process.env.MAERSK_CLIENT_SECRET) {
        return {
          clientId: process.env.MAERSK_CLIENT_ID,
          clientSecret: process.env.MAERSK_CLIENT_SECRET,
          customerCode: process.env.MAERSK_CUSTOMER_CODE,
        };
      }
      return null;
    case 'hlag':
      if (process.env.HLAG_CLIENT_ID && process.env.HLAG_CLIENT_SECRET) {
        return {
          clientId: process.env.HLAG_CLIENT_ID,
          clientSecret: process.env.HLAG_CLIENT_SECRET,
        };
      }
      return null;
    case 'cma':
      if (process.env.CMA_CLIENT_ID && process.env.CMA_CLIENT_SECRET) {
        return {
          clientId: process.env.CMA_CLIENT_ID,
          clientSecret: process.env.CMA_CLIENT_SECRET,
          customerCode: process.env.CMA_CUSTOMER_CODE,
        };
      }
      return null;
    case 'msc':
      if (process.env.MSC_CLIENT_ID && process.env.MSC_CLIENT_SECRET) {
        return {
          clientId: process.env.MSC_CLIENT_ID,
          clientSecret: process.env.MSC_CLIENT_SECRET,
        };
      }
      return null;
    case 'evergreen':
      if (process.env.EVERGREEN_API_KEY) {
        return {
          apiKey: process.env.EVERGREEN_API_KEY,
          customerCode: process.env.EVERGREEN_USER_ID,
        };
      }
      return null;
    case 'one':
      if (process.env.ONE_CLIENT_ID && process.env.ONE_CLIENT_SECRET) {
        return {
          clientId: process.env.ONE_CLIENT_ID,
          clientSecret: process.env.ONE_CLIENT_SECRET,
          apiKey: process.env.ONE_API_KEY,
        };
      }
      return null;
    case 'wanhai':
      if (process.env.WANHAI_API_KEY) {
        return { apiKey: process.env.WANHAI_API_KEY };
      }
      return null;
    case 'cosco':
      if (process.env.COSCO_API_KEY && process.env.COSCO_API_SECRET) {
        return {
          apiKey: process.env.COSCO_API_KEY,
          clientSecret: process.env.COSCO_API_SECRET,
        };
      }
      return null;
    default:
      return null;
  }
}

function resolveCredentials(carrierId: CarrierId): {
  creds: SessionCredentials | null;
  source: 'env' | 'session' | 'none';
} {
  const envCreds = getEnvCredentials(carrierId);
  if (envCreds) return { creds: envCreds, source: 'env' };
  const sessionCreds = sessionVault.get(carrierId);
  if (sessionCreds) return { creds: sessionCreds, source: 'session' };
  return { creds: null, source: 'none' };
}

export function getConnectorStatuses(): CarrierConnectorStatus[] {
  return CARRIER_REGISTRY.map((meta) => {
    const resolved = resolveCredentials(meta.carrierId);
    return {
      carrierId: meta.carrierId,
      carrierName: meta.carrierName,
      carrierCode: meta.carrierCode,
      supportsDirectRateApi: meta.supportsDirectRateApi,
      apiAuthMethod: meta.apiAuthMethod,
      configured: resolved.creds !== null,
      credentialSource: resolved.source,
      devPortalUrl: meta.devPortalUrl,
      bookingUrl: meta.bookingUrl,
      capabilitiesSummary: meta.capabilitiesSummary,
      notes: meta.notes,
    };
  });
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

function safeApiFetch(url: string, init: RequestInit): Promise<Response> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !ALLOWED_API_HOSTS.has(parsed.hostname)) {
    throw new Error(`Blocked outbound request to unverified host: ${parsed.hostname}`);
  }
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(10000),
  });
}

function sanitizeErrorSnippet(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 140);
}

async function acquireOAuthToken(
  carrierId: CarrierId,
  tokenUrl: string,
  creds: SessionCredentials,
  useBasicAuth = false
): Promise<string> {
  const cached = oauthTokenCache.get(carrierId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  if (!creds.clientId || !creds.clientSecret) {
    throw new Error('Missing OAuth2 Client ID or Client Secret.');
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  if (creds.apiKey) {
    headers['Consumer-Key'] = creds.apiKey;
    headers['ApiKeyAuth'] = creds.apiKey;
  }

  let body: string | undefined;
  if (useBasicAuth) {
    const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64');
    headers['Authorization'] = `Basic ${basic}`;
  } else {
    body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
    }).toString();
  }

  const resp = await safeApiFetch(tokenUrl, {
    method: 'POST',
    headers,
    body,
  });

  if (!resp.ok) {
    const snippet = sanitizeErrorSnippet(await resp.text().catch(() => ''));
    throw new Error(`OAuth token endpoint HTTP ${resp.status}${snippet ? `: ${snippet}` : ''}`);
  }

  const json = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) {
    throw new Error('OAuth response did not include an access_token.');
  }

  const ttlMs = Math.max(60, (Number(json.expires_in) || 1800) - 30) * 1000;
  oauthTokenCache.set(carrierId, {
    token: json.access_token,
    expiresAt: Date.now() + ttlMs,
  });
  return json.access_token;
}

function createHs256Jwt(payload: Record<string, unknown>, secret: string): string {
  const b64 = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj)).toString('base64url');
  const headerPart = b64({ alg: 'HS256', typ: 'JWT' });
  const payloadPart = b64(payload);
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${headerPart}.${payloadPart}`)
    .digest('base64url');
  return `${headerPart}.${payloadPart}.${sig}`;
}

async function fetchHapagLloydLiveQuote(
  query: ShipmentQuery,
  creds: SessionCredentials,
  fx: FxRatesSnapshot
): Promise<Partial<CarrierRateResult>> {
  if (!creds.clientId || !creds.clientSecret) {
    throw new Error('Hapag-Lloyd requires Client ID and Client Secret.');
  }

  const payload = {
    productIdentifiers: ['QUICK_QUOTES_SPOT', 'QUICK_QUOTES'],
    earliestDepartureDate: query.readyDate,
    origin: { unLocationCode: query.originCode },
    destination: { unLocationCode: query.destinationCode },
    equipment: [{ containerType: query.containerSize, count: query.quantity, weightKg: query.grossWeightKg }],
    currency: query.currency,
  };

  const resp = await safeApiFetch(
    'https://api.hlag.com/hlag/external/v2/quotation-booking-engine/external',
    {
      method: 'POST',
      headers: {
        'Client-ID': creds.clientId,
        'X-IBM-Client-Id': creds.clientId,
        'X-IBM-Client-Secret': creds.clientSecret,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  if (!resp.ok) {
    const errText = sanitizeErrorSnippet(await resp.text().catch(() => ''));
    throw new Error(
      `Hapag-Lloyd API HTTP ${resp.status}${errText ? `: ${errText}` : ''}`
    );
  }

  const data = (await resp.json()) as Record<string, unknown>;
  const offers = Array.isArray(data.offers)
    ? (data.offers as Array<Record<string, unknown>>)
    : Array.isArray(data)
      ? (data as Array<Record<string, unknown>>)
      : [];

  if (offers.length === 0) {
    throw new Error('No live Quick Quotes returned for this port pair and equipment.');
  }

  const first = offers[0];
  const srcCurr = (String(first.currency ?? query.currency).toUpperCase() as CurrencyCode) || query.currency;
  const base = Number(first.oceanFreightAmount ?? first.baseFreight ?? 0);
  const baf = Number(first.bunkerCharge ?? 0);
  const originThc = query.includeLocalCharges ? Number(first.originThc ?? 0) : 0;
  const destThc = query.includeLocalCharges ? Number(first.destinationThc ?? 0) : 0;
  const rawTotal = Number(first.totalAmount ?? 0) || base + baf + originThc + destThc;

  const convertedPerCntr = convertAmount(rawTotal, srcCurr, query.currency, fx) ?? rawTotal;

  return {
    rateStatus: 'live_api',
    sourceLabel: 'Live API (HLAG)',
    serviceLoop: String(first.serviceName ?? first.routeCode ?? 'Quick Quotes'),
    originalCurrency: srcCurr,
    originalTotal: rawTotal,
    fxRateApplied: getConversionMultiplier(srcCurr, query.currency, fx),
    breakdown: {
      baseOceanFreight: convertAmount(base, srcCurr, query.currency, fx),
      bafFuel: convertAmount(baf, srcCurr, query.currency, fx),
      lssLowSulfur: 0,
      originThc: convertAmount(originThc, srcCurr, query.currency, fx),
      destinationThc: convertAmount(destThc, srcCurr, query.currency, fx),
      docFee: 0,
      sealFee: 0,
      specialCargoFee: 0,
    },
    totalPerContainer: convertedPerCntr,
    totalShipmentCost: Math.round(convertedPerCntr * query.quantity * 100) / 100,
    transitDays: first.transitDays ? Number(first.transitDays) : null,
    freeDaysDemurrage: first.freeDays ? Number(first.freeDays) : null,
    validUntil: first.validTo ? String(first.validTo).slice(0, 10) : null,
  };
}

async function fetchOneLiveQuote(
  query: ShipmentQuery,
  creds: SessionCredentials,
  fx: FxRatesSnapshot
): Promise<Partial<CarrierRateResult>> {
  const token = await acquireOAuthToken(
    'one',
    'https://api.one-line.com/oauth/accesstoken?grant_type=client_credentials',
    creds,
    true
  );

  const jwtSignature = createHs256Jwt(
    {
      iss: creds.clientId,
      iat: Math.floor(Date.now() / 1000),
      origin: query.originCode,
      destination: query.destinationCode,
    },
    creds.clientSecret ?? ''
  );

  const resp = await safeApiFetch(
    'https://api.one-line.com/v1/pricing/simulation/rateDetails',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        jwt: jwtSignature,
        ...(creds.apiKey ? { ApiKeyAuth: creds.apiKey } : {}),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        originPortCode: query.originCode,
        destinationPortCode: query.destinationCode,
        containerTypeSize: query.containerSize,
        departureDate: query.readyDate,
        currency: query.currency,
      }),
    }
  );

  if (!resp.ok) {
    const snippet = sanitizeErrorSnippet(await resp.text().catch(() => ''));
    throw new Error(`ONE rateDetails HTTP ${resp.status}${snippet ? `: ${snippet}` : ''}`);
  }

  const data = (await resp.json()) as Record<string, unknown>;
  const srcCurr = (String(data.currency ?? 'USD').toUpperCase() as CurrencyCode) || 'USD';
  const base = Number(data.oceanFreight ?? data.baseRate ?? 0);
  const baf = Number(data.baf ?? 0);
  const originThc = query.includeLocalCharges ? Number(data.originThc ?? 0) : 0;
  const destThc = query.includeLocalCharges ? Number(data.destinationThc ?? 0) : 0;
  const rawTotal = Number(data.totalAmount ?? 0) || base + baf + originThc + destThc;
  const converted = convertAmount(rawTotal, srcCurr, query.currency, fx) ?? rawTotal;

  return {
    rateStatus: 'live_api',
    sourceLabel: 'Live API (ONE)',
    serviceLoop: String(data.serviceCode ?? 'ONE Contract'),
    originalCurrency: srcCurr,
    originalTotal: rawTotal,
    fxRateApplied: getConversionMultiplier(srcCurr, query.currency, fx),
    breakdown: {
      baseOceanFreight: convertAmount(base, srcCurr, query.currency, fx),
      bafFuel: convertAmount(baf, srcCurr, query.currency, fx),
      lssLowSulfur: 0,
      originThc: convertAmount(originThc, srcCurr, query.currency, fx),
      destinationThc: convertAmount(destThc, srcCurr, query.currency, fx),
      docFee: 0,
      sealFee: 0,
      specialCargoFee: 0,
    },
    totalPerContainer: converted,
    totalShipmentCost: Math.round(converted * query.quantity * 100) / 100,
    transitDays: data.transitTimeDays ? Number(data.transitTimeDays) : null,
    freeDaysDemurrage: data.demurrageFreeDays ? Number(data.demurrageFreeDays) : null,
    validUntil: data.expiryDate ? String(data.expiryDate).slice(0, 10) : null,
  };
}

async function fetchOAuthCarrierLiveAttempt(
  meta: CarrierMeta,
  query: ShipmentQuery,
  creds: SessionCredentials,
  fx: FxRatesSnapshot
): Promise<Partial<CarrierRateResult>> {
  if (meta.carrierId === 'hlag') {
    return fetchHapagLloydLiveQuote(query, creds, fx);
  }
  if (meta.carrierId === 'one') {
    return fetchOneLiveQuote(query, creds, fx);
  }

  if (meta.carrierId === 'maersk') {
    const token = await acquireOAuthToken(
      'maersk',
      'https://api.maersk.com/oauth2/access_token',
      creds
    );
    const resp = await safeApiFetch(
      `https://api.productmanagement.maersk.com/offers/v2/offers/brand/MAEU/locations?originUNLocationCode=${encodeURIComponent(query.originCode)}&destinationUNLocationCode=${encodeURIComponent(query.destinationCode)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(creds.apiKey ? { 'Consumer-Key': creds.apiKey } : {}),
          Accept: 'application/json',
        },
      }
    );
    if (!resp.ok) {
      const msg = sanitizeErrorSnippet(await resp.text().catch(() => ''));
      throw new Error(`Maersk API HTTP ${resp.status}${msg ? `: ${msg}` : ''}`);
    }
    throw new Error(
      `Maersk OAuth & Locations verified for ${query.originCode}-${query.destinationCode}; attach contract offer subscription to pull spot rates.`
    );
  }

  if (meta.carrierId === 'cma') {
    await acquireOAuthToken('cma', 'https://apis.cma-cgm.com/oauth/token', creds);
    throw new Error(
      `CMA CGM OAuth verified; subscribe app to SpotOn API for ${query.originCode}-${query.destinationCode}.`
    );
  }

  if (meta.carrierId === 'msc') {
    await acquireOAuthToken('msc', 'https://api.msc.com/oauth/token', creds);
    throw new Error(
      `MSC OAuth verified; commercial rate agreement required for ${query.originCode}-${query.destinationCode}.`
    );
  }

  if (meta.carrierId === 'evergreen') {
    const resp = await safeApiFetch('https://api.shipmentlink.com/dcsa/v2/events', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...(creds.apiKey ? { 'X-API-Key': creds.apiKey } : {}),
      },
    });
    if (!resp.ok) {
      const msg = sanitizeErrorSnippet(await resp.text().catch(() => ''));
      throw new Error(`ShipmentLink API HTTP ${resp.status}${msg ? `: ${msg}` : ''}`);
    }
    throw new Error('ShipmentLink verified; contract tariff lookup active.');
  }

  if (meta.carrierId === 'cosco') {
    const resp = await safeApiFetch('https://api.lines.coscoshipping.com/service/syncon/rates', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(creds.apiKey ? { 'X-API-Key': creds.apiKey } : {}),
      },
      body: JSON.stringify({
        originPort: query.originCode,
        destinationPort: query.destinationCode,
        containerType: query.containerSize,
      }),
    });
    if (!resp.ok) {
      const msg = sanitizeErrorSnippet(await resp.text().catch(() => ''));
      throw new Error(`COSCO COP HTTP ${resp.status}${msg ? `: ${msg}` : ''}`);
    }
  }

  throw new Error(`${meta.carrierName} rate endpoint requires contract onboarding.`);
}

function matchContractTariff(
  meta: CarrierMeta,
  query: ShipmentQuery,
  tariffs: ContractTariffRow[]
): ContractTariffRow | undefined {
  const o = query.originCode.trim().toUpperCase();
  const d = query.destinationCode.trim().toUpperCase();
  return tariffs.find(
    (row) =>
      row.carrierId === meta.carrierId &&
      row.originCode.trim().toUpperCase() === o &&
      row.destinationCode.trim().toUpperCase() === d &&
      row.containerSize === query.containerSize
  );
}

function computeSpecialCargoFeeUsd(query: ShipmentQuery): number {
  let fee = 0;
  if (query.cargoNature === 'HAZARDOUS') fee += 250;
  if (query.cargoNature === 'REEFER') fee += 180;
  if (query.cargoNature === 'OOG') fee += 450;
  if (query.grossWeightKg > 24000) fee += 150;
  return fee;
}

export async function searchMultiCarrierRates(
  query: ShipmentQuery,
  contractTariffs: ContractTariffRow[]
): Promise<{ results: CarrierRateResult[]; fx: FxRatesSnapshot }> {
  const fx = await getLiveFxRates();

  const results = await Promise.all(
    CARRIER_REGISTRY.map(async (meta): Promise<CarrierRateResult> => {
      const resolved = resolveCredentials(meta.carrierId);
      const matchedTariff = matchContractTariff(meta, query, contractTariffs);

      // 1. Live Carrier API attempt when credentials exist
      if (meta.supportsDirectRateApi && resolved.creds) {
        try {
          const live = await fetchOAuthCarrierLiveAttempt(meta, query, resolved.creds, fx);
          if (live.totalPerContainer !== undefined && live.totalPerContainer !== null) {
            return {
              carrierId: meta.carrierId,
              carrierName: meta.carrierName,
              carrierCode: meta.carrierCode,
              rateStatus: 'live_api',
              sourceLabel: live.sourceLabel ?? 'Live API',
              serviceLoop: live.serviceLoop ?? 'Direct',
              originCode: query.originCode.toUpperCase(),
              destinationCode: query.destinationCode.toUpperCase(),
              containerSize: query.containerSize,
              quantity: query.quantity,
              currency: query.currency,
              originalCurrency: live.originalCurrency,
              originalTotal: live.originalTotal,
              fxRateApplied: live.fxRateApplied,
              breakdown: live.breakdown ?? emptyBreakdown(),
              totalPerContainer: live.totalPerContainer,
              totalShipmentCost: live.totalShipmentCost ?? live.totalPerContainer * query.quantity,
              transitDays: live.transitDays ?? null,
              freeDaysDemurrage: live.freeDaysDemurrage ?? null,
              validUntil: live.validUntil ?? null,
              bookingUrl: meta.bookingUrl,
              devPortalUrl: meta.devPortalUrl,
            };
          }
        } catch (err) {
          if (!matchedTariff) {
            return {
              carrierId: meta.carrierId,
              carrierName: meta.carrierName,
              carrierCode: meta.carrierCode,
              rateStatus: 'api_error',
              sourceLabel: 'API Error',
              serviceLoop: '—',
              originCode: query.originCode.toUpperCase(),
              destinationCode: query.destinationCode.toUpperCase(),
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
              diagnosticMessage:
                err instanceof Error ? err.message : 'Live API connection failed.',
            };
          }
        }
      }

      // 2. Match imported Contract Rate Sheet with live FX conversion into query.currency
      if (matchedTariff) {
        const srcCurr = matchedTariff.currency || 'USD';
        const targetCurr = query.currency;
        const fxMult = getConversionMultiplier(srcCurr, targetCurr, fx);

        const originThcRaw = query.includeLocalCharges ? matchedTariff.originThc : 0;
        const destThcRaw = query.includeLocalCharges ? matchedTariff.destinationThc : 0;
        const docRaw = query.includeLocalCharges ? matchedTariff.docFee : 0;
        const sealRaw = query.includeLocalCharges ? matchedTariff.sealFee : 0;
        const specialFromUsd =
          convertAmount(computeSpecialCargoFeeUsd(query), 'USD', targetCurr, fx) ?? 0;

        const baseConv = convertAmount(matchedTariff.baseOceanFreight, srcCurr, targetCurr, fx) ?? 0;
        const bafConv = convertAmount(matchedTariff.bafFuel, srcCurr, targetCurr, fx) ?? 0;
        const lssConv = convertAmount(matchedTariff.lssLowSulfur, srcCurr, targetCurr, fx) ?? 0;
        const oThcConv = convertAmount(originThcRaw, srcCurr, targetCurr, fx) ?? 0;
        const dThcConv = convertAmount(destThcRaw, srcCurr, targetCurr, fx) ?? 0;
        const docConv = convertAmount(docRaw, srcCurr, targetCurr, fx) ?? 0;
        const sealConv = convertAmount(sealRaw, srcCurr, targetCurr, fx) ?? 0;
        const extraConv =
          (convertAmount(matchedTariff.extraSurcharges, srcCurr, targetCurr, fx) ?? 0) +
          specialFromUsd;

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

        const originalPerCntr =
          matchedTariff.baseOceanFreight +
          matchedTariff.bafFuel +
          matchedTariff.lssLowSulfur +
          originThcRaw +
          destThcRaw +
          docRaw +
          sealRaw +
          matchedTariff.extraSurcharges;

        return {
          carrierId: meta.carrierId,
          carrierName: meta.carrierName,
          carrierCode: meta.carrierCode,
          rateStatus: 'contract_sheet',
          sourceLabel:
            srcCurr !== targetCurr ? `Contract (${srcCurr}→${targetCurr})` : 'Contract Sheet',
          serviceLoop: matchedTariff.serviceType || 'Direct',
          originCode: query.originCode.toUpperCase(),
          destinationCode: query.destinationCode.toUpperCase(),
          containerSize: query.containerSize,
          quantity: query.quantity,
          currency: targetCurr,
          originalCurrency: srcCurr,
          originalTotal: originalPerCntr,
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
          transitDays: matchedTariff.transitDays,
          freeDaysDemurrage: matchedTariff.freeDays,
          validUntil: matchedTariff.validUntil || null,
          bookingUrl: meta.bookingUrl,
          devPortalUrl: meta.devPortalUrl,
          diagnosticMessage: matchedTariff.notes,
        };
      }

      // 3. Honest unquoted fallback with direct booking portal link
      return {
        carrierId: meta.carrierId,
        carrierName: meta.carrierName,
        carrierCode: meta.carrierCode,
        rateStatus: meta.supportsDirectRateApi ? 'credentials_needed' : 'portal_quote_only',
        sourceLabel: meta.supportsDirectRateApi ? 'API Key Needed' : 'Portal / Rate Sheet',
        serviceLoop: '—',
        originCode: query.originCode.toUpperCase(),
        destinationCode: query.destinationCode.toUpperCase(),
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
    })
  );

  const sorted = results.sort((a, b) => {
    if (a.totalShipmentCost !== null && b.totalShipmentCost !== null) {
      return a.totalShipmentCost - b.totalShipmentCost;
    }
    if (a.totalShipmentCost !== null) return -1;
    if (b.totalShipmentCost !== null) return 1;
    return a.carrierName.localeCompare(b.carrierName);
  });

  return { results: sorted, fx };
}
