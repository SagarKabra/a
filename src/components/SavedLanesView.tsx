import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Calendar,
  Package,
  Play,
  Scale,
  Search,
  Trash2,
} from 'lucide-react';
import type { ShipmentQuery } from '../shared/types';
import {
  ContainerIcon3D,
  SavedLanesMapIllustration,
} from './MaritimeVisuals';

export interface SavedLanePreset {
  id: string;
  label: string;
  savedAt: string;
  query: ShipmentQuery;
}

interface SavedLanesViewProps {
  lanes: SavedLanePreset[];
  activeQuery?: ShipmentQuery;
  onSaveCurrentLane?: () => void;
  onLoadLane: (query: ShipmentQuery) => void;
  onDeleteLane: (id: string) => void;
}

export const SavedLanesView: React.FC<SavedLanesViewProps> = ({
  lanes,
  activeQuery,
  onSaveCurrentLane,
  onLoadLane,
  onDeleteLane,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filteredLanes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return lanes;
    return lanes.filter(
      (l) =>
        l.query.originCode.toLowerCase().includes(q) ||
        l.query.destinationCode.toLowerCase().includes(q) ||
        l.query.originName.toLowerCase().includes(q) ||
        l.query.destinationName.toLowerCase().includes(q) ||
        l.query.containerSize.toLowerCase().includes(q)
    );
  }, [lanes, searchTerm]);

  const activeLane = useMemo(() => {
    if (filteredLanes.length === 0) return null;
    return (
      filteredLanes.find((l) => l.id === selectedId) ?? filteredLanes[0]
    );
  }, [filteredLanes, selectedId]);

  const heroOrigin = activeLane?.query.originCode ?? activeQuery?.originCode ?? 'INNSA';
  const heroDest =
    activeLane?.query.destinationCode ?? activeQuery?.destinationCode ?? 'NLRTM';

  return (
    <div className="space-y-5">
      {/* Hero Banner with Route Arc Map */}
      <section className="hero-banner-surface rounded-2xl p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-6 border-l-2 border-[#0F2744]/25 pl-4 space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F38]">
              Saved Shipping Lanes
            </h1>
            <p className="text-xs sm:text-sm text-[#3E5875] max-w-md leading-relaxed">
              Quickly launch your frequent origin-to-destination container lanes, equipment configurations, and local charge preferences.
            </p>
            {onSaveCurrentLane && activeQuery && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onSaveCurrentLane}
                  className="teal-cta inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-lg"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save Active Lane ({activeQuery.originCode} → {activeQuery.destinationCode})
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl bg-white/65 border border-[#C6DAEE] p-3">
            <SavedLanesMapIllustration
              originCode={heroOrigin}
              destinationCode={heroDest}
            />
          </div>
        </div>
      </section>

      {/* Master-Detail Workspace */}
      {lanes.length === 0 ? (
        <div className="glass-panel rounded-2xl py-14 px-6 text-center space-y-3">
          <p className="font-display text-base font-bold text-[#0B1F38]">
            No saved lanes yet
          </p>
          <p className="text-xs text-[#546E8A] max-w-md mx-auto">
            Configure your origin, destination, and container parameters in Rate Comparison and click Save This Search, or save the active search right above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Searchable Saved Lanes List */}
          <div className="lg:col-span-5 glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#0B1F38]">
                Your Saved Lanes ({lanes.length})
              </h2>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#647D99] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by port code, city, container..."
                className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-[#C2D6EA] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
              />
            </div>

            <div className="space-y-2 max-h-[480px] overflow-y-auto pr-0.5">
              {filteredLanes.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#5B738E]">
                  No saved lanes match your filter.
                </div>
              ) : (
                filteredLanes.map((lane, idx) => {
                  const isSelected = activeLane?.id === lane.id;
                  const iconVariant =
                    idx % 3 === 0 ? 'blue' : idx % 3 === 1 ? 'amber' : 'slate';
                  return (
                    <div
                      key={lane.id}
                      className={`rounded-xl p-3 flex items-center justify-between gap-2 transition-colors border ${
                        isSelected
                          ? 'bg-[#E5F0FA] border-[#6FA3D2] shadow-xs'
                          : 'bg-white/85 border-[#D2E1F0] hover:bg-[#F3F8FE]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(lane.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <ContainerIcon3D
                          variant={iconVariant}
                          className="w-11 h-8 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-bold text-[#0B1F38] truncate">
                            {lane.query.originCode} → {lane.query.destinationCode}
                          </div>
                          <div className="text-[11px] text-[#546E8A] truncate">
                            {lane.query.quantity}× {lane.query.containerSize} ·{' '}
                            {lane.query.serviceTerm}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteLane(lane.id)}
                        title="Delete saved lane"
                        className="p-1.5 rounded-lg text-[#6A839E] hover:text-red-700 hover:bg-red-50 transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Selected Lane Configuration & Run Search */}
          <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-5">
            {activeLane ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5E3F1] pb-4">
                  <div className="flex items-center gap-3">
                    <ContainerIcon3D variant="blue" className="w-14 h-10 shrink-0" />
                    <div>
                      <div className="font-mono text-lg font-bold text-[#0B1F38]">
                        {activeLane.query.originCode} →{' '}
                        {activeLane.query.destinationCode}
                      </div>
                      <div className="text-xs text-[#486380]">
                        {activeLane.query.originName} to{' '}
                        {activeLane.query.destinationName}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onLoadLane(activeLane.query)}
                    className="teal-cta inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-lg whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run Rate Search</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  <div className="brushed-panel rounded-xl p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#546E8A]">
                      <Package className="w-3.5 h-3.5 text-[#134B70]" />
                      Equipment
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-[#0B1F38] tabular-nums">
                      {activeLane.query.quantity} × {activeLane.query.containerSize}
                    </div>
                  </div>

                  <div className="brushed-panel rounded-xl p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#546E8A]">
                      <Scale className="w-3.5 h-3.5 text-[#134B70]" />
                      Gross Weight / Cntr
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-[#0B1F38] tabular-nums">
                      {activeLane.query.grossWeightKg.toLocaleString()} kg
                    </div>
                  </div>

                  <div className="brushed-panel rounded-xl p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#546E8A]">
                      <Calendar className="w-3.5 h-3.5 text-[#134B70]" />
                      Saved Date
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-[#0B1F38] tabular-nums">
                      {new Date(activeLane.savedAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                <div className="brushed-panel rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <div className="text-[11px] text-[#5B738E]">Move / Incoterm</div>
                    <div className="font-mono font-semibold text-[#0B1F38] mt-0.5">
                      {activeLane.query.serviceTerm} · {activeLane.query.incoterm}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#5B738E]">Cargo Nature</div>
                    <div className="font-semibold text-[#0B1F38] mt-0.5">
                      {activeLane.query.cargoNature}
                      {activeLane.query.cargoNature === 'HAZARDOUS' &&
                      activeLane.query.imoClass
                        ? ` (IMO ${activeLane.query.imoClass})`
                        : ''}
                      {activeLane.query.cargoNature === 'REEFER' &&
                      activeLane.query.reeferTempC !== undefined
                        ? ` (${activeLane.query.reeferTempC}°C)`
                        : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#5B738E]">Currency & D&D</div>
                    <div className="font-mono font-semibold text-[#0B1F38] mt-0.5 tabular-nums">
                      {activeLane.query.currency} · {activeLane.query.freeDaysRequested}d
                      free
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#5B738E]">Local Charges</div>
                    <div className="font-semibold text-[#0B1F38] mt-0.5">
                      {activeLane.query.includeLocalCharges
                        ? 'Included (THC/Doc/Seal)'
                        : 'Ocean Freight Only'}
                    </div>
                  </div>
                </div>

                {(activeLane.query.commodity || activeLane.query.hsCode) && (
                  <div className="text-xs text-[#486380] flex flex-wrap gap-4 px-1">
                    {activeLane.query.commodity && (
                      <span>
                        Commodity:{' '}
                        <strong className="text-[#0B1F38]">
                          {activeLane.query.commodity}
                        </strong>
                      </span>
                    )}
                    {activeLane.query.hsCode && (
                      <span>
                        HS Code:{' '}
                        <strong className="font-mono text-[#0B1F38]">
                          {activeLane.query.hsCode}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="py-12 text-center text-xs text-[#5B738E]">
                Select a saved lane from the left list to inspect parameters.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
