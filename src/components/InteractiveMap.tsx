import React, { useState, useEffect, useRef } from 'react';
import { Destination } from '../types';
import { calculateHaversineDistance } from '../utils';
import { Compass, Globe, Plus, Minus, RotateCcw, Hand } from 'lucide-react';

interface InteractiveMapProps {
  destinations: Destination[];
  selectedDest: Destination | null;
  isRolling: boolean;
  activeRollId: string | null;
  onSelectDest: (dest: Destination) => void;
  departureCity: { name: string; lat: number; lng: number };
  isLoggedIn: boolean;
}

// Generate intermediate Bezier curve coordinates for flight paths
function getBezierPoints(
  p1: [number, number],
  p2: [number, number],
  pointsCount = 40
): [number, number][] {
  const points: [number, number][] = [];
  const startLat = p1[0];
  const startLng = p1[1];
  const endLat = p2[0];
  const endLng = p2[1];

  const midLat = (startLat + endLat) / 2;
  const midLng = (startLng + endLng) / 2;

  const dLat = endLat - startLat;
  const dLng = endLng - startLng;
  const dist = Math.sqrt(dLat * dLat + dLng * dLng);

  // Perpendicular offset for organic curvature
  const offsetLat = -dLng * 0.12;
  const offsetLng = dLat * 0.12 + dist * 0.06;

  const controlLat = midLat + offsetLat;
  const controlLng = midLng + offsetLng;

  for (let i = 0; i <= pointsCount; i++) {
    const t = i / pointsCount;
    // Quadratic bezier formula
    const lat = (1 - t) * (1 - t) * startLat + 2 * (1 - t) * t * controlLat + t * t * endLat;
    const lng = (1 - t) * (1 - t) * startLng + 2 * (1 - t) * t * controlLng + t * t * endLng;
    points.push([lat, lng]);
  }
  return points;
}

export default function InteractiveMap({
  destinations,
  selectedDest,
  isRolling,
  activeRollId,
  onSelectDest,
  departureCity,
  isLoggedIn,
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapDivRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersGroupRef = useRef<any>(null);
  const flightPathRef = useRef<any>(null);

  // Visual status trackers
  const [currentZoom, setCurrentZoom] = useState<number>(3.0);
  const [dbIsReady, setDbIsReady] = useState(false);

  // 1. Map Initialization
  useEffect(() => {
    if (!mapDivRef.current || mapInstanceRef.current) return;

    const L = (window as any).L;
    if (!L) {
      // Small interval polling fallback if CDN script loaded asynchronously
      const interval = setInterval(() => {
        if ((window as any).L) {
          clearInterval(interval);
          initLeaflet();
        }
      }, 100);
      return () => clearInterval(interval);
    } else {
      initLeaflet();
    }

    function initLeaflet() {
      const Leaflet = (window as any).L;
      if (!Leaflet || mapInstanceRef.current) return;

      const map = Leaflet.map(mapDivRef.current, {
        zoomControl: false, 
        attributionControl: false,
        scrollWheelZoom: true,
        dragging: true,
        doubleClickZoom: true,
        worldCopyJump: true,
        maxBounds: [[-85, -180], [85, 180]],
      }).setView([departureCity.lat, departureCity.lng], 3);

      // Light, high-elegance CartoDB Positron desaturated tiles
      Leaflet.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 18,
        minZoom: 2,
      }).addTo(map);

      mapInstanceRef.current = map;
      setDbIsReady(true);

      // Listen for zoom changes to sync telemetry hud
      map.on('zoomend', () => {
        setCurrentZoom(map.getZoom());
      });

      // Force instant refit
      setTimeout(() => {
        map.invalidateSize();
      }, 150);
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        setDbIsReady(false);
      }
    };
  }, []);

  // 2. Observe container size and auto invalidate
  useEffect(() => {
    if (!containerRef.current) return;
    const resizeObserver = new ResizeObserver(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    });
    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  // 3. Keep markers and popup states perfectly in sync
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !dbIsReady) return;
    const L = (window as any).L;
    if (!L) return;

    // Remove old markers layer
    if (markersGroupRef.current) {
      map.removeLayer(markersGroupRef.current);
    }

    const group = L.layerGroup().addTo(map);
    markersGroupRef.current = group;

    // A. Add Departure Marker
    const depHtml = `
      <div class="relative flex items-center justify-center" style="width: 24px; height: 24px;">
        <div class="absolute w-6 h-6 rounded-full bg-[#e0e5ec] shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] flex items-center justify-center">
          <div class="w-3 h-3 rounded-full bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.7)] animate-pulse"></div>
        </div>
      </div>
    `;
    const depIcon = L.divIcon({
      html: depHtml,
      className: 'custom-neumorphic-marker',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });

    const depMarker = L.marker([departureCity.lat, departureCity.lng], { icon: depIcon }).addTo(group);
    depMarker.bindTooltip(`始发：${departureCity.name}`, {
      permanent: true,
      direction: 'top',
      className: 'custom-neat-tooltip',
      offset: [0, -12],
    });

    // B. Add Destination Beacons with strict custom visual specification (Micro high-contrast Neumorphic beacons)
    destinations.forEach((dest) => {
      if (dest.dangerLevel > 0) return; // skip dangerous locations for safe travelers

      const isSelected = selectedDest?.id === dest.id;
      const isRollingActive = activeRollId === dest.id;

      let beaconHtml = '';
      let iconDimension = 24;

      if (isRollingActive) {
        // High visibility orange rolling node
        beaconHtml = `
          <div class="relative flex items-center justify-center" style="width: 24px; height: 24px;">
            <div class="absolute w-6 h-6 rounded-full bg-amber-500 shadow-[4px_4px_8px_#b8bcc2,-4px_-4px_8px_#ffffff] flex items-center justify-center animate-ping"></div>
            <div class="absolute w-4 h-4 rounded-full bg-amber-600 border-2 border-white shadow-md"></div>
          </div>
        `;
      } else if (isSelected && !isRolling) {
        // Soft Neumorphism emerald lock beacon
        beaconHtml = `
          <div class="relative flex items-center justify-center" style="width: 32px; height: 32px;">
            <div class="absolute w-8 h-8 rounded-full bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff,inset_1px_1px_2px_#ffffff] flex items-center justify-center">
              <div class="w-3.5 h-3.5 rounded-full bg-emerald-500 shadow-[0_0_10px_#10b981]"></div>
            </div>
          </div>
        `;
        iconDimension = 32;
      } else {
        // Elegant minimal gray micro-node
        beaconHtml = `
          <div class="relative flex items-center justify-center group" style="width: 20px; height: 20px;">
            <div class="absolute w-4 h-4 rounded-full bg-[#e0e5ec] shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff,inset_0.5px_0.5px_1px_#ffffff] flex items-center justify-center transition-all hover:scale-120">
              <div class="w-1.5 h-1.5 rounded-full bg-gray-400 group-hover:bg-emerald-500 transition-colors duration-200"></div>
            </div>
          </div>
        `;
        iconDimension = 20;
      }

      const customIcon = L.divIcon({
        html: beaconHtml,
        className: 'custom-neumorphic-marker',
        iconSize: [iconDimension, iconDimension],
        iconAnchor: [iconDimension / 2, iconDimension / 2],
      });

      const m = L.marker([dest.lat, dest.lng], { icon: customIcon }).addTo(group);

      // Create high elegance info popup window with inner neumorphic shadows
      const popupHtml = `
        <div class="p-4 bg-[#e0e5ec] text-gray-800 rounded-2xl shadow-[inset_4px_4px_8px_#b8bcc2,inset_-4px_-4px_8px_#ffffff] border border-white/40 font-sans min-w-[150px] pointer-events-none select-none">
          <h4 class="font-bold text-xs uppercase tracking-tight text-gray-800 flex items-center gap-1.5 leading-none">
            🚀 ${dest.name}
          </h4>
          <div class="text-[10px] text-gray-500 mt-2 space-y-1">
            <div>📍 国家/地区：${dest.country}</div>
            <div>⏳ 推荐佳期：${dest.bestSeason}</div>
            <div class="flex items-center gap-1 mt-1.5 flex-wrap">
              <span class="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[8px] font-bold">${dest.visaType}</span>
              <span class="px-1.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[8px] font-bold">${dest.budgetLevel}</span>
              <span class="px-1.5 py-0.5 rounded-md bg-white text-yellow-600 text-[8px] font-bold">★ ${dest.rating} 分</span>
            </div>
          </div>
        </div>
      `;

      m.bindPopup(popupHtml, {
        className: 'custom-neumorphic-popup',
        closeButton: false,
        offset: [0, -6],
      });

      // Bind interactions
      m.on('click', () => {
        if (!isRolling) {
          onSelectDest(dest);
        }
      });

      // Automatically pop open if strictly confirmed selected
      if (isSelected && !isRolling) {
        setTimeout(() => {
          m.openPopup();
        }, 300);
      }
    });

  }, [destinations, selectedDest, activeRollId, isRolling, departureCity, dbIsReady]);

  // 4. Handle Flight Arc paths & Camera movement flyTo rules
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !dbIsReady) return;
    const L = (window as any).L;
    if (!L) return;

    // Clean previous curves
    if (flightPathRef.current) {
      map.removeLayer(flightPathRef.current);
      flightPathRef.current = null;
    }

    if (selectedDest && !isRolling) {
      // Create and plot beautiful Bezier Flight arc
      const pts = getBezierPoints(
        [departureCity.lat, departureCity.lng],
        [selectedDest.lat, selectedDest.lng]
      );

      const flightPolyline = L.polyline(pts, {
        color: '#10b981',
        weight: 3.2,
        opacity: 0.82,
        className: 'animated-flight-path',
      }).addTo(map);

      flightPathRef.current = flightPolyline;

      // Silk-Panning kamera rules: center on route midpoint, set adaptively responsive zoom
      const midLat = (departureCity.lat + selectedDest.lat) / 2;
      const midLng = (departureCity.lng + selectedDest.lng) / 2;

      const dist = calculateHaversineDistance(
        departureCity.lat,
        departureCity.lng,
        selectedDest.lat,
        selectedDest.lng
      );

      let targetZoom = 5;
      if (dist > 8000) targetZoom = 3;
      else if (dist > 5000) targetZoom = 4;
      else if (dist > 3000) targetZoom = 5;
      else if (dist > 1000) targetZoom = 6;
      else targetZoom = 7;

      map.flyTo([midLat, midLng], targetZoom, {
        animate: true,
        duration: 2.8,
        easeLinearity: 0.22,
      });
    }

  }, [selectedDest, isRolling, departureCity, dbIsReady]);

  // Global pull back camera only once when starting rolling
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !dbIsReady) return;

    if (isRolling) {
      // Zoom out to global overview during rolling to show all active blinking markers
      map.flyTo([departureCity.lat, departureCity.lng], 3.2, {
        animate: true,
        duration: 1.8,
      });
    }
  }, [isRolling, departureCity, dbIsReady]);

  // Right circular physical control button overrides
  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  const handleResetCamera = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([departureCity.lat, departureCity.lng], 3.2, {
        animate: true,
        duration: 1.8,
      });
    }
  };

  return (
    <div
      ref={containerRef}
      id="map-viewport-container"
      className="relative w-full h-[300px] md:h-[400px] lg:h-[460px] rounded-3xl bg-[#e0e5ec] shadow-[inset_6px_6px_12px_#b8bcc2,inset_-6px_-6px_12px_#ffffff] overflow-hidden group select-none transition-all duration-300 border border-white/10"
    >
      {/* 2. Neumorphic physical vertical zoom rail controls (Floating on the right side) */}
      <div className={`absolute right-2 md:right-4 top-1/2 -track-y-1/2 -translate-y-1/2 z-[400] ${isLoggedIn ? 'flex' : 'hidden'} flex-col gap-2 md:gap-3.5`}>
        <button
          type="button"
          onClick={handleZoomIn}
          className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] md:shadow-[5px_5px_10px_#b8bcc2,-5px_-5px_10px_#ffffff] hover:shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] active:shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] flex items-center justify-center text-gray-650 hover:text-emerald-700 hover:scale-105 active:scale-90 transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
          title="放大地图"
        >
          <Plus className="w-3.5 h-3.5 md:w-4.5 md:h-4.5" />
        </button>

        <button
          type="button"
          onClick={handleZoomOut}
          className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] md:shadow-[5px_5px_10px_#b8bcc2,-5px_-5px_10px_#ffffff] hover:shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] active:shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] flex items-center justify-center text-gray-650 hover:text-emerald-700 hover:scale-105 active:scale-90 transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
          title="缩小地图"
        >
          <Minus className="w-3.5 h-3.5 md:w-4.5 md:h-4.5" />
        </button>

        <button
          type="button"
          onClick={handleResetCamera}
          className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] md:shadow-[5px_5px_10px_#b8bcc2,-5px_-5px_10px_#ffffff] hover:shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] active:shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] flex items-center justify-center text-gray-450 hover:text-blue-600 hover:scale-105 active:scale-90 transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
          title="复位始发城市"
        >
          <RotateCcw className="w-3.5 h-3.5 md:w-4 md:h-4" />
        </button>
      </div>

      {/* 3. Pure Leaflet Map Container Mount Element */}
      <div
        ref={mapDivRef}
        className="w-full h-full z-10"
      />

      {/* 4. Ground-level route HUD distance calculation overlay (floating at bottom right smoothly) */}
      {selectedDest && !isRolling && isLoggedIn && (
        <div className="absolute bottom-3 right-4 z-[400] pointer-events-none text-[10px] text-gray-500 font-mono">
          <div className="bg-[#e0e5ec]/80 backdrop-blur-md px-3.5 py-2 rounded-xl shadow-sm text-emerald-800 font-medium font-sans border border-white/20">
            预计直线航距约{' '}
            <span className="font-mono text-emerald-600 font-black text-xs">
              {calculateHaversineDistance(
                departureCity.lat,
                departureCity.lng,
                selectedDest.lat,
                selectedDest.lng
              )}
            </span>{' '}
            公里
          </div>
        </div>
      )}
    </div>
  );
}
