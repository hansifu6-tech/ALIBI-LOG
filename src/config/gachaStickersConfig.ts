import { supabase } from '../supabase';
import type { DailyRecord } from '../types';

export type GachaRarity = 'R' | 'SR' | 'SSR';
export type GachaItemKind = 'sticker' | 'tape';

export interface GachaSticker {
  id: string;
  seriesId: string;
  kind: GachaItemKind;
  num: string;
  name: string;
  rarity: GachaRarity;
  image: string;
  /** Optional CSS backgroundPosition for horizontal-cropped tapes (defaults to 'center') */
  bgPos?: string;
}

export interface GachaSeries {
  id: string;
  name: string;
  shortName: string;
  emoji: string;
  kind: GachaItemKind;
  subtitle: string;
  accent: string;
  /** If set, all items in the required series must be collected before drawing this series */
  requiresSeriesId?: string;
  stickers: GachaSticker[];
}

export interface GachaUnlockedEntry {
  firstDate: string;
  count: number;
}

export interface GachaState {
  unlocked: Record<string, GachaUnlockedEntry>;
  totalDrawsUsed: number;
  dupStreakBySeries: Record<string, number>;
  /** Start date (user's real local date when feature first activated); only full-habit days >= launchDate earn draws */
  launchDate?: string;
  updatedAt?: string;
}

export const GACHA_PITY_THRESHOLD = 3;
/** Launch date for habit gacha draws (only full-habit days in [launchDate, today] count) */
export const GACHA_LAUNCH_DATE = '2026-10-01';

const BOTANICAL_V1_RAW: Array<{ n: number; name: string; rarity: GachaRarity }> = [
  // R · 常规 (14 枚 · 60%)
  { n: 1, name: '四叶草', rarity: 'R' },
  { n: 2, name: '小雏菊', rarity: 'R' },
  { n: 3, name: '蒲公英', rarity: 'R' },
  { n: 4, name: '三色堇', rarity: 'R' },
  { n: 5, name: '胖胖多肉', rarity: 'R' },
  { n: 6, name: '红点蘑菇', rarity: 'R' },
  { n: 7, name: '银杏叶', rarity: 'R' },
  { n: 8, name: '秋日枫叶', rarity: 'R' },
  { n: 9, name: '小松果', rarity: 'R' },
  { n: 10, name: '小橡果', rarity: 'R' },
  { n: 11, name: '无花果', rarity: 'R' },
  { n: 12, name: '双樱桃', rarity: 'R' },
  { n: 13, name: '柠檬片', rarity: 'R' },
  { n: 14, name: '薰衣草束', rarity: 'R' },
  // SR · 稀有 (7 枚 · 30%)
  { n: 15, name: '铃兰花环', rarity: 'SR' },
  { n: 16, name: '蝶恋绣球', rarity: 'SR' },
  { n: 17, name: '郁金香花篮', rarity: 'SR' },
  { n: 18, name: '花洒嫩芽', rarity: 'SR' },
  { n: 19, name: '压花相框', rarity: 'SR' },
  { n: 20, name: '樱花风铃', rarity: 'SR' },
  { n: 21, name: '麻绳吊兰', rarity: 'SR' },
  // SSR · 珍藏 (3 枚 · 10%)
  { n: 22, name: '暖灯玻璃房', rarity: 'SSR' },
  { n: 23, name: '星光生态瓶', rarity: 'SSR' },
  { n: 24, name: '新月月光花', rarity: 'SSR' },
];

const SKY_V2_RAW: Array<{ n: number; name: string; rarity: GachaRarity; bgPos?: string }> = [
  // R · 常规 (14 卷 · 60%)
  { n: 1, name: '雾蓝格纹', rarity: 'R' },
  { n: 2, name: '樱云水彩', rarity: 'R' },
  { n: 3, name: '青叶细纹', rarity: 'R' },
  { n: 4, name: '暖阳波点', rarity: 'R' },
  { n: 5, name: '晴空棉花云', rarity: 'R' },
  { n: 6, name: '春日樱吹雪', rarity: 'R' },
  { n: 7, name: '薄荷夏雨', rarity: 'R' },
  { n: 8, name: '微风气泡', rarity: 'R' },
  { n: 9, name: '秋日银杏', rarity: 'R' },
  { n: 10, name: '落叶红枫', rarity: 'R' },
  { n: 11, name: '金色麦浪', rarity: 'R' },
  { n: 12, name: '冬日初雪', rarity: 'R' },
  { n: 13, name: '紫雾黄昏', rarity: 'R' },
  { n: 14, name: '粉橘朝霞', rarity: 'R' },
  // SR · 稀有 (7 卷 · 30%)
  { n: 15, name: '铃兰晨露', rarity: 'SR', bgPos: '42% center' },
  { n: 16, name: '夏夜萤火', rarity: 'SR', bgPos: '28% center' },
  { n: 17, name: '海浪白鸥', rarity: 'SR', bgPos: '38% center' },
  { n: 18, name: '晚霞云山', rarity: 'SR', bgPos: '62% center' },
  { n: 19, name: '落日橘海', rarity: 'SR' },
  { n: 20, name: '星月流苏', rarity: 'SR' },
  { n: 21, name: '春日花海', rarity: 'SR', bgPos: '42% center' },
  // SSR · 珍藏 (3 卷 · 10%)
  { n: 22, name: '鎏金星河', rarity: 'SSR' },
  { n: 23, name: '莫奈睡莲', rarity: 'SSR' },
  { n: 24, name: '极光雪夜', rarity: 'SSR' },
];

export const GACHA_SERIES: GachaSeries[] = [
  {
    id: 'botanical_v1',
    name: '第一辑 · 四季植物',
    shortName: '植物',
    emoji: '🌿',
    kind: 'sticker',
    subtitle: 'Vol.1 · Botanical Specimens',
    accent: '#10b981',
    stickers: BOTANICAL_V1_RAW.map((item) => {
      const num = String(item.n).padStart(2, '0');
      return {
        id: `gacha-botanical_v1-${num}`,
        seriesId: 'botanical_v1',
        kind: 'sticker' as const,
        num,
        name: item.name,
        rarity: item.rarity,
        image: `/decor/gacha/botanical_v1/${num}.webp`,
      };
    }),
  },
  {
    id: 'sky_v2',
    name: '第二辑 · 天色织梦',
    shortName: '天色',
    emoji: '🌌',
    kind: 'tape',
    subtitle: 'Vol.2 · Sky & Seasons Washi',
    accent: '#6366f1',
    requiresSeriesId: 'botanical_v1',
    stickers: SKY_V2_RAW.map((item) => {
      const num = String(item.n).padStart(2, '0');
      return {
        id: `gacha-sky_v2-${num}`,
        seriesId: 'sky_v2',
        kind: 'tape' as const,
        num,
        name: item.name,
        rarity: item.rarity,
        image: `/decor/gacha/sky_v2/${num}.webp`,
        bgPos: item.bgPos,
      };
    }),
  },
];

export function isSeriesUnlocked(series: GachaSeries, state: GachaState): boolean {
  if (!series.requiresSeriesId) return true;
  const req = GACHA_SERIES.find((s) => s.id === series.requiresSeriesId);
  if (!req) return true;
  return req.stickers.every((st) => Boolean(state.unlocked[st.id]));
}

export const ALL_GACHA_STICKERS: GachaSticker[] = GACHA_SERIES.flatMap((s) => s.stickers);

export const GACHA_STICKER_MAP: Record<string, GachaSticker> = Object.fromEntries(
  ALL_GACHA_STICKERS.map((s) => [s.id, s]),
);

const STORAGE_KEY_PREFIX = 'alibi_gacha_stickers_v1_';
const CLOUD_SCOPE = 'gacha_stickers_v1';
const CLOUD_PERIOD_KEY = 'global';

export function createEmptyGachaState(): GachaState {
  return { unlocked: {}, totalDrawsUsed: 0, dupStreakBySeries: {} };
}

export function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Counts how many distinct days the user completed ALL active habits.
 * Each fully completed day earns 1 gacha draw ticket.
 */
export function countFullHabitDays(dailyRecords: DailyRecord[], sinceDate = GACHA_LAUNCH_DATE): number {
  const totalHabits = dailyRecords.length;
  if (totalHabits === 0) return 0;
  const today = getTodayStr();
  const dateCounts = new Map<string, number>();
  for (const habit of dailyRecords) {
    const uniqueDates = new Set(habit.completedDates || []);
    for (const d of uniqueDates) {
      if (d < sinceDate || d > today) continue;
      dateCounts.set(d, (dateCounts.get(d) || 0) + 1);
    }
  }
  let fullDays = 0;
  for (const count of dateCounts.values()) {
    if (count >= totalHabits) fullDays += 1;
  }
  return fullDays;
}

export function loadLocalGachaState(userId?: string | null): GachaState {
  if (!userId) return createEmptyGachaState();
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return createEmptyGachaState();
    const parsed = JSON.parse(raw) as Partial<GachaState>;
    return {
      unlocked: parsed.unlocked && typeof parsed.unlocked === 'object' ? parsed.unlocked : {},
      totalDrawsUsed: typeof parsed.totalDrawsUsed === 'number' ? parsed.totalDrawsUsed : 0,
      dupStreakBySeries:
        parsed.dupStreakBySeries && typeof parsed.dupStreakBySeries === 'object'
          ? parsed.dupStreakBySeries
          : {},
      launchDate: typeof parsed.launchDate === 'string' ? parsed.launchDate : undefined,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return createEmptyGachaState();
  }
}

export function saveLocalGachaState(userId: string, state: GachaState): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

/** Helper used by RecordDecor to read unlocked gacha stickers/tapes without prop drilling */
export function getUnlockedGachaStickersFromStorage(kind: GachaItemKind = 'sticker'): GachaSticker[] {
  const ids = new Set<string>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_KEY_PREFIX)) {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<GachaState>;
          if (parsed.unlocked) {
            for (const id of Object.keys(parsed.unlocked)) ids.add(id);
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return ALL_GACHA_STICKERS.filter((s) => s.kind === kind && ids.has(s.id));
}

function mergeGachaStates(a: GachaState, b: GachaState): GachaState {
  const unlocked: Record<string, GachaUnlockedEntry> = { ...a.unlocked };
  for (const [id, entry] of Object.entries(b.unlocked)) {
    const prev = unlocked[id];
    if (!prev) {
      unlocked[id] = { ...entry };
    } else {
      unlocked[id] = {
        firstDate: prev.firstDate < entry.firstDate ? prev.firstDate : entry.firstDate,
        count: Math.max(prev.count, entry.count),
      };
    }
  }
  const useB = (b.updatedAt || '') > (a.updatedAt || '');
  const launchDate =
    a.launchDate && b.launchDate
      ? a.launchDate < b.launchDate
        ? a.launchDate
        : b.launchDate
      : a.launchDate || b.launchDate;
  return {
    unlocked,
    totalDrawsUsed: Math.max(a.totalDrawsUsed, b.totalDrawsUsed),
    dupStreakBySeries: useB ? { ...b.dupStreakBySeries } : { ...a.dupStreakBySeries },
    launchDate,
    updatedAt: useB ? b.updatedAt : a.updatedAt,
  };
}

export async function syncGachaStateFromCloud(userId: string): Promise<GachaState> {
  const local = loadLocalGachaState(userId);
  try {
    const { data, error } = await supabase
      .from('summary_awards')
      .select('awards')
      .eq('user_id', userId)
      .eq('scope', CLOUD_SCOPE)
      .eq('period_key', CLOUD_PERIOD_KEY)
      .maybeSingle();

    if (error || !data?.awards) {
      if (!local.launchDate) {
        const initialized: GachaState = { ...local, launchDate: getTodayStr() };
        void persistGachaState(userId, initialized);
        return initialized;
      }
      return local;
    }
    const cloud = data.awards as Partial<GachaState>;
    const normalized: GachaState = {
      unlocked: cloud.unlocked && typeof cloud.unlocked === 'object' ? cloud.unlocked : {},
      totalDrawsUsed: typeof cloud.totalDrawsUsed === 'number' ? cloud.totalDrawsUsed : 0,
      dupStreakBySeries:
        cloud.dupStreakBySeries && typeof cloud.dupStreakBySeries === 'object'
          ? cloud.dupStreakBySeries
          : {},
      launchDate: typeof cloud.launchDate === 'string' ? cloud.launchDate : undefined,
      updatedAt: cloud.updatedAt,
    };
    const merged = mergeGachaStates(local, normalized);
    if (!merged.launchDate) {
      merged.launchDate = getTodayStr();
      void persistGachaState(userId, merged);
    } else {
      saveLocalGachaState(userId, merged);
    }
    return merged;
  } catch {
    if (!local.launchDate) {
      const initialized: GachaState = { ...local, launchDate: getTodayStr() };
      saveLocalGachaState(userId, initialized);
      return initialized;
    }
    return local;
  }
}

export async function persistGachaState(userId: string, state: GachaState): Promise<void> {
  const next: GachaState = { ...state, updatedAt: new Date().toISOString() };
  saveLocalGachaState(userId, next);
  try {
    await supabase.from('summary_awards').upsert(
      {
        user_id: userId,
        scope: CLOUD_SCOPE,
        period_key: CLOUD_PERIOD_KEY,
        awards: next,
        updated_at: next.updatedAt,
      },
      { onConflict: 'user_id,scope,period_key' },
    );
  } catch {
    // non-fatal
  }
}

function pickStickerByRarity(pool: GachaSticker[]): GachaSticker {
  const rPool = pool.filter((s) => s.rarity === 'R');
  const srPool = pool.filter((s) => s.rarity === 'SR');
  const ssrPool = pool.filter((s) => s.rarity === 'SSR');

  const weights: Array<{ list: GachaSticker[]; w: number }> = [];
  if (rPool.length) weights.push({ list: rPool, w: 0.60 });
  if (srPool.length) weights.push({ list: srPool, w: 0.30 });
  if (ssrPool.length) weights.push({ list: ssrPool, w: 0.10 });

  const totalW = weights.reduce((acc, item) => acc + item.w, 0);
  let roll = Math.random() * totalW;
  for (const item of weights) {
    roll -= item.w;
    if (roll <= 0) {
      return item.list[Math.floor(Math.random() * item.list.length)];
    }
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface GachaDrawResult {
  sticker: GachaSticker;
  isNew: boolean;
  triggeredPity: boolean;
  nextState: GachaState;
}

export function performGachaDraw(state: GachaState, seriesId: string): GachaDrawResult | null {
  const series = GACHA_SERIES.find((s) => s.id === seriesId);
  if (!series || series.stickers.length === 0) return null;
  if (!isSeriesUnlocked(series, state)) return null;

  const unowned = series.stickers.filter((s) => !state.unlocked[s.id]);
  const prevStreak = state.dupStreakBySeries[seriesId] || 0;
  const triggeredPity = prevStreak >= GACHA_PITY_THRESHOLD && unowned.length > 0;
  const sticker = triggeredPity ? pickStickerByRarity(unowned) : pickStickerByRarity(series.stickers);
  const isNew = !state.unlocked[sticker.id];
  const today = getTodayStr();

  const prevEntry = state.unlocked[sticker.id];
  const nextUnlocked: Record<string, GachaUnlockedEntry> = {
    ...state.unlocked,
    [sticker.id]: prevEntry
      ? { ...prevEntry, count: prevEntry.count + 1 }
      : { firstDate: today, count: 1 },
  };

  const nextState: GachaState = {
    unlocked: nextUnlocked,
    totalDrawsUsed: state.totalDrawsUsed + 1,
    dupStreakBySeries: {
      ...state.dupStreakBySeries,
      [seriesId]: isNew ? 0 : prevStreak + 1,
    },
    launchDate: state.launchDate || today,
    updatedAt: new Date().toISOString(),
  };

  return { sticker, isNew, triggeredPity, nextState };
}
