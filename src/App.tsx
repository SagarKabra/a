import React, { useCallback, useEffect, useState } from 'react';
import {
  Anchor,
  Bookmark,
  FileSpreadsheet,
  KeyRound,
  Menu,
  Search,
  X,
} from 'lucide-react';
import { CombinedRateSheet } from './components/CombinedRateSheet';
import { ConnectorHub } from './components/ConnectorHub';
import { SavedLanesView, type SavedLanePreset } from './components/SavedLanesView';
import { ShipmentSearchForm } from './components/ShipmentSearchForm';
import { TariffManager } from './components/TariffManager';
import type {
  CarrierConnectorStatus,
  CarrierId,
  CarrierRateResult,
  ContractTariffRow,
  FxRatesSnapshot,
  ShipmentQuery,
} from './shared/types';

type ActiveTab = 'compare' | 'tariffs' | 'connectors' | 'lanes';

const STORAGE_TARIFFS_KEY = 'cargorate_contract_tariffs_v1';
const STORAGE_LANES_KEY = 'cargorate_saved_lanes_v1';

const DEFAULT_QUERY: ShipmentQuery = {
  originCode: 'INNSA',
  originName: 'Nhava Sheva (JNPT / Mumbai), India',
  destinationCode: 'NLRTM',
  destinationName: 'Rotterdam, Netherlands',
  serviceTerm: 'CY-CY',
  incoterm: 'FOB',
  containerSize: '40HC',
  quantity: 1,
  grossWeightKg: 18000,
  cargoNature: 'GENERAL',
  readyDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  currency: 'USD',
  freeDaysRequested: 7,
  includeLocalCharges: true,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('compare');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [query, setQuery] = useState<ShipmentQuery>(DEFAULT_QUERY);
  const [tariffs, setTariffs] = useState<ContractTariffRow[]>(() =>
    readStorage<ContractTariffRow[]>(STORAGE_TARIFFS_KEY, [])
  );
  const [savedLanes, setSavedLanes] = useState<SavedLanePreset[]>(() =>
    readStorage<SavedLanePreset[]>(STORAGE_LANES_KEY, [])
  );

  const [connectors, setConnectors] = useState<CarrierConnectorStatus[]>([]);
  const [results, setResults] = useState<CarrierRateResult[]>([]);
  const [fx, setFx] = useState<FxRatesSnapshot | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [focusedCarrierId, setFocusedCarrierId] = useState<CarrierId | undefined>(
    undefined
  );
  const [prefillTariffCarrier, setPrefillTariffCarrier] = useState<CarrierId | undefined>(
    undefined
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TARIFFS_KEY, JSON.stringify(tariffs));
    } catch {
      // Ignore storage quota errors
    }
  }, [tariffs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LANES_KEY, JSON.stringify(savedLanes));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedLanes]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const fetchConnectors = useCallback(async () => {
    try {
      const resp = await fetch('/api/connectors');
      if (resp.ok) {
        const data = await resp.json();
        setConnectors(data.connectors ?? []);
      }
    } catch {
      // Handled gracefully
    }
  }, []);

  const runSearch = useCallback(
    async (targetQuery: ShipmentQuery, currentTariffs: ContractTariffRow[]) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const resp = await fetch('/api/rates/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: targetQuery,
            contractTariffs: currentTariffs,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to fetch carrier rates.');
        }
        setResults(data.results ?? []);
        setFx(data.fx ?? null);
        setFetchedAt(data.fetchedAt ?? new Date().toISOString());
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to reach carrier rate service.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchConnectors();
    runSearch(DEFAULT_QUERY, readStorage<ContractTariffRow[]>(STORAGE_TARIFFS_KEY, []));
  }, [fetchConnectors, runSearch]);

  const handleExportExcel = async () => {
    if (results.length === 0) return;
    setIsExporting(true);
    try {
      const resp = await fetch('/api/rates/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, results }),
      });
      if (!resp.ok) {
        throw new Error('Failed to generate Excel file.');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shipping-rates-${query.originCode}-${query.destinationCode}-${query.containerSize}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Exported combined Excel workbook (.xlsx)');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveLane = () => {
    const preset: SavedLanePreset = {
      id: `lane-${Date.now()}`,
      label: `${query.originCode} → ${query.destinationCode}`,
      savedAt: new Date().toISOString(),
      query: { ...query },
    };
    setSavedLanes((prev) => [preset, ...prev]);
    showToast(`Saved lane ${query.originCode} → ${query.destinationCode}`);
  };

  const handleSaveCredentials = async (
    carrierId: CarrierId,
    creds: {
      clientId?: string;
      clientSecret?: string;
      apiKey?: string;
      customerCode?: string;
    }
  ) => {
    const resp = await fetch(`/api/connectors/${carrierId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(creds),
    });
    if (resp.ok) {
      const data = await resp.json();
      setConnectors(data.connectors ?? []);
      showToast('Session API credentials updated');
      runSearch(query, tariffs);
    }
  };

  const handleClearCredentials = async (carrierId: CarrierId) => {
    const resp = await fetch(`/api/connectors/${carrierId}`, { method: 'DELETE' });
    if (resp.ok) {
      const data = await resp.json();
      setConnectors(data.connectors ?? []);
      showToast('Cleared session credentials');
      runSearch(query, tariffs);
    }
  };

  const activeApiCount = connectors.filter((c) => c.configured).length;

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    meta?: string;
  }> = [
    {
      id: 'compare',
      label: 'Rate Comparison',
      icon: <Search className="w-4 h-4" />,
    },
    {
      id: 'tariffs',
      label: 'Contract Rate Sheets',
      icon: <FileSpreadsheet className="w-4 h-4" />,
      meta: tariffs.length > 0 ? String(tariffs.length) : undefined,
    },
    {
      id: 'connectors',
      label: 'Carrier API Connectors',
      icon: <KeyRound className="w-4 h-4" />,
      meta: `${activeApiCount}/${connectors.length || 9}`,
    },
    {
      id: 'lanes',
      label: 'Saved Lanes',
      icon: <Bookmark className="w-4 h-4" />,
      meta: savedLanes.length > 0 ? String(savedLanes.length) : undefined,
    },
  ];

  const breadcrumbLabel =
    navItems.find((n) => n.id === activeTab)?.label ?? 'Rate Comparison';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="h-14 px-5 flex items-center gap-2.5 border-b border-slate-800">
          <Anchor className="w-5 h-5 text-sky-400 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
            CargoRate Hub
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPrefillTariffCarrier(undefined);
                  setFocusedCarrierId(undefined);
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.meta && (
                  <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                    {item.meta}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div className="font-medium text-slate-300">9 Carrier Lines · 135+ Ports</div>
          <div>Maersk · Hapag-Lloyd · CMA CGM · MSC · Evergreen · ONE · Onego · Wan Hai · COSCO</div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 bg-slate-900 text-slate-100 flex flex-col h-full">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="font-display text-base font-bold">CargoRate Hub</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-md ${
                    activeTab === item.id
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm font-medium text-slate-500 truncate whitespace-nowrap">
              <span className="text-slate-900 font-semibold">CargoRate Hub</span>
              <span className="mx-2 text-slate-300">/</span>
              <span>{breadcrumbLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting || results.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {isExporting ? 'Exporting...' : 'Export Excel (.xlsx)'}
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {errorMsg && (
            <div className="px-4 py-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-md flex items-center justify-between">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-red-600 hover:text-red-800 ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'compare' && (
            <>
              <ShipmentSearchForm
                query={query}
                onChange={setQuery}
                onSubmit={() => runSearch(query, tariffs)}
                onSaveLane={handleSaveLane}
                isLoading={isLoading}
              />

              <CombinedRateSheet
                query={query}
                results={results}
                fx={fx}
                fetchedAt={fetchedAt}
                isLoading={isLoading}
                isExporting={isExporting}
                onExportExcel={handleExportExcel}
                onOpenConnector={(carrierId) => {
                  setFocusedCarrierId(carrierId);
                  setActiveTab('connectors');
                }}
                onQuickAddTariff={(carrierId) => {
                  setPrefillTariffCarrier(carrierId);
                  setActiveTab('tariffs');
                }}
              />
            </>
          )}

          {activeTab === 'tariffs' && (
            <TariffManager
              tariffs={tariffs}
              connectors={connectors}
              prefillCarrierId={prefillTariffCarrier}
              prefillOrigin={query.originCode}
              prefillDestination={query.destinationCode}
              prefillContainer={query.containerSize}
              onAddTariff={(row) => {
                const next = [row, ...tariffs];
                setTariffs(next);
                runSearch(query, next);
              }}
              onImportTariffs={(rows) => {
                const next = [...rows, ...tariffs];
                setTariffs(next);
                runSearch(query, next);
              }}
              onDeleteTariff={(id) => {
                const next = tariffs.filter((t) => t.id !== id);
                setTariffs(next);
                runSearch(query, next);
              }}
              onClearAll={() => {
                setTariffs([]);
                runSearch(query, []);
              }}
            />
          )}

          {activeTab === 'connectors' && (
            <ConnectorHub
              connectors={connectors}
              focusedCarrierId={focusedCarrierId}
              onSaveCredentials={handleSaveCredentials}
              onClearCredentials={handleClearCredentials}
            />
          )}

          {activeTab === 'lanes' && (
            <SavedLanesView
              lanes={savedLanes}
              onLoadLane={(laneQuery) => {
                setQuery(laneQuery);
                setActiveTab('compare');
                runSearch(laneQuery, tariffs);
              }}
              onDeleteLane={(id) =>
                setSavedLanes((prev) => prev.filter((l) => l.id !== id))
              }
            />
          )}
        </main>
      </div>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-md shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
