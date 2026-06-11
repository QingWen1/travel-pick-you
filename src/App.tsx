import React, { useState, useEffect, useRef } from 'react';
import { Destination, FilterState, HistoryItem, DepartureCity } from './types';
import { DEPARTURE_CITIES } from './destinationsData';
import { calculateHaversineDistance } from './utils';
import InteractiveMap from './components/InteractiveMap';
import FilterPanel from './components/FilterPanel';
import ResultCard from './components/ResultCard';
import HistoryDrawer from './components/HistoryDrawer';
import AdminConsole from './components/AdminConsole';
import { Compass, Volume2, VolumeX, HelpCircle, AlertCircle, Quote, Sparkles, MapPin, Milestone, LogOut, User, Database, Terminal, FileCode, Check, Menu, X } from 'lucide-react';
import {
  testDatabaseConnectivity,
  dbLoginUser,
  dbRegisterUser,
  dbSaveRollHistory,
  dbFetchRollHistory,
  dbClearRollHistory,
  dbSaveFavorite,
  dbGetFavorites,
  dbFetchAllDestinations,
  dbFetchDepartures,
  dbAddDeparture,
} from './supabase';

// Safe LocalStorage wrapper to prevent SecurityError crashing inside sandboxed iframes
const safeStorage = {
  getItem(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn(`LocalStorage getItem security block for key "${key}":`, e);
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn(`LocalStorage setItem security block for key "${key}":`, e);
    }
  },
  removeItem(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.warn(`LocalStorage removeItem security block for key "${key}":`, e);
    }
  }
};

export default function App() {
  // 1. Core Filter States with expanded options
  const [filter, setFilter] = useState<FilterState>({
    budget: 'all',
    customBudgetMin: 300,
    customBudgetMax: 1800,
    visa: 'all',
    scope: 'all',
    province: 'all',
    daysType: '4-7',
    customDays: 5,
    selectedTags: [],
  });

  const [allDestinations, setAllDestinations] = useState<Destination[]>([]);
  const [departureCitiesList, setDepartureCitiesList] = useState<DepartureCity[]>(DEPARTURE_CITIES);
  const [departureCity, setDepartureCity] = useState<DepartureCity>(DEPARTURE_CITIES[0]); // Default to 北京
  const [selectedDest, setSelectedDest] = useState<Destination | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const [activeRollId, setActiveRollId] = useState<string | null>(null);
  
  // Local storage lists
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [muted, setMuted] = useState(false);
  
  const [isFallbackRolled, setIsFallbackRolled] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [showWelcomeModal, setShowWelcomeModal] = useState(true);

  // Supabase Database Connection states
  const [dbStatus, setDbStatus] = useState<{ connected: boolean; tablesExist: boolean; checked: boolean; error?: string }>({
    connected: false,
    tablesExist: false,
    checked: false,
  });
  const [showSqlModal, setShowSqlModal] = useState(false);

  // 2. Authentication states
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [currentUserIsAdmin, setCurrentUserIsAdmin] = useState<boolean>(false);
  const [bypassAuth, setBypassAuth] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(window.location.hash === '#/admin');

  // Listen to admin hash routes implicitly
  useEffect(() => {
    const handleHash = () => {
      setIsAdminRoute(window.location.hash === '#/admin');
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  // Lock scroll when mobile menu is opened
  useEffect(() => {
    if (showMobileMenu) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showMobileMenu]);

  // Auto-close mobile menu on scroll
  useEffect(() => {
    const handleScroll = () => {
      if (showMobileMenu) {
        setShowMobileMenu(false);
      }
    };
    if (showMobileMenu) {
      window.addEventListener('scroll', handleScroll, { passive: true });
    }
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [showMobileMenu]);

  // Audio Context Ref to avoid multiple creations
  const audioCtxRef = useRef<AudioContext | null>(null);


  // Load initialized local states & retrieve logged in user token
  useEffect(() => {
    try {
      const savedHist = safeStorage.getItem('tpy_history');
      if (savedHist) setHistory(JSON.parse(savedHist));

      const savedFavs = safeStorage.getItem('tpy_favorites');
      if (savedFavs) setFavorites(JSON.parse(savedFavs));
      
      const savedMute = safeStorage.getItem('tpy_muted');
      if (savedMute) setMuted(savedMute === 'true');

      const savedDeps = safeStorage.getItem('tpy_departures_list');
      if (savedDeps) setDepartureCitiesList(JSON.parse(savedDeps));

      const savedDepCity = safeStorage.getItem('tpy_selected_departure');
      if (savedDepCity) setDepartureCity(JSON.parse(savedDepCity));

      const savedUser = safeStorage.getItem('tpy_user');
      if (savedUser) {
        setCurrentUser(savedUser);
        const savedIsAdmin = safeStorage.getItem('tpy_user_is_admin') === 'true';
        setCurrentUserIsAdmin(savedIsAdmin || savedUser.toLowerCase() === 'admin@travel.you');
      }
    } catch (e) {
      console.warn("Could not reload saved local states: ", e);
    }
  }, []);

  // Dynamic HTML5/IP Geolocation auto-sensing initialization
  useEffect(() => {
    async function autoDetectDeparture() {
      try {
        // If user had selected/saved standard selection previously, respect user intent first
        if (safeStorage.getItem('tpy_selected_departure')) return;

        // Try precise and lightning-fast free SSL IP Geolocation from ipapi.co
        try {
          const res = await fetch('https://ipapi.co/json/');
          if (res.ok) {
            const data = await res.json();
            if (data.city && data.latitude && data.longitude) {
              let name = data.city;
              // Common EN-ZH translation maps for Chinese travelers
              const enToZh: Record<string, string> = {
                'Beijing': '北京', 'Shanghai': '上海', 'Guangzhou': '广州', 'Shenzhen': '深圳',
                'Chengdu': '成都', 'Chongqing': '重庆', 'Hangzhou': '杭州', 'Wuhan': '武汉',
                'Xi\'an': '西安', 'Xian': '西安', 'Nanjing': '南京', 'Changsha': '长沙',
                'Tianjin': '天津', 'Suzhou': '苏州', 'Harbin': '哈尔滨', 'Shenyang': '沈阳',
                'Dalian': '大连', 'Fuzhou': '福州', 'Xiamen': '厦门', 'Qingdao': '青岛',
                'Hefei': '合肥', 'Zhengzhou': '郑州', 'Kunming': '昆明', 'Sanya': '三亚'
              };
              if (enToZh[name]) name = enToZh[name];

              const detected: DepartureCity = {
                name,
                lat: data.latitude,
                lng: data.longitude,
                isCustom: true
              };
              setDepartureCity(detected);
              safeStorage.setItem('tpy_selected_departure', JSON.stringify(detected));
              setToastMessage(`📍 智能感知定位成功：已锁定您当前出发港口【${name}】！`);
              setShowToast(true);
              setTimeout(() => setShowToast(false), 5000);
              return;
            }
          }
        } catch (e) {
          console.warn('IP-based Geolocation failed, trying browser native fallback...', e);
        }

        // Fallback: browser HTML5 navigator geolocation
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            async (position) => {
              try {
                const { latitude, longitude } = position.coords;
                const geoRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&accept-language=zh&lat=${latitude}&lon=${longitude}`);
                if (geoRes.ok) {
                  const geoData = await geoRes.json();
                  const address = geoData.address;
                  const rawCity = address.city || address.town || address.county || address.province || '北京';
                  const cleanCity = rawCity.replace(/市|区|县|省|特别行政区/g, '');
                  const detectedCity: DepartureCity = {
                    name: cleanCity,
                    lat: latitude,
                    lng: longitude,
                    isCustom: true
                  };
                  setDepartureCity(detectedCity);
                  safeStorage.setItem('tpy_selected_departure', JSON.stringify(detectedCity));
                  setToastMessage(`📍 卫星自感定位成功：您当前的出发港口已锁定【${cleanCity}】！`);
                  setShowToast(true);
                  setTimeout(() => setShowToast(false), 5000);
                } else {
                  throw new Error('Reverse geocoding failed');
                }
              } catch (err) {
                // If geocoding fails, save Beijing fallback
                const fallbackCity: DepartureCity = {
                  name: '北京',
                  lat: 39.9042,
                  lng: 116.4074,
                  isCustom: true
                };
                setDepartureCity(fallbackCity);
                safeStorage.setItem('tpy_selected_departure', JSON.stringify(fallbackCity));
              }
            },
            (err) => {
              console.warn('HTML5 Geolocation watch error:', err);
              // Save default Beijing to bypass repeating this setup
              const defaultCity: DepartureCity = {
                name: '北京',
                lat: 39.9042,
                lng: 116.4074,
                isCustom: true
              };
              setDepartureCity(defaultCity);
              safeStorage.setItem('tpy_selected_departure', JSON.stringify(defaultCity));
            },
            { timeout: 7000 }
          );
        } else {
          // If navigator geolocation is missing altogether
          const defaultCity: DepartureCity = {
            name: '北京',
            lat: 39.9042,
            lng: 116.4074,
            isCustom: true
          };
          setDepartureCity(defaultCity);
          safeStorage.setItem('tpy_selected_departure', JSON.stringify(defaultCity));
        }
      } catch (globalErr) {
        console.warn('Global autodetect geolocation exception caught safely:', globalErr);
        // Disaster tolerance default
        const fallbackCity: DepartureCity = {
          name: '北京',
          lat: 39.9042,
          lng: 116.4074,
          isCustom: true
        };
        setDepartureCity(fallbackCity);
        safeStorage.setItem('tpy_selected_departure', JSON.stringify(fallbackCity));
      }
    }
    autoDetectDeparture();
  }, []);

  // Check database connectivity on start & dynamic fetch cloud data
  useEffect(() => {
    async function checkDb() {
      try {
        const res = await testDatabaseConnectivity();
        setDbStatus({
          connected: res.connected,
          tablesExist: res.tablesExist,
          checked: true,
          error: res.error,
        });

        let activeDests: Destination[] = [];
        if (res.tablesExist) {
          try {
            const dbDests = await dbFetchAllDestinations();
            if (dbDests && dbDests.length > 0) {
              setAllDestinations(dbDests);
              activeDests = dbDests;
            } else {
              setToastMessage('🔮 随心游系统提醒：云端数据库目前尚未生成可用的目的地种子，请至管理端注入或点击上方状态指示灯运行 SQL 脚本部署 21 套经典预设。');
              setShowToast(true);
              setTimeout(() => setShowToast(false), 9000);
            }
          } catch (fetchErr: any) {
            console.error('Failed to fetch from Supabase:', fetchErr);
            setToastMessage(`🔌 云端极速对冲同步时遭遇异常（${fetchErr.message || fetchErr}）。我们已启用本地降级无缝防线，保持页面流畅运转！`);
            setShowToast(true);
            setTimeout(() => setShowToast(false), 8000);
          }

          try {
            const dbDeps = await dbFetchDepartures();
            if (dbDeps && dbDeps.length > 0) {
              setDepartureCitiesList(dbDeps);
              safeStorage.setItem('tpy_departures_list', JSON.stringify(dbDeps));
            }
          } catch (depsErr) {
            console.warn('Failed to fetch dynamic departures from Supabase:', depsErr);
          }
        } else {
          setToastMessage('💡 预检提示：检测到您的 Supabase 尚未初始化数据表，点击右上角状态灯即可复制 SQL 代码至 SQL Editor 中一键生成！');
          setShowToast(true);
          setTimeout(() => setShowToast(false), 9000);
        }

        // If logged in already, load their cloud data from Supabase!
        const savedUser = safeStorage.getItem('tpy_user');
        if (savedUser && res.tablesExist) {
          const cloudHist = await dbFetchRollHistory(savedUser, activeDests);
          if (cloudHist && cloudHist.length > 0) {
            setHistory(cloudHist);
          }
          const cloudFavs = await dbGetFavorites(savedUser);
          if (cloudFavs && cloudFavs.length > 0) {
            setFavorites(cloudFavs);
          }
        }
      } catch (err) {
        console.warn('DB check error:', err);
      }
    }
    checkDb();
  }, []);


  // Audio helper synthesizers (using Web Audio API for organic wooden tick-tocks & crystal chimes)
  const initAudio = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }
  };

  const playTickSound = () => {
    if (muted) return;
    try {
      initAudio();
      if (!audioCtxRef.current) return;
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.08);
      
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch (e) {
      // Audio fallback silent
    }
  };

  const playChimeSound = () => {
    if (muted) return;
    try {
      initAudio();
      if (!audioCtxRef.current) return;
      const ctx = audioCtxRef.current;
      const now = ctx.currentTime;
      
      // Celestial crystal bells chimes (five-tone harmony)
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.50]; // C Major scale tones
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const delay = idx * 0.08;
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);
        
        gain.gain.setValueAtTime(0.0, now + delay);
        gain.gain.linearRampToValueAtTime(0.06, now + delay + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.6);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + 0.6);
      });
    } catch (e) {
      // Audio fallback silent
    }
  };

  // State handlers modifiers
  const handleChangeFilter = (nextSlice: Partial<FilterState>) => {
    setFilter((prev) => ({ ...prev, ...nextSlice }));
    playTickSound();
  };

  const handleSelectDepartureCity = (city: DepartureCity) => {
    setDepartureCity(city);
    safeStorage.setItem('tpy_selected_departure', JSON.stringify(city));
    playTickSound();
  };

  const handleAddDepartureCity = async (name: string, lat: number, lng: number): Promise<boolean> => {
    const exists = departureCitiesList.some(c => c.name.trim() === name.trim());
    if (exists) {
      setToastMessage('💡 该始发港已经存在了哦 ~');
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3500);
      return false;
    }

    const newDep: DepartureCity = { name, lat, lng, isCustom: true };
    const updatedList = [...departureCitiesList, newDep];
    setDepartureCitiesList(updatedList);
    safeStorage.setItem('tpy_departures_list', JSON.stringify(updatedList));

    if (dbStatus.tablesExist) {
      const res = await dbAddDeparture(name, lat, lng);
      if (res.success) {
        setToastMessage(`🎉 始发港【${name}】同步至 Supabase 云端极速空间成功！`);
      } else {
        setToastMessage(`🔌 始发港已保存本地离线缓存。云端同步：${res.message}`);
      }
    } else {
      setToastMessage(`🎉 始发港【${name}】已成功保存至本地，如完成 SQL 表结构初始化则可自动云端同步！`);
    }
    setShowToast(true);
    setTimeout(() => setShowToast(false), 5000);
    return true;
  };

  const handleSelectDestinationDirect = (dest: Destination) => {
    if (isRolling) return;
    setSelectedDest(dest);
    setIsFallbackRolled(false);
    playChimeSound();
  };

  const handleToggleFavorite = (id: string) => {
    setFavorites((prev) => {
      let updated;
      const isAdding = !prev.includes(id);
      if (prev.includes(id)) {
        updated = prev.filter((item) => item !== id);
      } else {
        updated = [...prev, id];
      }
      safeStorage.setItem('tpy_favorites', JSON.stringify(updated));

      // Async write back to Supabase database clusters
      if (currentUser && dbStatus.tablesExist) {
        dbSaveFavorite(currentUser, id, isAdding);
      }

      return updated;
    });
    playTickSound();
  };

  const handleClearHistory = () => {
    setHistory([]);
    safeStorage.removeItem('tpy_history');

    // Async clear in Supabase database node
    if (currentUser && dbStatus.tablesExist) {
      dbClearRollHistory(currentUser);
    }

    playTickSound();
  };


  const handleToggleMute = () => {
    const nextMute = !muted;
    setMuted(nextMute);
    safeStorage.setItem('tpy_muted', String(nextMute));
    // Brief tone to provide user feedback
    if (!nextMute) {
      setTimeout(() => {
        try {
          initAudio();
          playTickSound();
        } catch(e) {}
      }, 50);
    }
  };

  // User auth submit procedures (Requirement 1)
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setPasswordError(null);

    const emailInput = username.trim();
    const passInput = password;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    let hasError = false;

    if (!emailInput) {
      setEmailError('邮箱代号不能为空哦 🍃');
      hasError = true;
    } else if (!emailRegex.test(emailInput)) {
      setEmailError('邮箱格式不太对哦 🍃');
      hasError = true;
    }

    if (!passInput) {
      setPasswordError('随心密码不能为空哦 🔒');
      hasError = true;
    } else if (passInput.length < 6) {
      setPasswordError('随心密码至少需要 6 位数哦 🔒');
      hasError = true;
    }

    if (hasError) {
      playTickSound();
      return;
    }

    try {
      if (authMode === 'register') {
        // Register a brand new traveler
        const res = await dbRegisterUser(emailInput, passInput);

        if (res.success) {
          const loggedUser = emailInput;
          const isUserAdmin = !!res.isAdmin;
          setCurrentUser(loggedUser);
          setCurrentUserIsAdmin(isUserAdmin);

          safeStorage.setItem('tpy_user', loggedUser);
          safeStorage.setItem('tpy_user_is_admin', String(isUserAdmin));

          setToastMessage(`✨ 欢迎加入，筑梦旅人 ${isUserAdmin ? '（管理员）' : ''} ${loggedUser}！已为您在 Supabase 极速云数据库初始化空间。`);
          setShowToast(true);
          setTimeout(() => setShowToast(false), 5500);

          // Seed existing offline history/favorites if any exists
          if (dbStatus.tablesExist) {
            if (history.length > 0) {
              for (const item of history) {
                await dbSaveRollHistory(loggedUser, item);
              }
            }
            if (favorites.length > 0) {
              for (const favId of favorites) {
                await dbSaveFavorite(loggedUser, favId, true);
              }
            }
          }

          setTimeout(() => {
            playChimeSound();
          }, 80);
        } else {
          // Check if register failed because tables do not exist in database yet
          const lowerMsg = res.message?.toLowerCase() || '';
          if (lowerMsg.includes('does not exist') || lowerMsg.includes('42p01') || lowerMsg.includes('relation')) {
            const loggedUser = emailInput;
            const isUserAdmin = loggedUser.toLowerCase() === 'admin@travel.you';
            setCurrentUser(loggedUser);
            setCurrentUserIsAdmin(isUserAdmin);
            safeStorage.setItem('tpy_user', loggedUser);
            safeStorage.setItem('tpy_user_is_admin', String(isUserAdmin));
            
            setToastMessage(`🔌 已连通 Supabase！表结构未初始化。已启用本地离线模式保存您的记录。请执行右上角 SQL 初始化创表。`);
            setShowToast(true);
            setTimeout(() => setShowToast(false), 9000);
            
            setTimeout(() => {
              playTickSound();
            }, 80);
          } else {
            setPasswordError(res.message);
            playTickSound();
          }
        }
      } else {
        // Connect to secure Supabase database node for sign in
        const res = await dbLoginUser(emailInput, passInput);

        if (res.success) {
          // Authenticated successfully!
          const loggedUser = emailInput;
          const isUserAdmin = !!res.isAdmin;
          setCurrentUser(loggedUser);
          setCurrentUserIsAdmin(isUserAdmin);

          safeStorage.setItem('tpy_user', loggedUser);
          safeStorage.setItem('tpy_user_is_admin', String(isUserAdmin));

          setToastMessage(`✨ 欢迎归队，筑梦旅人 ${isUserAdmin ? '（管理员）' : ''} ${loggedUser}！已为您自 Supabase 极速云数据库同步最新的盲盒心愿及足迹。`);
          setShowToast(true);
          setTimeout(() => setShowToast(false), 5500);

          // Fetch values from Supabase to sync states
          if (dbStatus.tablesExist) {
            const cloudHist = await dbFetchRollHistory(loggedUser, allDestinations);
            if (cloudHist && cloudHist.length > 0) {
              setHistory(cloudHist);
              safeStorage.setItem('tpy_history', JSON.stringify(cloudHist));
            } else {
              // Seed current local history back to the cloud
              if (history.length > 0) {
                for (const item of history) {
                  await dbSaveRollHistory(loggedUser, item);
                }
              }
            }

            const cloudFavs = await dbGetFavorites(loggedUser);
            if (cloudFavs) {
              setFavorites(cloudFavs);
              safeStorage.setItem('tpy_favorites', JSON.stringify(cloudFavs));
            } else {
              // Seed current local favorites back to the cloud
              if (favorites.length > 0) {
                for (const favId of favorites) {
                  await dbSaveFavorite(loggedUser, favId, true);
                }
              }
            }
          }

          setTimeout(() => {
            playChimeSound();
          }, 80);
        } else {
          if (res.message === 'DATABASE_TABLES_MISSING') {
            // Graceful schema failover: let them login but run local storage fallback and show notice
            const loggedUser = emailInput;
            const isUserAdmin = loggedUser.toLowerCase() === 'admin@travel.you';
            setCurrentUser(loggedUser);
            setCurrentUserIsAdmin(isUserAdmin);
            safeStorage.setItem('tpy_user', loggedUser);
            safeStorage.setItem('tpy_user_is_admin', String(isUserAdmin));
            
            setToastMessage(`🔌 已连通 Supabase！表结构未初始化。已启用本地离线模式保存您的记录。请执行右上角 SQL 初始化创表。`);
            setShowToast(true);
            setTimeout(() => setShowToast(false), 9000);
            
            setTimeout(() => {
              playTickSound();
            }, 80);
          } else {
            // Set soft errors under neumorphic input fields (Requirement 1)
            setPasswordError(res.message);
            playTickSound();
          }
        }
      }
    } catch (err: any) {
      console.error(err);
      setPasswordError(`数据库注册连接发生异常：${err.message || err}`);
      playTickSound();
    }
  };


  const handleBypass = () => {
    setBypassAuth(true);
    playTickSound();
  };

  const handleLogout = () => {
    try {
      safeStorage.removeItem('tpy_user');
      setCurrentUser(null);
      setBypassAuth(false);
      setUsername('');
      setPassword('');
      playTickSound();
    } catch (err) {
      console.error(err);
    }
  };

  // Core Randomized Roulette Blind Box Rolling Mechanism with physical decelerating clicks
  const triggerBlindBoxRoll = () => {
    if (isRolling) return;
    initAudio();

    // Reset fallback markers and selected target
    setSelectedDest(null);
    setIsFallbackRolled(false);
    setIsRolling(true);

    // Scroll results panel into center smoothly on mobile when lucky wheel starts
    setTimeout(() => {
      document.getElementById('tpy-result-console')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);

    // GA4 Core Metric 1: Roller Button Clicked
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'travel_roll', {
        'departure_city': departureCity.name,
        'filter_mode': filter.scope,
      });
    }

    // Filter out unsafe destinations first! (Double locked protection!)
    const safeBase = allDestinations.filter((d) => d.dangerLevel === 0);

    // Apply active user customized filters under the hood
    let candidates = safeBase.filter((d) => {
      // 1. Cascade Country, Province & City matching from dynamic selectors (Requirement 3)
      let cascadeMatch = true;
      if (filter.selectedCountry && filter.selectedCountry !== 'all') {
        cascadeMatch = cascadeMatch && d.country === filter.selectedCountry;
      }
      if (filter.selectedProvince && filter.selectedProvince !== 'all') {
        cascadeMatch = cascadeMatch && d.province === filter.selectedProvince;
      }
      if (filter.selectedCity && filter.selectedCity !== 'all') {
        cascadeMatch = cascadeMatch && d.name === filter.selectedCity;
      }

      // 2. Budget levels matching
      let budgetMatch = true;
      if (filter.budget === 'custom') {
        // Daily expense slider check
        budgetMatch = d.averageCost <= filter.customBudgetMax;
      } else if (filter.budget !== 'all') {
        budgetMatch = d.budgetLevel === filter.budget;
      }

      // 3. Visa matching
      const visaMatch = filter.visa === 'all' || d.visaType === filter.visa;

      // 4. Region scope matching (Chinese matching support)
      let scopeMatch = true;
      const isDomestic = d.country.startsWith('中国') || d.country === '中国大理' || d.country === '中国西藏' || d.country === '中国四川' || d.country === '中国云南' || d.country === '中国新疆' || d.country === '中国福建' || d.country === '中国浙江' || d.country === '中国海南';
      
      if (filter.scope === 'domestic') {
        scopeMatch = isDomestic;
        // Check if selected province is locked, filter by country name containing it
        if (filter.province !== 'all') {
          scopeMatch = isDomestic && (d.country.includes(filter.province) || d.desc.includes(filter.province));
        }
      } else if (filter.scope === 'international') {
        scopeMatch = !isDomestic;
      }

      // 5. Multi vibe tag matches (with OR matching to protect user variance)
      let tagsMatch = true;
      if (filter.selectedTags.length > 0) {
        tagsMatch = filter.selectedTags.some((t) => d.tags.includes(t));
      }

      return cascadeMatch && budgetMatch && visaMatch && scopeMatch && tagsMatch;
    });

    let usingFallback = false;
    // Graceful fallback to avoid blank roll error
    if (candidates.length === 0) {
      candidates = safeBase;
      usingFallback = true;
    }

    // Prepare sequential flashes timeline
    let delay = 50; // Initial interval in milliseconds
    const maxDelay = 420; // Final deceleration threshold
    const candidatesCount = candidates.length;

    let index = 0;

    const runTick = () => {
      const currentCandidate = candidates[index % candidatesCount];
      setActiveRollId(currentCandidate.id);
      playTickSound();

      index++;
      // Decelerate progressively like a real physical wheel clicking
      delay = delay * 1.14;

      if (delay < maxDelay) {
        setTimeout(runTick, delay);
      } else {
        // Landing and lock final destination
        const winningDest = candidates[Math.floor(Math.random() * candidatesCount)];
        
        setTimeout(() => {
          setSelectedDest(winningDest);
          setActiveRollId(null);
          setIsRolling(false);
          setIsFallbackRolled(usingFallback);
          playChimeSound();

          // GA4 Core Metric 2: Blind Box Result Revealed
          if (typeof window !== 'undefined' && (window as any).gtag) {
            (window as any).gtag('event', 'travel_roll_result', {
              'destination_name': winningDest.name,
              'visa_type': winningDest.visaType,
              'budget': winningDest.budgetLevel,
            });
          }

          // Save to foot logs
          const calcDist = calculateHaversineDistance(
            departureCity.lat,
            departureCity.lng,
            winningDest.lat,
            winningDest.lng
          );

          const now = new Date();
          const pad = (num: number) => String(num).padStart(2, '0');
          const timeString = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

          // Generate RFC4122 v4 compliant UUID
          const uuid = typeof crypto !== 'undefined' && crypto.randomUUID 
            ? crypto.randomUUID() 
            : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
                const r = (Math.random() * 16) | 0;
                const v = c === 'x' ? r : (r & 0x3) | 0x8;
                return v.toString(16);
              });

          const newItem: HistoryItem = {
            id: uuid,
            destination: winningDest,
            rolledAt: timeString,
            departureCity: departureCity.name,
            distance: calcDist,
          };

          setHistory((prev) => {
            const updated = [newItem, ...prev.filter((h) => h.destination.id !== winningDest.id)].slice(0, 5);
            safeStorage.setItem('tpy_history', JSON.stringify(updated));
            return updated;
          });

          // Sync roll history item to Supabase database clusters
          if (currentUser && dbStatus.tablesExist) {
            dbSaveRollHistory(currentUser, newItem);
          }

          // Show notifications if fallback matches occurred
          if (usingFallback) {
            setToastMessage('🔮 没有找到严格符合特定条件的印记。为了不虚此行，缘分系统已自动为您扩大搜索至全球同样美好的秘境！');
            setShowToast(true);
            setTimeout(() => setShowToast(false), 5500);
          }
        }, 300);
      }
    };

    // Begin recursion Ticker
    runTick();
  };

  return (
    <div className="min-h-screen bg-[#e0e5ec] text-gray-700 flex flex-col font-sans transition-all duration-300 relative selection:bg-gray-400/20 selection:text-gray-800">
      
      {/* 1. Healing Toast Alert Popups */}
      {showToast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[10000] w-full max-w-sm px-4 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-[#e0e5ec] rounded-2xl p-4 shadow-[10px_10px_20px_#9fa3a9,-10px_-10px_20px_#ffffff] border-l-4 border-amber-500 flex gap-3 items-start">
            <AlertCircle className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
            <div className="flex-1 flex flex-col gap-1 text-xs">
              <span className="font-bold text-gray-700">暖心缘分通告</span>
              <p className="text-gray-500 leading-relaxed">{toastMessage}</p>
            </div>
            <button
              onClick={() => setShowToast(false)}
              className="text-gray-400 hover:text-gray-600 text-xs font-bold"
            >
              忽略
            </button>
          </div>
        </div>
      )}

      {/* 2. Top Navigation header (Apple-inspired Neumorphic Frosted Glass Header) */}
      <header className="sticky top-0 z-40 bg-[#e0e5ec]/70 backdrop-blur-xl px-6 py-4 flex items-center justify-between border-b border-white/30 shadow-[0_4px_30px_rgba(0,0,0,0.01)] select-none relative">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] flex items-center justify-center transition-all duration-300 hover:scale-105">
            <Compass className="w-5 h-5 text-emerald-600 animate-[spin_30s_linear_infinite]" />
          </div>
          <div className="flex flex-col">
            <h1 className="font-display font-extrabold text-lg tracking-tight text-gray-800 flex items-center gap-1.5 leading-none">
              <span>Travel Pick You</span>
              <span className="text-[10px] uppercase font-mono text-emerald-700 bg-emerald-100/70 border border-emerald-500/10 px-1.5 py-0.5 rounded-sm hidden md:inline-block">
                趣哪儿随心选 MVP
              </span>
            </h1>
            <span className="text-[10px] text-gray-400 font-medium leading-none mt-1 hidden md:block">
              用轻柔概率邂逅世界的每一个温柔角落
            </span>
          </div>
        </div>

        {/* Header Controls (Sound and guide toggle + Login credential state tracker) */}
        {/* Desktop Controls */}
        <div className="hidden md:flex items-center gap-4">
          {/* User Sign In and status badges */}
          {currentUser ? (
            <div className="flex items-center gap-2 bg-[#e0e5ec]/80 backdrop-blur-md px-3.5 py-1.5 rounded-xl shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] text-xs border border-white/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="font-bold text-gray-700 max-w-[120px] truncate">
                {currentUserIsAdmin ? '🧙‍♂️ 统领: ' : '旅人: '}{currentUser}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="text-[10px] font-bold text-rose-500 hover:text-rose-600 ml-2 border border-rose-200 hover:border-rose-300 bg-[#e0e5ec] px-2 py-0.5 rounded-lg transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-sm hover:scale-[1.04] active:scale-[0.95] cursor-pointer"
              >
                退出
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { 
                  setAuthMode('login'); 
                  setBypassAuth(false); 
                  setCurrentUser(null); 
                  setEmailError(null);
                  setPasswordError(null);
                }}
                className="text-xs font-bold text-emerald-700 bg-[#e0e5ec] px-3.5 py-1.5 rounded-xl shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_3px_#b8bcc2] active:shadow-[inset_2px_2px_4px_#b8bcc2] hover:scale-[1.04] active:scale-[0.95] transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer h-9 flex items-center justify-center whitespace-nowrap"
              >
                登录
              </button>
              <button
                type="button"
                onClick={() => { 
                  setAuthMode('register'); 
                  setBypassAuth(false); 
                  setCurrentUser(null); 
                  setEmailError(null);
                  setPasswordError(null);
                }}
                className="text-xs font-bold text-teal-800 bg-[#e0e5ec] px-3.5 py-1.5 rounded-xl shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_3px_#b8bcc2] active:shadow-[inset_2px_2px_4px_#b8bcc2] hover:scale-[1.04] active:scale-[0.95] transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer h-9 flex items-center justify-center whitespace-nowrap"
              >
                注册
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-105 active:scale-92 cursor-pointer ${
              muted
                ? 'bg-[#e0e5ec] shadow-[inset_2px_2px_5px_#b8bcc2,inset_-2px_-2px_5px_#ffffff] text-gray-400'
                : 'bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] text-emerald-600'
            }`}
            title={muted ? '开启声效' : '静音模式'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-emerald-600" />}
          </button>

          <button
            type="button"
            onClick={() => setShowWelcomeModal(true)}
            className="w-9 h-9 rounded-full bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_3px_#b8bcc2] hover:scale-105 active:scale-92 flex items-center justify-center text-gray-400 transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
            title="查看玩法导览"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Menu Action Button & Dropdown Area */}
        <div className="flex md:hidden items-center">
          <button
            type="button"
            onClick={() => {
              setShowMobileMenu(!showMobileMenu);
              playTickSound();
            }}
            className={`w-9 h-9 rounded-full bg-[#e0e5ec] flex items-center justify-center transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer select-none hover:scale-105 active:scale-92 ${
              showMobileMenu
                ? 'shadow-[inset_2px_2px_5px_#b8bcc2,inset_-2px_-2px_5px_#ffffff] text-emerald-600'
                : 'shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] text-gray-500 hover:text-gray-700'
            }`}
            title="快捷菜单"
          >
            {showMobileMenu ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {/* Global Transparent Backdrop to intercept click-away */}
        {showMobileMenu && (
          <div 
            className="fixed inset-0 z-30 bg-black/5 backdrop-blur-xs transition-opacity duration-300" 
            onClick={() => setShowMobileMenu(false)} 
          />
        )}

        {/* Mobile Dropdown drawer wrapper (Apple Frosted Glass) */}
        {showMobileMenu && (
          <div className="absolute top-[68px] right-6 z-50 w-64 bg-[#e0e5ec]/85 backdrop-blur-xl rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.12),12px_12px_24px_rgba(184,188,194,0.35),-12px_-12px_24px_rgba(255,255,255,0.9)] border border-white/40 p-4 flex flex-col gap-4 animate-in fade-in slide-in-from-top-3 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]">
            {/* User status inside mobile menu */}
            {currentUser ? (
              <div className="flex flex-col gap-2.5 p-3 bg-[#e0e5ec]/90 backdrop-blur-md rounded-xl shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] border border-white/10">
                <div className="flex items-center gap-1.5 text-xs text-gray-750 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="truncate max-w-[180px] font-semibold" title={currentUser}>
                    {currentUserIsAdmin ? '🧙‍♂️ 统领: ' : '旅人: '}{currentUser}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleLogout();
                    setShowMobileMenu(false);
                    playTickSound();
                  }}
                  className="w-full py-2 text-center text-xs font-bold text-rose-500 hover:text-rose-600 bg-[#e0e5ec]/60 border border-rose-200/50 hover:border-rose-300 hover:scale-[1.03] active:scale-[0.96] rounded-lg shadow-sm transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
                >
                  退出登录 / 退队
                </button>
              </div>
            ) : (
              <div className="flex gap-2.5 w-full">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setBypassAuth(false);
                    setCurrentUser(null);
                    setEmailError(null);
                    setPasswordError(null);
                    setShowMobileMenu(false);
                    playTickSound();
                  }}
                  className="flex-1 py-2 text-center text-xs font-bold text-emerald-700 bg-[#e0e5ec] rounded-xl shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_3px_#b8bcc2] active:shadow-[inset_2px_2px_4px_#b8bcc2] hover:scale-[1.04] active:scale-[0.95] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
                >
                  登录
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setBypassAuth(false);
                    setCurrentUser(null);
                    setEmailError(null);
                    setPasswordError(null);
                    setShowMobileMenu(false);
                    playTickSound();
                  }}
                  className="flex-1 py-2 text-center text-xs font-bold text-teal-800 bg-[#e0e5ec] rounded-xl shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_3px_#b8bcc2] active:shadow-[inset_2px_2px_4px_#b8bcc2] hover:scale-[1.04] active:scale-[0.95] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
                >
                  注册
                </button>
              </div>
            )}

            {/* Micro Controls row */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  handleToggleMute();
                  playTickSound();
                }}
                className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-[0.94] text-xs font-semibold cursor-pointer ${
                  muted
                    ? 'bg-[#e0e5ec] shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] text-gray-400'
                    : 'bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] text-emerald-600'
                }`}
              >
                {muted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>静音</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>有声</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowWelcomeModal(true);
                  setShowMobileMenu(false);
                  playTickSound();
                }}
                className="py-2 px-1 rounded-xl bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] hover:shadow-[1px_1px_3px_#b8bcc2] hover:scale-[1.04] active:scale-[0.94] flex items-center justify-center gap-1.5 text-xs text-gray-500 font-semibold transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-gray-400" />
                <span>玩法导览</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 3. Main Master View Grid Area / Admin Console Route Switch */}
      {isAdminRoute ? (
        currentUserIsAdmin ? (
          <AdminConsole allDestinations={allDestinations} onClose={() => { window.location.hash = ''; }} />
        ) : (
          <div className="flex-1 w-full max-w-lg mx-auto px-4 py-16 flex flex-col items-center justify-center text-center">
            <div className="bg-[#e0e5ec] p-8 rounded-3xl shadow-[16px_16px_36px_#b8bcc2,-16px_-16px_36px_#ffffff] flex flex-col items-center gap-6 text-center border border-white/20">
              <div className="w-14 h-14 rounded-2xl bg-[#e0e5ec] shadow-[inset_3px_3px_6px_#b8bcc2,inset_-3px_-3px_6px_#ffffff] flex items-center justify-center text-rose-600 animate-pulse">
                <Terminal className="w-7 h-7" />
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-display font-black text-gray-800 text-base md:text-lg">
                  🔒 管理端鉴权安全锁 (Admin Restriction)
                </h3>
                <p className="text-xs text-rose-800 font-medium bg-[#fce8e6] px-4 py-2.5 rounded-xl border border-red-200/40 shadow-inner leading-relaxed">
                  检测到您正试图通过隐蔽路由访问后台决策中心，但当前账号不具备决策决策权。
                </p>
                <div className="text-[11px] text-gray-400 mt-2 leading-relaxed">
                  提示：请使用管理团队员身份（或特殊测试代号 <span className="font-bold text-gray-600 font-mono select-all">admin@travel.you</span>）签到登录。
                </div>
              </div>

              <div className="flex gap-3 w-full animate-in fade-in zoom-in duration-200">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setUsername('admin@travel.you');
                    setPassword('123456');
                    setBypassAuth(false);
                    setCurrentUser(null);
                    setEmailError(null);
                    setPasswordError(null);
                  }}
                  className="flex-1 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl shadow-[4px_4px_8px_#b8bcc2] text-xs font-bold transition-all brightness-105 active:scale-[0.98] cursor-pointer"
                >
                  快捷代理登录 (测试凭证)
                </button>
                <button
                  type="button"
                  onClick={() => { window.location.hash = ''; }}
                  className="flex-1 py-3 bg-[#e0e5ec] text-gray-550 rounded-xl shadow-[4px_4px_8px_#b8bcc2,-4.5px_-4.5px_8px_#ffffff] text-xs font-bold active:shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] transition cursor-pointer"
                >
                  返回主页沙盒
                </button>
              </div>
            </div>
          </div>
        )
      ) : (
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6 md:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* left column: View Map & Filter Controller Frame */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            
            {/* A. Dynamic Interactive Map Frame */}
            <div className="flex flex-col gap-3">
              <InteractiveMap
                destinations={allDestinations}
                selectedDest={selectedDest}
                isRolling={isRolling}
                activeRollId={activeRollId}
                onSelectDest={handleSelectDestinationDirect}
                departureCity={departureCity}
                isLoggedIn={!!currentUser || bypassAuth}
              />
            </div>

            {/* B. Filter Regulator Widget */}
            <FilterPanel
              filter={filter}
              onChangeFilter={handleChangeFilter}
              departureCity={departureCity}
              onSelectDepartureCity={handleSelectDepartureCity}
              allDestinations={allDestinations}
              departureCitiesList={departureCitiesList}
              onAddDepartureCity={handleAddDepartureCity}
            />

            {/* C. Interactive tactile blindbox pull switch lever core */}
            <div className="my-2 flex flex-col items-center justify-center py-4 bg-[#e0e5ec] rounded-2xl shadow-[inset_4px_4px_8px_#b8bcc2,inset_-4px_-4px_8px_#ffffff] p-6 text-center select-none gap-4">
              <div className="max-w-sm">
                <span className="text-[10px] font-mono text-emerald-600 font-bold bg-emerald-500/10 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  COSMIC BLINDBOX SYSTEM
                </span>
                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  按下一颗温柔舒适的物理按钮，去往符合您偏好的 safe-travel 幸运目的地。
                </p>
              </div>

              {/* Giant Circular Tactile Button */}
              <div className="relative">
                {/* Pulsing ring loops during inactive waiting phase */}
                {!isRolling && (
                  <div className="absolute inset-0 rounded-full bg-emerald-500/10 scale-125 animate-ping opacity-40 pointer-events-none"></div>
                )}
                
                <button
                  type="button"
                  disabled={isRolling}
                  onClick={triggerBlindBoxRoll}
                  className={`w-28 h-28 rounded-full font-display font-black text-xs tracking-tight flex flex-col justify-center items-center gap-1.5 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] border border-white/20 cursor-pointer ${
                    isRolling
                      ? 'bg-[#e0e5ec] shadow-[inset_6px_6px_12px_#b8bcc2,inset_-6px_-6px_12px_#ffffff] text-amber-600 scale-[0.91] font-bold cursor-not-allowed'
                      : 'bg-[#e0e5ec] shadow-[10px_10px_25px_#9fa3a9,-10px_-10px_25px_#ffffff] text-emerald-800 hover:shadow-[14px_14px_28px_#9fa3a9,-14px_-14px_28px_#ffffff] hover:scale-[1.04] active:scale-[0.91] active:shadow-[inset_8px_8px_16px_#b8bcc2,inset_-8px_-8px_16px_#ffffff]'
                  }`}
                >
                  <Compass className={`w-8 h-8 transition-transform duration-500 ${isRolling ? 'text-amber-500 animate-spin' : 'text-emerald-700 animate-[spin_20s_linear_infinite]'}`} />
                  <span className="text-[11px] leading-tight font-extrabold uppercase tracking-wide">
                    {isRolling ? '锁定中...' : '随心抽取'}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-gray-500 font-semibold h-5">
                <span>📍 当前始发港：<strong className="text-gray-700 font-bold">{departureCity.name}</strong></span>
              </div>
            </div>

          </div>

          {/* Right column: Results display panel & historic footer drawer */}
          <div id="tpy-result-console" className="lg:col-span-4 flex flex-col gap-6">
            
            {/* Result visual details card */}
            <ResultCard
              destination={selectedDest}
              isRolling={isRolling}
              departureCity={departureCity}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
            />

            {/* Foot footprint & Favorite checklist logs */}
            <HistoryDrawer
              history={history}
              favorites={favorites}
              allDestinations={allDestinations}
              onSelectDest={handleSelectDestinationDirect}
              onClearHistory={handleClearHistory}
            />
          </div>

        </main>
      )}

      {/* 4. Elegant Editorial zen footer line */}
      <footer className="mt-auto py-10 bg-[#e0e5ec] text-center border-t border-gray-400/5 select-none text-xs text-gray-400 font-display italic flex flex-col gap-1.5">
        <div className="flex justify-center items-center gap-1">
          <Quote className="w-3.5 h-3.5 rotate-180" />
          <span>人生是旷野，不是轨道。去向风吹过的彼岸。</span>
          <Quote className="w-3.5 h-3.5" />
        </div>
        <p className="text-[10px] text-gray-400/65 font-mono">
          Travel Pick You · Neumorphic healing MVP project © 2026.
        </p>
      </footer>

      {/* Supabase SQL table initiator modal guidelines */}
      {showSqlModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/20 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-[#e0e5ec] rounded-3xl w-full max-w-lg p-8 shadow-[16px_16px_36px_#9fa3a9,-16px_-16px_36px_#ffffff] flex flex-col gap-5 border border-white/20 relative text-left">
            <button
              onClick={() => setShowSqlModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#e0e5ec] shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff] hover:shadow-[1px_1px_2px_#b8bcc2,-1px_-1px_2px_#ffffff] flex items-center justify-center text-gray-500 active:shadow-[inset_1.5px_1.5px_3px_#b8bcc2,inset_-1.5px_-1.5px_3px_#ffffff] transition-all cursor-pointer"
            >
              ✗
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#e0e5ec] shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] flex items-center justify-center text-emerald-600">
                <Database className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <h3 className="font-display font-black text-gray-800 text-sm md:text-base leading-none">
                  Supabase 数据库 SQL 初始指引 🔌
                </h3>
                <span className="text-[10px] text-gray-400 font-mono mt-1">
                  STATUS: {dbStatus.tablesExist ? 'CONNECTED & READABLE ✅' : 'TABLES NOT FOUND ⚠️'}
                </span>
              </div>
            </div>

            <p className="text-xs text-gray-500 leading-relaxed bg-[#e0e5ec] p-3.5 rounded-xl shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff]">
              请将以下 SQL 创表语句复制，粘贴至您的 <strong className="text-emerald-700">Supabase Console Dashboard ➔ SQL Editor</strong> 内执行。然后刷新即可开启实时数据同步！
            </p>

            <div className="relative">
              <textarea
                readOnly
                value={`-- 创用户表
CREATE TABLE IF NOT EXISTS tpy_users (
  username TEXT PRIMARY KEY,
  password TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 创旅人足迹表
CREATE TABLE IF NOT EXISTS tpy_history (
  id TEXT PRIMARY KEY,
  username TEXT REFERENCES tpy_users(username) ON DELETE CASCADE,
  destination_id TEXT NOT NULL,
  rolled_at TEXT NOT NULL,
  departure_city TEXT NOT NULL,
  distance NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 创旅人心愿单表
CREATE TABLE IF NOT EXISTS tpy_favorites (
  username TEXT REFERENCES tpy_users(username) ON DELETE CASCADE,
  destination_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (username, destination_id)
);

-- 创始发枢纽配置表 (Dynamic Departures)
CREATE TABLE IF NOT EXISTS tpy_departures (
  name TEXT PRIMARY KEY,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 预注入默认核心城市
INSERT INTO tpy_departures (name, lat, lng) VALUES
  ('北京', 39.9042, 116.4074),
  ('上海', 31.2304, 121.4737),
  ('广州', 23.1291, 113.2644),
  ('深圳', 22.5431, 114.0579),
  ('成都', 30.5728, 104.0668),
  ('杭州', 30.2741, 120.1551),
  ('西安', 34.3416, 108.9398)
ON CONFLICT (name) DO NOTHING;

-- 关闭/设置 RLS 安全防护
ALTER TABLE tpy_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE tpy_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE tpy_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE tpy_departures ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read/write" ON tpy_users FOR ALL USING (true);
CREATE POLICY "Allow public read/write" ON tpy_history FOR ALL USING (true);
CREATE POLICY "Allow public read/write" ON tpy_favorites FOR ALL USING (true);
CREATE POLICY "Allow public read/write" ON tpy_departures FOR ALL USING (true);`}
                className="w-full h-44 text-[10px] font-mono text-gray-650 bg-gray-50/50 p-3 rounded-xl border border-gray-300 focus:outline-none focus:border-emerald-500 resize-none shadow-[inset_2px_2px_4px_rgba(0,0,0,0.05)]"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`-- 创用户表
CREATE TABLE IF NOT EXISTS tpy_users (
  username TEXT PRIMARY KEY,
  password TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 创旅人足迹表
CREATE TABLE IF NOT EXISTS tpy_history (
  id TEXT PRIMARY KEY,
  username TEXT REFERENCES tpy_users(username) ON DELETE CASCADE,
  destination_id TEXT NOT NULL,
  rolled_at TEXT NOT NULL,
  departure_city TEXT NOT NULL,
  distance NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 创旅人心愿单表
CREATE TABLE IF NOT EXISTS tpy_favorites (
  username TEXT REFERENCES tpy_users(username) ON DELETE CASCADE,
  destination_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (username, destination_id)
);

-- 创始发枢纽配置表 (Dynamic Departures)
CREATE TABLE IF NOT EXISTS tpy_departures (
  name TEXT PRIMARY KEY,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 预注入默认核心城市
INSERT INTO tpy_departures (name, lat, lng) VALUES
  ('北京', 39.9042, 116.4074),
  ('上海', 31.2304, 121.4737),
  ('广州', 23.1291, 113.2644),
  ('深圳', 22.5431, 114.0579),
  ('成都', 30.5728, 104.0668),
  ('杭州', 30.2741, 120.1551),
  ('西安', 34.3416, 108.9398)
ON CONFLICT (name) DO NOTHING;

-- 关闭/设置 RLS 安全防护
ALTER TABLE tpy_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE tpy_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE tpy_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE tpy_departures ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read/write" ON tpy_users FOR ALL USING (true);
CREATE POLICY "Allow public read/write" ON tpy_history FOR ALL USING (true);
CREATE POLICY "Allow public read/write" ON tpy_favorites FOR ALL USING (true);
CREATE POLICY "Allow public read/write" ON tpy_departures FOR ALL USING (true);`);
                  setToastMessage('📋 SQL 初始化命令已成功复制到剪纸板！快去 Supabase SQL Editor 执行吧。');
                  setShowToast(true);
                  setTimeout(() => setShowToast(false), 4500);
                }}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-750 text-white rounded-xl shadow-[4px_4px_8px_#b8bcc2] text-xs font-semibold text-center transition cursor-pointer"
              >
                复制 SQL 创表语句
              </button>
              <button
                onClick={() => setShowSqlModal(false)}
                className="flex-1 py-3 bg-[#e0e5ec] rounded-xl shadow-[4px_4px_8px_#b8bcc2,-4px_-4px_8px_#ffffff] text-xs font-semibold text-gray-500 active:shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] transition cursor-pointer"
              >
                好的，我知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Soothing Welcome Guide Dialog modal sheet */}
      {showWelcomeModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/15 backdrop-blur-xs transition">
          <div className="bg-[#e0e5ec] rounded-2xl w-full max-w-md p-6 shadow-[12px_12px_28px_#9fa3a9,-12px_-12px_28px_#ffffff] relative flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200 text-left">
            
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#e0e5ec] shadow-[inset_2px_2px_4px_#b8bcc2,inset_-2px_-2px_4px_#ffffff] flex items-center justify-center text-emerald-600">
                <Compass className="w-5 h-5 animate-spin-slow" />
              </div>
              <h3 className="font-display font-black text-gray-800 text-base leading-none">
                趣哪儿随心游 / Travel Pick You ✨
              </h3>
            </div>

            <div className="flex flex-col gap-3 font-normal leading-relaxed text-xs text-gray-600 mt-1">
              <p>
                欢迎来到您的专属旅行目的地盲盒抽取 App。面临规划焦虑和选择困难吗？在这里，我们让概率重新变得浪漫。
              </p>
              
              <div className="grid grid-cols-1 gap-2.5 bg-[#e0e5ec] p-3 rounded-xl shadow-[inset_2.5px_2.5px_5px_#b8bcc2,inset_-2.5px_-2.5px_5px_#ffffff]">
                <div className="flex items-start gap-2 text-[11px]">
                  <span className="text-emerald-600 font-bold flex items-center gap-1 shrink-0 whitespace-nowrap">1. <span className="inline-block opacity-80 saturate-[0.7] scale-[0.95]">🗺️</span> 莫兰迪视觉</span>
                  <span>全平滑、轻盈和缓的纸张般新拟物拟电层，带您静享无压发呆美学。</span>
                </div>
                <div className="flex items-start gap-2 text-[11px]">
                  <span className="text-blue-500 font-bold flex items-center gap-1 shrink-0 whitespace-nowrap">2. <span className="inline-block opacity-80 saturate-[0.7] scale-[0.95]">🎛️</span> 始发与筛选</span>
                  <span>可自定义您的 7 大出港始发本站，并自由组合调适消费、照签、玩法属性。</span>
                </div>
                <div className="flex items-start gap-2 text-[11px]">
                  <span className="text-orange-500 font-bold flex items-center gap-1 shrink-0 whitespace-nowrap">3. <span className="inline-block opacity-80 saturate-[0.7] scale-[0.95]">🔊</span> 听觉与律动</span>
                  <span>内置拟物风木琴嘀嗒及五声极悦音，在缘分流传中体验声音疗愈。</span>
                </div>
                <div className="flex items-start gap-2 text-[11px]">
                  <span className="text-rose-500 font-bold flex items-center gap-1 shrink-0 whitespace-nowrap">4. <span className="inline-block opacity-80 saturate-[0.7] scale-[0.95]">🛡️</span> 守恒安全防线</span>
                  <span>由于自然风暴通报，极端危险带如「黑色风暴洋」已被彻底阻杀，绝对过滤。</span>
                </div>
              </div>

              <p className="text-[11px] text-emerald-700 italic border-l-2 border-emerald-500 pl-2">
                “生活不全是做好的标注。有时候，一张空白的随机折页航票，更能听清旷野里的微风。”
              </p>
            </div>

            <button
              onClick={() => setShowWelcomeModal(false)}
              className="w-full mt-3 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl shadow-[4px_4px_8px_#9fa3a9] text-xs font-semibold text-white hover:brightness-105 active:opacity-95 transition-all text-center uppercase tracking-wider"
            >
              开启我的温柔随机之旅
            </button>
          </div>
        </div>
      )}

      {/* 6. Neumorphic Glassmorphic Login Overlay Dialog (Requirements 1) */}
      {!currentUser && !bypassAuth && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/20 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-[#e0e5ec] rounded-3xl w-full max-w-sm p-8 shadow-[16px_16px_36px_#9fa3a9,-16px_-16px_36px_#ffffff] flex flex-col gap-4 border border-white/20 relative">
            
            <div className="flex flex-col items-center gap-2 text-center mb-1">
              <div className="w-11 h-11 rounded-2xl bg-[#e0e5ec] shadow-[3px_3px_6px_#b8bcc2,-3px_-3px_6px_#ffffff] flex items-center justify-center text-emerald-600">
                <Compass className="w-5.5 h-5.5 animate-[spin_10s_linear_infinite]" />
              </div>
              <h2 className="font-display font-black text-lg text-gray-800 tracking-tight mt-1.5">
                {authMode === 'login' ? '旅人签到 · 归队' : '新旅人注册 · 起程'}
              </h2>
              <span className="text-[11px] text-gray-400 font-medium leading-relaxed">
                {authMode === 'login' ? '欢迎回到随心游。输入您的邮箱名快速进入：' : '在这里开启您的首航吧！设置属于您的专属随缘印记：'}
              </span>
            </div>

            {/* Premium segmented switches */}
            <div className="grid grid-cols-2 p-1 bg-[#e0e5ec] rounded-xl shadow-[inset_2.5px_2.5px_5px_#b8bcc2,inset_-2.5px_-2.5px_5px_#ffffff] text-xs font-bold">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setEmailError(null); setPasswordError(null); }}
                className={`py-2 rounded-lg transition-all cursor-pointer ${authMode === 'login' ? 'bg-[#e0e5ec] text-emerald-700 shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff]' : 'text-gray-400 hover:text-gray-600'}`}
              >
                随缘登录
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setEmailError(null); setPasswordError(null); }}
                className={`py-2 rounded-lg transition-all cursor-pointer ${authMode === 'register' ? 'bg-[#e0e5ec] text-teal-800 shadow-[2px_2px_4px_#b8bcc2,-2px_-2px_4px_#ffffff]' : 'text-gray-400 hover:text-gray-600'}`}
              >
                加入旅人
              </button>
            </div>

            <form onSubmit={handleLoginSubmit} className="flex flex-col gap-3.5 text-left">
              {/* Account recessed input code block */}
              <div className="flex flex-col gap-1 label-input-combination">
                <label className="text-[10px] uppercase font-bold text-gray-450 tracking-wider">
                  旅人电子名章 / 邮箱 (Email Address)
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  placeholder="如: traveler@picker.com"
                  className="w-full text-xs text-gray-700 bg-[#e0e5ec] rounded-xl px-4 py-2.5 shadow-[inset_2.5px_2.5px_5px_#b8bcc2,inset_-2.5px_-2.5px_5px_#ffffff] border-none focus:outline-none"
                />

                {/* Requirement 1: Low-saturation Neumorphic Micro-Concave Error Warning Bubble */}
                {emailError && (
                  <div className="mt-1 px-3 py-1.5 rounded-xl text-[10.5px] text-rose-800 bg-[#fce8e6] border border-red-200/40 shadow-[inset_1.5px_1.5px_3px_#b8bcc2,inset_-1.5px_-1.5px_3px_#ffffff] animate-in slide-in-from-top-1 duration-200">
                    {emailError}
                  </div>
                )}
              </div>

              {/* Password recessed input code block */}
              <div className="flex flex-col gap-1 label-input-combination">
                <label className="text-[10px] uppercase font-bold text-gray-450 tracking-wider">
                  专属随心密码 (Password)
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder="请输入 6 位及以上密码..."
                  className="w-full text-xs text-gray-700 bg-[#e0e5ec] rounded-xl px-4 py-2.5 shadow-[inset_2.5px_2.5px_5px_#b8bcc2,inset_-2.5px_-2.5px_5px_#ffffff] border-none focus:outline-none"
                />

                {/* Requirement 1: Low-saturation Neumorphic Micro-Concave Error Warning Bubble */}
                {passwordError && (
                  <div className="mt-1 px-3 py-1.5 rounded-xl text-[10.5px] text-rose-800 bg-[#fce8e6] border border-red-200/40 shadow-[inset_1.5px_1.5px_3px_#b8bcc2,inset_-1.5px_-1.5px_3px_#ffffff] animate-in slide-in-from-top-1 duration-200">
                    {passwordError}
                  </div>
                )}
              </div>

              {/* Raised login button */}
              <button
                type="submit"
                className="w-full mt-1.5 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl shadow-[5px_5px_10px_#b8bcc2] hover:shadow-[2px_2px_4px_#b8bcc2] text-xs font-bold text-white hover:brightness-105 active:scale-[0.99] transition-all uppercase tracking-wider cursor-pointer text-center"
              >
                {authMode === 'login' ? '开启旅行缘分' : '生成旅人专属印章'}
              </button>
            </form>

            <div className="w-full flex items-center justify-center gap-2.5 my-0.5">
              <span className="w-full h-[1.5px] bg-gray-450/10"></span>
              <span className="text-[9px] text-gray-400 uppercase font-black whitespace-nowrap">OR</span>
              <span className="w-full h-[1.5px] bg-gray-450/10"></span>
            </div>

            {/* Sunken secondary bypass button */}
            <button
              type="button"
              onClick={handleBypass}
              className="w-full py-3 bg-[#e0e5ec] rounded-xl shadow-[inset_2.5px_2.5px_5px_#b8bcc2,inset_-2.5px_-2.5px_5px_#ffffff] text-xs font-bold text-gray-400 hover:text-gray-600 active:opacity-95 transition-all text-center cursor-pointer"
            >
              先随心游历一番 🐾
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
