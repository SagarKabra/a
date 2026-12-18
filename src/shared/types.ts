export type ContainerSize =
  | '20GP'
  | '40GP'
  | '40HC'
  | '45HC'
  | '20RF'
  | '40RF'
  | '20OT'
  | '40OT'
  | '20FR'
  | '40FR';

export type CargoNature = 'GENERAL' | 'REEFER' | 'HAZARDOUS' | 'OOG';

export type ServiceTerm = 'CY-CY' | 'DOOR-CY' | 'CY-DOOR' | 'DOOR-DOOR';

export type Incoterm = 'FOB' | 'CIF' | 'CFR' | 'EXW' | 'FCA' | 'DAP' | 'DDP';

export type CurrencyCode = 'USD' | 'EUR' | 'INR' | 'GBP';

export type CarrierId =
  | 'maersk'
  | 'hlag'
  | 'cma'
  | 'msc'
  | 'evergreen'
  | 'one'
  | 'onego'
  | 'wanhai'
  | 'cosco';

export interface ShipmentQuery {
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  serviceTerm: ServiceTerm;
  incoterm: Incoterm;
  containerSize: ContainerSize;
  quantity: number;
  grossWeightKg: number;
  cargoNature: CargoNature;
  imoClass?: string;
  unNumber?: string;
  reeferTempC?: number;
  hsCode?: string;
  commodity?: string;
  readyDate: string;
  currency: CurrencyCode;
  freeDaysRequested: number;
  includeLocalCharges: boolean;
}

export interface ContractTariffRow {
  id: string;
  carrierId: CarrierId;
  carrierName: string;
  originCode: string;
  destinationCode: string;
  containerSize: ContainerSize;
  serviceType: string;
  currency: CurrencyCode;
  baseOceanFreight: number;
  bafFuel: number;
  lssLowSulfur: number;
  originThc: number;
  destinationThc: number;
  docFee: number;
  sealFee: number;
  extraSurcharges: number;
  transitDays: number | null;
  freeDays: number | null;
  validUntil: string;
  notes?: string;
}

export type QuoteSourceStatus =
  | 'live_api'
  | 'contract_sheet'
  | 'credentials_needed'
  | 'portal_quote_only'
  | 'api_error';

export interface SurchargeBreakdown {
  baseOceanFreight: number | null;
  bafFuel: number | null;
  lssLowSulfur: number | null;
  originThc: number | null;
  destinationThc: number | null;
  docFee: number | null;
  sealFee: number | null;
  specialCargoFee: number | null;
}

export interface CarrierRateResult {
  carrierId: CarrierId;
  carrierName: string;
  carrierCode: string;
  rateStatus: QuoteSourceStatus;
  sourceLabel: string;
  serviceLoop: string;
  originCode: string;
  destinationCode: string;
  containerSize: ContainerSize;
  quantity: number;
  currency: CurrencyCode;
  originalCurrency?: CurrencyCode;
  originalTotal?: number | null;
  fxRateApplied?: number;
  breakdown: SurchargeBreakdown;
  totalPerContainer: number | null;
  totalShipmentCost: number | null;
  transitDays: number | null;
  freeDaysDemurrage: number | null;
  validUntil: string | null;
  bookingUrl: string;
  devPortalUrl: string;
  diagnosticMessage?: string;
}

export interface FxRatesSnapshot {
  base: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  source: 'frankfurter_live' | 'cached_fallback';
  updatedAt: string;
}

export interface CarrierConnectorStatus {
  carrierId: CarrierId;
  carrierName: string;
  carrierCode: string;
  supportsDirectRateApi: boolean;
  apiAuthMethod: string;
  configured: boolean;
  credentialSource: 'env' | 'session' | 'none';
  devPortalUrl: string;
  bookingUrl: string;
  capabilitiesSummary: string;
  notes: string;
}

export interface PortOption {
  code: string;
  name: string;
  country: string;
  region?: string;
}
