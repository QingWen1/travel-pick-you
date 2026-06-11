import { createClient } from '@supabase/supabase-js';
import { Destination, HistoryItem, DepartureCity } from './types';

// Retrieve URL and public anon (publishable) key, supporting both environment injection and default fallbacks.
export const SUPABASE_URL = ((import.meta as any).env?.VITE_SUPABASE_URL || 'https://lrzbdxtnnvwgyvlhaqvl.supabase.co').trim();
export const SUPABASE_ANON_KEY = ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY || 'sb_publishable_PvSOVT9AqyuH1QzA-y24sQ_3SI81xH3').trim();


export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/**
 * Custom table checking utility: tests if a table is readable.
 * Helps to determine if the tables are setup in Supabase SQL editor.
 */
export async function testDatabaseConnectivity(): Promise<{ connected: boolean; tablesExist: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('tpy_users').select('username').limit(1);
    if (!error) {
      return { connected: true, tablesExist: true };
    }
    
    // Check if the error is a missing relation error (code 'PGRST116' or message containing "does not exist")
    if (error.code === 'PGRST116' || error.message?.includes('does not exist')) {
      return { connected: true, tablesExist: false, error: '请在 Supabase SQL 运行区域初始化数据表' };
    }
    
    return { connected: false, tablesExist: false, error: error.message };
  } catch (err: any) {
    return { connected: false, tablesExist: false, error: err.message || '网络连接异常' };
  }
}

/**
 * Register user in tpy_users table.
 */
export async function dbRegisterUser(username: string, passwordSecret: string): Promise<{ success: boolean; isAdmin?: boolean; message: string }> {
  try {
    const isSpecialAdmin = username.toLowerCase() === 'admin@travel.you';
    
    // Check if user already exists
    const { data, error } = await supabase
      .from('tpy_users')
      .select('username')
      .eq('username', username)
      .maybeSingle();

    if (error) throw error;
    if (data) {
      return { success: false, message: '该旅人代号已被注册，请输入对应密码登录' };
    }

    // Insert new user record
    const { error: insertError } = await supabase
      .from('tpy_users')
      .insert([{ 
        username, 
        password: passwordSecret,
        is_admin: isSpecialAdmin 
      }]);

    if (insertError) throw insertError;
    return { success: true, isAdmin: isSpecialAdmin, message: '注册并签到成功！' };
  } catch (error: any) {
    console.warn('dbRegisterUser failed: ', error);
    return { success: false, message: error.message || '注册发生异常，请检查 Supabase 表结构' };
  }
}

/**
 * Login user in tpy_users table. If the database tables are not ready,
 * it will gracefully inform the caller.
 */
export async function dbLoginUser(username: string, passwordSecret: string): Promise<{ success: boolean; isNewUser: boolean; isAdmin?: boolean; message: string }> {
  try {
    const { data, error } = await supabase
      .from('tpy_users')
      .select('*')
      .eq('username', username)
      .maybeSingle();

    if (error) {
      // Missing table fallback
      if (error.message?.includes('does not exist') || error.code === '42P01') {
        return { success: false, isNewUser: false, message: 'DATABASE_TABLES_MISSING' };
      }
      throw error;
    }

    if (!data) {
      return { success: false, isNewUser: false, message: '找不到这位旅人，请先点击【加入旅人】注册哦 🍃' };
    }

    if (data.password !== passwordSecret) {
      return { success: false, isNewUser: false, message: '随心密码不匹配，请重新输入或换一个代号' };
    }

    return { 
      success: true, 
      isNewUser: false, 
      isAdmin: !data ? false : (!!data.is_admin || username.toLowerCase() === 'admin@travel.you'), 
      message: '签到登录成功，欢迎归队！' 
    };
  } catch (error: any) {
    console.warn('dbLoginUser failed: ', error);
    return { success: false, isNewUser: false, message: error.message || '连接异常，请重试' };
  }
}

/**
 * Save a newly selected / rolled destination to user roll history.
 */
export async function dbSaveRollHistory(username: string, item: HistoryItem): Promise<boolean> {
  try {
    // Robust UUID assurance:
    // Some postgres schemas configure id as type UUID. If item.id is a numeric string (e.g. from local storage),
    // it will fail postgres UUID syntax verification. Ensure it is a valid UUID structure.
    let targetId = item.id;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(targetId)) {
      targetId = typeof crypto !== 'undefined' && crypto.randomUUID 
        ? crypto.randomUUID() 
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });
    }

    const { error } = await supabase
      .from('tpy_history')
      .insert([{
        id: targetId,
        username: username,
        destination_id: item.destination.id,
        rolled_at: item.rolledAt,
        departure_city: item.departureCity,
        distance: item.distance
      }]);

    if (error) {
      // Ignore duplicate key violation (code 23505) as database already contains it
      if (error.code === '23505') {
        return true;
      }
      throw error;
    }
    return true;
  } catch (err) {
    console.warn('dbSaveRollHistory failed:', err);
    return false;
  }
}

/**
 * Fetch the latest 5 roll histories from the Supabase cloud cluster.
 */
export async function dbFetchRollHistory(username: string, allDestinations: Destination[]): Promise<HistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('tpy_history')
      .select('*')
      .eq('username', username)
      .order('created_at', { ascending: false })
      .limit(5);

    if (error) throw error;
    if (!data) return [];

    const list: HistoryItem[] = [];
    for (const record of data) {
      const dest = allDestinations.find((d) => d.id === record.destination_id);
      if (dest) {
        list.push({
          id: record.id,
          destination: dest,
          rolledAt: record.rolled_at,
          departureCity: record.departure_city,
          distance: Number(record.distance)
        });
      }
    }
    return list;
  } catch (err) {
    console.warn('dbFetchRollHistory failed:', err);
    return [];
  }
}

/**
 * Delete all history items for a given registered member in Supabase server node.
 */
export async function dbClearRollHistory(username: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('tpy_history')
      .delete()
      .eq('username', username);

    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('dbClearRollHistory failed:', err);
    return false;
  }
}

/**
 * Sync heart favorites list to Supabase database clusters.
 */
export async function dbSaveFavorite(username: string, destinationId: string, isFavorited: boolean): Promise<boolean> {
  try {
    if (isFavorited) {
      const { error } = await supabase
        .from('tpy_favorites')
        .upsert([{ username, destination_id: destinationId }]);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('tpy_favorites')
        .delete()
        .match({ username, destination_id: destinationId });
      if (error) throw error;
    }
    return true;
  } catch (err) {
    console.warn('dbSaveFavorite failed:', err);
    return false;
  }
}

/**
 * Retrieve user favorites from cloud database index.
 */
export async function dbGetFavorites(username: string): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('tpy_favorites')
      .select('destination_id')
      .eq('username', username);

    if (error) throw error;
    if (!data) return [];
    return data.map((record) => record.destination_id);
  } catch (err) {
    console.warn('dbGetFavorites failed:', err);
    return [];
  }
}

/**
 * Fetch all decoupled destinations from the Supabase `global_destinations` table.
 */
export async function dbFetchAllDestinations(): Promise<Destination[] | null> {
  try {
    const { data, error } = await supabase
      .from('global_destinations')
      .select('*')
      .order('id', { ascending: true });

    if (error) throw error;
    if (!data || data.length === 0) return null;

    return data.map((d: any) => ({
      id: d.id,
      name: d.city || d.name,
      engName: d.engName || d.eng_name || `${d.city || d.name}, ${d.country}`,
      country: d.country,
      province: d.province || '',
      lat: Number(d.lat),
      lng: Number(d.lng),
      desc: d.description || d.desc || '',
      budgetLevel: d.budget_level || d.budgetLevel || '¥',
      averageCost: Number(d.average_cost || d.averageCost || 800),
      visaType: d.visa_type || d.visaType || '免签',
      tags: d.tags || [],
      topSpots: d.top_spots || d.topSpots || [],
      topFoods: d.top_foods || d.topFoods || [],
      bestSeason: d.best_season || d.bestSeason || '四季皆宜',
      bestSeasonIcon: d.best_season_icon || d.bestSeasonIcon || '🌸',
      bestSeasonMonths: d.best_season_months || d.bestSeasonMonths || [1,2,3,4,5,6,7,8,9,10,11,12],
      seasonalTip: d.seasonal_tip || d.seasonalTip || '随时准备出发',
      timeZoneOffset: Number(d.time_zone_offset || d.timeZoneOffset || 0),
      dangerLevel: Number(d.danger_level || d.dangerLevel || 0),
      rating: Number(d.rating || d.rating || 5.0)
    }));
  } catch (err) {
    console.warn('dbFetchAllDestinations table did not exist or failed:', err);
    return null;
  }
}

/**
 * Fetch all registered users for the Admin Console table statistics.
 */
export async function dbFetchAllUsersForAdmin(): Promise<any[]> {
  try {
    const { data, error } = await supabase
      .from('tpy_users')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.warn('dbFetchAllUsersForAdmin failed:', err);
    return [];
  }
}

/**
 * Fetch all random roll history items to compile stats on the Admin Console.
 */
export async function dbFetchAllHistoryForAdmin(): Promise<any[]> {
  try {
    const { data, error } = await supabase
      .from('tpy_history')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.warn('dbFetchAllHistoryForAdmin failed:', err);
    return [];
  }
}

/**
 * Fetch list of departure cities from Supabase (custom table).
 * Returns null if the table does not exist yet so the app can fallback gracefully.
 */
export async function dbFetchDepartures(): Promise<DepartureCity[] | null> {
  try {
    const { data, error } = await supabase
      .from('tpy_departures')
      .select('name, lat, lng')
      .order('name', { ascending: true });

    if (error) {
      if (error.message?.includes('does not exist') || error.code === '42P01') {
        return null;
      }
      throw error;
    }
    return data || [];
  } catch (err) {
    console.warn('dbFetchDepartures failed:', err);
    return null;
  }
}

/**
 * Add a custom departure city to Supabase (and local storage/state via UI logic).
 */
export async function dbAddDeparture(name: string, lat: number, lng: number): Promise<{ success: boolean; message: string }> {
  try {
    const { error } = await supabase
      .from('tpy_departures')
      .upsert([{ name, lat, lng }]);

    if (error) throw error;
    return { success: true, message: '🎉 始发港新增成功！' };
  } catch (err: any) {
    console.warn('dbAddDeparture failed:', err);
    return { success: false, message: err.message || '新增失败，请检查数据库配置' };
  }
}


