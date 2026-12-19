import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  KeyRound,
  Layers,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { CONTAINER_OPTIONS, CURRENCY_SYMBOLS } from '../data/ports';
import type {
  CargoNature,
  CarrierConnectorStatus,
  CarrierRateResult,
  ContainerSize,
  ContractTariffRow,
  ServiceTerm,
  ShipmentQuery,
} from '../shared/types';
import {
  CarrierLogoMark,
  ContainerIcon3D,
  DashboardHeroIllustration,
  SavedLanesMapIllustration,
} from './MaritimeVisuals';
import { PortPicker } from './PortPicker';
import type { SavedLanePreset } from './SavedLanesView';

interface DashboardViewProps {
  userName: string;
  query: ShipmentQuery;
  onChangeQuery: (next: ShipmentQuery) => void;
  onSearchRates: () => void;
  results: CarrierRateResult[];
  tariffs: ContractTariffRow[];
  connectors: CarrierConnectorStatus[];
  savedLanes: SavedLanePreset[];
  isLoading: boolean;
  onNavigate: (tab: 'compare' | 'tariffs' | 'connectors' | 'lanes') => void;
  onLoadLane: (laneQuery: ShipmentQuery) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  userName,
  query,
  onChangeQuery,
  onSearchRates,
  results,
  tariffs,
  connectors,
  savedLanes,
  isLoading,
  onNavigate,
  onLoadLane,
}) => {
  const [laneSlideIdx, setLaneSlideIdx] = useState(0);

  const sym = CURRENCY_SYMBOLS[query.currency] || '$';
  const formatMoney = (val: number | null) => {
    if (val === null || Number.isNaN(val)) return '—';
    const hasCents = Math.abs(val % 1) > 0.005;
    return `${query.currency} ${sym}${val.toLocaleString('en-US', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    })}`;
  };

  const quotedRows = useMemo(
    () => results.filter((r) => r.totalShipmentCost !== null),
    [results]
  );

  const rateStats = useMemo(() => {
    if (quotedRows.length === 0) {
      return { min: null, avg: null, max: null, best: null as CarrierRateResult | null };
    }
    const costs = quotedRows.map((r) => r.totalShipmentCost as number);
    const min = Math.min(...costs);
    const max = Math.max(...costs);
    const avg = costs.reduce((acc, v) => acc + v, 0) / costs.length;
    const best = quotedRows.find((r) => r.totalShipmentCost === min) ?? null;
    return { min, avg, max, best };
  }, [quotedRows]);

  const activeConnectorsCount = useMemo(
    () => connectors.filter((c) => c.configured).length,
    [connectors]
  );

  const expiringTariffCount = useMemo(() => {
    const now = Date.now();
    const thirtyDays = 30 * 86400000;
    return tariffs.filter((t) => {
      if (!t.validUntil) return false;
      const ts = Date.parse(t.validUntil);
      return !Number.isNaN(ts) && ts >= now && ts - now <= thirtyDays;
    }).length;
  }, [tariffs]);

  const recentActivity = useMemo(() => {
    const items: Array<{
      id: string;
      route: string;
      detail: string;
      badge: string;
      action: () => void;
    }> = [];

    for (const lane of savedLanes.slice(0, 2)) {
      items.push({
        id: `lane-${lane.id}`,
        route: `${lane.query.originCode} → ${lane.query.destinationCode}`,
        detail: `${lane.query.quantity}× ${lane.query.containerSize} · Saved Lane`,
        badge: new Date(lane.savedAt).toLocaleDateString(),
        action: () => onLoadLane(lane.query),
      });
    }

    for (const t of tariffs.slice(0, 3 - items.length)) {
      items.push({
        id: `tariff-${t.id}`,
        route: `${t.originCode} → ${t.destinationCode}`,
        detail: `${t.carrierName} · ${t.containerSize}`,
        badge: `${t.currency} ${t.baseOceanFreight.toLocaleString()}`,
        action: () => onNavigate('tariffs'),
      });
    }

    return items.slice(0, 3);
  }, [savedLanes, tariffs, onLoadLane, onNavigate]);

  const highlightedCarriers = useMemo(() => {
    const priorityIds = ['maersk', 'msc', 'cma', 'hlag'];
    const sorted = [...connectors].sort((a, b) => {
      const ia = priorityIds.indexOf(a.carrierId);
      const ib = priorityIds.indexOf(b.carrierId);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return sorted.slice(0, 4);
  }, [connectors]);

  const displayedLane =
    savedLanes.length > 0 ? savedLanes[laneSlideIdx % savedLanes.length] : null;

  const swapPorts = () => {
    onChangeQuery({
      ...query,
      originCode: query.destinationCode,
      originName: query.destinationName,
      destinationCode: query.originCode,
      destinationName: query.originName,
    });
  };

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchRates();
    onNavigate('compare');
  };

  return (
    <div className="space-y-5">
      {/* Welcome Hero Banner */}
      <section className="hero-banner-surface rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-center">
          <div className="border-l-2 border-[#0F2744]/25 pl-4 space-y-2">
            <p className="text-sm sm:text-base font-medium text-[#1F3A5A]">
              Welcome back, {userName || 'Member'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F38] text-balance">
              SK Shipping · CargoRate Hub
            </h1>
            <p className="text-xs sm:text-sm text-[#3E5875] max-w-md leading-relaxed">
              Compare multi-carrier container rates, manage private contract tariffs, and streamline your freight quotations.
            </p>
          </div>
        </div>
        <div className="lg:col-span-6 min-h-[156px] relative flex items-end justify-end overflow-hidden">
          <DashboardHeroIllustration />
        </div>
      </section>

      {/* 4 Real KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('tariffs')}
          className="glass-panel rounded-xl p-4 text-left hover:border-[#7BA7D1] transition-colors flex items-center gap-3.5"
        >
          <div className="w-11 h-11 rounded-xl bg-[#E2EEF9] border border-[#C6DCF1] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5 text-[#134B70]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold font-mono tabular-nums text-[#0B1F38]">
              {tariffs.length}
            </div>
            <div className="text-xs font-medium text-[#47607C] truncate">
              Contract Tariffs
            </div>
            <div className="text-[11px] text-[#647D99] truncate tabular-nums">
              {expiringTariffCount > 0
                ? `${expiringTariffCount} expiring in 30d`
                : 'Private Firebase sheet'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('lanes')}
          className="glass-panel rounded-xl p-4 text-left hover:border-[#7BA7D1] transition-colors flex items-center gap-3.5"
        >
          <div className="w-11 h-11 rounded-xl bg-[#E2EEF9] border border-[#C6DCF1] flex items-center justify-center shrink-0">
            <Bookmark className="w-5 h-5 text-[#134B70]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold font-mono tabular-nums text-[#0B1F38]">
              {savedLanes.length}
            </div>
            <div className="text-xs font-medium text-[#47607C] truncate">Saved Lanes</div>
            <div className="text-[11px] text-[#647D99] truncate">
              {savedLanes[0]
                ? `Latest: ${savedLanes[0].query.originCode} → ${savedLanes[0].query.destinationCode}`
                : 'Save frequent routes'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('connectors')}
          className="glass-panel rounded-xl p-4 text-left hover:border-[#7BA7D1] transition-colors flex items-center gap-3.5"
        >
          <div className="w-11 h-11 rounded-xl bg-[#E2EEF9] border border-[#C6DCF1] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-[#134B70]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold font-mono tabular-nums text-[#0B1F38]">
              {activeConnectorsCount} / {connectors.length || 9}
            </div>
            <div className="text-xs font-medium text-[#47607C] truncate">
              Active APIs
            </div>
            <div className="text-[11px] text-[#647D99] truncate">
              Live carrier credentials
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('compare')}
          className="glass-panel rounded-xl p-4 text-left hover:border-[#7BA7D1] transition-colors flex items-center gap-3.5"
        >
          <div className="w-11 h-11 rounded-xl bg-[#E2EEF9] border border-[#C6DCF1] flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5 text-[#134B70]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold font-mono tabular-nums text-[#0B1F38]">
              {quotedRows.length} / {results.length || 9}
            </div>
            <div className="text-xs font-medium text-[#47607C] truncate">
              Quoted Carriers
            </div>
            <div className="text-[11px] text-[#647D99] truncate">
              {query.originCode} → {query.destinationCode}
            </div>
          </div>
        </button>
      </section>

      {/* Middle 2-Column Split: Quick Search Shipment Rate + Rate Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Quick Search Widget */}
        <form
          onSubmit={handleQuickSearch}
          className="lg:col-span-7 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-[#134B70]" />
              <h2 className="font-display text-base font-bold text-[#0B1F38]">
                Search Shipment Rate
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#E4EDF6] border border-[#CADAEB] rounded-lg">
              {(
                [
                  ['CY-CY', 'Port (CY-CY)'],
                  ['DOOR-CY', 'Door-CY'],
                  ['DOOR-DOOR', 'Door-Door'],
                ] as Array<[ServiceTerm, string]>
              ).map(([term, label]) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => onChangeQuery({ ...query, serviceTerm: term })}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    query.serviceTerm === term
                      ? 'bg-[#0F2744] text-white shadow-xs'
                      : 'text-[#395573] hover:text-[#0B1F38]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
            <div className="md:col-span-5">
              <PortPicker
                label="From (Origin Port)"
                code={query.originCode}
                name={query.originName}
                onSelect={(code, name) =>
                  onChangeQuery({ ...query, originCode: code, originName: name })
                }
              />
            </div>
            <div className="md:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={swapPorts}
                title="Swap origin and destination"
                className="h-10 w-10 inline-flex items-center justify-center rounded-lg bg-white border border-[#C6D8EB] text-[#284766] hover:bg-[#EDF4FB] transition-colors"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>
            <div className="md:col-span-5">
              <PortPicker
                label="To (Destination Port)"
                code={query.destinationCode}
                name={query.destinationName}
                onSelect={(code, name) =>
                  onChangeQuery({ ...query, destinationCode: code, destinationName: name })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                Container Type
              </label>
              <select
                value={query.containerSize}
                onChange={(e) =>
                  onChangeQuery({
                    ...query,
                    containerSize: e.target.value as ContainerSize,
                  })
                }
                className="w-full h-10 px-3 text-xs font-medium bg-white border border-[#C6D8EB] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
              >
                {CONTAINER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                Cargo Nature
              </label>
              <select
                value={query.cargoNature}
                onChange={(e) =>
                  onChangeQuery({
                    ...query,
                    cargoNature: e.target.value as CargoNature,
                  })
                }
                className="w-full h-10 px-3 text-xs font-medium bg-white border border-[#C6D8EB] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
              >
                <option value="GENERAL">General (FAK)</option>
                <option value="REEFER">Reefer (Temp)</option>
                <option value="HAZARDOUS">Hazardous (DG)</option>
                <option value="OOG">Out of Gauge (OOG)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                Ready / ETD Date
              </label>
              <input
                type="date"
                value={query.readyDate}
                onChange={(e) =>
                  onChangeQuery({ ...query, readyDate: e.target.value })
                }
                className="w-full h-10 px-3 text-xs font-mono bg-white border border-[#C6D8EB] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('compare')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2A4C70] hover:text-[#0B1F38] transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              All Cargo, Weight & HS Parameters
            </button>

            <button
              type="submit"
              disabled={isLoading}
              className="teal-cta inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white rounded-lg transition-all whitespace-nowrap shrink-0"
            >
              <span>{isLoading ? 'Searching Rates...' : 'Search Rates'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

        {/* Rate Summary Card */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#0B1F38]">
              Rate Summary
            </h2>
            <span className="font-mono text-xs font-semibold text-[#134B70] bg-[#E5F0FA] border border-[#C8DDF1] px-2.5 py-1 rounded-md">
              {query.originCode} → {query.destinationCode}
            </span>
          </div>

          <div className="brushed-panel rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-medium text-[#15803D]">
                {rateStats.best ? 'Best Quoted Rate' : 'Awaiting Quoted Rates'}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0B1F38] truncate">
                {rateStats.min !== null ? formatMoney(rateStats.min) : '—'}
              </div>
              {rateStats.best ? (
                <div className="flex items-center gap-2 pt-0.5">
                  <CarrierLogoMark
                    carrierId={rateStats.best.carrierId}
                    className="w-5 h-5"
                  />
                  <span className="text-xs font-semibold text-[#1F3A5A] truncate">
                    {rateStats.best.carrierName} · {query.quantity}× {query.containerSize}
                  </span>
                </div>
              ) : (
                <p className="text-[11px] text-[#516B87]">
                  Import a contract tariff or connect a carrier API key to populate live totals.
                </p>
              )}
            </div>

            <ContainerIcon3D variant="blue" className="w-20 h-14 shrink-0" />
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-white/80 border border-[#D4E2F0] rounded-lg py-2 px-2">
              <div className="text-[11px] text-[#5B738E]">Min</div>
              <div className="text-xs font-bold font-mono tabular-nums text-[#0B1F38] mt-0.5">
                {formatMoney(rateStats.min)}
              </div>
            </div>
            <div className="bg-white/80 border border-[#D4E2F0] rounded-lg py-2 px-2">
              <div className="text-[11px] text-[#5B738E]">Avg</div>
              <div className="text-xs font-bold font-mono tabular-nums text-[#0B1F38] mt-0.5">
                {formatMoney(rateStats.avg !== null ? Math.round(rateStats.avg) : null)}
              </div>
            </div>
            <div className="bg-white/80 border border-[#D4E2F0] rounded-lg py-2 px-2">
              <div className="text-[11px] text-[#5B738E]">Max</div>
              <div className="text-xs font-bold font-mono tabular-nums text-[#0B1F38] mt-0.5">
                {formatMoney(rateStats.max)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('compare')}
            className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#0F2744] bg-white border border-[#C2D6EA] rounded-lg hover:bg-[#EEF5FC] transition-colors"
          >
            <span>View Full Comparison</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Bottom 3-Column Strip: Recent Activity · Carrier Status · Saved Lanes */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Recent Activity */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0B1F38]">
              Recent Workspace Items
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('tariffs')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#134B70] hover:text-[#0B1F38]"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs text-[#546E8A]">
                No saved contract tariffs or lanes in your account yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tariffs')}
                className="text-xs font-semibold text-[#134B70] hover:underline"
              >
                Import Contract Rate Sheet →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#DFEAFA]">
              {recentActivity.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#F3F8FE] rounded-md px-1.5 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-[#0B1F38] truncate">
                      {item.route}
                    </div>
                    <div className="text-[11px] text-[#5B738E] truncate">
                      {item.detail}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-medium text-[#134B70] shrink-0 tabular-nums">
                    {item.badge}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Carrier Status */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0B1F38]">
              Carrier Connectors
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('connectors')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#134B70] hover:text-[#0B1F38]"
            >
              <span>Manage</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="divide-y divide-[#DFEAFA]">
            {highlightedCarriers.map((c) => {
              const matchedResult = results.find((r) => r.carrierId === c.carrierId);
              const hasContract = matchedResult?.rateStatus === 'contract_sheet';
              return (
                <div
                  key={c.carrierId}
                  className="py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CarrierLogoMark carrierId={c.carrierId} className="w-7 h-7" />
                    <span className="text-xs font-semibold text-[#0B1F38] truncate">
                      {c.carrierName}
                    </span>
                  </div>

                  {c.configured ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      API Active
                    </span>
                  ) : hasContract ? (
                    <span className="text-[11px] font-medium text-[#134B70] shrink-0">
                      Contract Rate
                    </span>
                  ) : c.supportsDirectRateApi ? (
                    <span className="text-[11px] font-medium text-amber-700 shrink-0">
                      Needs API Key
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#5B738E] shrink-0">
                      Rate Sheet / Portal
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Saved Lanes Map Preview */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0B1F38]">
              Saved Lanes
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('lanes')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#134B70] hover:text-[#0B1F38]"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="rounded-xl bg-[#EDF4FB] border border-[#CFE0F0] p-2.5">
            <SavedLanesMapIllustration
              originCode={displayedLane?.query.originCode ?? query.originCode}
              destinationCode={
                displayedLane?.query.destinationCode ?? query.destinationCode
              }
              compact
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {savedLanes.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous lane"
                    onClick={() =>
                      setLaneSlideIdx(
                        (prev) => (prev - 1 + savedLanes.length) % savedLanes.length
                      )
                    }
                    className="p-1 rounded border border-[#C6D8EB] text-[#355270] hover:bg-white"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next lane"
                    onClick={() =>
                      setLaneSlideIdx((prev) => (prev + 1) % savedLanes.length)
                    }
                    className="p-1 rounded border border-[#C6D8EB] text-[#355270] hover:bg-white"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <div className="ml-1 min-w-0">
                <div className="font-mono text-xs font-bold text-[#0B1F38]">
                  {displayedLane
                    ? `${displayedLane.query.originCode} → ${displayedLane.query.destinationCode}`
                    : `${query.originCode} → ${query.destinationCode}`}
                </div>
                <div className="text-[11px] text-[#5B738E]">
                  {displayedLane
                    ? `${displayedLane.query.quantity}× ${displayedLane.query.containerSize}`
                    : `${query.quantity}× ${query.containerSize} (Active)`}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                displayedLane ? onLoadLane(displayedLane.query) : onSearchRates()
              }
              className="teal-cta inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white rounded-lg whitespace-nowrap shrink-0"
            >
              <span>Search</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
