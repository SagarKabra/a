import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Search,
  ShieldCheck,
  Ship,
  Zap,
} from 'lucide-react';
import { CONTAINER_OPTIONS } from '../data/ports';
import type {
  CargoNature,
  ContainerSize,
  CurrencyCode,
  Incoterm,
  ServiceTerm,
  ShipmentQuery,
} from '../shared/types';
import { RateComparisonGlobeIllustration } from './MaritimeVisuals';
import { PortPicker } from './PortPicker';
import type { SavedLanePreset } from './SavedLanesView';

interface ShipmentSearchFormProps {
  query: ShipmentQuery;
  onChange: (next: ShipmentQuery) => void;
  onSubmit: () => void;
  onSaveLane: () => void;
  onReset?: () => void;
  savedLanes?: SavedLanePreset[];
  onLoadLane?: (laneQuery: ShipmentQuery) => void;
  isLoading: boolean;
}

export const ShipmentSearchForm: React.FC<ShipmentSearchFormProps> = ({
  query,
  onChange,
  onSubmit,
  onSaveLane,
  onReset,
  savedLanes = [],
  onLoadLane,
  isLoading,
}) => {
  const [showMoreOptions, setShowMoreOptions] = useState(
    query.cargoNature === 'HAZARDOUS' || query.cargoNature === 'REEFER'
  );

  const update = <K extends keyof ShipmentQuery>(key: K, value: ShipmentQuery[K]) => {
    onChange({ ...query, [key]: value });
  };

  const swapPorts = () => {
    onChange({
      ...query,
      originCode: query.destinationCode,
      originName: query.destinationName,
      destinationCode: query.originCode,
      destinationName: query.originName,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <div className="space-y-4">
      {/* Main Hero + Frosted Brushed Search Deck */}
      <section className="hero-banner-surface rounded-2xl p-5 sm:p-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Left-Center Search Form Deck */}
          <div className="xl:col-span-8 flex flex-col justify-between gap-4">
            <div className="border-l-2 border-[#0F2744]/25 pl-3.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F38]">
                Rate Comparison
              </h1>
              <p className="text-xs sm:text-sm text-[#3E5875] mt-0.5">
                Search, normalize FX, and compare multi-carrier ocean & local container rates across 9 shipping lines.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="brushed-panel rounded-2xl p-4 sm:p-5 space-y-4"
            >
              {/* Service Term Tabs + Incoterm */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#DCE8F5] border border-[#C3D6EA] rounded-xl">
                  {(
                    [
                      ['CY-CY', 'CY / CY (Port)'],
                      ['DOOR-CY', 'Door / CY'],
                      ['CY-DOOR', 'CY / Door'],
                      ['DOOR-DOOR', 'Door / Door'],
                    ] as Array<[ServiceTerm, string]>
                  ).map(([term, label]) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => update('serviceTerm', term)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        query.serviceTerm === term
                          ? 'bg-[#0E3A51] text-white shadow-xs'
                          : 'text-[#33506E] hover:text-[#0B1F38]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#3B5572]">Incoterm</span>
                  <select
                    value={query.incoterm}
                    onChange={(e) => update('incoterm', e.target.value as Incoterm)}
                    aria-label="Incoterm"
                    className="h-9 px-2.5 text-xs font-semibold bg-white border border-[#C5D8EC] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
                  >
                    {['FOB', 'CIF', 'CFR', 'EXW', 'FCA', 'DAP', 'DDP'].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Origin / Swap / Destination */}
              <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
                <div className="md:col-span-5">
                  <PortPicker
                    label="Origin Port (POL)"
                    code={query.originCode}
                    name={query.originName}
                    onSelect={(code, name) =>
                      onChange({ ...query, originCode: code, originName: name })
                    }
                  />
                </div>
                <div className="md:col-span-1 flex justify-center">
                  <button
                    type="button"
                    onClick={swapPorts}
                    title="Swap origin and destination"
                    className="h-10 w-10 inline-flex items-center justify-center rounded-full bg-white border border-[#C2D6EA] text-[#284766] hover:bg-[#EAF3FC] shadow-xs transition-colors"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="md:col-span-5">
                  <PortPicker
                    label="Destination Port (POD)"
                    code={query.destinationCode}
                    name={query.destinationName}
                    onSelect={(code, name) =>
                      onChange({ ...query, destinationCode: code, destinationName: name })
                    }
                  />
                </div>
              </div>

              {/* Container Type · Cargo Nature · Ready Date · Target Currency */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                    Container Type
                  </label>
                  <select
                    value={query.containerSize}
                    onChange={(e) =>
                      update('containerSize', e.target.value as ContainerSize)
                    }
                    className="w-full h-10 px-2.5 text-xs font-medium bg-white border border-[#C5D8EC] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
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
                    onChange={(e) => {
                      const val = e.target.value as CargoNature;
                      update('cargoNature', val);
                      if (val === 'HAZARDOUS' || val === 'REEFER') {
                        setShowMoreOptions(true);
                      }
                    }}
                    className="w-full h-10 px-2.5 text-xs font-medium bg-white border border-[#C5D8EC] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
                  >
                    <option value="GENERAL">General (FAK)</option>
                    <option value="REEFER">Reefer (Temp)</option>
                    <option value="HAZARDOUS">Hazardous (DG)</option>
                    <option value="OOG">Out of Gauge (OOG)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                    Sailing / Ready Date
                  </label>
                  <input
                    type="date"
                    value={query.readyDate}
                    onChange={(e) => update('readyDate', e.target.value)}
                    className="w-full h-10 px-2.5 text-xs font-mono bg-white border border-[#C5D8EC] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                    Target Currency
                  </label>
                  <select
                    value={query.currency}
                    onChange={(e) => update('currency', e.target.value as CurrencyCode)}
                    className="w-full h-10 px-2.5 text-xs font-mono font-semibold bg-white border border-[#C5D8EC] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>

              {/* Expandable More Options (Qty, Weight, Free Days, HS Code, Commodity, DG/Reefer, Local Charges) */}
              {showMoreOptions && (
                <div className="pt-3 border-t border-[#D2E1F0] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-medium text-[#3B5572] mb-1">
                      Quantity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={query.quantity}
                      onChange={(e) =>
                        update('quantity', Math.max(1, Number(e.target.value) || 1))
                      }
                      className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-[#C5D8EC] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#3B5572] mb-1">
                      Weight (kg / cntr)
                    </label>
                    <input
                      type="number"
                      min={500}
                      max={40000}
                      step={100}
                      value={query.grossWeightKg}
                      onChange={(e) =>
                        update(
                          'grossWeightKg',
                          Math.max(100, Number(e.target.value) || 18000)
                        )
                      }
                      className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-[#C5D8EC] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#3B5572] mb-1">
                      Min Free Days
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={query.freeDaysRequested}
                      onChange={(e) =>
                        update(
                          'freeDaysRequested',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-[#C5D8EC] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#3B5572] mb-1">
                      HS Code
                    </label>
                    <input
                      type="text"
                      value={query.hsCode ?? ''}
                      onChange={(e) => update('hsCode', e.target.value)}
                      placeholder="e.g. 8471.30"
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-[#C5D8EC] rounded-lg"
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-[#3B5572] mb-1">
                      Commodity Description
                    </label>
                    <input
                      type="text"
                      value={query.commodity ?? ''}
                      onChange={(e) => update('commodity', e.target.value)}
                      placeholder="e.g. Auto Parts"
                      className="w-full h-9 px-2.5 text-xs bg-white border border-[#C5D8EC] rounded-lg"
                    />
                  </div>

                  {query.cargoNature === 'HAZARDOUS' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-[#3B5572] mb-1">
                          IMO Class
                        </label>
                        <input
                          type="text"
                          value={query.imoClass ?? ''}
                          onChange={(e) => update('imoClass', e.target.value)}
                          placeholder="e.g. 3"
                          className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-[#C5D8EC] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#3B5572] mb-1">
                          UN Number
                        </label>
                        <input
                          type="text"
                          value={query.unNumber ?? ''}
                          onChange={(e) => update('unNumber', e.target.value)}
                          placeholder="UN1263"
                          className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-[#C5D8EC] rounded-lg"
                        />
                      </div>
                    </>
                  )}

                  {query.cargoNature === 'REEFER' && (
                    <div>
                      <label className="block text-xs font-medium text-[#3B5572] mb-1">
                        Setpoint (°C)
                      </label>
                      <input
                        type="number"
                        min={-30}
                        max={25}
                        value={query.reeferTempC ?? -18}
                        onChange={(e) => update('reeferTempC', Number(e.target.value))}
                        className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-[#C5D8EC] rounded-lg"
                      />
                    </div>
                  )}

                  <div className="col-span-2 sm:col-span-4 lg:col-span-6 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={query.includeLocalCharges}
                        onChange={(e) => update('includeLocalCharges', e.target.checked)}
                        className="w-4 h-4 rounded border-[#B7CEE5] text-[#16556F] focus:ring-[#16556F]"
                      />
                      <span className="text-xs font-medium text-[#2A4666]">
                        Include Origin & Destination Local Charges (O-THC, D-THC, Doc, Seal)
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* Bottom Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowMoreOptions((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#184B6E] hover:text-[#0B1F38] transition-colors"
                  >
                    <span>More Options</span>
                    {showMoreOptions ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <span className="text-[11px] text-[#5B738E] font-mono tabular-nums">
                    {query.quantity}× · {(query.grossWeightKg / 1000).toFixed(1)}t ·{' '}
                    {query.freeDaysRequested}d free ·{' '}
                    {query.includeLocalCharges ? 'Local charges on' : 'Freight only'}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {onReset && (
                    <button
                      type="button"
                      onClick={onReset}
                      className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold text-[#233F5F] bg-white border border-[#C2D6EA] rounded-lg hover:bg-[#EFF6FD] transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="teal-cta inline-flex items-center gap-2 h-10 px-5 text-xs font-semibold text-white rounded-lg disabled:opacity-60 transition-all whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" />
                    {isLoading ? 'Fetching Rates...' : 'Search Rates'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Right Maritime Globe + 3 Value Cards */}
          <div className="xl:col-span-4 flex flex-col justify-between gap-3">
            <div className="flex-1 rounded-2xl bg-gradient-to-b from-[#DCEAF7]/60 to-[#C3DAEE]/50 border border-[#C3D8ED] p-3 flex items-center justify-center overflow-hidden min-h-[180px]">
              <RateComparisonGlobeIllustration />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-2.5">
              <div className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#E4EFF9] flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 text-[#16556F]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0B1F38]">
                    Live API & Contract Merge
                  </div>
                  <div className="text-[11px] text-[#5B738E] truncate">
                    Real-time quotes + your uploaded sheets
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#E4EFF9] flex items-center justify-center shrink-0">
                  <Ship className="w-4 h-4 text-[#16556F]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0B1F38]">
                    9 Global Container Lines
                  </div>
                  <div className="text-[11px] text-[#5B738E] truncate">
                    Direct booking portals in front of rates
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#E4EFF9] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-[#16556F]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0B1F38]">
                    ECB FX Normalization
                  </div>
                  <div className="text-[11px] text-[#5B738E] truncate">
                    Automatic conversion to {query.currency} + Excel export
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Saved Lanes Strip + Save This Search */}
      <div className="glass-panel rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F38] mr-1">
            <Bookmark className="w-3.5 h-3.5 text-amber-600" />
            Saved Lanes
          </span>

          {savedLanes.length === 0 ? (
            <span className="text-xs text-[#5B738E]">
              Save your current search lane for one-click reload
            </span>
          ) : (
            savedLanes.slice(0, 4).map((lane) => (
              <button
                key={lane.id}
                type="button"
                onClick={() => onLoadLane?.(lane.query)}
                className="px-3 py-1.5 text-xs font-mono font-semibold text-[#163656] bg-white border border-[#C6D8EB] rounded-lg hover:bg-[#EAF3FC] transition-colors whitespace-nowrap"
              >
                {lane.query.originCode} → {lane.query.destinationCode}
              </button>
            ))
          )}
        </div>

        <button
          type="button"
          onClick={onSaveLane}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B1F38] bg-white border border-[#BBD0E6] rounded-lg hover:bg-[#EEF5FC] transition-colors whitespace-nowrap shrink-0"
        >
          <BookmarkPlus className="w-3.5 h-3.5 text-[#134B70]" />
          Save This Search
        </button>
      </div>
    </div>
  );
};
