export interface Spot {
  name: string;
  desc: string;
}

export interface Destination {
  id: string;
  name: string;
  engName: string;
  country: string;
  province?: string;
  lat: number;         // Decimal degrees, positive for North, negative for South
  lng: number;         // Decimal degrees, positive for East, negative for West
  desc: string;
  budgetLevel: '¥' | '¥¥' | '¥¥¥';
  averageCost: number; // in元 per person
  visaType: '免签' | '落地签' | '电子签' | '需签证';
  tags: string[];
  topSpots: Spot[];
  topFoods: string[];
  bestSeason: string;
  bestSeasonIcon: string;
  bestSeasonMonths: number[]; // e.g., [3,4,5] is Spring, etc.
  seasonalTip: string;
  timeZoneOffset: number;     // offset relative to Beijing (UTC+8)
  dangerLevel: number;        // 0 = safe, 1 = hazardous (must be filtered out)
  rating: number;             // comfort/vibe rating out of 5
}

export interface FilterState {
  budget: 'all' | '¥' | '¥¥' | '¥¥¥' | 'custom';
  customBudgetMin: number;
  customBudgetMax: number;
  visa: string;        // 'all', '免签', '落地签', '电子签', '需签证'
  scope: 'all' | 'domestic' | 'international'; // 完全随缘 | 只在国内 | 放眼世界
  province: string;    // Selected province in China, e.g., '云南', '新疆', '四川', 'all'
  daysType: '1-3' | '4-7' | '8-14' | 'custom';
  customDays: number;
  selectedTags: string[]; // multi-select emotional tags
  selectedCountry?: string;
  selectedProvince?: string;
  selectedCity?: string;
}

export interface HistoryItem {
  id: string;
  destination: Destination;
  rolledAt: string;    // iso timestamp
  departureCity: string;
  distance: number;    // dynamic calculated distance in km
}

export interface DepartureCity {
  name: string;
  lat: number;
  lng: number;
  isCustom?: boolean;
}

