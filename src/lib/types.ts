// クライアントコンポーネントから安全に参照できる型定義（APIレスポンスと対応）

export type GeocodeResult = {
  lat: number;
  lng: number;
  displayName: string;
};

export type CampSite = {
  id: string;
  name: string;
  prefecture: string | null;
  address: string | null;
  lat: number;
  lng: number;
  pricePerNight: number | null;
  sitePriceAutoYen: number | null;
  sitePriceFreeYen: number | null;
  entranceFee: number | null;
  parkingFee: number | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  dayCampPrice: number | null;
  dayCampHours: string | null;
  feeNotes: string | null;
  feeScrapedAt: string | null;
  napCampRating: number | null;
  napCampReviewCount: number | null;
  verifiedTollYen: number | null;
  verifiedDistanceKm: number | null;
  verifiedDurationMinutes: number | null;
  verifiedRouteLabel: string | null;
  verifiedFromIcName: string | null;
  verifiedToIcName: string | null;
  verifiedAt: string | null;
  website: string | null;
  phone: string | null;
  description: string | null;
  tags: string | null;
  createdAt: string;
  updatedAt: string;
};

export type IcMaster = {
  id: string;
  name: string;
  routeName: string;
  lat: number;
  lng: number;
};

export type TollIcInfo = {
  id: string;
  name: string;
  routeName: string;
  distanceFromPointKm: number;
  routeIndex?: number;
};

export type TollCalcSource =
  | "master"
  | "fallback-distance"
  | "no-highway"
  | "no-ic-found";

export type TollCalcResult = {
  tollYen: number;
  useHighway: boolean;
  fromIc: TollIcInfo | null;
  toIc: TollIcInfo | null;
  source: TollCalcSource;
  basis: string;
};

export type RouteResult = {
  distanceKm: number;
  durationMinutes: number;
  geometry: [number, number][];
};

export type WeathernewsDayCard = {
  label: string;
  dateLabel: string;
  statusText: string;
  iconUrl: string;
  highC: number | null;
  lowC: number | null;
  precipProbAmPercent: number | null;
  precipProbPmPercent: number | null;
};

export type WeathernewsWeekDay = {
  day: string;
  dow: string;
  iconUrl: string;
  highC: number | null;
  lowC: number | null;
  rainMm: number | null;
};

export type WeathernewsHour = {
  dateLabel: string;
  hour: string;
  iconUrl: string;
  rainMm: number | null;
  tempC: number | null;
  windSpeedMs: number | null;
  windIconUrl: string | null;
};

export type WeathernewsResult = {
  locationName: string;
  sourceUrl: string;
  cards: WeathernewsDayCard[];
  week: WeathernewsWeekDay[];
  hourly: WeathernewsHour[];
};

export type VerifiedRouteInfo = {
  tollYenRoundTrip: number;
  distanceKm: number;
  durationMinutes: number | null;
  routeLabel: string;
  fromIcName: string;
  toIcName: string;
  verifiedAt: string;
};

export type TripPlan = {
  campSiteId: string;
  origin: { lat: number; lng: number };
  route: RouteResult;
  toll: TollCalcResult;
  fuelCostYen: number;
  totalCostYen: number;
  calculatedAt: string;
  /** ドラぷらで検証・登録済みのルートがある場合、そのデータで上書き表示されている */
  verified: VerifiedRouteInfo | null;
};

export type Settings = {
  id: number;
  homeName: string;
  homeAddress: string;
  homeLat: number;
  homeLng: number;
  fuelEfficiency: number;
  fuelPrice: number;
  updatedAt: string;
};

export type VisitLog = {
  id: string;
  campSiteId: string;
  visitDate: string;
  nights: number;
  totalCost: number | null;
  tollCost: number | null;
  fuelCost: number | null;
  weatherNote: string | null;
  rating: number | null;
  notes: string | null;
  createdAt: string;
};

export type Memo = {
  id: string;
  campSiteId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type ChecklistItem = {
  id: string;
  checklistId: string;
  label: string;
  checked: boolean;
  sortOrder: number;
};

export type Checklist = {
  id: string;
  campSiteId: string | null;
  name: string;
  items: ChecklistItem[];
  createdAt: string;
};

export type CampSiteDetailData = CampSite & {
  memos: Memo[];
  logs: VisitLog[];
  checklists: Checklist[];
};

export type DriveplazaRoute = {
  routeLabel: string;
  normalFareYen: number | null;
  etcFareYen: number | null;
  etc2FareYen: number | null;
  durationMinutes: number | null;
  distanceKm: number | null;
};

export type DriveplazaResult =
  | { ok: true; startIc: string; arriveIc: string; routes: DriveplazaRoute[]; sourceUrl: string }
  | { ok: false; message: string; sourceUrl: string };
