import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Layers,
  Plus,
  Search,
  Ship,
  Trash2,
  Upload,
} from 'lucide-react';
import { CONTAINER_OPTIONS, MAJOR_PORTS } from '../data/ports';
import {
  buildFallbackTariffTemplateCsv,
  parseFallbackCsvTariffs,
  safeJsonFetch,
} from '../lib/clientRateFallback';
import type {
  CarrierConnectorStatus,
  CarrierId,
  ContainerSize,
  ContractTariffRow,
  CurrencyCode,
} from '../shared/types';
import { CarrierLogoMark, TariffBinderIllustration } from './MaritimeVisuals';
import { PortPicker } from './PortPicker';

interface TariffManagerProps {
  tariffs: ContractTariffRow[];
  connectors: CarrierConnectorStatus[];
  prefillCarrierId?: CarrierId;
  prefillOrigin?: string;
  prefillDestination?: string;
  prefillContainer?: ContainerSize;
  onAddTariff: (row: ContractTariffRow) => void;
  onImportTariffs: (rows: ContractTariffRow[]) => void;
  onDeleteTariff: (id: string) => void;
  onClearAll: () => void;
}

type TariffStatus = 'active' | 'expiring' | 'expired';
type StatusFilter = 'all' | TariffStatus;

function getTariffStatus(validUntil: string): TariffStatus {
  if (!validUntil) return 'active';
  const ts = Date.parse(validUntil);
  if (Number.isNaN(ts)) return 'active';
  const now = Date.now();
  if (ts < now - 86400000) return 'expired';
  if (ts - now <= 30 * 86400000) return 'expiring';
  return 'active';
}

export const TariffManager: React.FC<TariffManagerProps> = ({
  tariffs,
  connectors,
  prefillCarrierId,
  prefillOrigin,
  prefillDestination,
  prefillContainer,
  onAddTariff,
  onImportTariffs,
  onDeleteTariff,
  onClearAll,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showAddForm, setShowAddForm] = useState(Boolean(prefillCarrierId));
  const [importing, setImporting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [carrierFilter, setCarrierFilter] = useState<string>('ALL');
  const [containerFilter, setContainerFilter] = useState<string>('ALL');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  const [carrierId, setCarrierId] = useState<CarrierId>(prefillCarrierId ?? 'maersk');
  const [originCode, setOriginCode] = useState(prefillOrigin ?? 'CNSHA');
  const [destinationCode, setDestinationCode] = useState(prefillDestination ?? 'NLRTM');
  const [containerSize, setContainerSize] = useState<ContainerSize>(
    prefillContainer ?? '40HC'
  );
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [serviceType, setServiceType] = useState('Direct');
  const [baseOceanFreight, setBaseOceanFreight] = useState('');
  const [bafFuel, setBafFuel] = useState('0');
  const [lssLowSulfur, setLssLowSulfur] = useState('0');
  const [originThc, setOriginThc] = useState('0');
  const [destinationThc, setDestinationThc] = useState('0');
  const [docFee, setDocFee] = useState('0');
  const [sealFee, setSealFee] = useState('0');
  const [extraSurcharges, setExtraSurcharges] = useState('0');
  const [transitDays, setTransitDays] = useState('');
  const [freeDays, setFreeDays] = useState('7');
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');

  const stats = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    const carrierSet = new Set<string>();
    for (const t of tariffs) {
      carrierSet.add(t.carrierId);
      const st = getTariffStatus(t.validUntil);
      if (st === 'active') active += 1;
      else if (st === 'expiring') expiring += 1;
      else expired += 1;
    }
    return {
      total: tariffs.length,
      active,
      expiring,
      expired,
      carriers: carrierSet.size,
    };
  }, [tariffs]);

  const filteredTariffs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tariffs.filter((t) => {
      const st = getTariffStatus(t.validUntil);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (carrierFilter !== 'ALL' && t.carrierId !== carrierFilter) return false;
      if (containerFilter !== 'ALL' && t.containerSize !== containerFilter) return false;
      if (!q) return true;
      return (
        t.originCode.toLowerCase().includes(q) ||
        t.destinationCode.toLowerCase().includes(q) ||
        t.carrierName.toLowerCase().includes(q) ||
        t.containerSize.toLowerCase().includes(q) ||
        (t.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [tariffs, statusFilter, carrierFilter, containerFilter, searchQuery]);

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    setImportError(null);
    try {
      const resp = await fetch('/api/tariffs/template');
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (resp.ok && contentType.includes('spreadsheetml')) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'carrier-contract-rate-template.xlsx';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return;
      }
      const csvBlob = buildFallbackTariffTemplateCsv();
      const url = URL.createObjectURL(csvBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'carrier-contract-rate-template.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setImportNotice('Downloaded CSV rate sheet template.');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to download rate sheet template.'
      );
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportError(null);
    setImportNotice(null);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      const res = await safeJsonFetch<{ rows?: ContractTariffRow[]; count?: number }>(
        '/api/tariffs/import',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, base64 }),
        }
      );

      let parsedRows: ContractTariffRow[] = [];

      if (res.ok && res.data) {
        parsedRows = res.data.rows ?? [];
      } else if (res.isMissingApiEndpoint) {
        if (file.name.toLowerCase().endsWith('.csv')) {
          const text = await file.text();
          parsedRows = parseFallbackCsvTariffs(text);
        } else {
          throw new Error(
            'Binary .xlsx import requires deployed /api endpoints. Please upload a .csv file or redeploy the /api routes.'
          );
        }
      } else {
        throw new Error(res.error || 'Import failed');
      }

      if (parsedRows.length === 0) {
        throw new Error(
          'No valid tariff rows found. Download the template to verify column headers.'
        );
      }
      onImportTariffs(parsedRows);
      setImportNotice(`Imported ${parsedRows.length} contract rate row(s) from ${file.name}.`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import rate sheet.');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const base = Number(baseOceanFreight);
    if (!Number.isFinite(base) || base <= 0) {
      setImportError('Base Ocean Freight must be greater than 0.');
      return;
    }
    const meta = connectors.find((c) => c.carrierId === carrierId);
    onAddTariff({
      id: `manual-${carrierId}-${Date.now()}`,
      carrierId,
      carrierName: meta?.carrierName ?? carrierId.toUpperCase(),
      originCode: originCode.trim().toUpperCase(),
      destinationCode: destinationCode.trim().toUpperCase(),
      containerSize,
      serviceType: serviceType.trim() || 'Direct',
      currency,
      baseOceanFreight: base,
      bafFuel: Number(bafFuel) || 0,
      lssLowSulfur: Number(lssLowSulfur) || 0,
      originThc: Number(originThc) || 0,
      destinationThc: Number(destinationThc) || 0,
      docFee: Number(docFee) || 0,
      sealFee: Number(sealFee) || 0,
      extraSurcharges: Number(extraSurcharges) || 0,
      transitDays: transitDays ? Number(transitDays) : null,
      freeDays: freeDays ? Number(freeDays) : null,
      validUntil,
      notes: notes.trim() || undefined,
    });
    setImportError(null);
    setImportNotice(
      `Saved ${meta?.carrierName ?? carrierId} rate for ${originCode.toUpperCase()} → ${destinationCode.toUpperCase()} (${containerSize}).`
    );
    setBaseOceanFreight('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Hero Banner with Tariff Binder Illustration & 4 Real KPI Cards */}
      <section className="hero-banner-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="border-l-2 border-[#0F2744]/25 pl-4 space-y-1.5 max-w-xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F38]">
              Tariff Manager
            </h1>
            <p className="text-xs sm:text-sm text-[#3E5875] leading-relaxed">
              Upload, add, and manage your private carrier contract rate sheets. Rows stored here automatically merge into your live Rate Comparison queries.
            </p>
          </div>
          <TariffBinderIllustration />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="glass-panel rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E2EEF9] border border-[#C5DBF0] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-[#134B70]" />
            </div>
            <div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0B1F38]">
                {stats.total}
              </div>
              <div className="text-xs text-[#4C6580]">Total Tariffs</div>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E2F5ED] border border-[#BFE6D4] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0B1F38]">
                {stats.active}
              </div>
              <div className="text-xs text-[#4C6580]">Active Tariffs</div>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3DC] border border-[#F3D8A2] flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0B1F38]">
                {stats.expiring}
              </div>
              <div className="text-xs text-[#4C6580]">Expiring Soon (≤30d)</div>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E2EEF9] border border-[#C5DBF0] flex items-center justify-center shrink-0">
              <Ship className="w-5 h-5 text-[#134B70]" />
            </div>
            <div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0B1F38]">
                {stats.carriers}
              </div>
              <div className="text-xs text-[#4C6580]">Carriers Covered</div>
            </div>
          </div>
        </div>
      </section>

      {/* Segmented Status Tabs & Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 glass-panel rounded-xl">
          {(
            [
              ['all', `All Tariffs (${stats.total})`],
              ['active', `Active (${stats.active})`],
              ['expiring', `Expiring (${stats.expiring})`],
              ['expired', `Expired (${stats.expired})`],
            ] as Array<[StatusFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === key
                  ? 'bg-[#0F2744] text-white shadow-xs'
                  : 'text-[#395573] hover:text-[#0B1F38]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-[#0B1F38] bg-white border border-[#C2D6EA] rounded-lg hover:bg-[#EEF5FC] transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-[#134B70]" />
            {importing ? 'Importing...' : 'Import (Excel / CSV)'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleDownloadTemplate}
            disabled={downloadingTemplate}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-[#0B1F38] bg-white border border-[#C2D6EA] rounded-lg hover:bg-[#EEF5FC] transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 text-[#134B70]" />
            {downloadingTemplate ? 'Downloading...' : 'Download Template'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="gold-cta inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Tariff
          </button>
        </div>
      </div>

      {importNotice && (
        <div className="px-4 py-3 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl">
          {importNotice}
        </div>
      )}
      {importError && (
        <div className="px-4 py-3 text-xs font-medium text-red-900 bg-red-50 border border-red-200 rounded-xl">
          {importError}
        </div>
      )}

      {/* Manual Tariff Entry Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleManualSubmit}
          className="glass-panel rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#D5E3F1] pb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1F38]">
                Add Contract Tariff Rate
              </h2>
              <p className="text-xs text-[#546E8A]">
                Saved privately to your Google account for instant comparison.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                Carrier
              </label>
              <select
                value={carrierId}
                onChange={(e) => setCarrierId(e.target.value as CarrierId)}
                className="w-full h-10 px-2.5 text-xs font-medium bg-white border border-[#C5D8EC] rounded-lg"
              >
                {connectors.map((c) => (
                  <option key={c.carrierId} value={c.carrierId}>
                    {c.carrierName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <PortPicker
                label="Origin Port"
                code={originCode}
                name={MAJOR_PORTS.find((p) => p.code === originCode)?.name ?? originCode}
                onSelect={(c) => setOriginCode(c)}
              />
            </div>
            <div>
              <PortPicker
                label="Dest Port"
                code={destinationCode}
                name={
                  MAJOR_PORTS.find((p) => p.code === destinationCode)?.name ??
                  destinationCode
                }
                onSelect={(c) => setDestinationCode(c)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                Container
              </label>
              <select
                value={containerSize}
                onChange={(e) => setContainerSize(e.target.value as ContainerSize)}
                className="w-full h-10 px-2 text-xs bg-white border border-[#C5D8EC] rounded-lg"
              >
                {CONTAINER_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.value}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1.5">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full h-10 px-2 text-xs font-mono font-semibold bg-white border border-[#C5D8EC] rounded-lg"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="INR">INR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              ['Base Ocean *', baseOceanFreight, setBaseOceanFreight, true, '1850'],
              ['BAF Fuel', bafFuel, setBafFuel, false, '0'],
              ['LSS', lssLowSulfur, setLssLowSulfur, false, '0'],
              ['Origin THC', originThc, setOriginThc, false, '0'],
              ['Dest THC', destinationThc, setDestinationThc, false, '0'],
              ['Doc Fee', docFee, setDocFee, false, '0'],
              ['Seal Fee', sealFee, setSealFee, false, '0'],
              ['Extra Fees', extraSurcharges, setExtraSurcharges, false, '0'],
            ].map(([label, val, setter, req, ph]) => (
              <div key={String(label)}>
                <label className="block text-xs font-medium text-[#3B5572] mb-1">
                  {String(label)}
                </label>
                <input
                  type="number"
                  min={req ? 1 : 0}
                  step="any"
                  required={Boolean(req)}
                  placeholder={String(ph)}
                  value={String(val)}
                  onChange={(e) =>
                    (setter as React.Dispatch<React.SetStateAction<string>>)(
                      e.target.value
                    )
                  }
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-[#C5D8EC] rounded-lg"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1">
                Service Loop
              </label>
              <input
                type="text"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="w-full h-9 px-2.5 text-xs bg-white border border-[#C5D8EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1">
                Transit (Days)
              </label>
              <input
                type="number"
                min={1}
                value={transitDays}
                onChange={(e) => setTransitDays(e.target.value)}
                placeholder="24"
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-[#C5D8EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1">
                Free Days
              </label>
              <input
                type="number"
                min={0}
                value={freeDays}
                onChange={(e) => setFreeDays(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-[#C5D8EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3B5572] mb-1">
                Valid Until
              </label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-[#C5D8EC] rounded-lg"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="teal-cta h-9 px-4 text-xs font-semibold text-white rounded-lg"
              >
                Save Tariff
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="h-9 px-3 text-xs font-medium text-[#3B5572] bg-white border border-[#C5D8EC] rounded-lg hover:bg-[#EDF4FB]"
              >
                Cancel
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3B5572] mb-1">
              Contract / Quotation Reference Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Quote #SQ-9921, includes 14 combined D&D days"
              className="w-full h-9 px-2.5 text-xs bg-white border border-[#C5D8EC] rounded-lg"
            />
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[#D5E3F1] bg-white/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#647D99] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by lane, carrier, container..."
                className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-[#C2D6EA] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
              />
            </div>

            <select
              value={carrierFilter}
              onChange={(e) => setCarrierFilter(e.target.value)}
              aria-label="Filter by carrier"
              className="h-9 px-3 text-xs font-medium bg-white border border-[#C2D6EA] rounded-lg text-[#1A3554]"
            >
              <option value="ALL">Carrier: All</option>
              {connectors.map((c) => (
                <option key={c.carrierId} value={c.carrierId}>
                  {c.carrierName}
                </option>
              ))}
            </select>

            <select
              value={containerFilter}
              onChange={(e) => setContainerFilter(e.target.value)}
              aria-label="Filter by container"
              className="h-9 px-3 text-xs font-medium bg-white border border-[#C2D6EA] rounded-lg text-[#1A3554]"
            >
              <option value="ALL">Container: All</option>
              {CONTAINER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.value}
                </option>
              ))}
            </select>
          </div>

          {tariffs.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-semibold text-red-700 hover:text-red-800 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
            >
              Clear All ({tariffs.length})
            </button>
          )}
        </div>

        {/* Tariff Table */}
        {tariffs.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2.5 bg-white/70">
            <FileSpreadsheet className="w-8 h-8 text-[#6A88A8] mx-auto" />
            <p className="text-sm font-semibold text-[#0B1F38]">
              No contract rate rows imported yet
            </p>
            <p className="text-xs text-[#546E8A] max-w-md mx-auto">
              Download the Excel template, upload your carrier contract quotes (.xlsx / .csv), or click Add Tariff above.
            </p>
          </div>
        ) : filteredTariffs.length === 0 ? (
          <div className="py-12 px-6 text-center text-xs text-[#5B738E] bg-white/70">
            No contract tariffs match the current search or filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#EDF4FB] border-b border-[#D2E1F0] text-[#355170] font-semibold">
                  <th className="py-3 px-4">Lane (POL → POD)</th>
                  <th className="py-3 px-3">Carrier</th>
                  <th className="py-3 px-3">Container</th>
                  <th className="py-3 px-3 text-right font-mono">Base Rate</th>
                  <th className="py-3 px-3 text-right font-mono">All-In Est.</th>
                  <th className="py-3 px-3 text-right font-mono">Transit / Free</th>
                  <th className="py-3 px-3 font-mono">Valid Until</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFEAFA] bg-white/75">
                {filteredTariffs.map((row) => {
                  const st = getTariffStatus(row.validUntil);
                  const allIn =
                    row.baseOceanFreight +
                    row.bafFuel +
                    row.lssLowSulfur +
                    row.originThc +
                    row.destinationThc +
                    row.docFee +
                    row.sealFee +
                    row.extraSurcharges;
                  const isExpanded = expandedRowId === row.id;

                  return (
                    <React.Fragment key={row.id}>
                      <tr className="hover:bg-[#EDF5FD] transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-[#0B1F38] whitespace-nowrap">
                          {row.originCode} → {row.destinationCode}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <CarrierLogoMark
                              carrierId={row.carrierId}
                              className="w-6 h-6"
                            />
                            <span className="font-semibold text-[#0B1F38] whitespace-nowrap">
                              {row.carrierName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[#294664]">
                          {row.containerSize}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0B1F38]">
                          {row.currency} {row.baseOceanFreight.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#134B70]">
                          {row.currency} {allIn.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#425D7B] whitespace-nowrap">
                          {row.transitDays ? `${row.transitDays}d` : '—'} ·{' '}
                          {row.freeDays !== null ? `${row.freeDays}d free` : '—'}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-[#516B87] whitespace-nowrap">
                          {row.validUntil || '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              st === 'active'
                                ? 'text-emerald-700'
                                : st === 'expiring'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {st === 'active'
                              ? 'Active'
                              : st === 'expiring'
                                ? 'Expiring Soon'
                                : 'Expired'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedRowId(isExpanded ? null : row.id)
                              }
                              title="Inspect surcharge details"
                              className="p-1.5 rounded-lg border border-[#C6D8EB] bg-white text-[#294664] hover:bg-[#EAF3FC]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTariff(row.id)}
                              title="Delete tariff row"
                              className="p-1.5 rounded-lg border border-[#E5D3D6] bg-white text-[#7A3E48] hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#F2F7FC]">
                          <td colSpan={9} className="px-5 py-3.5 border-b border-[#D5E3F1]">
                            <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-[#294664]">
                              <div className="flex flex-wrap gap-x-5 gap-y-1">
                                <span>Service: {row.serviceType}</span>
                                <span>BAF: {row.bafFuel.toLocaleString()}</span>
                                <span>LSS: {row.lssLowSulfur.toLocaleString()}</span>
                                <span>O-THC: {row.originThc.toLocaleString()}</span>
                                <span>D-THC: {row.destinationThc.toLocaleString()}</span>
                                <span>Doc: {row.docFee.toLocaleString()}</span>
                                <span>Seal: {row.sealFee.toLocaleString()}</span>
                                <span>Extra: {row.extraSurcharges.toLocaleString()}</span>
                              </div>
                              {row.notes && (
                                <div className="font-sans text-xs text-[#486380]">
                                  Note: {row.notes}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
