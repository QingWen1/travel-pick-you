import React from 'react';
import { HistoryItem, Destination } from '../types';
import { ShieldAlert, History, Heart, Trash2, MapPin, Compass, ArrowRight, Star } from 'lucide-react';

interface HistoryDrawerProps {
  history: HistoryItem[];
  favorites: string[];
  allDestinations: Destination[];
  onSelectDest: (dest: Destination) => void;
  onClearHistory: () => void;
}

export default function HistoryDrawer({
  history,
  favorites,
  allDestinations,
  onSelectDest,
  onClearHistory,
}: HistoryDrawerProps) {
  // Map favorite ids to full Destination objects
  const favoriteDests = allDestinations.filter((dest) => favorites.includes(dest.id));

  return (
    <div
      id="history-favorites-container"
      className="bg-[#e0e5ec] rounded-2xl p-5 shadow-[8px_8px_16px_#b8bcc2,-8px_-8px_16px_#ffffff] flex flex-col gap-6 h-full min-h-[440px]"
    >
      {/* 1. Healing Footprints (缘分足迹) SECTION */}
      <div className="flex flex-col gap-4 flex-1">
        <div className="flex justify-between items-center border-b border-gray-400/10 pb-2">
          <h3 className="font-display font-bold text-gray-800 text-sm tracking-wide flex items-center gap-1.5">
            <History className="w-4 h-4 text-orange-500" />
            <span>近期缘分足迹 (Recent 5 Rolls)</span>
          </h3>
          {history.length > 0 && (
            <button
              onClick={onClearHistory}
              className="text-[10px] text-gray-400 hover:text-red-500 transition-colors flex items-center gap-1 font-mono font-bold"
              title="清空记录"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>CLEAR</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4 rounded-xl bg-[#e0e5ec] shadow-[inset_2.5px_2.5px_5px_#b8bcc2,inset_-2.5px_-2.5px_5px_#ffffff] py-8">
            <Compass className="w-8 h-8 text-gray-300 stroke-[1.2] mb-2 animate-[spin_12s_linear_infinite]" />
            <span className="text-xs text-gray-400">尚无旅行足迹痕迹</span>
            <span className="text-[10px] text-gray-400/60 max-w-[160px] leading-tight mt-1">
              摇下盲盒，开启下一段温柔心跳流。
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-3 max-h-[220px] overflow-y-auto pr-1">
            {history.slice(0, 5).map((item, idx) => (
              <div
                key={`${item.id}-${idx}`}
                onClick={() => onSelectDest(item.destination)}
                className="bg-[#e0e5ec] p-3 rounded-xl shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_2px_#b8bcc2,-1px_-1px_2px_#ffffff] cursor-pointer transition-all duration-300 flex items-center justify-between gap-3 group relative overflow-hidden"
              >
                {/* Thin colored side accent */}
                <span className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-blue-500/30 to-emerald-500/30 opacity-70"></span>

                <div className="flex flex-col min-w-0 pl-1">
                  <span className="font-bold text-gray-700 text-xs truncate flex items-center gap-1 group-hover:text-blue-600 transition">
                    <span>{item.destination.name}</span>
                    <span className="text-[10px] font-normal text-gray-400 font-mono">
                      ({item.destination.country})
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mt-1 font-mono">
                    <span>{item.departureCity}港 ➔</span>
                    <span>{item.distance.toLocaleString()} km</span>
                  </div>
                </div>

                <div className="flex flex-col items-end flex-shrink-0 text-[9px] text-gray-400 font-mono">
                  <span>{item.rolledAt}</span>
                  <span className="text-amber-500 mt-1 font-sans flex items-center gap-0.5">
                    ★ {item.destination.rating.toFixed(1)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. My Wishlist Hearts (我的心愿单) SECTION */}
      <div className="flex flex-col gap-4 flex-1 border-t border-gray-400/10 pt-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-gray-800 text-sm tracking-wide flex items-center gap-1.5">
            <Heart className="w-4 h-4 text-rose-500 fill-rose-500/20" />
            <span>我的旅行心愿单 ({favorites.length})</span>
          </h3>
        </div>

        {favoriteDests.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4 rounded-xl bg-[#e0e5ec] shadow-[inset_2.5px_2.5px_5px_#b8bcc2,inset_-2.5px_-2.5px_5px_#ffffff] py-8">
            <Heart className="w-8 h-8 text-gray-300 stroke-[1.2] mb-1" />
            <span className="text-xs text-gray-400">心愿单空空如也</span>
            <span className="text-[10px] text-gray-400/60 max-w-[160px] leading-tight mt-1">
              遇到喜欢的目的地，点亮右上角的小红心哦。
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-3 max-h-[200px] overflow-y-auto pr-1">
            {favoriteDests.map((dest) => (
              <div
                key={dest.id}
                onClick={() => onSelectDest(dest)}
                className="bg-[#e0e5ec] p-2.5 rounded-xl shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_2px_#b8bcc2,-1px_-1px_2px_#ffffff] cursor-pointer transition-all duration-300 flex items-center gap-3 relative group"
              >
                {/* Visual marker */}
                <div className="w-8 h-8 rounded-full bg-[#e0e5ec] shadow-[inset_1.5px_1.5px_3px_#b8bcc2,inset_-1.5px_-1.5px_3px_#ffffff] flex items-center justify-center text-xs text-rose-500">
                  ❤
                </div>

                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex justify-between items-baseline min-w-0">
                    <span className="font-bold text-gray-700 text-xs truncate group-hover:text-rose-600 transition">
                      {dest.name}
                    </span>
                    <span className="text-[10px] text-amber-500 font-mono flex items-center gap-0.5">
                      <Star className="w-2.5 h-2.5 fill-amber-500 stroke-amber-500" />
                      {dest.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-400 truncate mt-0.5">
                    {dest.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Global Air Quality Security Rules Checklist */}
      <div className="bg-[#e0e5ec] p-3 rounded-xl shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] flex items-start gap-2.5 text-gray-600 text-[10px] leading-relaxed select-none">
        <ShieldAlert className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
        <div className="flex flex-col">
          <span className="font-bold text-gray-700 flex items-center gap-1 mb-0.5">
            <span>安全气象飞行防线 (Safe Filter ACTIVE)</span>
          </span>
          <p className="text-gray-400 leading-snug">
            系统深度对齐灾害通报。黑沙风暴洋由于气旋与地质不稳定，抽检拦截机制已全盘阻断其入选。
          </p>
        </div>
      </div>
    </div>
  );
}
