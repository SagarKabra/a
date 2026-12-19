import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Plug,
  Settings2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { CarrierConnectorStatus, CarrierId } from '../shared/types';
import { CarrierLogoMark, ConnectorUnitIllustration } from './MaritimeVisuals';

interface ConnectorHubProps {
  connectors: CarrierConnectorStatus[];
  focusedCarrierId?: CarrierId;
  onSaveCredentials: (
    carrierId: CarrierId,
    creds: {
      clientId?: string;
      clientSecret?: string;
      apiKey?: string;
      customerCode?: string;
    }
  ) => Promise<void>;
  onClearCredentials: (carrierId: CarrierId) => Promise<void>;
  onOpenTariffs?: () => void;
}

type ConnectorFilter = 'all' | 'configured' | 'setup_needed';

export const ConnectorHub: React.FC<ConnectorHubProps> = ({
  connectors,
  focusedCarrierId,
  onSaveCredentials,
  onClearCredentials,
  onOpenTariffs,
}) => {
  const [filterMode, setFilterMode] = useState<ConnectorFilter>('all');
  const [editingId, setEditingId] = useState<CarrierId | null>(focusedCarrierId ?? null);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [customerCode, setCustomerCode] = useState('');
  const [saving, setSaving] = useState(false);

  const counts = useMemo(() => {
    const connected = connectors.filter((c) => c.configured).length;
    const directApi = connectors.filter((c) => c.supportsDirectRateApi).length;
    const needsSetup = connectors.filter(
      (c) => c.supportsDirectRateApi && !c.configured
    ).length;
    const portalOnly = connectors.filter((c) => !c.supportsDirectRateApi).length;
    return {
      total: connectors.length,
      connected,
      directApi,
      needsSetup,
      portalOnly,
    };
  }, [connectors]);

  const filteredConnectors = useMemo(() => {
    if (filterMode === 'configured') return connectors.filter((c) => c.configured);
    if (filterMode === 'setup_needed') return connectors.filter((c) => !c.configured);
    return connectors;
  }, [connectors, filterMode]);

  const openEditor = (carrierId: CarrierId) => {
    setEditingId(editingId === carrierId ? null : carrierId);
    setClientId('');
    setClientSecret('');
    setApiKey('');
    setCustomerCode('');
  };

  const handleSave = async (e: React.FormEvent, carrierId: CarrierId) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveCredentials(carrierId, {
        clientId,
        clientSecret,
        apiKey,
        customerCode,
      });
      setEditingId(null);
      setClientId('');
      setClientSecret('');
      setApiKey('');
      setCustomerCode('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Banner + 4 Real KPI Cards */}
      <section className="hero-banner-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="border-l-2 border-[#0F2744]/25 pl-4 space-y-1.5 max-w-xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F38]">
              Connector Hub
            </h1>
            <p className="text-xs sm:text-sm text-[#3E5875] leading-relaxed">
              Connect carrier API credentials for live contract queries, or jump directly to shipping line developer & booking portals.
            </p>
          </div>
          <ConnectorUnitIllustration />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
          <div className="glass-panel rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E2F5ED] border border-[#BFE6D4] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0B1F38]">
                {counts.connected}
              </div>
              <div className="text-xs text-[#4C6580]">Connected APIs</div>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3DC] border border-[#F3D8A2] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0B1F38]">
                {counts.needsSetup}
              </div>
              <div className="text-xs text-[#4C6580]">Needs Credentials</div>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E2EEF9] border border-[#C5DBF0] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-[#134B70]" />
            </div>
            <div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0B1F38]">
                {counts.portalOnly}
              </div>
              <div className="text-xs text-[#4C6580]">Portal / Rate Sheet</div>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E2EEF9] border border-[#C5DBF0] flex items-center justify-center shrink-0">
              <Plug className="w-5 h-5 text-[#134B70]" />
            </div>
            <div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0B1F38]">
                {counts.total}
              </div>
              <div className="text-xs text-[#4C6580]">Total Carriers</div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Left Carrier Integration Plates + Right Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#0B1F38]">
              Carrier Integrations
            </h2>
            <div className="flex items-center gap-1 p-1 bg-[#E4EDF7] border border-[#CADBEB] rounded-xl">
              {(
                [
                  ['all', `All (${counts.total})`],
                  ['configured', `Connected (${counts.connected})`],
                  ['setup_needed', `Pending Setup (${counts.total - counts.connected})`],
                ] as Array<[ConnectorFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterMode(key)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    filterMode === key
                      ? 'bg-[#0F2744] text-white shadow-xs'
                      : 'text-[#395573] hover:text-[#0B1F38]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredConnectors.map((c) => {
              const isEditing = editingId === c.carrierId;
              return (
                <div
                  key={c.carrierId}
                  className="brushed-panel rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CarrierLogoMark
                          carrierId={c.carrierId}
                          className="w-10 h-10"
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[#0B1F38] truncate">
                            {c.carrierName}
                          </h3>
                          <p className="text-[11px] font-mono text-[#546E8A] truncate">
                            {c.carrierCode} · {c.apiAuthMethod}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        {c.configured ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {c.credentialSource === 'env'
                              ? 'Env Active'
                              : 'Session Active'}
                          </span>
                        ) : c.supportsDirectRateApi ? (
                          <span className="text-xs font-semibold text-amber-700">
                            Needs API Key
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-[#546E8A]">
                            Rate Sheet / Portal
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-[#233F5F] leading-relaxed">
                      {c.capabilitiesSummary}
                    </p>
                    <p className="text-[11px] text-[#5B738E] leading-relaxed">
                      {c.notes}
                    </p>
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={(e) => handleSave(e, c.carrierId)}
                      className="pt-3 border-t border-[#CADAEB] space-y-2"
                    >
                      <input
                        type="text"
                        value={clientId}
                        onChange={(e) => setClientId(e.target.value)}
                        placeholder="Client ID (if OAuth2)"
                        className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#C2D6EA] rounded-lg"
                      />
                      <input
                        type="password"
                        value={clientSecret}
                        onChange={(e) => setClientSecret(e.target.value)}
                        placeholder="Client Secret"
                        className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#C2D6EA] rounded-lg"
                      />
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="Consumer Key / API Key (optional)"
                        className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#C2D6EA] rounded-lg"
                      />
                      <input
                        type="text"
                        value={customerCode}
                        onChange={(e) => setCustomerCode(e.target.value)}
                        placeholder="Customer / Partner Code (optional)"
                        className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#C2D6EA] rounded-lg"
                      />
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={saving}
                          className="teal-cta px-3 py-1.5 text-xs font-semibold text-white rounded-lg"
                        >
                          {saving ? 'Connecting...' : 'Save Session Key'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-[#3B5572] bg-white border border-[#C2D6EA] rounded-lg hover:bg-[#EAF3FC]"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#D2E1F0]">
                    <div className="flex items-center gap-1.5">
                      {c.supportsDirectRateApi && (
                        <button
                          type="button"
                          onClick={() => openEditor(c.carrierId)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F38] bg-white border border-[#C2D6EA] rounded-lg hover:bg-[#EAF3FC] transition-colors"
                        >
                          <Settings2 className="w-3.5 h-3.5 text-[#134B70]" />
                          {c.configured ? 'Update Key' : 'Configure'}
                        </button>
                      )}
                      {c.credentialSource === 'session' && (
                        <button
                          type="button"
                          onClick={() => onClearCredentials(c.carrierId)}
                          title="Clear session credentials"
                          className="p-1.5 text-[#7A3E48] hover:text-red-700 bg-white border border-[#E5D3D6] rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <a
                        href={c.devPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#486380] hover:text-[#0B1F38] hover:underline underline-offset-2"
                      >
                        API Docs
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={c.bookingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#134B70] hover:text-[#0B1F38]"
                      >
                        Book Portal
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Overview & Credentials Policy */}
        <div className="lg:col-span-4 space-y-4">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#0B1F38]">
              Connector Overview
            </h3>
            <div className="brushed-panel rounded-xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0F2744] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-sky-300" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#0B1F38]">
                  {counts.connected > 0
                    ? `${counts.connected} Live API${counts.connected === 1 ? '' : 's'} Active`
                    : 'Ready for API or Tariff Rates'}
                </div>
                <div className="text-[11px] text-[#546E8A] tabular-nums">
                  {counts.directApi} direct API carriers · {counts.portalOnly} contract/portal lines
                </div>
              </div>
            </div>
            <p className="text-xs text-[#486380] leading-relaxed">
              Credentials entered in Configure are stored strictly in volatile server memory for your session, or configure environment variables for persistent live carrier queries.
            </p>
            {onOpenTariffs && (
              <button
                type="button"
                onClick={onOpenTariffs}
                className="w-full h-9 inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#0B1F38] bg-white border border-[#C2D6EA] rounded-lg hover:bg-[#EAF3FC] transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#134B70]" />
                Upload Contract Rate Sheets Instead
              </button>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#0B1F38]">
              Carrier Portal Links
            </h3>
            <div className="divide-y divide-[#DFEAFA]">
              {connectors.slice(0, 6).map((c) => (
                <a
                  key={c.carrierId}
                  href={c.bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#F3F8FE] px-1.5 rounded-md transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium text-[#0B1F38]">
                    <CarrierLogoMark carrierId={c.carrierId} className="w-5 h-5" />
                    {c.carrierName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#134B70]">
                    Open
                    <ExternalLink className="w-3 h-3" />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
