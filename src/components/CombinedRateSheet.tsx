import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Plus,
} from 'lucide-react';
import { CURRENCY_SYMBOLS } from '../data/ports';
import type {
  CarrierId,
  CarrierRateResult,
  FxRatesSnapshot,
  ShipmentQuery,
} from '../shared/types';

interface CombinedRateSheetProps {
  query: ShipmentQuery;
  results: CarrierRateResult[];
  fx: FxRatesSnapshot | null;
  fetchedAt: string | null;
  isLoading: boolean;
  isExporting: boolean;
  onExportExcel: () => void;
  onOpenConnector: (carrierId: CarrierId) => void;
  onQuickAddTariff: (carrierId: CarrierId) => void;
}

type FilterMode = 'all' | 'quoted' | 'unconfigured';
type SortMode = 'total' | 'transit' | 'carrier';

export const CombinedRateSheet: React.FC<CombinedRateSheetProps> = ({
  query,
  results,
  fx,
  fetchedAt,
  isLoading,
  isExporting,
  onExportExcel,
  onOpenConnector,
  onQuickAddTariff,
}) => {
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('total');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const sym = CURRENCY_SYMBOLS[query.currency] || '$';

  const formatMoney = (val: number | null, currencyOverride?: string) => {
    if (val === null || Number.isNaN(val)) return '—';
    const cSym = currencyOverride ? CURRENCY_SYMBOLS[currencyOverride] || '$' : sym;
    const hasCents = Math.abs(val % 1) > 0.005;
    return `${cSym}${val.toLocaleString('en-US', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    })}`;
  };

  const filteredAndSorted = useMemo(() => {
    const filtered = results.filter((r) => {
      if (filterMode === 'quoted') return r.totalShipmentCost !== null;
      if (filterMode === 'unconfigured') return r.totalShipmentCost === null;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'carrier') {
        return a.carrierName.localeCompare(b.carrierName);
      }
      if (sortMode === 'transit') {
        if (a.transitDays !== null && b.transitDays !== null) {
          return a.transitDays - b.transitDays;
        }
        return a.transitDays !== null ? -1 : 1;
      }
      if (a.totalShipmentCost !== null && b.totalShipmentCost !== null) {
        return a.totalShipmentCost - b.totalShipmentCost;
      }
      if (a.totalShipmentCost !== null) return -1;
      if (b.totalShipmentCost !== null) return 1;
      return a.carrierName.localeCompare(b.carrierName);
    });
  }, [results, filterMode, sortMode]);

  const quotedRows = results.filter((r) => r.totalShipmentCost !== null);
  const lowestCost =
    quotedRows.length > 0
      ? Math.min(...quotedRows.map((r) => r.totalShipmentCost as number))
      : null;
  const bestCarrier = quotedRows.find((r) => r.totalShipmentCost === lowestCost);
  const fastestTransit =
    quotedRows.filter((r) => r.transitDays !== null).length > 0
      ? Math.min(
          ...quotedRows
            .filter((r) => r.transitDays !== null)
            .map((r) => r.transitDays as number)
        )
      : null;

  const fxDisplay = useMemo(() => {
    if (!fx) return '—';
    if (query.currency === 'USD') {
      return `1 USD = ${fx.rates.EUR.toFixed(2)} EUR · ${fx.rates.INR.toFixed(2)} INR`;
    }
    const rate = fx.rates[query.currency];
    return `1 USD = ${rate.toFixed(2)} ${query.currency}`;
  }, [fx, query.currency]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Compact 4-column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200 bg-white">
        <div className="px-5 py-3">
          <div className="text-[11px] font-medium text-slate-500">Best Landed Rate</div>
          <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
            {lowestCost !== null ? formatMoney(lowestCost) : 'Awaiting Rates'}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {bestCarrier ? `${bestCarrier.carrierName} · ${query.quantity}×${query.containerSize}` : 'Connect API or import tariff'}
          </div>
        </div>

        <div className="px-5 py-3">
          <div className="text-[11px] font-medium text-slate-500">Fastest Transit</div>
          <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
            {fastestTransit !== null ? `${fastestTransit} days` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {query.originCode} → {query.destinationCode} ({query.serviceTerm})
          </div>
        </div>

        <div className="px-5 py-3">
          <div className="text-[11px] font-medium text-slate-500">Carriers Quoted</div>
          <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
            {quotedRows.length} / {results.length}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {fetchedAt ? `Checked ${new Date(fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Ready'}
          </div>
        </div>

        <div className="px-5 py-3">
          <div className="text-[11px] font-medium text-slate-500">
            Exchange Rate ({fx?.source === 'frankfurter_live' ? 'Live ECB' : 'Reference'})
          </div>
          <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {fxDisplay}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            All totals normalized to {query.currency}
          </div>
        </div>
      </div>

      {/* Spreadsheet Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Combined Carrier Rate Sheet
          </h2>

          {/* Segmented filter tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            {(
              [
                ['all', `All (${results.length})`],
                ['quoted', `Quoted (${quotedRows.length})`],
                ['unconfigured', `Pending (${results.length - quotedRows.length})`],
              ] as Array<[FilterMode, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterMode(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  filterMode === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="Sort carriers"
            className="h-9 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-600"
          >
            <option value="total">Sort: Lowest Total</option>
            <option value="transit">Sort: Fastest Transit</option>
            <option value="carrier">Sort: Carrier Name</option>
          </select>

          <button
            type="button"
            onClick={onExportExcel}
            disabled={isExporting || results.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {isExporting ? 'Exporting...' : 'Export Excel (.xlsx)'}
          </button>
        </div>
      </div>

      {/* Excel-Grid Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-semibold">
              <th className="py-2.5 px-3 w-8 border-r border-slate-200">#</th>
              <th className="py-2.5 px-3 min-w-[200px] border-r border-slate-200">
                Shipping Line
              </th>
              <th className="py-2.5 px-3 min-w-[125px] border-r border-slate-200">
                Book / Quote
              </th>
              <th className="py-2.5 px-3 min-w-[145px] border-r border-slate-200">
                Rate Source
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200">
                Base Ocean
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200">
                BAF / LSS
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200">
                Origin THC
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200">
                Dest THC
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200">
                Doc & Extra
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200 bg-slate-200/50">
                Total / Cntr
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200 bg-sky-50/70 text-slate-900">
                Total ({query.quantity}×)
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200">
                Transit
              </th>
              <th className="py-2.5 px-3 text-right font-mono border-r border-slate-200">
                Free Days
              </th>
              <th className="py-2.5 px-3 font-mono">Valid Until</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isLoading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td colSpan={14} className="py-3 px-4">
                    <div className="h-4 bg-slate-100 rounded w-full" />
                  </td>
                </tr>
              ))
            ) : filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={14} className="py-10 px-6 text-center text-slate-500">
                  No carrier rows match the current filter.
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((row, idx) => {
                const isExpanded = expandedId === row.carrierId;
                const isBest =
                  lowestCost !== null && row.totalShipmentCost === lowestCost;

                const fuelCombined =
                  row.breakdown.bafFuel !== null || row.breakdown.lssLowSulfur !== null
                    ? (row.breakdown.bafFuel ?? 0) + (row.breakdown.lssLowSulfur ?? 0)
                    : null;
                const docExtraCombined =
                  row.breakdown.docFee !== null ||
                  row.breakdown.sealFee !== null ||
                  row.breakdown.specialCargoFee !== null
                    ? (row.breakdown.docFee ?? 0) +
                      (row.breakdown.sealFee ?? 0) +
                      (row.breakdown.specialCargoFee ?? 0)
                    : null;

                return (
                  <React.Fragment key={row.carrierId}>
                    <tr
                      onClick={() =>
                        setExpandedId(isExpanded ? null : row.carrierId)
                      }
                      className={`cursor-pointer transition-colors hover:bg-sky-50/40 ${
                        isBest
                          ? 'bg-emerald-50/40'
                          : idx % 2 === 1
                            ? 'bg-slate-50/35'
                            : 'bg-white'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono text-slate-400 border-r border-slate-200 tabular-nums">
                        <div className="flex items-center gap-1">
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span>{idx + 1}</span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 border-r border-slate-200">
                        <div className="font-semibold text-slate-900">
                          {row.carrierName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {row.carrierCode} · {row.serviceLoop}
                        </div>
                      </td>

                      {/* Direct Booking / Portal Link right in front of the rates */}
                      <td
                        className="py-2.5 px-3 border-r border-slate-200"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={row.bookingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 transition-colors whitespace-nowrap"
                        >
                          Book {row.carrierCode}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>

                      <td className="py-2.5 px-3 border-r border-slate-200">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          {row.rateStatus === 'live_api' ||
                          row.rateStatus === 'contract_sheet' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : row.rateStatus === 'api_error' ? (
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          ) : (
                            <KeyRound className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          )}
                          <span
                            className={`font-medium ${
                              row.rateStatus === 'live_api' ||
                              row.rateStatus === 'contract_sheet'
                                ? 'text-emerald-800'
                                : row.rateStatus === 'api_error'
                                  ? 'text-red-700'
                                  : 'text-amber-800'
                            }`}
                          >
                            {row.sourceLabel}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 border-r border-slate-200">
                        {formatMoney(row.breakdown.baseOceanFreight)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200">
                        {formatMoney(fuelCombined)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200">
                        {formatMoney(row.breakdown.originThc)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200">
                        {formatMoney(row.breakdown.destinationThc)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200">
                        {formatMoney(docExtraCombined)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 border-r border-slate-200 bg-slate-50/70">
                        {formatMoney(row.totalPerContainer)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-950 border-r border-slate-200 bg-sky-50/40">
                        {formatMoney(row.totalShipmentCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200">
                        {row.transitDays !== null ? `${row.transitDays}d` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200">
                        {row.freeDaysDemurrage !== null
                          ? `${row.freeDaysDemurrage}d`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {row.validUntil ?? '—'}
                      </td>
                    </tr>

                    {/* Expanded Row Details & Quick Actions */}
                    {isExpanded && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={14} className="px-6 py-4 border-b border-slate-200">
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="space-y-1.5 max-w-3xl">
                              <div className="text-xs font-semibold text-slate-900">
                                {row.carrierName} — Lane Details ({row.originCode} → {row.destinationCode})
                                {row.originalCurrency &&
                                row.originalCurrency !== row.currency &&
                                row.originalTotal != null
                                  ? ` · Converted from ${formatMoney(row.originalTotal, row.originalCurrency)} (${row.originalCurrency})`
                                  : ''}
                              </div>
                              <p className="text-xs text-slate-600">
                                {row.diagnosticMessage ||
                                  'Rate matched and calculated with your current container, FX, and local-charge preferences.'}
                              </p>
                              {row.totalPerContainer !== null && (
                                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600 pt-1">
                                  <span>Base: {formatMoney(row.breakdown.baseOceanFreight)}</span>
                                  <span>BAF: {formatMoney(row.breakdown.bafFuel)}</span>
                                  <span>LSS: {formatMoney(row.breakdown.lssLowSulfur)}</span>
                                  <span>O-THC: {formatMoney(row.breakdown.originThc)}</span>
                                  <span>D-THC: {formatMoney(row.breakdown.destinationThc)}</span>
                                  <span>Doc: {formatMoney(row.breakdown.docFee)}</span>
                                  <span>Seal: {formatMoney(row.breakdown.sealFee)}</span>
                                  <span>Special: {formatMoney(row.breakdown.specialCargoFee)}</span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => onQuickAddTariff(row.carrierId)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add / Edit Contract Rate
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenConnector(row.carrierId)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 transition-colors"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                API Credentials
                              </button>
                              <a
                                href={row.devPortalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-800 bg-white border border-sky-200 rounded hover:bg-sky-50 transition-colors"
                              >
                                Developer Portal
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
