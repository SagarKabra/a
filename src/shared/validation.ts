import type { ShipmentQuery } from './types.ts';

export function validateShipmentQuery(body: unknown): ShipmentQuery | null {
  if (!body || typeof body !== 'object') return null;
  const q = body as Record<string, unknown>;
  const originCode = String(q.originCode ?? '').trim().toUpperCase();
  const destinationCode = String(q.destinationCode ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(originCode) || !/^[A-Z0-9]{4,8}$/.test(destinationCode)) {
    return null;
  }
  const quantity = Math.max(1, Math.min(100, Number(q.quantity ?? 1) || 1));
  const grossWeightKg = Math.max(
    100,
    Math.min(50000, Number(q.grossWeightKg ?? 18000) || 18000)
  );
  const freeDaysRequested = Math.max(
    0,
    Math.min(60, Number(q.freeDaysRequested ?? 7) || 7)
  );

  return {
    originCode,
    originName: String(q.originName ?? originCode).slice(0, 80),
    destinationCode,
    destinationName: String(q.destinationName ?? destinationCode).slice(0, 80),
    serviceTerm: (['CY-CY', 'DOOR-CY', 'CY-DOOR', 'DOOR-DOOR'].includes(
      String(q.serviceTerm)
    )
      ? q.serviceTerm
      : 'CY-CY') as ShipmentQuery['serviceTerm'],
    incoterm: (['FOB', 'CIF', 'CFR', 'EXW', 'FCA', 'DAP', 'DDP'].includes(
      String(q.incoterm)
    )
      ? q.incoterm
      : 'FOB') as ShipmentQuery['incoterm'],
    containerSize: ([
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
    ].includes(String(q.containerSize))
      ? q.containerSize
      : '40HC') as ShipmentQuery['containerSize'],
    quantity,
    grossWeightKg,
    cargoNature: (['GENERAL', 'REEFER', 'HAZARDOUS', 'OOG'].includes(
      String(q.cargoNature)
    )
      ? q.cargoNature
      : 'GENERAL') as ShipmentQuery['cargoNature'],
    imoClass: q.imoClass ? String(q.imoClass).slice(0, 20) : undefined,
    unNumber: q.unNumber ? String(q.unNumber).slice(0, 20) : undefined,
    reeferTempC: q.reeferTempC !== undefined ? Number(q.reeferTempC) : undefined,
    hsCode: q.hsCode ? String(q.hsCode).slice(0, 20) : undefined,
    commodity: q.commodity ? String(q.commodity).slice(0, 80) : undefined,
    readyDate: /^\d{4}-\d{2}-\d{2}$/.test(String(q.readyDate ?? ''))
      ? String(q.readyDate)
      : new Date().toISOString().slice(0, 10),
    currency: (['USD', 'EUR', 'INR', 'GBP'].includes(String(q.currency))
      ? q.currency
      : 'USD') as ShipmentQuery['currency'],
    freeDaysRequested,
    includeLocalCharges: Boolean(q.includeLocalCharges ?? true),
  };
}
