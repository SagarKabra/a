import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  Anchor,
  Bell,
  Bookmark,
  ChevronDown,
  Home,
  Layers,
  LogOut,
  Menu,
  Plug,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AdminPortalView } from './components/AdminPortalView';
import { CombinedRateSheet } from './components/CombinedRateSheet';
import { ConnectorHub } from './components/ConnectorHub';
import { DashboardView } from './components/DashboardView';
import { LoginScreen } from './components/LoginScreen';
import {
  SidebarHarborArtwork,
  SkShippingLogoMark,
} from './components/MaritimeVisuals';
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

type ActiveTab =
  | 'dashboard'
  | 'compare'
  | 'tariffs'
  | 'connectors'
  | 'lanes'
  | 'admin';

const LEGACY_TARIFFS_KEY = 'cargorate_contract_tariffs_v1';
const LEGACY_LANES_KEY = 'cargorate_saved_lanes_v1';

const createDefaultQuery = (): ShipmentQuery => ({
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
});

const DEFAULT_QUERY: ShipmentQuery = createDefaultQuery();

function readLegacyStorage<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function getTabFromLocation(): ActiveTab {
  if (typeof window === 'undefined') return 'dashboard';
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  const tabParam = new URLSearchParams(window.location.search)
    .get('tab')
    ?.toLowerCase();
  const candidate = tabParam || hash || (path === '/admin' ? 'admin' : '');
  if (
    candidate === 'compare' ||
    candidate === 'tariffs' ||
    candidate === 'connectors' ||
    candidate === 'lanes' ||
    candidate === 'admin'
  ) {
    return candidate;
  }
  return 'dashboard';
}

function getUserInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || 'SK').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userRecord, setUserRecord] = useState<UserAccessRecord | null>(null);
  const [syncingAccount, setSyncingAccount] = useState(false);
  const explicitSignInRef = useRef(false);

  const [activeTab, setActiveTabState] = useState<ActiveTab>(getTabFromLocation);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [globalSearch, setGlobalSearch] = useState('');
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const globalSearchInputRef = useRef<HTMLInputElement>(null);
  const headerControlsRef = useRef<HTMLDivElement>(null);

  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      const nextUrl =
        tab === 'dashboard'
          ? '/'
          : tab === 'admin'
            ? '/admin'
            : `/?tab=${tab}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, []);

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
  const [prefillTariffCarrier, setPrefillTariffCarrier] = useState<
    CarrierId | undefined
  >(undefined);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  // Global Cmd/Ctrl+K shortcut & outside-click dismissal for header popovers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        globalSearchInputRef.current?.focus();
        setGlobalSearchOpen(true);
      } else if (e.key === 'Escape') {
        setGlobalSearchOpen(false);
        setAlertsOpen(false);
        setUserMenuOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        headerControlsRef.current &&
        !headerControlsRef.current.contains(e.target as Node)
      ) {
        setGlobalSearchOpen(false);
        setAlertsOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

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
          const fallback = await computeFallbackSearch(
            targetQuery,
            currentTariffs
          );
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

      const legacyTariffs = readLegacyStorage<ContractTariffRow>(
        LEGACY_TARIFFS_KEY
      );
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

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user) {
        setUserRecord(null);
        setTariffs([]);
        setSavedLanes([]);
        setResults([]);
        setActiveTabState(getTabFromLocation());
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

        if (access.role !== 'admin' && !access.hasAdminGrant) {
          setActiveTabState((prev) => (prev === 'admin' ? 'dashboard' : prev));
        }

        if (access.accessStatus === 'approved') {
          await hydrateApprovedWorkspace(user);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not sync your Firebase workspace.'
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

  const isAdminUser = Boolean(
    userRecord && (userRecord.role === 'admin' || userRecord.hasAdminGrant)
  );

  // Real workspace alerts (no fake telemetry)
  const workspaceAlerts = useMemo(() => {
    const alerts: Array<{
      id: string;
      title: string;
      detail: string;
      onClick: () => void;
    }> = [];
    const now = Date.now();
    const expiring = tariffs.filter((t) => {
      if (!t.validUntil) return false;
      const ts = Date.parse(t.validUntil);
      return !Number.isNaN(ts) && ts >= now - 86400000 && ts - now <= 30 * 86400000;
    });
    if (expiring.length > 0) {
      alerts.push({
        id: 'expiring-tariffs',
        title: `${expiring.length} contract tariff(s) expiring within 30 days`,
        detail: `${expiring[0].carrierName} · ${expiring[0].originCode} → ${expiring[0].destinationCode}`,
        onClick: () => {
          setAlertsOpen(false);
          setActiveTab('tariffs');
        },
      });
    }
    const unconfiguredDirect = connectors.filter(
      (c) => c.supportsDirectRateApi && !c.configured
    );
    if (unconfiguredDirect.length > 0) {
      alerts.push({
        id: 'unconfigured-apis',
        title: `${unconfiguredDirect.length} direct carrier API(s) not connected`,
        detail: 'Add session credentials or upload contract rate sheets',
        onClick: () => {
          setAlertsOpen(false);
          setActiveTab('connectors');
        },
      });
    }
    if (isAdminUser) {
      alerts.push({
        id: 'admin-review',
        title: 'Admin Portal Ready',
        detail: 'Review user access approvals & search history',
        onClick: () => {
          setAlertsOpen(false);
          setActiveTab('admin');
        },
      });
    }
    return alerts;
  }, [tariffs, connectors, isAdminUser, setActiveTab]);

  // Quick-search suggestions across lanes, tariffs, and carriers
  const quickSearchMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const items: Array<{
      id: string;
      kind: string;
      label: string;
      sub: string;
      action: () => void;
    }> = [];

    for (const lane of savedLanes) {
      const hay = `${lane.query.originCode} ${lane.query.destinationCode} ${lane.query.originName} ${lane.query.destinationName}`.toLowerCase();
      if (hay.includes(q)) {
        items.push({
          id: `qs-lane-${lane.id}`,
          kind: 'Lane',
          label: `${lane.query.originCode} → ${lane.query.destinationCode}`,
          sub: `${lane.query.quantity}× ${lane.query.containerSize}`,
          action: () => {
            setQuery(lane.query);
            setActiveTab('compare');
            runSearch(lane.query, tariffs);
          },
        });
      }
      if (items.length >= 6) break;
    }

    for (const t of tariffs) {
      if (items.length >= 8) break;
      const hay = `${t.carrierName} ${t.originCode} ${t.destinationCode} ${t.containerSize}`.toLowerCase();
      if (hay.includes(q)) {
        items.push({
          id: `qs-tariff-${t.id}`,
          kind: 'Tariff',
          label: `${t.carrierName} · ${t.originCode} → ${t.destinationCode}`,
          sub: `${t.currency} ${t.baseOceanFreight.toLocaleString()} (${t.containerSize})`,
          action: () => setActiveTab('tariffs'),
        });
      }
    }

    for (const c of connectors) {
      if (items.length >= 10) break;
      if (
        c.carrierName.toLowerCase().includes(q) ||
        c.carrierCode.toLowerCase().includes(q)
      ) {
        items.push({
          id: `qs-carrier-${c.carrierId}`,
          kind: 'Carrier',
          label: c.carrierName,
          sub: c.configured ? 'API Connected' : c.apiAuthMethod,
          action: () => {
            setFocusedCarrierId(c.carrierId);
            setActiveTab('connectors');
          },
        });
      }
    }

    return items.slice(0, 8);
  }, [globalSearch, savedLanes, tariffs, connectors, runSearch, setActiveTab]);

  // Auth loading gate
  if (!authReady || syncingAccount) {
    return (
      <div className="min-h-screen maritime-canvas flex items-center justify-center p-6">
        <div className="glass-panel rounded-2xl px-6 py-5 flex items-center gap-3.5">
          <Anchor className="w-5 h-5 text-[#134B70] animate-pulse" />
          <div className="text-xs font-semibold text-[#0B1F38]">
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

  // Admin Approval Gate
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

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <Home className="w-4 h-4" />,
    },
    {
      id: 'compare',
      label: 'Rate Comparison',
      icon: <Search className="w-4 h-4" />,
    },
    {
      id: 'tariffs',
      label: 'Tariff Manager',
      icon: <Layers className="w-4 h-4" />,
    },
    {
      id: 'connectors',
      label: 'Connector Hub',
      icon: <Plug className="w-4 h-4" />,
    },
    {
      id: 'lanes',
      label: 'Saved Lanes',
      icon: <Bookmark className="w-4 h-4" />,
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

  const userInitials = getUserInitials(
    currentUser.displayName,
    currentUser.email
  );
  const displayName =
    currentUser.displayName || currentUser.email || 'Workspace User';

  return (
    <div className="min-h-screen flex maritime-canvas text-[#0B1F38]">
      {/* Desktop Maritime Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 maritime-sidebar text-slate-100 shadow-2xl z-30 overflow-hidden">
        {/* SK Shipping / CargoRate Hub Brand */}
        <div className="px-6 pt-6 pb-5 flex flex-col items-center text-center border-b border-white/10">
          <SkShippingLogoMark className="w-12 h-8 mb-1.5" />
          <span className="font-display text-lg font-bold tracking-tight text-white">
            SK Shipping
          </span>
          <span className="text-[11px] font-medium text-sky-200/80">
            CargoRate Hub
          </span>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 space-y-1.5 relative z-10">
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
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-[13px] rounded-xl transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-white via-[#F1F7FE] to-[#D6E7F9] text-[#0B1F38] font-bold shadow-lg'
                    : 'text-slate-200/85 hover:bg-white/10 hover:text-white font-medium'
                }`}
              >
                <span className={active ? 'text-[#0E3A51]' : 'text-sky-200/80'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Harbor Illustration + Account Sign Out */}
        <div className="relative mt-auto">
          <SidebarHarborArtwork />
          <div className="relative z-10 px-4 pb-4 pt-2 border-t border-white/10 bg-[#081629]/85 backdrop-blur-xs space-y-2.5">
            <div className="text-[11px] text-slate-300 space-y-0.5">
              <div className="font-semibold text-white truncate">
                {displayName}
              </div>
              <div className="truncate text-sky-200/75">{currentUser.email}</div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/10 border border-white/15 rounded-lg hover:bg-white/20 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#081629]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 maritime-sidebar text-slate-100 flex flex-col h-full">
            <div className="px-5 py-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <SkShippingLogoMark className="w-8 h-5" />
                <span className="font-display text-base font-bold text-white">
                  SK Shipping
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1.5">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs rounded-xl ${
                      active
                        ? 'bg-white text-[#0B1F38] font-bold'
                        : 'text-slate-200 hover:bg-white/10 font-medium'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2.5">
              <div className="text-[11px] text-slate-300 truncate">
                {currentUser.email}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/10 rounded-lg hover:bg-white/20"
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
        {/* Top Header Bar */}
        <header className="h-16 bg-white/80 backdrop-blur-md border-b border-[#D2E0EE] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-[#1F3A5A] hover:text-[#0B1F38]"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0 whitespace-nowrap">
              <span className="font-display text-sm sm:text-base font-bold text-[#0B1F38]">
                CargoRate Hub
              </span>
              <span className="hidden sm:inline text-[#B9CCE0]">|</span>
              <span className="hidden sm:inline text-xs font-medium text-[#4A6582] truncate">
                Multi-Carrier Container Rate Portal
              </span>
            </div>
          </div>

          <div
            ref={headerControlsRef}
            className="flex items-center gap-2.5 sm:gap-3 shrink-0"
          >
            {/* Functional Quick Search (⌘ K) */}
            <div className="relative hidden md:block w-64 lg:w-72">
              <Search className="w-3.5 h-3.5 text-[#5D7B9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={globalSearchInputRef}
                type="text"
                value={globalSearch}
                onFocus={() => setGlobalSearchOpen(true)}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  setGlobalSearchOpen(true);
                }}
                placeholder="Search lanes, tariffs, carriers..."
                className="w-full h-9 pl-8 pr-12 text-xs bg-white border border-[#C2D6EA] rounded-xl text-[#0B1F38] placeholder:text-[#6C86A3] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-[#5B738E] bg-[#EDF4FB] border border-[#D1E0EF] px-1.5 py-0.5 rounded">
                ⌘K
              </span>

              {globalSearchOpen && globalSearch.trim() && (
                <div className="absolute right-0 left-0 mt-1.5 bg-white border border-[#BBD0E6] rounded-xl shadow-xl overflow-hidden z-50">
                  {quickSearchMatches.length === 0 ? (
                    <div className="px-3.5 py-3 text-xs text-[#5B738E]">
                      No saved lanes, tariffs, or carriers matched.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EEF4FB] max-h-72 overflow-y-auto">
                      {quickSearchMatches.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            m.action();
                            setGlobalSearch('');
                            setGlobalSearchOpen(false);
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#EDF4FB] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#0B1F38] truncate">
                              {m.label}
                            </div>
                            <div className="text-[11px] text-[#5B738E] truncate">
                              {m.sub}
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold text-[#134B70] shrink-0">
                            {m.kind}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Real Workspace Alerts Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen((prev) => !prev);
                  setUserMenuOpen(false);
                }}
                aria-label="Workspace alerts"
                className="relative h-9 w-9 inline-flex items-center justify-center rounded-xl bg-white border border-[#C2D6EA] text-[#1F3A5A] hover:bg-[#EDF4FB] transition-colors"
              >
                <Bell className="w-4 h-4" />
                {workspaceAlerts.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-600" />
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-[#BBD0E6] rounded-xl shadow-xl overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 border-b border-[#E3EDF7] bg-[#F4F8FD] text-xs font-bold text-[#0B1F38]">
                    Workspace Notices
                  </div>
                  {workspaceAlerts.length === 0 ? (
                    <div className="px-3.5 py-4 text-xs text-[#5B738E]">
                      All contract tariffs and workspace connectors look up to date.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EEF4FB]">
                      {workspaceAlerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={a.onClick}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-[#F3F8FE] transition-colors"
                        >
                          <div className="text-xs font-semibold text-[#0B1F38]">
                            {a.title}
                          </div>
                          <div className="text-[11px] text-[#5B738E] mt-0.5">
                            {a.detail}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User Profile Pill + Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((prev) => !prev);
                  setAlertsOpen(false);
                }}
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-white border border-[#C2D6EA] hover:bg-[#EDF4FB] transition-colors"
              >
                <span className="w-7 h-7 rounded-lg bg-[#0F2744] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {userInitials}
                </span>
                <span className="hidden sm:inline text-xs font-semibold text-[#0B1F38] max-w-[130px] truncate">
                  {displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#5D7B9B]" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-[#BBD0E6] rounded-xl shadow-xl overflow-hidden z-50">
                  <div className="px-3.5 py-3 border-b border-[#E3EDF7] bg-[#F4F8FD]">
                    <div className="text-xs font-bold text-[#0B1F38] truncate">
                      {displayName}
                    </div>
                    <div className="text-[11px] text-[#5B738E] truncate">
                      {currentUser.email}
                    </div>
                  </div>
                  <div className="p-1.5 space-y-1">
                    {isAdminUser && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setActiveTab('admin');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#0B1F38] rounded-lg hover:bg-[#EDF4FB]"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#134B70]" />
                        Open Admin Portal
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-700 rounded-lg hover:bg-red-50"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {errorMsg && (
            <div className="px-4 py-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-red-700 hover:text-red-900 ml-4 font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              userName={displayName}
              query={query}
              onChangeQuery={setQuery}
              onSearchRates={() => runSearch(query, tariffs)}
              results={results}
              tariffs={tariffs}
              connectors={connectors}
              savedLanes={savedLanes}
              isLoading={isLoading}
              onNavigate={(tab) => setActiveTab(tab)}
              onLoadLane={(laneQuery) => {
                setQuery(laneQuery);
                setActiveTab('compare');
                runSearch(laneQuery, tariffs);
              }}
            />
          )}

          {activeTab === 'compare' && (
            <>
              <ShipmentSearchForm
                query={query}
                onChange={setQuery}
                onSubmit={() => runSearch(query, tariffs)}
                onSaveLane={handleSaveLane}
                onReset={() => {
                  const fresh = createDefaultQuery();
                  setQuery(fresh);
                  runSearch(fresh, tariffs, false);
                }}
                savedLanes={savedLanes}
                onLoadLane={(laneQuery) => {
                  setQuery(laneQuery);
                  runSearch(laneQuery, tariffs);
                }}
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
                const savedRows = await saveUserTariffsBatch(
                  currentUser.uid,
                  rows
                );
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
              onOpenTariffs={() => setActiveTab('tariffs')}
            />
          )}

          {activeTab === 'lanes' && (
            <SavedLanesView
              lanes={savedLanes}
              activeQuery={query}
              onSaveCurrentLane={handleSaveLane}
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
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F2744] border border-sky-300/30 rounded-xl shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
