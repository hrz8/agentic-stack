export type MabApiErrorDetail = {
  code: number;
  message: string;
  details?: {
    fields?: Array<string | Record<string, string>>;
  };
};

export type MabApiWarning = {
  code: number;
  message: string;
  details?: unknown;
};

export type MabApiEnvelope<T> = {
  data: T;
  errors?: MabApiErrorDetail[];
  warnings?: MabApiWarning[];
};

export type MoneyAmount = {
  currencyCode: string;
  amount: number;
};

export type PriceTax = {
  code?: string;
  value: number;
  currencyCode: string;
};

export type PriceBreakdown = {
  original: MoneyAmount;
  discount?: MoneyAmount;
  base: number;
  total: number;
  taxes: PriceTax[];
  totalTaxes: number;
};

export type PassengerTypeCode = 'ADT' | 'CHD' | 'INF';
export type FlowCode = 'Revenue' | 'Award' | 'Upgrade';

export type ItinerarySegment = {
  originLocationCode: string;
  destinationLocationCode: string;
  departureDate: string;
  isRequestedBound: boolean;
};

export type TravelerRequest = {
  passengerTypeCode: PassengerTypeCode;
};

export type FlightSearchBody = {
  commercialFareFamilies: string[];
  itineraries: ItinerarySegment[];
  selectedBoundId?: string;
  flowCode?: FlowCode;
  travelers: TravelerRequest[];
};
