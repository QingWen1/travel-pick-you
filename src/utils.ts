import { Destination } from './types';

/**
 * Calculates the great-circle distance between two points on the Earth's surface
 * using the Haversine formula. Returns distance in kilometers.
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's mean radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Normalizes global latitude and longitude to coordinate positions on a custom SVG map grid.
 * We apply a slightly adjusted Miller/Equirectangular projection to make it highly visual.
 */
export function projectCoordinates(
  lat: number,
  lng: number,
  width: number,
  height: number
): { x: number; y: number } {
  // Longitude maps linearly from [-180, 180] to [0, width]
  // We apply a slight padding so markers don't clip at edges
  const paddingX = width * 0.08;
  const usableWidth = width - 2 * paddingX;
  const x = paddingX + ((lng + 180) * (usableWidth / 360));

  // Latitude projection: we use a Mercator-like compression so polar areas don't look distorted
  // and center nicely in the visual canvas.
  const paddingY = height * 0.12;
  const usableHeight = height - 2 * paddingY;
  
  // Standard latitude is [-90, 90] but population is mainly [-60, 75]
  // Let's normalize safely
  const latMin = -55;
  const latMax = 75;
  const latRange = latMax - latMin;
  
  // Clamp latitude to our map view range
  const clampedLat = Math.max(latMin, Math.min(latMax, lat));
  
  // Calculate relative y position (0 as latMax, 1 as latMin)
  const pctY = (latMax - clampedLat) / latRange;
  const y = paddingY + (pctY * usableHeight);

  return { x, y };
}

/**
 * Formats timezone relative to current time and offset
 */
export function getLocalDateTimeString(offsetHours: number): {
  timeStr: string;
  diffStr: string;
} {
  // Get current local time
  const now = new Date();
  
  // Calculate Target date based on difference from Beijing's UTC+8 offset.
  // offsetHours represents offset relative to Beijing
  const totalOffsetMs = offsetHours * 60 * 60 * 1000;
  const targetDate = new Date(now.getTime() + totalOffsetMs);

  const hours = String(targetDate.getUTCHours() + 8 + offsetHours + 24 % 24).padStart(2, '0');
  
  // Safer to use direct calculation
  // Let's get UTC time and add offset
  const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
  // UTC+8 is target reference. Destination is UTC + 8 + offsetHours
  const destTime = new Date(utcMs + ((8 + offsetHours) * 3600000));
  
  const formattedTime = destTime.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  let diffStr = '';
  if (offsetHours === 0) {
    diffStr = '无时差 (北京时间)';
  } else if (offsetHours > 0) {
    diffStr = `比国内快 ${offsetHours} 小时`;
  } else {
    diffStr = `比国内慢 ${Math.abs(offsetHours)} 小时`;
  }

  return {
    timeStr: formattedTime,
    diffStr
  };
}

/**
 * Checks if current month is matching target destination's best months
 */
export function isCurrentSeasonBest(bestMonths: number[]): boolean {
  if (!bestMonths || bestMonths.length === 0) return false;
  const currentMonth = new Date().getMonth() + 1; // 1-12
  return bestMonths.includes(currentMonth);
}
