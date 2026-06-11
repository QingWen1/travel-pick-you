import React, { useState, useEffect } from 'react';
import { Destination } from '../types';
import { getLocalDateTimeString, isCurrentSeasonBest, calculateHaversineDistance } from '../utils';
import { Heart, Clock, Navigation, CheckCircle2, Ticket, Compass, Check, X, Plane, Star } from 'lucide-react';

interface ResultCardProps {
  destination: Destination | null;
  isRolling: boolean;
  departureCity: { name: string; lat: number; lng: number };
  favorites: string[];
  onToggleFavorite: (id: string) => void;
}

export default function ResultCard({
  destination,
  isRolling,
  departureCity,
  favorites,
  onToggleFavorite,
}: ResultCardProps) {
  // Clock state to update local time of destination dynamically
  const [currentTime, setCurrentTime] = useState<{ timeStr: string; diffStr: string }>({
    timeStr: '00:00',
    diffStr: '计算中...',
  });
  
  // Simulated booking dialog modal state
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [bookingStep, setBookingStep] = useState<'form' | 'redirected' | 'success'>('form');

  const getFlightFareRange = (dest: Destination) => {
    const average_cost = dest.averageCost || 800;
    const country = dest.country || '';
    const continent = (dest as any).continent || '';

    const isChina = country.includes('中国') || country.toLowerCase() === 'china' || country === '中国境内';
    
    const asianCountries = [
      '日本', '韩国', '泰国', '新加坡', '马来西亚', '印度尼西亚', '越南', '尼泊尔', '柬埔寨', '菲律宾', '马尔代夫', 
      '老挝', '缅甸', '文莱', '东帝汶', '印度', '巴基斯坦', '斯里兰卡', '孟加拉国', '不丹', '蒙古',
      '哈萨克斯坦', '乌兹别克斯坦', '塔吉克斯坦', '吉尔吉斯斯坦', '土库曼斯坦', '阿富汗', '伊朗', '伊拉克', 
      '沙特阿拉伯', '阿联酋', '卡塔尔', '科威特', '巴林', '阿曼', '也门', '叙利亚', '约旦', '黎巴嫩', '以色列', 
      '巴勒斯坦', '格鲁吉亚', '亚美尼亚', '阿塞拜疆', '土耳其', '塞浦路斯'
    ];
    
    const isAsia = continent.includes('亚洲') || continent.toLowerCase() === 'asia' || asianCountries.some(c => country.includes(c));

    let basePrice = 0;
    let lowCoeff = 0.8;
    let highCoeff = 1.3;

    if (isChina) {
      basePrice = average_cost * 1.2;
      lowCoeff = 0.8;
      highCoeff = 1.3;
    } else if (isAsia) {
      basePrice = average_cost * 2.0;
      lowCoeff = 0.85;
      highCoeff = 1.25;
    } else {
      // 欧美非跨洲远途
      basePrice = average_cost * 3.2;
      lowCoeff = 0.9;
      highCoeff = 1.2;
    }

    const rawLow = basePrice * lowCoeff;
    const rawHigh = basePrice * highCoeff;

    const lowCost = Math.round(rawLow / 100) * 100;
    const highCost = Math.round(rawHigh / 100) * 100;

    return { lowCost, highCost };
  };

  // Reset booking state when modal is closed or destination changes
  useEffect(() => {
    if (!showBookingModal) {
      setBookingStep('form');
    }
  }, [showBookingModal]);

  useEffect(() => {
    setBookingStep('form');
  }, [destination]);

  // Trigger clock ticker
  useEffect(() => {
    if (!destination) return;

    const updateClock = () => {
      setCurrentTime(getLocalDateTimeString(destination.timeZoneOffset));
    };

    updateClock();
    const interval = setInterval(updateClock, 15000); // Update every 15s to be precise
    return () => clearInterval(interval);
  }, [destination]);

  const isFavorited = destination ? favorites.includes(destination.id) : false;

  // Render peaceful, beautiful postcard state during idle or initial load
  if (!destination) {
    return (
      <div
        id="result-panel-placeholder"
        className="bg-[#e0e5ec] rounded-2xl p-8 shadow-[8px_8px_16px_#b8bcc2,-8px_-8px_16px_#ffffff] text-center min-h-[440px] flex flex-col justify-center items-center gap-6 border border-gray-400/5 transition-all duration-500"
      >
        <div className="w-20 h-20 rounded-full bg-[#e0e5ec] shadow-[inset_4px_4px_8px_#b8bcc2,inset_-4px_-4px_8px_#ffffff] flex items-center justify-center text-gray-400">
          <Compass className="w-10 h-10 stroke-[1.2] animate-pulse" />
        </div>
        <div className="flex flex-col gap-2 max-w-sm">
          <h4 className="font-display font-bold text-gray-700 text-lg tracking-wide">
            向宇宙投递一封相遇邀请
          </h4>
          <p className="text-xs text-gray-500 leading-relaxed">
            生活不该只是计划好的日程表。按下一颗安静饱满的按钮，把随后的24小时交给概率与缘分。
          </p>
        </div>
        <div className="text-[10px] font-mono text-gray-400 flex items-center gap-1.5 uppercase bg-black/5 px-3 py-1 rounded-full">
          <span>算法已过滤 1 处高风险区 · 绿色安全安全运行</span>
        </div>
      </div>
    );
  }

  // Render rolling placeholder during live blind box roulette spin
  if (isRolling) {
    return (
      <div
        id="result-panel-rolling"
        className="bg-[#e0e5ec] rounded-2xl p-8 shadow-[8px_8px_16px_#b8bcc2,-8px_-8px_16px_#ffffff] text-center min-h-[440px] flex flex-col justify-center items-center gap-6 transition-all duration-300 animate-pulse"
      >
        <div className="relative w-20 h-20 flex items-center justify-center">
          {/* Pulsing ring loops simulating radar scan wave */}
          <span className="absolute inset-0 rounded-full bg-blue-500/10 animate-ping"></span>
          <span className="absolute inset-2 rounded-full bg-pink-500/10 animate-[ping_2s_infinite]"></span>
          <div className="w-16 h-16 rounded-full bg-[#e0e5ec] shadow-[5px_5px_10px_#b8bcc2,-5px_-5px_10px_#ffffff] flex items-center justify-center">
            <Plane className="w-7 h-7 text-gray-500 animate-[bounce_1.5s_infinite]" />
          </div>
        </div>
        <div className="flex flex-col gap-2 text-center">
          <h4 className="font-display font-medium text-gray-700 text-base tracking-wide">
            正在为您抽取专属缘分
          </h4>
          <span className="text-[11px] font-mono text-amber-600 font-bold bg-[#e0e5ec] shadow-[inset_1px_1px_3px_#b8bcc2,inset_-1px_-1px_3px_#ffffff] px-4 py-1 rounded-full animate-pulse transition">
            正在解偏好筛选并绕开高险带
          </span>
          <p className="text-xs text-gray-400 italic max-w-[280px] mx-auto mt-2">
            「缘分正如清泉在山间缓缓流淌，落定将在数秒内浮现...」
          </p>
        </div>
      </div>
    );
  }

  const distKm = calculateHaversineDistance(
    departureCity.lat,
    departureCity.lng,
    destination.lat,
    destination.lng
  );

  const bestIsNow = isCurrentSeasonBest(destination.bestSeasonMonths);

  return (
    <div
      id={`result-destination-${destination.id}`}
      className="bg-[#e0e5ec] rounded-2xl p-6 shadow-[8px_8px_16px_#b8bcc2,-8px_-8px_16px_#ffffff] flex flex-col gap-6 transition-all duration-500 max-w-full"
    >
      {/* Target heading metadata */}
      <div className="flex justify-between items-start gap-4">
        <div className="flex flex-col">
          <span className="text-xs font-mono text-gray-400 uppercase tracking-widest flex items-center gap-1">
            <span>{destination.country}</span>
            <span>·</span>
            <span>DESTINATION</span>
          </span>
          <h2 className="font-display font-extrabold text-gray-800 tracking-tight mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-xl md:text-2xl lg:text-3xl whitespace-nowrap break-keep">{destination.name}</span>
            <span className="text-xs font-normal font-mono text-gray-400 whitespace-nowrap">
              {destination.engName}
            </span>
          </h2>
        </div>

        {/* Tactile circle favorite button */}
        <button
          type="button"
          onClick={() => onToggleFavorite(destination.id)}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-105 active:scale-92 ${
            isFavorited
              ? 'bg-[#e0e5ec] shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] text-rose-500'
              : 'bg-[#e0e5ec] shadow-[4px_4px_8px_#b8bcc2,-4px_-4px_8px_#ffffff] hover:shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] text-gray-400 active:shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff]'
          }`}
          title={isFavorited ? '取消收藏' : '加入心愿收藏盒'}
        >
          <Heart className={`w-5 h-5 ${isFavorited ? 'fill-rose-500 stroke-rose-500' : 'stroke-[1.8]'}`} />
        </button>
      </div>

      {/* Local Time Zone and Distance Bar (Inset recessed shelf) */}
      <div className="grid grid-cols-2 gap-4 bg-[#e0e5ec] p-3 rounded-xl shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] text-gray-600 text-xs">
        <div className="flex items-center gap-2.5 border-r border-gray-300/30">
          <Clock className="w-4 h-4 text-emerald-600" />
          <div className="flex flex-col">
            <span className="font-semibold font-mono text-sm tracking-tight text-gray-700">
              {currentTime.timeStr}
            </span>
            <span className="text-[10px] text-gray-400 leading-none mt-0.5">
              {currentTime.diffStr}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5 pl-2">
          <Navigation className="w-4 h-4 text-blue-500" />
          <div className="flex flex-col">
            <span className="font-semibold font-mono text-sm tracking-tight text-gray-700">
              {distKm.toLocaleString()} KM
            </span>
            <span className="text-[10px] text-gray-400 leading-none mt-0.5">
              从 {departureCity.name} 测算直线程
            </span>
          </div>
        </div>
      </div>

      {/* Soft descriptive speech */}
      <p className="text-xs text-gray-600 leading-relaxed tracking-wide italic border-l-3 border-gray-300 pl-3">
        “{destination.desc}”
      </p>

      {/* Dual Column Layout: Top Spots vs Food Indulgences */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Top 3 healing routes */}
        <div className="flex flex-col gap-3">
          <h4 className="text-xs font-bold text-gray-700 uppercase tracking-widest flex items-center gap-1 border-b border-gray-400/5 pb-1">
            <span>🎐 必游治愈打卡地</span>
          </h4>
          <div className="flex flex-col gap-2.5">
            {destination.topSpots.map((spot, idx) => (
              <div
                key={idx}
                className="bg-[#e0e5ec] p-2.5 rounded-xl shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_3px_#b8bcc2,-1px_-1px_3px_#ffffff] transition-all flex items-start gap-2 text-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5 stroke-[2.5]" />
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-gray-700">{spot.name}</span>
                  <span className="text-[10px] text-gray-400 leading-snug mt-0.5">
                    {spot.desc}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Local Cuisines */}
        <div className="flex flex-col gap-3">
          <h4 className="text-xs font-bold text-gray-700 uppercase tracking-widest flex items-center gap-1 border-b border-gray-400/5 pb-1">
            <span>🍛 灵魂美食风物志</span>
          </h4>
          <div className="flex flex-wrap gap-2.5">
            {destination.topFoods.map((food, idx) => (
              <span
                key={idx}
                className="bg-[#e0e5ec] text-xs px-3.5 py-2 rounded-xl shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] hover:shadow-[1px_1px_2px_#b8bcc2,-1px_-1px_2px_#ffffff] transition font-medium text-gray-700 flex items-center gap-1"
              >
                {food}
              </span>
            ))}
          </div>

          <div className="mt-2 bg-[#e0e5ec] p-3 rounded-xl shadow-[inset_2.5px_2.5px_5px_#b8bcc2,inset_-2.5px_-2.5px_5px_#ffffff] flex flex-col gap-1.5 text-xs text-gray-600">
            <span className="font-bold text-gray-700 flex items-center gap-1">
              <span>{destination.bestSeasonIcon} 最佳游历季节</span>
              <span className="text-gray-400 font-mono">({destination.bestSeason})</span>
            </span>
            <p className="text-[10px] text-gray-500 font-normal leading-relaxed">
              {destination.seasonalTip}
            </p>
            <div className="mt-1">
              {bestIsNow ? (
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-bold bg-emerald-100/50 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                  🍃 此时正是去往本站的绝佳天时！
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 font-bold bg-amber-100/40 border border-amber-500/20 px-2 py-0.5 rounded-md">
                  🍁 当前归为安恬温和期 · 惬意安适。
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 border-t border-gray-400/10 pt-4 text-xs">
        <div className="flex flex-col">
          <span className="text-gray-400 font-semibold">花费预算概览</span>
          <span className="font-mono text-gray-700 font-bold mt-0.5 flex items-baseline gap-1.5">
            <span className="text-sm text-amber-600 bg-[#e0e5ec] shadow-[inset_1px_1px_3px_#b8bcc2,inset_-1px_-1px_3px_#ffffff] px-1.5 py-0.5 rounded-md">
              {destination.budgetLevel === '¥' ? '经济' : destination.budgetLevel === '¥¥' ? '舒适' : '豪华'}
            </span>
            <span>约 {destination.averageCost.toLocaleString()} / 人</span>
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-gray-400 font-semibold">通行备忘证照</span>
          <span className="font-sans font-bold text-gray-700 mt-1 flex items-center gap-1.5">
            <Check className="w-4 h-4 text-emerald-500" />
            <span>【{destination.visaType}】出行指南</span>
          </span>
        </div>
      </div>

      {/* Commercial booking mock trigger */}
      <button
        type="button"
        onClick={() => {
          setBookingStep('form');
          setShowBookingModal(true);

          // GA4 Core Metric 3: Booking Affiliate Clicked
          if (typeof window !== 'undefined' && (window as any).gtag) {
            (window as any).gtag('event', 'affiliate_click', {
              'target_destination': destination.name,
            });
          }
        }}
        className="w-full mt-2 py-3 bg-gradient-to-r from-emerald-600/10 to-teal-600/10 rounded-xl shadow-[4px_4px_8px_#b8bcc2,-4px_-4px_8px_#ffffff] hover:shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] hover:scale-[1.015] active:scale-[0.985] transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] active:shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] text-emerald-800 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
      >
        <Ticket className="w-4 h-4" />
        <span>一键估算车马 · 抢定超值机票大礼包</span>
      </button>

      {/* Simulated Booking Modal Sheets */}
      {showBookingModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/10 backdrop-blur-xs transition">
          <div className="bg-[#e0e5ec] rounded-2xl w-full max-w-sm p-6 shadow-[10px_10px_24px_#9fa3a9,-10px_-10px_24px_#ffffff] relative flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setShowBookingModal(false)}
              className="absolute top-4 right-4 w-7 h-7 rounded-full bg-[#e0e5ec] shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] hover:shadow-[1px_1px_2px_#b8bcc2,-1px_-1px_2px_#ffffff] flex items-center justify-center text-gray-500 active:shadow-[inset_1.5px_1.5px_3px_#b8bcc2,inset_-1.5px_-1.5px_3px_#ffffff] transition-all"
            >
              <X className="w-4 h-4" />
            </button>

            {bookingStep === 'form' ? (
              <>
                <div className="flex items-center gap-2">
                  <Plane className="w-5 h-5 text-emerald-600 animate-pulse" />
                  <h3 className="font-display font-black text-gray-800 text-base">
                    缘分航班/酒店代订舱
                  </h3>
                </div>

                <div className="text-xs text-gray-500 leading-relaxed bg-[#e0e5ec] p-3 rounded-xl shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff]">
                  趣哪儿地图将为您直连全球最大的特价票仓，正在配置从 <strong>{departureCity.name}</strong> 飞往 <strong>{destination.name}</strong> 的最舒适航线。
                </div>

                <div className="flex flex-col gap-3 mt-1">
                  <div className="flex justify-between text-xs py-1.5 border-b border-gray-400/10">
                    <span className="text-gray-400 font-semibold">目的地航程航线</span>
                    <span className="font-bold text-gray-700">{departureCity.name} ➔ {destination.name}</span>
                  </div>
                  <div className="flex justify-between text-xs py-1.5 border-b border-gray-400/10">
                    <span className="text-gray-400 font-semibold">近30天全网低价动态预测</span>
                    <span className="font-mono text-emerald-700 font-extrabold flex items-baseline gap-0.5">
                      ￥{(() => {
                        const { lowCost, highCost } = getFlightFareRange(destination);
                        return `${lowCost} ~ ￥${highCost}`;
                      })()} <span className="text-[10px] text-gray-400 font-sans ml-1">起</span>
                    </span>
                  </div>
                  <div className="flex justify-between text-xs py-1.5 border-b border-gray-400/10">
                    <span className="text-gray-400 font-semibold">旅人甄选治愈系宿集推荐</span>
                    <span className="text-gray-700 font-medium">{destination.rating >= 4.9 ? '浪漫轻奢美宿 ⭐⭐⭐⭐⭐' : '治愈系木屋套院 ⭐⭐⭐⭐'}</span>
                  </div>
                </div>

                <div className="flex gap-2.5 mt-4">
                  <button
                    onClick={() => setShowBookingModal(false)}
                    className="flex-1 py-2.5 bg-[#e0e5ec] rounded-xl shadow-[4px_4px_8px_#b8bcc2,-4px_-4px_8px_#ffffff] text-xs font-semibold text-gray-500 active:shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] transition"
                  >
                    先逛逛看
                  </button>
                  <button
                    onClick={() => {
                      // Trigger GA4 event
                      try {
                        const { lowCost, highCost } = getFlightFareRange(destination);
                        if (typeof window !== 'undefined') {
                          console.log('GA4 event: affiliate_click', {
                            departure: departureCity.name,
                            destination: destination.name,
                            cost_low: lowCost,
                            cost_high: highCost
                          });
                          if ((window as any).gtag) {
                            (window as any).gtag('event', 'affiliate_click', {
                              departure_city: departureCity.name,
                              destination_city: destination.name,
                            });
                          }
                          window.dispatchEvent(new CustomEvent('affiliate_click', {
                            detail: { departure: departureCity.name, destination: destination.name }
                          }));
                        }
                      } catch (e) {
                        console.error('GA4 error:', e);
                      }

                      // Open travel booking platform with dynamic params
                      const dep = departureCity.name.replace(/市|地区|盟|州/g, '');
                      const arr = destination.name.replace(/市|地区|盟|州/g, '');
                      const ctripUrl = `https://m.ctrip.com/html5/flight/swift/index?depCityName=${encodeURIComponent(dep)}&arrCityName=${encodeURIComponent(arr)}`;
                      window.open(ctripUrl, '_blank');

                      setBookingStep('redirected');
                    }}
                    className="flex-1 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl shadow-[4px_4px_8px_#9fa3a9] text-xs font-semibold text-white active:opacity-90 hover:brightness-105 transition cursor-pointer"
                  >
                    直达票仓 · 抢订特价
                  </button>
                </div>
              </>
            ) : bookingStep === 'redirected' ? (
              <div className="text-center py-4 flex flex-col gap-4 items-center">
                <div className="w-12 h-12 rounded-full bg-[#e0e5ec] shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] flex items-center justify-center text-emerald-600">
                  <Compass className="w-6 h-6 animate-spin-slow" />
                </div>
                <div className="flex flex-col gap-2">
                  <h4 className="font-display font-black text-gray-800 text-sm">
                    官方分销票仓购票确认
                  </h4>
                  <p className="text-[11px] text-gray-500 leading-relaxed max-w-[260px] mx-auto">
                    趣哪儿已为您拉起特价机票与治愈系民宿推荐的快捷直达通道。请确认您在跳转的第三方渠道（携程 / 官方票仓）中已完成付款或预订了吗？
                  </p>
                </div>
                <div className="flex gap-2.5 w-full mt-2">
                  <button
                    onClick={() => setBookingStep('form')}
                    className="flex-1 py-2.5 bg-[#e0e5ec] rounded-xl shadow-[4px_4px_8px_#b8bcc2,-4px_-4px_8px_#ffffff] text-[11px] font-semibold text-gray-500 active:shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] transition"
                  >
                    未售/重新选择
                  </button>
                  <button
                    onClick={() => setBookingStep('success')}
                    className="flex-1 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl shadow-[4px_4px_8px_#9fa3a9] text-[11px] font-semibold text-white active:opacity-90 hover:brightness-105 transition cursor-pointer"
                  >
                    已成功购买付款
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 flex flex-col gap-4 items-center">
                <div className="w-14 h-14 rounded-full bg-[#e0e5ec] shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] flex items-center justify-center text-emerald-600">
                  <Check className="w-7 h-7 stroke-[3]" />
                </div>
                <div className="flex flex-col gap-2">
                  <h4 className="font-display font-black text-gray-800 text-base">
                    恭喜！预订席位索定成功
                  </h4>
                  <p className="text-xs text-gray-500 leading-relaxed max-w-[260px] mx-auto">
                    您已成功获得从 <strong>{departureCity.name}</strong> 直飞 <strong>{destination.name}</strong> 的专属候补尊享航班抢购权！车马已备，静候您的到来。
                  </p>
                </div>
                <button
                  onClick={() => setShowBookingModal(false)}
                  className="w-full mt-2 py-2 bg-[#e0e5ec] rounded-xl shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] text-xs text-emerald-800 font-bold active:shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] transition"
                >
                  太棒了，收到！
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
