import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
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
import { CarrierLogoMark } from './MaritimeVisuals';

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

  const fxDisplay = useMemo(() => {
    if (!fx) return '—';
    if (query.currency === 'USD') {
      return `1 USD = ${fx.rates.EUR.toFixed(2)} EUR · ${fx.rates.INR.toFixed(2)} INR`;
    }
    const rate = fx.rates[query.currency];
    return `1 USD = ${rate.toFixed(2)} ${query.currency}`;
  }, [fx, query.currency]);

  return (
    <div className="glass-panel rounded-2xl overflow-hidden">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-[#D5E3F1] bg-white/60">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-base font-bold text-[#0B1F38]">
              Rate Comparison Results
            </h2>
            <div className="flex items-center gap-1 p-1 bg-[#E4EDF7] border border-[#CADBEB] rounded-lg">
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
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filterMode === key
                      ? 'bg-white text-[#0B1F38] shadow-xs'
                      : 'text-[#496482] hover:text-[#0B1F38]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="text-xs text-[#546E8A] font-mono tabular-nums">
            {query.originCode} → {query.destinationCode} · {query.quantity}×{' '}
            {query.containerSize} · {query.serviceTerm} · FX ({fxDisplay})
            {fetchedAt
              ? ` · Checked ${new Date(fetchedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : ''}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="Sort carriers"
            className="h-9 px-3 text-xs font-medium bg-white border border-[#C3D6EA] rounded-lg text-[#1A3554] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
          >
            <option value="total">Sort by: Lowest Total</option>
            <option value="transit">Sort by: Fastest Transit</option>
            <option value="carrier">Sort by: Carrier Name</option>
          </select>

          <button
            type="button"
            onClick={onExportExcel}
            disabled={isExporting || results.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {isExporting ? 'Exporting...' : 'Export'}
          </button>
        </div>
      </div>

      {/* Results Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-[#EDF4FB] border-b border-[#D2E1F0] text-[#355170] font-semibold">
              <th className="py-3 px-4 min-w-[205px]">Carrier</th>
              <th className="py-3 px-3 min-w-[120px]">Book / Portal</th>
              <th className="py-3 px-3 min-w-[140px]">Rate Source</th>
              <th className="py-3 px-3 text-right font-mono">Ocean ({query.currency})</th>
              <th className="py-3 px-3 text-right font-mono">BAF / LSS</th>
              <th className="py-3 px-3 text-right font-mono">Local & Extra</th>
              <th className="py-3 px-3 text-right font-mono bg-emerald-50/75 text-[#0B1F38]">
                Total ({query.quantity}× {query.currency})
              </th>
              <th className="py-3 px-3 text-right font-mono">Transit</th>
              <th className="py-3 px-3 text-right font-mono">Free Days</th>
              <th className="py-3 px-3 font-mono">Valid Until</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DFEAFA] bg-white/75">
            {isLoading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td colSpan={11} className="py-3.5 px-4">
                    <div className="h-4 bg-[#E6EFF8] rounded w-full" />
                  </td>
                </tr>
              ))
            ) : filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-12 px-6 text-center text-[#5B738E]">
                  No carrier rows match the current filter.
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((row) => {
                const isExpanded = expandedId === row.carrierId;
                const isBest =
                  lowestCost !== null && row.totalShipmentCost === lowestCost;

                const fuelCombined =
                  row.breakdown.bafFuel !== null || row.breakdown.lssLowSulfur !== null
                    ? (row.breakdown.bafFuel ?? 0) + (row.breakdown.lssLowSulfur ?? 0)
                    : null;

                const localAndExtraCombined =
                  row.breakdown.originThc !== null ||
                  row.breakdown.destinationThc !== null ||
                  row.breakdown.docFee !== null ||
                  row.breakdown.sealFee !== null ||
                  row.breakdown.specialCargoFee !== null
                    ? (row.breakdown.originThc ?? 0) +
                      (row.breakdown.destinationThc ?? 0) +
                      (row.breakdown.docFee ?? 0) +
                      (row.breakdown.sealFee ?? 0) +
                      (row.breakdown.specialCargoFee ?? 0)
                    : null;

                return (
                  <React.Fragment key={row.carrierId}>
                    <tr
                      onClick={() =>
                        setExpandedId(isExpanded ? null : row.carrierId)
                      }
                      className={`cursor-pointer transition-colors hover:bg-[#EDF5FD] ${
                        isBest ? 'bg-emerald-50/35' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <CarrierLogoMark
                            carrierId={row.carrierId}
                            className="w-8 h-8"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0B1F38] truncate">
                              {row.carrierName}
                            </div>
                            <div className="text-[11px] font-mono text-[#5B738E]">
                              {row.carrierCode} · {row.serviceLoop}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Direct Carrier Booking Link right in front of the rates */}
                      <td
                        className="py-3 px-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={row.bookingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#134B70] bg-[#EAF3FC] border border-[#C3DAEE] rounded-lg hover:bg-[#D9EBFA] transition-colors whitespace-nowrap"
                        >
                          Book {row.carrierCode}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>

                      <td className="py-3 px-3">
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

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#1A3554]">
                        {formatMoney(row.breakdown.baseOceanFreight)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#425D7B]">
                        {formatMoney(fuelCombined)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#425D7B]">
                        {formatMoney(localAndExtraCombined)}
                      </td>
                      <td className="py-3 px-3 text-right bg-emerald-50/50">
                        <span
                          className={`inline-block font-mono tabular-nums font-bold px-2.5 py-1 rounded-md ${
                            row.totalShipmentCost !== null
                              ? 'bg-[#D7F3EC] text-[#0B3B31]'
                              : 'text-[#647D99]'
                          }`}
                        >
                          {formatMoney(row.totalShipmentCost)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#1A3554] whitespace-nowrap">
                        {row.transitDays !== null ? `${row.transitDays} Days` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#425D7B]">
                        {row.freeDaysDemurrage !== null
                          ? `${row.freeDaysDemurrage}d`
                          : '—'}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-[#516B87] whitespace-nowrap">
                        {row.validUntil ?? '—'}
                      </td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : row.carrierId)
                          }
                          className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 text-xs font-semibold text-[#0B1F38] bg-white border border-[#C6D8EB] rounded-full hover:bg-[#EDF4FB] transition-colors whitespace-nowrap"
                        >
                          <span>Details</span>
                          <span className="w-5 h-5 rounded-full bg-[#11445E] text-white inline-flex items-center justify-center">
                            {isExpanded ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ArrowRight className="w-3 h-3" />
                            )}
                          </span>
                        </button>
                      </td>
                    </tr>

                    {/* Expanded Breakdown Drawer */}
                    {isExpanded && (
                      <tr className="bg-[#F2F7FC]">
                        <td colSpan={11} className="px-6 py-4 border-b border-[#D5E3F1]">
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="space-y-1.5 max-w-3xl">
                              <div className="text-xs font-bold text-[#0B1F38]">
                                {row.carrierName} — Lane Breakdown ({row.originCode} →{' '}
                                {row.destinationCode})
                                {row.originalCurrency &&
                                row.originalCurrency !== row.currency &&
                                row.originalTotal != null
                                  ? ` · Converted from ${formatMoney(
                                      row.originalTotal,
                                      row.originalCurrency
                                    )} (${row.originalCurrency})`
                                  : ''}
                              </div>
                              <p className="text-xs text-[#486380]">
                                {row.diagnosticMessage ||
                                  'Rate matched and calculated with your current container, FX, and local-charge preferences.'}
                              </p>
                              {row.totalPerContainer !== null && (
                                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] font-mono tabular-nums text-[#2A4666] pt-1">
                                  <span>
                                    Base: {formatMoney(row.breakdown.baseOceanFreight)}
                                  </span>
                                  <span>BAF: {formatMoney(row.breakdown.bafFuel)}</span>
                                  <span>
                                    LSS: {formatMoney(row.breakdown.lssLowSulfur)}
                                  </span>
                                  <span>
                                    O-THC: {formatMoney(row.breakdown.originThc)}
                                  </span>
                                  <span>
                                    D-THC: {formatMoney(row.breakdown.destinationThc)}
                                  </span>
                                  <span>Doc: {formatMoney(row.breakdown.docFee)}</span>
                                  <span>Seal: {formatMoney(row.breakdown.sealFee)}</span>
                                  <span>
                                    Special: {formatMoney(row.breakdown.specialCargoFee)}
                                  </span>
                                  <span className="font-semibold text-[#0B1F38]">
                                    Per Cntr: {formatMoney(row.totalPerContainer)}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => onQuickAddTariff(row.carrierId)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1A3554] bg-white border border-[#C3D6EA] rounded-lg hover:bg-[#EAF3FC] transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add / Edit Contract Rate
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenConnector(row.carrierId)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1A3554] bg-white border border-[#C3D6EA] rounded-lg hover:bg-[#EAF3FC] transition-colors"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                API Credentials
                              </button>
                              <a
                                href={row.devPortalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#134B70] bg-white border border-[#C3D6EA] rounded-lg hover:bg-[#EAF3FC] transition-colors"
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
