import { Destination } from './types';

export const DEPARTURE_CITIES = [
  { name: '北京', lat: 39.9042, lng: 116.4074 },
  { name: '上海', lat: 31.2304, lng: 121.4737 },
  { name: '广州', lat: 23.1291, lng: 113.2644 },
  { name: '深圳', lat: 22.5431, lng: 114.0579 },
  { name: '成都', lat: 30.5728, lng: 104.0668 },
  { name: '杭州', lat: 30.2741, lng: 120.1551 },
  { name: '西安', lat: 34.3416, lng: 108.9398 },
];

export interface DetailedCityInfo {
  name: string;
  lat: number;
  lng: number;
  province?: string;
  country: string;
}
