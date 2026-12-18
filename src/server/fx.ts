import type { CurrencyCode, FxRatesSnapshot } from '../shared/types.ts';

const ALLOWED_FX_HOST = 'api.frankfurter.dev';

// Fallback snapshot used strictly if outbound network to ECB/Frankfurter is unavailable
const FALLBACK_USD_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  INR: 84.5,
  GBP: 0.79,
};

let cachedSnapshot: FxRatesSnapshot | null = null;
let cacheExpiresAt = 0;

export async function getLiveFxRates(): Promise<FxRatesSnapshot> {
  const now = Date.now();
  if (cachedSnapshot && now < cacheExpiresAt) {
    return cachedSnapshot;
  }

  try {
    const url = new URL('https://api.frankfurter.dev/v1/latest');
    url.searchParams.set('base', 'USD');
    url.searchParams.set('symbols', 'EUR,INR,GBP');

    if (url.protocol !== 'https:' || url.hostname !== ALLOWED_FX_HOST) {
      throw new Error('Blocked unverified FX host');
    }

    const resp = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });

    if (!resp.ok) {
      throw new Error(`FX API HTTP ${resp.status}`);
    }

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

    cachedSnapshot = {
      base: 'USD',
      rates,
      source: 'frankfurter_live',
      updatedAt: data.date ? `${data.date} (ECB)` : new Date().toISOString().slice(0, 10),
    };
    cacheExpiresAt = now + 60 * 60 * 1000; // 1 hour TTL
    return cachedSnapshot;
  } catch {
    return {
      base: 'USD',
      rates: { ...FALLBACK_USD_RATES },
      source: 'cached_fallback',
      updatedAt: new Date().toISOString().slice(0, 10),
    };
  }
}

export function getConversionMultiplier(
  from: CurrencyCode,
  to: CurrencyCode,
  fx: FxRatesSnapshot
): number {
  if (from === to) return 1;
  const fromPerUsd = fx.rates[from] || 1;
  const toPerUsd = fx.rates[to] || 1;
  return toPerUsd / fromPerUsd;
}

export function convertAmount(
  amount: number | null,
  from: CurrencyCode,
  to: CurrencyCode,
  fx: FxRatesSnapshot
): number | null {
  if (amount === null || !Number.isFinite(amount)) return null;
  if (from === to) return Math.round(amount * 100) / 100;
  const multiplier = getConversionMultiplier(from, to, fx);
  return Math.round(amount * multiplier * 100) / 100;
}
