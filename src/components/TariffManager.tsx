import React, { useRef, useState } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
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
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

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

  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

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
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Contract Rate Sheets & Carrier Tariffs
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload Excel (.xlsx) or CSV rate sheets from your forwarders or carriers (e.g., Wan Hai, MSC, Evergreen) to merge them automatically into your live rate comparison.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingTemplate ? 'Downloading...' : 'Download Template (.xlsx)'}
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing ? 'Importing...' : 'Import Excel / CSV'}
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
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-700 rounded-md hover:bg-sky-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Contract Rate
            </button>
          </div>
        </div>

        {importNotice && (
          <div className="mt-4 px-3.5 py-2.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
            {importNotice}
          </div>
        )}
        {importError && (
          <div className="mt-4 px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
            {importError}
          </div>
        )}

        {showAddForm && (
          <form
            onSubmit={handleManualSubmit}
            className="mt-5 pt-5 border-t border-slate-200 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Carrier
                </label>
                <select
                  value={carrierId}
                  onChange={(e) => setCarrierId(e.target.value as CarrierId)}
                  className="w-full h-10 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {connectors.map((c) => (
                    <option key={c.carrierId} value={c.carrierId}>
                      {c.carrierName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-1">
                <PortPicker
                  label="Origin Port"
                  code={originCode}
                  name={MAJOR_PORTS.find((p) => p.code === originCode)?.name ?? originCode}
                  onSelect={(c) => setOriginCode(c)}
                />
              </div>
              <div className="lg:col-span-1">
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
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Container
                </label>
                <select
                  value={containerSize}
                  onChange={(e) => setContainerSize(e.target.value as ContainerSize)}
                  className="w-full h-10 px-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {CONTAINER_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.value}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full h-9 px-2 text-xs font-mono bg-white border border-slate-300 rounded-md"
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="INR">INR</option>
                  <option value="GBP">GBP</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Base Ocean *
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={baseOceanFreight}
                  onChange={(e) => setBaseOceanFreight(e.target.value)}
                  required
                  placeholder="1850"
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  BAF Fuel
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={bafFuel}
                  onChange={(e) => setBafFuel(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  LSS
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={lssLowSulfur}
                  onChange={(e) => setLssLowSulfur(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Origin THC
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={originThc}
                  onChange={(e) => setOriginThc(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Dest THC
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={destinationThc}
                  onChange={(e) => setDestinationThc(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Doc Fee
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={docFee}
                  onChange={(e) => setDocFee(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Seal Fee
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={sealFee}
                  onChange={(e) => setSealFee(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Extra Fees
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={extraSurcharges}
                  onChange={(e) => setExtraSurcharges(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Service Loop
                </label>
                <input
                  type="text"
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Transit (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  value={transitDays}
                  onChange={(e) => setTransitDays(e.target.value)}
                  placeholder="24"
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Free Days
                </label>
                <input
                  type="number"
                  min={0}
                  value={freeDays}
                  onChange={(e) => setFreeDays(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Valid Until
                </label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="h-9 px-4 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
                >
                  Save Tariff
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="h-9 px-3 text-xs font-medium text-slate-600 border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contract / Quotation Reference Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Quote #SQ-9921, includes 14 combined D&D days"
                className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </form>
        )}
      </div>

      {/* Saved Contract Tariffs Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50/70">
          <span className="text-xs font-semibold text-slate-800">
            Stored Contract Tariffs ({tariffs.length})
          </span>
          {tariffs.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-red-600 hover:text-red-700"
            >
              Clear All
            </button>
          )}
        </div>

        {tariffs.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">
              No contract rate rows imported yet
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Download the Excel template, fill in your carrier contract quotes (or upload your forwarder sheet), or click Add Contract Rate above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                  <th className="py-2.5 px-3">Carrier</th>
                  <th className="py-2.5 px-3">Lane</th>
                  <th className="py-2.5 px-3">Container</th>
                  <th className="py-2.5 px-3 text-right font-mono">Base</th>
                  <th className="py-2.5 px-3 text-right font-mono">Fuel/LSS</th>
                  <th className="py-2.5 px-3 text-right font-mono">O-THC / D-THC</th>
                  <th className="py-2.5 px-3 text-right font-mono">Doc/Seal/Extra</th>
                  <th className="py-2.5 px-3 text-right font-mono">Transit</th>
                  <th className="py-2.5 px-3 font-mono">Valid Until</th>
                  <th className="py-2.5 px-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {tariffs.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {row.carrierName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">
                      {row.originCode} → {row.destinationCode}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">
                      {row.containerSize}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {row.currency} {row.baseOceanFreight.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {(row.bafFuel + row.lssLowSulfur).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {row.originThc.toLocaleString()} / {row.destinationThc.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {(row.docFee + row.sealFee + row.extraSurcharges).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {row.transitDays ? `${row.transitDays}d` : '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                      {row.validUntil || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteTariff(row.id)}
                        title="Delete tariff row"
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
