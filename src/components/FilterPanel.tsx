import React, { useState, useEffect } from 'react';
import { FilterState, Destination, DepartureCity } from '../types';
import { DEPARTURE_CITIES } from '../destinationsData';
import { MapPin, DollarSign, Calendar, Compass, Shield, Sliders, Layers, Search } from 'lucide-react';
import { supabase } from '../supabase';

interface FilterPanelProps {
  filter: FilterState;
  onChangeFilter: (slice: Partial<FilterState>) => void;
  departureCity: { name: string; lat: number; lng: number };
  onSelectDepartureCity: (city: { name: string; lat: number; lng: number }) => void;
  allDestinations: Destination[];
  departureCitiesList: DepartureCity[];
  onAddDepartureCity: (name: string, lat: number, lng: number) => Promise<boolean>;
}

export default function FilterPanel({
  filter,
  onChangeFilter,
  departureCity,
  onSelectDepartureCity,
  allDestinations,
  departureCitiesList,
  onAddDepartureCity,
}: FilterPanelProps) {
  
  // States for departure selection search
  const [searchDepTerm, setSearchDepTerm] = useState('');
  const [showDepDropdown, setShowDepDropdown] = useState(false);

  // States for creating custom departure with osm geocoding (A-loop)
  const [newCityName, setNewCityName] = useState('');
  const [isAddingNewCity, setIsAddingNewCity] = useState(false);
  const [geocodedCoord, setGeocodedCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [geocodeMsg, setGeocodeMsg] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);

  // Auto geocode on city name typing debounce (300ms) or on blur
  useEffect(() => {
    const trimmed = newCityName.trim();
    if (!trimmed) {
      setGeocodedCoord(null);
      setGeocodeMsg('');
      return;
    }

    const delayDebounceFn = setTimeout(() => {
      triggerGeocoding(trimmed);
    }, 450);

    return () => clearTimeout(delayDebounceFn);
  }, [newCityName]);

  const triggerGeocoding = async (query: string) => {
    if (!query) return;
    setIsGeocoding(true);
    setGeocodeMsg('🔍 正在智能感知标准物理定位...');
    try {
      const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=json&accept-language=zh&q=${encodeURIComponent(query)}`, {
        headers: {
          'User-Agent': 'TravelPickYou/1.1 (wenq8872@gmail.com)'
        }
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.length > 0) {
          const first = data[0];
          const lat = parseFloat(first.lat);
          const lng = parseFloat(first.lon);

          // Standardize full location address
          const displayName = first.display_name || '';
          const parts = displayName.split(',').map((p: any) => p.trim());
          const country = parts[parts.length - 1] || '未知';
          const region = parts[parts.length - 3] || parts[parts.length - 2] || '';
          const detail = parts[0] || '';
          
          let friendlyName = country;
          if (region && region !== country) friendlyName += ` · ${region}`;
          if (detail && detail !== region && detail !== country) friendlyName += ` · ${detail}`;

          setGeocodedCoord({ lat, lng });
          setGeocodeMsg(`✨ 智能感知定位：${friendlyName} (坐标已自动锁定)`);
        } else {
          setGeocodedCoord(null);
          setGeocodeMsg('⚠️ 未能检索到契合的国际标准定位，建议微调城市名称 🍃');
        }
      } else {
        throw new Error('OSM Lookup Failed');
      }
    } catch (e) {
      console.warn('OSM looking up coordinates failed:', e);
      setGeocodeMsg('⚠️ 智能自感知卫星连线略有延迟，请直接确认首航港口...');
    } finally {
      setIsGeocoding(false);
    }
  };

  // Combine default departure hubs and global destinations as search candidates
  const searchDepCandidates = [
    ...departureCitiesList,
    ...allDestinations.map(d => ({ name: d.name, lat: d.lat, lng: d.lng }))
  ].filter((item, index, self) =>
    self.findIndex(t => t.name === item.name) === index
  );

  const filteredDepSuggestions = searchDepCandidates.filter(item =>
    item.name.toLowerCase().includes(searchDepTerm.toLowerCase())
  );

  // 1. Dynamic Cascade lists derived directly from Supabase-loaded destinations
  const uniqueCountries = Array.from(new Set(allDestinations.map((d) => d.country))).filter(Boolean);
  
  const currentSelCountry = filter.selectedCountry || 'all';
  const currentSelProvince = filter.selectedProvince || 'all';
  const currentSelCity = filter.selectedCity || 'all';

  // Get unique provinces based on selected country
  const uniqueProvinces = Array.from(
    new Set(
      allDestinations
        .filter((d) => currentSelCountry === 'all' || d.country === currentSelCountry)
        .map((d) => d.province)
    )
  ).filter(Boolean);

  // Get unique cities based on selected country & province
  const uniqueCities = Array.from(
    new Set(
      allDestinations
        .filter((d) => {
          if (filter.scope === 'domestic') {
            return d.country.startsWith('中国') || d.country === '中国大理' || d.country === '中国西藏' || d.country === '中国四川' || d.country === '中国云南' || d.country === '中国新疆' || d.country === '中国福建' || d.country === '中国浙江' || d.country === '中国海南';
          }
          return currentSelCountry === 'all' || d.country === currentSelCountry;
        })
        .filter((d) => currentSelProvince === 'all' || d.province === currentSelProvince)
        .map((d) => d.name)
    )
  ).filter(Boolean);

  // Get unique provinces of domestic destinations dynamically
  const uniqueDomesticProvinces = Array.from(
    new Set(
      allDestinations
        .filter((d) => {
          const isDomestic = d.country.startsWith('中国') || d.country === '中国大理' || d.country === '中国西藏' || d.country === '中国四川' || d.country === '中国云南' || d.country === '中国新疆' || d.country === '中国福建' || d.country === '中国浙江' || d.country === '中国海南';
          return isDomestic;
        })
        .map((d) => d.province)
    )
  ).filter(Boolean);

  const handleCountryCascadeChange = (countryVal: string) => {
    onChangeFilter({
      selectedCountry: countryVal,
      selectedProvince: 'all',
      province: 'all',
      selectedCity: 'all',
    });
  };

  const handleProvinceCascadeChange = (provinceVal: string) => {
    onChangeFilter({
      selectedProvince: provinceVal,
      province: provinceVal, // sync with legacy to keep fully compatible
      selectedCity: 'all',
    });
  };

  const handleCityCascadeChange = (cityVal: string) => {
    onChangeFilter({
      selectedCity: cityVal,
    });
  };

  // Vibe tag default categories
  const defaultCategories = [
    {
      title: '🏞️ 景观维度',
      type: 'landscape',
      tags: ['🏖️海岛度假', '🏔️ 高原秘境', '🌲 森林吸氧', '🇨🇳 江南水乡']
    },
    {
      title: '✨ 体验维度',
      type: 'experience',
      tags: ['🍜 吃货天堂', '🏃 特种兵特训', '🧘 躺平疗愈', '🏛️ 历史古迹']
    },
    {
      title: '🧑‍🤝‍🧑 同行维度',
      type: 'companion',
      tags: ['🐱 单人独行', '👩‍❤️‍👨 情侣蜜月', '👶 治愈亲子']
    }
  ];

  const [categories, setCategories] = useState(defaultCategories);

  useEffect(() => {
    async function loadCloudTags() {
      try {
        const { data, error } = await supabase.from('tpy_tags').select('*').order('id', { ascending: true });
        if (error) {
          console.warn('Failed to load cloud tags, using defaults:', error);
          return;
        }
        if (data && data.length > 0) {
          const landscapeTags = data.filter(t => t.dimension_type === 'landscape').map(t => t.tag_name);
          const experienceTags = data.filter(t => t.dimension_type === 'experience').map(t => t.tag_name);
          const companionTags = data.filter(t => t.dimension_type === 'companion').map(t => t.tag_name);
          
          setCategories([
            {
              title: '🏞️ 景观维度',
              type: 'landscape',
              tags: landscapeTags.length > 0 ? landscapeTags : defaultCategories[0].tags
            },
            {
              title: '✨ 体验维度',
              type: 'experience',
              tags: experienceTags.length > 0 ? experienceTags : defaultCategories[1].tags
            },
            {
              title: '🧑‍🤝‍🧑 同行维度',
              type: 'companion',
              tags: companionTags.length > 0 ? companionTags : defaultCategories[2].tags
            }
          ]);
        }
      } catch (err) {
        console.warn('Error loading cloud tags from Supabase:', err);
      }
    }
    loadCloudTags();
  }, []);

  // Toggle multi-select tags state
  const handleToggleTag = (tag: string) => {
    let nextTags = [...filter.selectedTags];
    if (nextTags.includes(tag)) {
      nextTags = nextTags.filter((t) => t !== tag);
    } else {
      nextTags.push(tag);
    }
    onChangeFilter({ selectedTags: nextTags });
  };

  // Calculate day value for preview calculations
  const getDaysCount = (): number => {
    if (filter.daysType === '1-3') return 2;
    if (filter.daysType === '4-7') return 5;
    if (filter.daysType === '8-14') return 10;
    return filter.customDays || 3;
  };

  return (
    <div
      id="filters-neumorphic-card"
      className="bg-[#e0e5ec] rounded-3xl p-6 shadow-[8px_8px_16px_#b8bcc2,-8px_-8px_16px_#ffffff] flex flex-col gap-6"
    >
      <div className="flex items-center gap-2 border-b border-gray-400/10 pb-3 justify-between">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-gray-700 animate-spin-slow" />
          <h3 className="font-display font-bold text-gray-800 text-sm md:text-base tracking-wide">
            旅伴缘分高阶筛选面板 (Ventral Console)
          </h3>
        </div>
        <span className="text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-800 px-2 py-0.5 rounded-full uppercase tracking-wider">
          NEUMORPH CONSOLE
        </span>
      </div>

      {/* 1. Departure selection: Cut path hub & Internal Cascade box */}
      <div className="flex flex-col gap-3">
        <label className="text-[11px] font-bold text-gray-400 flex items-center gap-1.5 uppercase tracking-wider">
          <MapPin className="w-3.5 h-3.5 text-blue-500" />
          <span>始发站配置与目的地级联 (Select Departure & Destination Cascade)</span>
        </label>
        
        <div className="flex flex-col lg:flex-row gap-4">
          {/* Smart sensed active departure hub */}
          <div className="flex-1 flex flex-col gap-2">
            <span className="text-[10px] text-gray-400 font-semibold">首航港口与始发配置</span>
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#e0e5ec] p-3 rounded-2xl shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] border border-white/20">
              <div className="flex items-center gap-2">
                <span className="w-2 rounded-full h-2 bg-blue-500 animate-pulse shadow-[0_0_6px_rgba(59,130,246,0.8)]"></span>
                <span className="text-[11.5px] font-bold text-gray-700">
                  当前出发地：<span className="text-blue-600 font-black font-sans bg-blue-500/5 px-1.5 py-0.5 rounded">{departureCity.name}</span>
                </span>
              </div>

              {/* Pocket input search launcher */}
              <div className="relative flex items-center">
                <div className="absolute left-2.5 text-gray-400 pointer-events-none">
                  <Search className="w-3 h-3" />
                </div>
                <input
                  type="text"
                  value={searchDepTerm}
                  onChange={(e) => {
                    setSearchDepTerm(e.target.value);
                    setShowDepDropdown(true);
                  }}
                  onFocus={() => setShowDepDropdown(true)}
                  placeholder="搜索/修改您的始发港..."
                  className="w-full sm:w-44 text-[11px] text-gray-700 bg-[#e0e5ec] rounded-xl pl-7 pr-7 py-1.5 shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] border-none focus:outline-none placeholder-gray-400 font-medium"
                />
                {searchDepTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchDepTerm('')}
                    className="absolute right-2.5 text-[9px] text-gray-450 hover:text-gray-700 cursor-pointer font-bold"
                  >
                    ✖
                  </button>
                )}

                {/* Search Results Dropdown Popover */}
                {showDepDropdown && (
                  <div className="absolute right-0 top-full mt-2 w-64 bg-[#e0e5ec] rounded-2xl p-2.5 shadow-[8px_8px_24px_#9fa3a9,-8px_-8px_24px_#ffffff] z-[500] border border-white/20 flex flex-col gap-1 select-none animate-in fade-in zoom-in-95 duration-150 text-left">
                    <div className="flex justify-between items-center text-[8px] uppercase font-bold text-gray-450 px-2 py-1 border-b border-gray-400/5">
                      <span>搜索推荐枢纽</span>
                      <button type="button" onClick={() => setShowDepDropdown(false)} className="text-gray-550 hover:text-gray-700 cursor-pointer font-bold text-[9px]">收起 ✗</button>
                    </div>
                    
                    <div className="max-h-36 overflow-y-auto flex flex-col gap-0.5 mt-1 pr-1">
                      {filteredDepSuggestions.length === 0 ? (
                        <span className="text-[9px] text-gray-400 text-center py-2">未找到匹配港口 🍃</span>
                      ) : (
                        filteredDepSuggestions.slice(0, 15).map((city) => {
                          const isSelected = departureCity.name === city.name;
                          return (
                            <button
                              key={city.name}
                              type="button"
                              onClick={() => {
                                onSelectDepartureCity({ name: city.name, lat: city.lat, lng: city.lng });
                                setSearchDepTerm(city.name);
                                setShowDepDropdown(false);
                              }}
                              className={`text-left text-[11px] py-1 px-2 rounded flex justify-between items-center transition cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-500/10 text-blue-600 font-bold'
                                  : 'hover:bg-gray-400/10 text-gray-600'
                              }`}
                            >
                              <span>{city.name}</span>
                              <span className="text-[8px] text-gray-400 font-mono">{city.lat.toFixed(1)}°N</span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {/* Dynamic New Departure Creation Box */}
                    <div className="border-t border-gray-400/10 my-1.5 pt-1.5">
                      {!isAddingNewCity ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingNewCity(true);
                            setGeocodedCoord(null);
                            setGeocodeMsg('');
                          }}
                          className="w-full text-center text-[10px] text-blue-600 font-bold hover:text-blue-700 py-1 hover:bg-blue-500/5 rounded transition cursor-pointer"
                        >
                          ➕ 新建自定义出发站
                        </button>
                      ) : (
                        <div className="flex flex-col gap-1.5 p-2 bg-[#d7dade]/40 rounded-xl border border-white/20">
                          <div className="text-[9.5px] font-bold text-blue-700 flex justify-between items-center">
                            <span>✨ 智能自定位始发港</span>
                            {isGeocoding && <span className="text-[8px] animate-spin text-blue-500">⏳</span>}
                          </div>
                          <input
                            type="text"
                            placeholder="输入城市或港口名 (例如长沙, 巴黎)"
                            value={newCityName}
                            onChange={(e) => setNewCityName(e.target.value)}
                            onBlur={() => {
                              const trimmed = newCityName.trim();
                              if (trimmed) triggerGeocoding(trimmed);
                            }}
                            className="w-full text-[10px] text-gray-750 bg-[#e0e5ec] rounded-lg px-2.5 py-1.5 shadow-[inset_1.5px_1.5px_3px_#b8bcc2,inset_-1.5px_-1.5px_3px_#ffffff] border-none focus:outline-none focus:ring-1 focus:ring-blue-400/30"
                          />
                          
                          {geocodeMsg && (
                            <div className="px-1 py-0.5 rounded bg-white/10">
                              <p className={`text-[8.5px] leading-relaxed transition-all duration-300 font-medium ${
                                isGeocoding 
                                  ? 'text-blue-600 animate-pulse' 
                                  : geocodedCoord 
                                    ? 'text-emerald-700' 
                                    : 'text-amber-700'
                              }`}>
                                {geocodeMsg}
                              </p>
                            </div>
                          )}

                          <div className="flex gap-1.5 mt-1 justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddingNewCity(false);
                                setNewCityName('');
                                setGeocodedCoord(null);
                                setGeocodeMsg('');
                              }}
                              className="text-[9px] text-gray-500 hover:text-gray-700 bg-gray-200/50 px-2 py-0.5 rounded cursor-pointer font-bold"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              disabled={isGeocoding}
                              onClick={async () => {
                                const name = newCityName.trim();
                                if (!name) return;

                                // If coordinates aren't loaded yet, try a quick look
                                let finalLat = geocodedCoord?.lat;
                                let finalLng = geocodedCoord?.lng;

                                if (finalLat === undefined || finalLng === undefined) {
                                  // Quick lookup fallback
                                  setGeocodeMsg('⏳ 正在极速感知具体位置/计算坐标...');
                                  try {
                                    const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=json&accept-language=zh&q=${encodeURIComponent(name)}`);
                                    if (resp.ok) {
                                      const data = await resp.json();
                                      if (data && data.length > 0) {
                                        finalLat = parseFloat(data[0].lat);
                                        finalLng = parseFloat(data[0].lon);
                                      }
                                    }
                                  } catch (err) {
                                    console.warn('Fallback lookup error:', err);
                                  }
                                }

                                // Use safe defaults if total fallback needed (Beijing as central disaster tolerance)
                                const lat = finalLat ?? 39.9042;
                                const lng = finalLng ?? 116.4074;

                                const success = await onAddDepartureCity(name, lat, lng);
                                if (success) {
                                  onSelectDepartureCity({ name, lat, lng });
                                  setSearchDepTerm(name);
                                  setIsAddingNewCity(false);
                                  setNewCityName('');
                                  setGeocodedCoord(null);
                                  setGeocodeMsg('');
                                  setShowDepDropdown(false);
                                }
                              }}
                              className={`text-[9px] text-white bg-blue-600 hover:bg-blue-700 px-2 py-0.5 rounded cursor-pointer font-bold ${
                                isGeocoding ? 'opacity-50 cursor-not-allowed' : ''
                              }`}
                            >
                              确认添加
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Decoupled cascade selection panel Country -> Province -> City for destinations */}
          <div className={`flex-1 flex flex-col gap-2 transition-all duration-300 ${filter.scope === 'all' ? 'opacity-55 filter grayscale' : ''}`}>
            <span className="text-[10px] text-gray-400 font-semibold">
              {filter.scope === 'all' 
                ? '目的级联（完全随缘模式已锁定筛选）' 
                : '国家 - 省份 - 城市级联检索目的地'
              }
            </span>
            <div className="grid grid-cols-3 gap-2">
              {/* Select country */}
              {filter.scope !== 'domestic' ? (
                <div className="relative">
                  <select
                    value={currentSelCountry}
                    disabled={filter.scope === 'all'}
                    onChange={(e) => handleCountryCascadeChange(e.target.value)}
                    className="w-full text-xs text-gray-700 bg-[#e0e5ec] rounded-xl px-2 py-2 shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] border-none appearance-none focus:outline-none cursor-pointer font-medium"
                  >
                    <option value="all" className="bg-[#e0e5ec] text-gray-450 font-bold">完全随缘</option>
                    {uniqueCountries
                      .filter((c) => {
                        if (filter.scope === 'international') {
                          return !c.startsWith('中国') && c !== '中国大理' && c !== '中国西藏' && c !== '中国四川' && c !== '中国云南' && c !== '中国新疆' && c !== '中国福建' && c !== '中国浙江' && c !== '中国海南';
                        }
                        return true;
                      })
                      .map((country) => (
                        <option key={country} value={country} className="bg-[#e0e5ec] text-gray-700 font-medium">
                          {country}
                        </option>
                      ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[8px] text-gray-400">
                    ▼
                  </div>
                </div>
              ) : null}

              {/* Select province */}
              <div className={`relative ${filter.scope === 'domestic' ? 'col-span-2' : ''}`}>
                <select
                  value={currentSelProvince}
                  disabled={
                    filter.scope === 'all' || 
                    (filter.scope === 'international' && currentSelCountry === 'all')
                  }
                  onChange={(e) => handleProvinceCascadeChange(e.target.value)}
                  className={`w-full text-xs text-gray-700 bg-[#e0e5ec] rounded-xl px-2 py-2 shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] border-none appearance-none focus:outline-none cursor-pointer font-medium ${
                    filter.scope === 'all' || (filter.scope === 'international' && currentSelCountry === 'all') ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                >
                  <option value="all" className="bg-[#e0e5ec] text-gray-455 font-bold">不限省份</option>
                  {filter.scope === 'domestic' 
                    ? uniqueDomesticProvinces.map((prov) => (
                        <option key={prov} value={prov} className="bg-[#e0e5ec] text-gray-700 font-medium">
                          {prov}
                        </option>
                      ))
                    : uniqueProvinces.map((prov) => (
                        <option key={prov} value={prov} className="bg-[#e0e5ec] text-gray-700 font-medium">
                          {prov}
                        </option>
                      ))
                  }
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[8px] text-gray-400">
                  ▼
                </div>
              </div>

              {/* Select city */}
              <div className="relative">
                <select
                  value={currentSelCity}
                  disabled={
                    filter.scope === 'all' || 
                    (filter.scope === 'domestic' && currentSelProvince === 'all') ||
                    (filter.scope === 'international' && currentSelProvince === 'all' && currentSelCountry === 'all')
                  }
                  onChange={(e) => handleCityCascadeChange(e.target.value)}
                  className={`w-full text-xs text-gray-700 bg-[#e0e5ec] rounded-xl px-2 py-2 shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] border-none appearance-none focus:outline-none cursor-pointer font-medium ${
                    filter.scope === 'all' ||
                    (filter.scope === 'domestic' && currentSelProvince === 'all') ||
                    (filter.scope === 'international' && currentSelProvince === 'all' && currentSelCountry === 'all')
                      ? 'opacity-50 cursor-not-allowed'
                      : ''
                  }`}
                >
                  <option value="all" className="bg-[#e0e5ec] text-gray-455 font-bold">不限城市</option>
                  {uniqueCities.map((city) => (
                    <option key={city} value={city} className="bg-[#e0e5ec] text-gray-700 font-medium">
                      {city}
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[8px] text-gray-400">
                  ▼
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-gray-400/10 pt-4">
        {/* 2. Destination Scope Regulator (完全随缘 | 只在国内 | 放眼世界 Segmented Connected) */}
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-bold text-gray-400 flex items-center gap-1.5 uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5 text-indigo-500" />
            <span>目的地版图定位 (Region Scope)</span>
          </label>
          
          <div className="flex p-1.5 rounded-2xl bg-[#e0e5ec] shadow-[inset_4px_4px_8px_#b8bcc2,inset_-4px_-4px_8px_#ffffff] gap-1 select-none">
            {(['all', 'domestic', 'international'] as const).map((sc) => {
              const isActive = filter.scope === sc;
              const title = sc === 'all' ? '完全随缘' : sc === 'domestic' ? '只在国内' : '放眼世界';
              return (
                <button
                  key={sc}
                  type="button"
                  onClick={() => onChangeFilter({ 
                    scope: sc, 
                    province: 'all', 
                    selectedCountry: 'all', 
                    selectedProvince: 'all', 
                    selectedCity: 'all' 
                  })}
                  className={`flex-1 text-xs py-2 px-1 rounded-xl font-bold transition-all ${
                    isActive
                      ? 'bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] text-indigo-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {title}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Expected Play Days Regulator */}
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-bold text-gray-400 flex items-center gap-1.5 uppercase tracking-wider">
            <Calendar className="w-3.5 h-3.5 text-purple-500" />
            <span>预期游玩天数 (Trip Duration)</span>
          </label>

          <div className="flex p-1.5 rounded-2xl bg-[#e0e5ec] shadow-[inset_4px_4px_8px_#b8bcc2,inset_-4px_-4px_8px_#ffffff] gap-1 select-none">
            {(['1-3', '4-7', '8-14', 'custom'] as const).map((type) => {
              const isActive = filter.daysType === type;
              const label = type === '1-3' ? '1-3天' : type === '4-7' ? '4-7天' : type === '8-14' ? '8-14天' : '自定义';
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onChangeFilter({ daysType: type })}
                  className={`flex-1 text-[11px] py-2 px-1 rounded-xl font-bold transition-all ${
                    isActive
                      ? 'bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] text-purple-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {filter.daysType === 'custom' && (
            <div className="animate-in slide-in-from-top-2 duration-300 flex items-center gap-2.5 mt-1.5 bg-[#e0e5ec] p-2 rounded-xl shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff]">
              <span className="text-[10px] text-gray-500 font-bold pl-1">输入天数:</span>
              <input
                type="number"
                min="1"
                max="30"
                value={filter.customDays}
                onChange={(e) => onChangeFilter({ customDays: Math.max(1, Math.min(30, parseInt(e.target.value) || 3)) })}
                className="w-18 text-center text-xs text-purple-700 font-bold font-mono bg-[#e0e5ec] rounded-lg py-1 shadow-[inset_1.5px_1.5px_3.5px_#b8bcc2,inset_-1.5px_-1.5px_3.5px_#ffffff] border-none focus:outline-none"
              />
              <span className="text-[10px] text-gray-400">天 (范围 1 - 30)</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-gray-400/10 pt-4">
        {/* 4. Visa Status Quick Filter */}
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-bold text-gray-400 flex items-center gap-1.5 uppercase tracking-wider">
            <Shield className="w-3.5 h-3.5 text-emerald-500" />
            <span>签证快速通关 (Visa Requirement)</span>
          </label>
          <div className="relative">
            <select
              value={filter.visa}
              onChange={(e) => onChangeFilter({ visa: e.target.value })}
              className="w-full text-xs text-gray-700 bg-[#e0e5ec] rounded-2xl px-3.5 py-3 shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] border-none appearance-none focus:outline-none cursor-pointer font-bold"
            >
              {[
                { value: 'all', label: '全部签证类型' },
                { value: '免签', label: '说走就走 (免签证/免签)' },
                { value: '落地签', label: '通关极速 (支持落地签)' },
                { value: '电子签', label: '线上秒办 (支持电子签)' },
                { value: '需签证', label: '提前筹备 (需提前进行使馆面签)' },
              ].map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#e0e5ec] text-xs text-gray-700">
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-gray-400 text-xs">
              ▼
            </div>
          </div>
        </div>

        {/* 5. Custom Budget Slider & Presets Selector */}
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-bold text-gray-400 flex items-center gap-1.5 uppercase tracking-wider">
            <DollarSign className="w-3.5 h-3.5 text-amber-500" />
            <span>单日预算上限设定 (Daily Budget)</span>
          </label>

          <div className="flex p-1.5 rounded-2xl bg-[#e0e5ec] shadow-[inset_4px_4px_8px_#b8bcc2,inset_-4px_-4px_8px_#ffffff] gap-1 select-none">
            {(['all', '¥', '¥¥', '¥¥¥', 'custom'] as const).map((level) => {
              const isActive = filter.budget === level;
              const label = level === 'all' ? '不限' : level === '¥' ? '经济' : level === '¥¥' ? '舒适' : level === '¥¥¥' ? '豪华' : '自定义';
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => onChangeFilter({ budget: level })}
                  className={`flex-1 text-[10.5px] py-2 px-1 rounded-xl font-bold transition-all ${
                    isActive
                      ? 'bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] text-amber-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Dynamic Expandable Slider Neumorphic Track */}
          {filter.budget === 'custom' && (
            <div className="animate-in slide-in-from-top-2 duration-300 flex flex-col gap-3 mt-1.5 bg-[#e0e5ec] p-3 rounded-2xl shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff]">
              
              <div className="flex justify-between items-center text-[10px] font-bold text-gray-500 px-1">
                <span>最高日均消费限额</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-amber-600 text-xs font-mono font-black">
                    {filter.customBudgetMax}
                  </span>
                  <span className="text-gray-400">/天</span>
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                {/* Neumorphic Slider track & Circular thumb */}
                <input
                  type="range"
                  min="300"
                  max="6000"
                  step="50"
                  value={filter.customBudgetMax}
                  onChange={(e) => onChangeFilter({ customBudgetMax: parseInt(e.target.value) })}
                  className="flex-1 h-2 bg-[#e0e5ec] shadow-[inset_1.5px_1.5px_3px_#b8bcc2,inset_-1.5px_-1.5px_3px_#ffffff] rounded-lg appearance-none cursor-pointer accent-amber-600"
                  style={{ WebkitAppearance: 'none' }}
                />
                
                {/* Linked numerical text box */}
                <input
                  type="number"
                  min="300"
                  max="99999"
                  value={filter.customBudgetMax}
                  onChange={(e) => onChangeFilter({ customBudgetMax: Math.max(0, parseInt(e.target.value) || 0) })}
                  className="w-18 text-center text-xs text-amber-700 font-bold font-mono bg-[#e0e5ec] rounded-lg py-1 shadow-[inset_1.5px_1.5px_3px_#b8bcc2,inset_-1.5px_-1.5px_3px_#ffffff] border-none focus:outline-none"
                />
              </div>

              <div className="text-[9px] text-gray-500 bg-[#e0e5ec] p-1.5 rounded-lg shadow-[inset_1px_1px_3px_#b8bcc2,inset_-1px_-1px_3px_#ffffff] leading-relaxed italic text-center">
                📊 {getDaysCount()}天旅程, 预估总花费限额：
                <strong className="text-amber-700 font-mono">{(getDaysCount() * filter.customBudgetMax).toLocaleString()}</strong>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 6. Multi-select Rich Vibe Tags Grid */}
      <div className="flex flex-col gap-3.5 border-t border-gray-400/10 pt-4">
        <label className="text-[11px] font-bold text-gray-400 flex items-center gap-1.5 uppercase tracking-wider">
          <Sliders className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
          <span>旅行方式维度多选</span>
        </label>

        {/* Global style injection for absolute horizontal scrollbar hiding */}
        <style dangerouslySetInnerHTML={{ __html: `
          .scrollbar-hide::-webkit-scrollbar {
            display: none !important;
          }
          .scrollbar-hide {
            -ms-overflow-style: none !important;
            scrollbar-width: none !important;
          }
        `}} />

        <div className="flex flex-col gap-3 text-left">
          {categories.map((cat) => (
            <div key={cat.title} className="flex flex-col gap-1.5">
              <span className="text-[10px] text-gray-500 font-extrabold pr-2 flex items-center gap-1">
                {cat.title}
              </span>
              <div 
                className="flex flex-row overflow-x-auto scrollbar-hide py-2.5 px-2 gap-3 w-full"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              >
                {cat.tags.map((tag) => {
                  const isSelected = filter.selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      className={`text-[11px] py-1.5 px-3.5 rounded-2xl font-bold transition-all duration-300 border border-transparent select-none cursor-pointer shrink-0 whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#e0e5ec] shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] text-emerald-700 scale-[0.97]'
                          : 'bg-[#e0e5ec] shadow-[4px_4px_8px_#b8bcc2,-4px_-4px_8px_#ffffff] hover:shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] text-gray-600 active:shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff]'
                      }`}
                    >
                      {tag}
                      {isSelected && <span className="ml-1 text-[9px] text-emerald-600">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Instant filter summary badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[10.5px] text-gray-500 px-4 py-3 rounded-2xl bg-[#e0e5ec] shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff]">
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="font-extrabold text-gray-600">当前活跃条件:</span>
          <span className="text-gray-500 font-medium">
            {filter.scope === 'all' ? '完全随缘' : filter.scope === 'domestic' ? `只在国内(${filter.province === 'all' ? '不限省份' : filter.province})` : '放眼世界'}
            {' · '}
            {getDaysCount()}天
            {' · '}
            {filter.budget === 'all' 
              ? '不限预算' 
              : filter.budget === 'custom' 
                ? `日均 ≤ ${filter.customBudgetMax}` 
                : filter.budget === '¥' 
                  ? '经济档' 
                  : filter.budget === '¥¥' 
                    ? '舒适档' 
                    : '豪华档'}
            {' · '}
            {filter.visa === 'all' ? '不限签证' : filter.visa}
            {filter.selectedTags.length > 0 && ` · 已选:${filter.selectedTags.join(', ')}`}
          </span>
        </div>
        
        <button
          type="button"
          onClick={() => {
            onChangeFilter({
              budget: 'all',
              customBudgetMin: 300,
              customBudgetMax: 1800,
              visa: 'all',
              scope: 'all',
              province: 'all',
              daysType: '4-7',
              customDays: 5,
              selectedTags: []
            });
          }}
          className="text-blue-500 hover:text-blue-700 hover:underline transition font-black tracking-tight text-[11px] uppercase cursor-pointer"
        >
          重置筛选条件
        </button>
      </div>
    </div>
  );
}
