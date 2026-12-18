import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, Trash2 } from 'lucide-react';
import type { CarrierConnectorStatus, CarrierId } from '../shared/types';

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
}

export const ConnectorHub: React.FC<ConnectorHubProps> = ({
  connectors,
  focusedCarrierId,
  onSaveCredentials,
  onClearCredentials,
}) => {
  const [editingId, setEditingId] = useState<CarrierId | null>(focusedCarrierId ?? null);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [customerCode, setCustomerCode] = useState('');
  const [saving, setSaving] = useState(false);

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
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Carrier API Connectors & Direct Portals
        </h2>
        <p className="text-xs text-slate-600 mt-1 max-w-3xl">
          Enter your registered shipper/forwarder API credentials for live server-side rate queries. Credentials entered here are held strictly in server memory for your active session (or configure persistent environment variables in Settings → Secrets).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {connectors.map((c) => {
          const isEditing = editingId === c.carrierId;
          return (
            <div
              key={c.carrierId}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {c.carrierName}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500">
                      {c.carrierCode} · {c.apiAuthMethod}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-medium shrink-0">
                    {c.configured ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">
                          {c.credentialSource === 'env' ? 'Env Active' : 'Session Active'}
                        </span>
                      </>
                    ) : c.supportsDirectRateApi ? (
                      <span className="text-amber-700">Needs API Key</span>
                    ) : (
                      <span className="text-slate-500">Rate Sheet / Portal</span>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-700">{c.capabilitiesSummary}</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">{c.notes}</p>
              </div>

              {isEditing && (
                <form
                  onSubmit={(e) => handleSave(e, c.carrierId)}
                  className="pt-3 border-t border-slate-100 space-y-2.5"
                >
                  <input
                    type="text"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="Client ID (if OAuth2)"
                    className="w-full h-8 px-2.5 text-xs font-mono border border-slate-300 rounded"
                  />
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder="Client Secret"
                    className="w-full h-8 px-2.5 text-xs font-mono border border-slate-300 rounded"
                  />
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Consumer Key / API Key (optional)"
                    className="w-full h-8 px-2.5 text-xs font-mono border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={customerCode}
                    onChange={(e) => setCustomerCode(e.target.value)}
                    placeholder="Customer / Partner Code (optional)"
                    className="w-full h-8 px-2.5 text-xs font-mono border border-slate-300 rounded"
                  />
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800"
                    >
                      {saving ? 'Connecting...' : 'Save Session Key'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 text-xs text-slate-600 border border-slate-300 rounded hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  {c.supportsDirectRateApi && (
                    <button
                      type="button"
                      onClick={() => openEditor(c.carrierId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100"
                    >
                      <KeyRound className="w-3 h-3" />
                      {c.configured ? 'Update Key' : 'Connect API'}
                    </button>
                  )}
                  {c.credentialSource === 'session' && (
                    <button
                      type="button"
                      onClick={() => onClearCredentials(c.carrierId)}
                      title="Clear session credentials"
                      className="p-1.5 text-slate-400 hover:text-red-600"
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
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline"
                  >
                    API Docs
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={c.bookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900"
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
  );
};
