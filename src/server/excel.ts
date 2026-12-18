import ExcelJS from 'exceljs';
import type {
  CarrierId,
  CarrierRateResult,
  ContainerSize,
  ContractTariffRow,
  CurrencyCode,
  ShipmentQuery,
} from '../shared/types.ts';
import { CARRIER_REGISTRY } from './carriers.ts';

const VALID_CARRIER_IDS = new Set<string>(CARRIER_REGISTRY.map((c) => c.carrierId));
const VALID_CONTAINERS = new Set<string>([
  '20GP',
  '40GP',
  '40HC',
  '45HC',
  '20RF',
  '40RF',
  '20OT',
  '40OT',
  '20FR',
  '40FR',
]);
const VALID_CURRENCIES = new Set<string>(['USD', 'EUR', 'INR', 'GBP']);

// Neutralize CSV/Excel formula injection payloads on untrusted text
function sanitizeExcelText(value: string | undefined | null): string {
  const s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function resolveCarrierId(raw: string): CarrierId | null {
  const normalized = raw.trim().toLowerCase();
  if (VALID_CARRIER_IDS.has(normalized)) return normalized as CarrierId;
  const byName = CARRIER_REGISTRY.find(
    (c) =>
      c.carrierName.toLowerCase().includes(normalized) ||
      c.carrierCode.toLowerCase() === normalized
  );
  return byName ? byName.carrierId : null;
}

export async function buildCombinedRatesWorkbook(
  query: ShipmentQuery,
  results: CarrierRateResult[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CargoRate Hub';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Combined Shipping Rates', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  sheet.mergeCells('A1:V1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = sanitizeExcelText(
    `CargoRate Hub — Multi-Carrier Rate Comparison (${query.originCode} → ${query.destinationCode})`
  );
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 28;

  sheet.mergeCells('A2:V2');
  const specCell = sheet.getCell('A2');
  specCell.value = sanitizeExcelText(
    `Equipment: ${query.quantity} x ${query.containerSize} | Weight: ${query.grossWeightKg} kg | Cargo: ${query.cargoNature} | Term: ${query.serviceTerm} (${query.incoterm}) | Ready: ${query.readyDate} | Currency: ${query.currency} | Local Charges: ${query.includeLocalCharges ? 'Included' : 'Excluded'}`
  );
  specCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
  specCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' },
  };
  specCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 22;

  sheet.getRow(3).height = 8;

  const headers = [
    'Carrier',
    'Book / Quote Link',
    'Source',
    'Service Loop',
    'Origin',
    'Destination',
    'Container',
    'Qty',
    'Currency',
    'Base Freight',
    'BAF / Fuel',
    'LSS',
    'Origin THC',
    'Dest THC',
    'Doc & Seal',
    'Special Cargo',
    'Total / Container',
    'Total Shipment',
    'Transit (Days)',
    'Free Days',
    'Valid Until',
    'Notes',
  ];

  const headerRow = sheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2E8F0' },
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  const numFormat =
    query.currency === 'EUR'
      ? '€#,##0.00'
      : query.currency === 'INR'
        ? '₹#,##0.00'
        : query.currency === 'GBP'
          ? '£#,##0.00'
          : '$#,##0.00';

  results.forEach((row, idx) => {
    const rIndex = 5 + idx;
    const docAndSeal =
      row.breakdown.docFee !== null || row.breakdown.sealFee !== null
        ? (row.breakdown.docFee ?? 0) + (row.breakdown.sealFee ?? 0)
        : null;

    const excelRow = sheet.getRow(rIndex);
    excelRow.values = [
      sanitizeExcelText(row.carrierName),
      '',
      sanitizeExcelText(row.sourceLabel),
      sanitizeExcelText(row.serviceLoop),
      sanitizeExcelText(row.originCode),
      sanitizeExcelText(row.destinationCode),
      sanitizeExcelText(row.containerSize),
      row.quantity,
      sanitizeExcelText(row.currency),
      row.breakdown.baseOceanFreight,
      row.breakdown.bafFuel,
      row.breakdown.lssLowSulfur,
      row.breakdown.originThc,
      row.breakdown.destinationThc,
      docAndSeal,
      row.breakdown.specialCargoFee,
      row.totalPerContainer,
      row.totalShipmentCost,
      row.transitDays,
      row.freeDaysDemurrage,
      sanitizeExcelText(row.validUntil ?? '—'),
      sanitizeExcelText(row.diagnosticMessage ?? ''),
    ];
    excelRow.height = 22;

    const linkCell = excelRow.getCell(2);
    linkCell.value = {
      text: `Book on ${row.carrierCode}`,
      hyperlink: row.bookingUrl,
      tooltip: `Open ${row.carrierName} booking & quote portal`,
    };
    linkCell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      underline: true,
      color: { argb: 'FF0369A1' },
    };

    for (let col = 10; col <= 18; col++) {
      const cell = excelRow.getCell(col);
      if (typeof cell.value === 'number') {
        cell.numFmt = numFormat;
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        cell.value = '—';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
    }

    excelRow.getCell(17).font = { bold: true, color: { argb: 'FF0F172A' } };
    excelRow.getCell(18).font = { bold: true, color: { argb: 'FF0F172A' } };

    excelRow.eachCell((cell) => {
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  const widths = [
    26, 18, 20, 16, 10, 11, 10, 6, 9, 13, 12, 10, 12, 12, 12, 13, 16, 16, 12, 10, 13, 42,
  ];
  widths.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const paramsSheet = workbook.addWorksheet('Shipment Parameters');
  paramsSheet.columns = [
    { header: 'Parameter', key: 'param', width: 28 },
    { header: 'Value', key: 'val', width: 42 },
  ];
  paramsSheet.getRow(1).font = { bold: true };
  paramsSheet.addRows([
    { param: 'Origin Port / Location', val: sanitizeExcelText(`${query.originName} (${query.originCode})`) },
    { param: 'Destination Port / Location', val: sanitizeExcelText(`${query.destinationName} (${query.destinationCode})`) },
    { param: 'Service Term', val: query.serviceTerm },
    { param: 'Incoterm', val: query.incoterm },
    { param: 'Container Size & Type', val: query.containerSize },
    { param: 'Container Quantity', val: query.quantity },
    { param: 'Gross Weight per Container (kg)', val: query.grossWeightKg },
    { param: 'Cargo Nature', val: query.cargoNature },
    {
      param: 'IMO Class / UN Number',
      val:
        query.cargoNature === 'HAZARDOUS'
          ? sanitizeExcelText(`${query.imoClass || '-'} / ${query.unNumber || '-'}`)
          : 'N/A',
    },
    {
      param: 'Reefer Setpoint (°C)',
      val: query.cargoNature === 'REEFER' ? `${query.reeferTempC ?? 0} °C` : 'N/A',
    },
    { param: 'HS Code', val: sanitizeExcelText(query.hsCode || 'Not specified') },
    { param: 'Commodity Description', val: sanitizeExcelText(query.commodity || 'General Cargo') },
    { param: 'Ready / Departure Date', val: query.readyDate },
    { param: 'Preferred Currency', val: query.currency },
    { param: 'Requested Free Days (D&D)', val: query.freeDaysRequested },
    { param: 'Include Origin/Dest Local Charges', val: query.includeLocalCharges ? 'Yes' : 'No' },
    { param: 'Exported At', val: new Date().toISOString() },
  ]);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function buildTariffTemplateWorkbook(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Carrier Contract Rates');

  sheet.columns = [
    { header: 'carrierId', key: 'carrierId', width: 16 },
    { header: 'originCode', key: 'originCode', width: 13 },
    { header: 'destinationCode', key: 'destinationCode', width: 15 },
    { header: 'containerSize', key: 'containerSize', width: 14 },
    { header: 'serviceType', key: 'serviceType', width: 16 },
    { header: 'currency', key: 'currency', width: 10 },
    { header: 'baseOceanFreight', key: 'baseOceanFreight', width: 17 },
    { header: 'bafFuel', key: 'bafFuel', width: 11 },
    { header: 'lssLowSulfur', key: 'lssLowSulfur', width: 13 },
    { header: 'originThc', key: 'originThc', width: 12 },
    { header: 'destinationThc', key: 'destinationThc', width: 15 },
    { header: 'docFee', key: 'docFee', width: 10 },
    { header: 'sealFee', key: 'sealFee', width: 10 },
    { header: 'extraSurcharges', key: 'extraSurcharges', width: 16 },
    { header: 'transitDays', key: 'transitDays', width: 12 },
    { header: 'freeDays', key: 'freeDays', width: 10 },
    { header: 'validUntil', key: 'validUntil', width: 13 },
    { header: 'notes', key: 'notes', width: 32 },
  ];

  sheet.getRow(1).font = { bold: true };
  const guide = workbook.addWorksheet('Valid Carrier & Port Codes');
  guide.columns = [
    { header: 'carrierId', key: 'carrierId', width: 16 },
    { header: 'Carrier Name', key: 'carrierName', width: 30 },
    { header: 'Valid Container Sizes', key: 'containers', width: 46 },
  ];
  guide.getRow(1).font = { bold: true };
  CARRIER_REGISTRY.forEach((c, index) => {
    guide.addRow({
      carrierId: c.carrierId,
      carrierName: c.carrierName,
      containers:
        index === 0
          ? '20GP, 40GP, 40HC, 45HC, 20RF, 40RF, 20OT, 40OT, 20FR, 40FR'
          : '',
    });
  });

  const buf = await workbook.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function parseImportedTariffBuffer(
  fileBuffer: Buffer,
  fileName: string
): Promise<ContractTariffRow[]> {
  const lower = fileName.toLowerCase();
  const rows: ContractTariffRow[] = [];

  if (lower.endsWith('.csv')) {
    const text = fileBuffer.toString('utf8');
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.trim());
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const record: Record<string, string> = {};
      headers.forEach((h, idx) => {
        record[h] = cols[idx] ?? '';
      });
      const parsed = mapRecordToTariff(record, i);
      if (parsed) rows.push(parsed);
    }
    return rows;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(fileBuffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell((cell, colNumber) => {
    headers[colNumber] = String(cell.value ?? '').trim();
  });

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: Record<string, string> = {};
    row.eachCell((cell, colNumber) => {
      const key = headers[colNumber];
      if (key) {
        record[key] = String(cell.value ?? '').trim();
      }
    });
    const parsed = mapRecordToTariff(record, rowNumber);
    if (parsed) rows.push(parsed);
  });

  return rows;
}

function mapRecordToTariff(
  record: Record<string, string>,
  rowIndex: number
): ContractTariffRow | null {
  const rawCarrier = record.carrierId || record.carrier || record.Carrier || '';
  const carrierId = resolveCarrierId(rawCarrier);
  if (!carrierId) return null;

  const meta = CARRIER_REGISTRY.find((c) => c.carrierId === carrierId)!;
  const originCode = (record.originCode || record.origin || '').trim().toUpperCase();
  const destinationCode = (record.destinationCode || record.destination || '')
    .trim()
    .toUpperCase();
  const containerRaw = (record.containerSize || record.container || '40HC')
    .trim()
    .toUpperCase();

  if (!originCode || !destinationCode || !VALID_CONTAINERS.has(containerRaw)) {
    return null;
  }

  const currencyRaw = (record.currency || 'USD').trim().toUpperCase();
  const currency: CurrencyCode = VALID_CURRENCIES.has(currencyRaw)
    ? (currencyRaw as CurrencyCode)
    : 'USD';

  const toNum = (v: string | undefined) => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  return {
    id: `tariff-${carrierId}-${originCode}-${destinationCode}-${containerRaw}-${rowIndex}-${Date.now()}`,
    carrierId,
    carrierName: meta.carrierName,
    originCode,
    destinationCode,
    containerSize: containerRaw as ContainerSize,
    serviceType: (record.serviceType || 'Direct').trim(),
    currency,
    baseOceanFreight: toNum(record.baseOceanFreight),
    bafFuel: toNum(record.bafFuel),
    lssLowSulfur: toNum(record.lssLowSulfur),
    originThc: toNum(record.originThc),
    destinationThc: toNum(record.destinationThc),
    docFee: toNum(record.docFee),
    sealFee: toNum(record.sealFee),
    extraSurcharges: toNum(record.extraSurcharges),
    transitDays: record.transitDays ? toNum(record.transitDays) : null,
    freeDays: record.freeDays ? toNum(record.freeDays) : null,
    validUntil: (record.validUntil || '').trim(),
    notes: (record.notes || '').trim() || undefined,
  };
}
