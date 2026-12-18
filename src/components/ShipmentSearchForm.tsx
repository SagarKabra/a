import React from 'react';
import { ArrowLeftRight, BookmarkPlus, Search } from 'lucide-react';
import { CONTAINER_OPTIONS } from '../data/ports';
import type {
  CargoNature,
  ContainerSize,
  CurrencyCode,
  Incoterm,
  ServiceTerm,
  ShipmentQuery,
} from '../shared/types';
import { PortPicker } from './PortPicker';

interface ShipmentSearchFormProps {
  query: ShipmentQuery;
  onChange: (next: ShipmentQuery) => void;
  onSubmit: () => void;
  onSaveLane: () => void;
  isLoading: boolean;
}

export const ShipmentSearchForm: React.FC<ShipmentSearchFormProps> = ({
  query,
  onChange,
  onSubmit,
  onSaveLane,
  isLoading,
}) => {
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
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-lg p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Shipment & Container Parameters
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Search and select any global seaport, container spec, cargo details, and currency to fetch comparable carrier rates.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSaveLane}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Save Lane
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-700 rounded-md hover:bg-sky-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            {isLoading ? 'Fetching Rates...' : 'Fetch & Compare Rates'}
          </button>
        </div>
      </div>

      {/* Row 1: Searchable Origin / Swap / Destination + Move Type + Incoterm (single clean baseline) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
        <div className="md:col-span-4">
          <PortPicker
            label="Starting Point (Origin Port)"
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
            className="h-10 w-10 inline-flex items-center justify-center border border-slate-300 rounded-md text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        <div className="md:col-span-4">
          <PortPicker
            label="Destination (Discharge Port)"
            code={query.destinationCode}
            name={query.destinationName}
            onSelect={(code, name) =>
              onChange({ ...query, destinationCode: code, destinationName: name })
            }
          />
        </div>

        <div className="md:col-span-3 grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Move Type
            </label>
            <select
              value={query.serviceTerm}
              onChange={(e) => update('serviceTerm', e.target.value as ServiceTerm)}
              className="w-full h-10 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              <option value="CY-CY">CY / CY (Port)</option>
              <option value="DOOR-CY">Door / CY</option>
              <option value="CY-DOOR">CY / Door</option>
              <option value="DOOR-DOOR">Door / Door</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Incoterm
            </label>
            <select
              value={query.incoterm}
              onChange={(e) => update('incoterm', e.target.value as Incoterm)}
              className="w-full h-10 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              {['FOB', 'CIF', 'CFR', 'EXW', 'FCA', 'DAP', 'DDP'].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Row 2: Container & Cargo Parameters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="col-span-2 sm:col-span-2 lg:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Container Size & Type
          </label>
          <select
            value={query.containerSize}
            onChange={(e) => update('containerSize', e.target.value as ContainerSize)}
            className="w-full h-10 px-3 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          >
            {CONTAINER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Quantity
          </label>
          <input
            type="number"
            min={1}
            max={100}
            value={query.quantity}
            onChange={(e) => update('quantity', Math.max(1, Number(e.target.value) || 1))}
            className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Weight (kg / cntr)
          </label>
          <input
            type="number"
            min={500}
            max={40000}
            step={100}
            value={query.grossWeightKg}
            onChange={(e) =>
              update('grossWeightKg', Math.max(100, Number(e.target.value) || 18000))
            }
            className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Cargo Nature
          </label>
          <select
            value={query.cargoNature}
            onChange={(e) => update('cargoNature', e.target.value as CargoNature)}
            className="w-full h-10 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          >
            <option value="GENERAL">General (FAK)</option>
            <option value="REEFER">Reefer (Temp)</option>
            <option value="HAZARDOUS">Hazardous (DG)</option>
            <option value="OOG">Out of Gauge (OOG)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Target Currency
          </label>
          <select
            value={query.currency}
            onChange={(e) => update('currency', e.target.value as CurrencyCode)}
            className="w-full h-10 px-2.5 text-xs font-mono font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          >
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="INR">INR (₹)</option>
            <option value="GBP">GBP (£)</option>
          </select>
        </div>
      </div>

      {/* Row 3: Dates, Commodity/HS, Free Days, Local Charges, Conditional DG/Reefer */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3.5 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Ready / ETD Date
          </label>
          <input
            type="date"
            value={query.readyDate}
            onChange={(e) => update('readyDate', e.target.value)}
            className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Min Free Days (D&D)
          </label>
          <input
            type="number"
            min={0}
            max={60}
            value={query.freeDaysRequested}
            onChange={(e) =>
              update('freeDaysRequested', Math.max(0, Number(e.target.value) || 0))
            }
            className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            HS Code (Optional)
          </label>
          <input
            type="text"
            value={query.hsCode ?? ''}
            onChange={(e) => update('hsCode', e.target.value)}
            placeholder="e.g. 8471.30"
            className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Commodity
          </label>
          <input
            type="text"
            value={query.commodity ?? ''}
            onChange={(e) => update('commodity', e.target.value)}
            placeholder="e.g. Auto Parts"
            className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        {query.cargoNature === 'HAZARDOUS' && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                IMO Class
              </label>
              <input
                type="text"
                value={query.imoClass ?? ''}
                onChange={(e) => update('imoClass', e.target.value)}
                placeholder="e.g. 3 or 9"
                className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                UN Number
              </label>
              <input
                type="text"
                value={query.unNumber ?? ''}
                onChange={(e) => update('unNumber', e.target.value)}
                placeholder="e.g. UN1263"
                className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>
          </>
        )}

        {query.cargoNature === 'REEFER' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Setpoint (°C)
            </label>
            <input
              type="number"
              min={-30}
              max={25}
              value={query.reeferTempC ?? -18}
              onChange={(e) => update('reeferTempC', Number(e.target.value))}
              className="w-full h-10 px-3 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
          </div>
        )}

        <div className="col-span-2 flex items-center h-10">
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={query.includeLocalCharges}
              onChange={(e) => update('includeLocalCharges', e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
            />
            <span className="text-xs font-medium text-slate-700">
              Include Origin & Destination Local Charges (THC, Doc, Seal)
            </span>
          </label>
        </div>
      </div>
    </form>
  );
};
