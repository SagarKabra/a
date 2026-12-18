import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  Anchor,
  Bookmark,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AdminPortalView } from './components/AdminPortalView';
import { CombinedRateSheet } from './components/CombinedRateSheet';
import { ConnectorHub } from './components/ConnectorHub';
import { LoginScreen } from './components/LoginScreen';
import { SavedLanesView, type SavedLanePreset } from './components/SavedLanesView';
import { ShipmentSearchForm } from './components/ShipmentSearchForm';
import { TariffManager } from './components/TariffManager';
import { auth } from './firebase';
import {
  buildFallbackExcelSpreadsheetXml,
  computeFallbackSearch,
  getFallbackConnectors,
  safeJsonFetch,
} from './lib/clientRateFallback';
import {
  clearUserTariffs,
  deleteUserLane,
  deleteUserTariff,
  loadUserSavedLanes,
  loadUserTariffs,
  logUserRateSearch,
  resubmitAccessRequest,
  saveUserLane,
  saveUserTariff,
  saveUserTariffsBatch,
  syncUserAccountAndLogLogin,
  type UserAccessRecord,
} from './services/firestoreWorkspace';
import type {
  CarrierConnectorStatus,
  CarrierId,
  CarrierRateResult,
  ContractTariffRow,
  FxRatesSnapshot,
  ShipmentQuery,
} from './shared/types';

type ActiveTab = 'compare' | 'tariffs' | 'connectors' | 'lanes' | 'admin';

const LEGACY_TARIFFS_KEY = 'cargorate_contract_tariffs_v1';
const LEGACY_LANES_KEY = 'cargorate_saved_lanes_v1';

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

function readLegacyStorage<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userRecord, setUserRecord] = useState<UserAccessRecord | null>(null);
  const [syncingAccount, setSyncingAccount] = useState(false);
  const explicitSignInRef = useRef(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('compare');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [query, setQuery] = useState<ShipmentQuery>(DEFAULT_QUERY);
  const [tariffs, setTariffs] = useState<ContractTariffRow[]>([]);
  const [savedLanes, setSavedLanes] = useState<SavedLanePreset[]>([]);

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

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const fetchConnectors = useCallback(async () => {
    const res = await safeJsonFetch<{ connectors?: CarrierConnectorStatus[] }>(
      '/api/connectors'
    );
    if (res.ok && res.data?.connectors) {
      setConnectors(res.data.connectors);
    } else if (res.isMissingApiEndpoint) {
      setConnectors(getFallbackConnectors());
    }
  }, []);

  const runSearch = useCallback(
    async (
      targetQuery: ShipmentQuery,
      currentTariffs: ContractTariffRow[],
      recordAuditLog = true
    ) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await safeJsonFetch<{
          results?: CarrierRateResult[];
          fx?: FxRatesSnapshot;
          fetchedAt?: string;
        }>('/api/rates/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: targetQuery,
            contractTariffs: currentTariffs,
          }),
        });

        let finalResults: CarrierRateResult[] = [];
        let finalFx: FxRatesSnapshot | null = null;
        let finalTime = new Date().toISOString();

        if (res.ok && res.data) {
          finalResults = res.data.results ?? [];
          finalFx = res.data.fx ?? null;
          finalTime = res.data.fetchedAt ?? finalTime;
        } else if (res.isMissingApiEndpoint) {
          const fallback = await computeFallbackSearch(targetQuery, currentTariffs);
          finalResults = fallback.results;
          finalFx = fallback.fx;
        } else {
          throw new Error(res.error || 'Failed to fetch carrier rates.');
        }

        setResults(finalResults);
        setFx(finalFx);
        setFetchedAt(finalTime);

        if (recordAuditLog && auth.currentUser) {
          void logUserRateSearch(auth.currentUser, targetQuery, finalResults).catch(
            () => {}
          );
        }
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

  const hydrateApprovedWorkspace = useCallback(
    async (user: User) => {
      let [loadedTariffs, loadedLanes] = await Promise.all([
        loadUserTariffs(user.uid),
        loadUserSavedLanes(user.uid),
      ]);

      // Migrate any pre-Firebase local tariffs/lanes once on first sign-in
      const legacyTariffs = readLegacyStorage<ContractTariffRow>(LEGACY_TARIFFS_KEY);
      if (legacyTariffs.length > 0 && loadedTariffs.length === 0) {
        const migrated = await saveUserTariffsBatch(user.uid, legacyTariffs);
        loadedTariffs = migrated;
        localStorage.removeItem(LEGACY_TARIFFS_KEY);
      }

      const legacyLanes = readLegacyStorage<SavedLanePreset>(LEGACY_LANES_KEY);
      if (legacyLanes.length > 0 && loadedLanes.length === 0) {
        const migratedLanes = await Promise.all(
          legacyLanes.slice(0, 25).map((lane) => saveUserLane(user.uid, lane))
        );
        loadedLanes = migratedLanes;
        localStorage.removeItem(LEGACY_LANES_KEY);
      }

      setTariffs(loadedTariffs);
      setSavedLanes(loadedLanes);
      await fetchConnectors();
      await runSearch(DEFAULT_QUERY, loadedTariffs, false);
    },
    [fetchConnectors, runSearch]
  );

  // Firebase Auth Gate + User Registration + Login Log + Private Data Hydrate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user) {
        setUserRecord(null);
        setTariffs([]);
        setSavedLanes([]);
        setResults([]);
        setActiveTab('compare');
        setAuthReady(true);
        setSyncingAccount(false);
        return;
      }

      setSyncingAccount(true);
      setErrorMsg(null);
      try {
        const forceLog = explicitSignInRef.current;
        explicitSignInRef.current = false;

        const access = await syncUserAccountAndLogLogin(user, forceLog);
        setUserRecord(access);

        if (access.accessStatus === 'approved') {
          await hydrateApprovedWorkspace(user);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not sync your Firebase workspace.'
        );
      } finally {
        setSyncingAccount(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [hydrateApprovedWorkspace]);

  const handleSignOut = async () => {
    if (currentUser && typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(`cargorate_login_logged_${currentUser.uid}`);
    }
    await signOut(auth);
  };

  const handleExportExcel = async () => {
    if (results.length === 0) return;
    setIsExporting(true);
    try {
      const resp = await fetch('/api/rates/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, results }),
      });
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();

      if (resp.ok && contentType.includes('spreadsheetml')) {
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
        return;
      }

      if (
        resp.status === 404 ||
        contentType.includes('text/plain') ||
        contentType.includes('text/html')
      ) {
        const fallbackBlob = buildFallbackExcelSpreadsheetXml(query, results);
        const url = URL.createObjectURL(fallbackBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `shipping-rates-${query.originCode}-${query.destinationCode}-${query.containerSize}.xls`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Exported combined Excel workbook (.xls)');
        return;
      }

      const rawText = await resp.text();
      let errMessage = 'Failed to generate Excel file.';
      try {
        const parsed = JSON.parse(rawText) as { error?: string };
        if (parsed.error) errMessage = parsed.error;
      } catch {
        if (rawText.trim()) errMessage = rawText.trim().slice(0, 140);
      }
      throw new Error(errMessage);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveLane = async () => {
    if (!currentUser) return;
    const preset: SavedLanePreset = {
      id: `lane_${Date.now()}`,
      label: `${query.originCode} -> ${query.destinationCode}`,
      savedAt: new Date().toISOString(),
      query: { ...query },
    };
    try {
      const saved = await saveUserLane(currentUser.uid, preset);
      setSavedLanes((prev) => [saved, ...prev]);
      showToast(`Saved lane ${query.originCode} → ${query.destinationCode} to Firebase`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save lane.');
    }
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
    const res = await safeJsonFetch<{ connectors?: CarrierConnectorStatus[] }>(
      `/api/connectors/${carrierId}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creds),
      }
    );
    if (res.ok && res.data) {
      setConnectors(res.data.connectors ?? []);
      showToast('Session API credentials updated');
      runSearch(query, tariffs);
    } else if (res.isMissingApiEndpoint) {
      setErrorMsg(
        'Live carrier API credential storage requires deployed /api endpoints. Your Contract Rate Sheets still work normally.'
      );
    } else {
      setErrorMsg(res.error || 'Failed to update API credentials.');
    }
  };

  const handleClearCredentials = async (carrierId: CarrierId) => {
    const res = await safeJsonFetch<{ connectors?: CarrierConnectorStatus[] }>(
      `/api/connectors/${carrierId}`,
      { method: 'DELETE' }
    );
    if (res.ok && res.data) {
      setConnectors(res.data.connectors ?? []);
      showToast('Cleared session credentials');
      runSearch(query, tariffs);
    } else if (!res.isMissingApiEndpoint && res.error) {
      setErrorMsg(res.error);
    }
  };

  // Auth loading gate
  if (!authReady || syncingAccount) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg px-6 py-5 flex items-center gap-3">
          <Anchor className="w-5 h-5 text-sky-700 animate-pulse" />
          <div className="text-xs font-medium text-slate-700">
            {syncingAccount
              ? 'Syncing your Google account & private freight workspace...'
              : 'Checking session...'}
          </div>
        </div>
      </div>
    );
  }

  // Mandatory Google Login screen
  if (!currentUser) {
    return (
      <LoginScreen
        onExplicitGoogleSignIn={() => {
          explicitSignInRef.current = true;
        }}
      />
    );
  }

  // Admin Approval Gate (pending / declined / restricted / suspended / banned)
  if (userRecord && userRecord.accessStatus !== 'approved') {
    return (
      <LoginScreen
        onExplicitGoogleSignIn={() => {
          explicitSignInRef.current = true;
        }}
        blockedStatus={userRecord.accessStatus}
        userEmail={currentUser.email}
        statusReason={userRecord.statusReason}
        requestNote={userRecord.requestNote}
        resubmitCount={userRecord.resubmitCount}
        onResubmitRequest={async (note) => {
          const updated = await resubmitAccessRequest(
            currentUser,
            note,
            userRecord.resubmitCount
          );
          setUserRecord((prev) => (prev ? { ...prev, ...updated } : updated));
        }}
        onRefreshStatus={async () => {
          const refreshed = await syncUserAccountAndLogLogin(currentUser, false);
          setUserRecord(refreshed);
          if (refreshed.accessStatus === 'approved') {
            await hydrateApprovedWorkspace(currentUser);
          }
        }}
      />
    );
  }

  const isAdminUser = Boolean(
    userRecord && (userRecord.role === 'admin' || userRecord.hasAdminGrant)
  );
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
    ...(isAdminUser
      ? [
          {
            id: 'admin' as ActiveTab,
            label: 'Admin Portal',
            icon: <ShieldCheck className="w-4 h-4" />,
          },
        ]
      : []),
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

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="text-[11px] text-slate-400 space-y-0.5">
            <div className="font-medium text-slate-200 truncate">
              {currentUser.displayName || 'Signed-in User'}
            </div>
            <div className="truncate">{currentUser.email}</div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 rounded-md hover:bg-slate-700 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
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
            <div className="p-4 border-t border-slate-800 space-y-2.5">
              <div className="text-[11px] text-slate-300 truncate">
                {currentUser.email}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 rounded-md hover:bg-slate-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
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
              onAddTariff={async (row) => {
                const saved = await saveUserTariff(currentUser.uid, row);
                const next = [saved, ...tariffs];
                setTariffs(next);
                runSearch(query, next);
              }}
              onImportTariffs={async (rows) => {
                const savedRows = await saveUserTariffsBatch(currentUser.uid, rows);
                const next = [...savedRows, ...tariffs];
                setTariffs(next);
                runSearch(query, next);
              }}
              onDeleteTariff={async (id) => {
                await deleteUserTariff(currentUser.uid, id);
                const next = tariffs.filter((t) => t.id !== id);
                setTariffs(next);
                runSearch(query, next);
              }}
              onClearAll={async () => {
                await clearUserTariffs(
                  currentUser.uid,
                  tariffs.map((t) => t.id)
                );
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
              onDeleteLane={async (id) => {
                await deleteUserLane(currentUser.uid, id);
                setSavedLanes((prev) => prev.filter((l) => l.id !== id));
              }}
            />
          )}

          {activeTab === 'admin' && isAdminUser && (
            <AdminPortalView
              currentAdminUid={currentUser.uid}
              currentAdminEmail={currentUser.email || ''}
              onNotify={showToast}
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
