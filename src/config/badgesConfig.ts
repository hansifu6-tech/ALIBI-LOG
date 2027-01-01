import type { EventRecord } from '../types';
import { supabase } from '../supabase';

export type BadgeCategoryId = 'total' | 'media' | 'food' | 'show' | 'travel' | 'shared';
export type BadgeStampStyle = 'wax' | 'rubber' | 'riso' | 'postmark';

export interface BadgeCategoryMeta {
  id: BadgeCategoryId;
  label: string;
  style: BadgeStampStyle;
  styleLabel: string;
  color: string;
  tint: string;
  unit: string;
}

export interface BadgeDefinition {
  id: string;
  category: BadgeCategoryId;
  tier: 1 | 2 | 3 | 4;
  style: BadgeStampStyle;
  name: string;
  threshold: number;
  unit: string;
  image: string;
  color: string;
  tint: string;
}

export interface EvaluatedBadge extends BadgeDefinition {
  unlocked: boolean;
  unlockedAt?: string;
  currentValue: number;
}

export const BADGE_CATEGORIES: BadgeCategoryMeta[] = [
  {
    id: 'total',
    label: '总记录',
    style: 'wax',
    styleLabel: '火漆封蜡贴',
    color: '#475569',
    tint: '#f1f5f9',
    unit: '条',
  },
  {
    id: 'media',
    label: '书影音',
    style: 'wax',
    styleLabel: '火漆封蜡贴',
    color: '#f43f5e',
    tint: '#ffe4e6',
    unit: '部',
  },
  {
    id: 'food',
    label: '美食',
    style: 'rubber',
    styleLabel: '花边封口贴',
    color: '#ea580c',
    tint: '#ffedd5',
    unit: '条',
  },
  {
    id: 'show',
    label: '演出',
    style: 'riso',
    styleLabel: '孔版几何贴',
    color: '#9333ea',
    tint: '#f3e8ff',
    unit: '场',
  },
  {
    id: 'travel',
    label: '足迹城市',
    style: 'postmark',
    styleLabel: '旅行邮票贴',
    color: '#059669',
    tint: '#d1fae5',
    unit: '城',
  },
  {
    id: 'shared',
    label: '共同回忆',
    style: 'rubber',
    styleLabel: '花边封口贴',
    color: '#ec4899',
    tint: '#fce7f3',
    unit: '条',
  },
];

const TIER_SPECS: Record<
  BadgeCategoryId,
  Array<{ tier: 1 | 2 | 3 | 4; threshold: number; name: string }>
> = {
  total: [
    { tier: 1, threshold: 50, name: '羽笔初记' },
    { tier: 2, threshold: 100, name: '星光打字机' },
    { tier: 3, threshold: 500, name: '时砂档案' },
    { tier: 4, threshold: 1000, name: '岁月典籍' },
  ],
  media: [
    { tier: 1, threshold: 10, name: '纸页初遇' },
    { tier: 2, threshold: 50, name: '黑胶留声' },
    { tier: 3, threshold: 150, name: '光影放映' },
    { tier: 4, threshold: 500, name: '星河书架' },
  ],
  food: [
    { tier: 1, threshold: 10, name: '金黄可颂' },
    { tier: 2, threshold: 50, name: '烟火拉面' },
    { tier: 3, threshold: 150, name: '草莓盛宴' },
    { tier: 4, threshold: 500, name: '主厨桂冠' },
  ],
  show: [
    { tier: 1, threshold: 5, name: '谢幕玫瑰' },
    { tier: 2, threshold: 20, name: '帷幕望远' },
    { tier: 3, threshold: 50, name: '聚光灯下' },
    { tier: 4, threshold: 150, name: '穹顶回响' },
  ],
  travel: [
    { tier: 1, threshold: 3, name: '方向启程' },
    { tier: 2, threshold: 10, name: '云端列车' },
    { tier: 3, threshold: 25, name: '山海扬帆' },
    { tier: 4, threshold: 50, name: '环游地球' },
  ],
  shared: [
    { tier: 1, threshold: 5, name: '双叶初萌' },
    { tier: 2, threshold: 20, name: '星光气球' },
    { tier: 3, threshold: 100, name: '云端同行' },
    { tier: 4, threshold: 300, name: '星光摩天轮' },
  ],
};

export const ALL_BADGES: BadgeDefinition[] = BADGE_CATEGORIES.flatMap((cat) =>
  TIER_SPECS[cat.id].map((spec) => {
    const id = `badge-${cat.id}-${spec.tier}`;
    return {
      id,
      category: cat.id,
      tier: spec.tier,
      style: cat.style,
      name: spec.name,
      threshold: spec.threshold,
      unit: cat.unit,
      image: `/decor/badges/${id}.webp`,
      color: cat.color,
      tint: cat.tint,
    };
  }),
);

function extractCityNames(record: EventRecord): string[] {
  const x = record.extra_data || {};
  const out: string[] = [];
  const pushVal = (v: unknown) => {
    if (typeof v === 'string') {
      const s = v.trim();
      if (s) out.push(s);
    } else if (Array.isArray(v)) {
      const last = v[v.length - 1];
      if (typeof last === 'string' && last.trim()) out.push(last.trim());
    }
  };
  pushVal(x.city);
  if (x.location && typeof x.location === 'object') {
    pushVal((x.location as { city?: unknown }).city);
  }
  if (Array.isArray(x.destinations)) {
    for (const d of x.destinations) pushVal(d);
  }
  return out;
}

export function computeBadgeMilestones(
  records: EventRecord[],
  sharedDates?: string[],
): {
  counts: Record<BadgeCategoryId, number>;
  dates: Record<BadgeCategoryId, string[]>;
} {
  const sorted = [...records].sort((a, b) => (a.dateStr || '').localeCompare(b.dateStr || ''));
  const dates: Record<BadgeCategoryId, string[]> = {
    total: [],
    media: [],
    food: [],
    show: [],
    travel: [],
    shared: [],
  };
  const cities = new Set<string>();

  for (const r of sorted) {
    const d = r.dateStr || '';
    dates.total.push(d);
    if (r.parent_tag === '书影音模式') dates.media.push(d);
    if (r.parent_tag === '美食模式') dates.food.push(d);
    if (r.parent_tag === '演出模式') dates.show.push(d);
    if (!sharedDates && r.participants && r.participants.length > 1) dates.shared.push(d);
    for (const c of extractCityNames(r)) {
      if (!cities.has(c)) {
        cities.add(c);
        dates.travel.push(d);
      }
    }
  }

  if (sharedDates) {
    dates.shared = [...sharedDates].sort((a, b) => (a || '').localeCompare(b || ''));
  }

  return {
    counts: {
      total: dates.total.length,
      media: dates.media.length,
      food: dates.food.length,
      show: dates.show.length,
      travel: dates.travel.length,
      shared: dates.shared.length,
    },
    dates,
  };
}

export function computeBadgeStats(records: EventRecord[]): Record<BadgeCategoryId, number> {
  return computeBadgeMilestones(records).counts;
}

function storageKey(userId?: string) {
  return `alibi_badges_unlocked_v1_${userId || 'local'}`;
}

export function loadUnlockedMap(userId?: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveUnlockedMap(map: Record<string, string>, userId?: string) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeUnlockedMaps(
  a: Record<string, string>,
  b: Record<string, string>,
): Record<string, string> {
  const merged: Record<string, string> = { ...a };
  for (const [id, date] of Object.entries(b)) {
    if (!merged[id] || (date && date < merged[id])) {
      merged[id] = date;
    }
  }
  return merged;
}

export async function fetchCloudUnlockedMap(userId?: string): Promise<Record<string, string> | null> {
  if (!userId) return null;
  try {
    const { data, error } = await supabase
      .from('summary_awards')
      .select('awards')
      .eq('user_id', userId)
      .eq('scope', 'badges')
      .eq('period_key', 'unlocked')
      .maybeSingle();
    if (error || !data || !data.awards || typeof data.awards !== 'object' || Array.isArray(data.awards)) {
      return null;
    }
    const cloud = data.awards as Record<string, string>;
    const merged = mergeUnlockedMaps(loadUnlockedMap(userId), cloud);
    saveUnlockedMap(merged, userId);
    return merged;
  } catch {
    return null;
  }
}

export async function pushCloudUnlockedMap(map: Record<string, string>, userId?: string): Promise<void> {
  if (!userId) return;
  try {
    await supabase.from('summary_awards').upsert(
      {
        user_id: userId,
        scope: 'badges',
        period_key: 'unlocked',
        awards: map,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,scope,period_key' },
    );
  } catch {
    // gracefully fall back to localStorage
  }
}

export function evaluateBadges(
  records: EventRecord[],
  userId?: string,
  sharedDates?: string[],
): { badges: EvaluatedBadge[]; newlyUnlocked: EvaluatedBadge[] } {
  const { counts, dates } = computeBadgeMilestones(records, sharedDates);
  const stored = loadUnlockedMap(userId);
  const today = new Date().toISOString().slice(0, 10);
  const newlyUnlocked: EvaluatedBadge[] = [];
  let changed = false;

  const badges: EvaluatedBadge[] = ALL_BADGES.map((b) => {
    const currentValue = counts[b.category] || 0;
    const reached = currentValue >= b.threshold;
    const historicDate = reached ? (dates[b.category][b.threshold - 1] || today) : undefined;
    let unlockedAt = stored[b.id];

    if (reached && historicDate) {
      if (!unlockedAt) {
        unlockedAt = historicDate;
        stored[b.id] = historicDate;
        changed = true;
        newlyUnlocked.push({ ...b, unlocked: true, unlockedAt, currentValue });
      } else if (historicDate < unlockedAt) {
        // Backfill more accurate historical milestone date without re-triggering toast
        unlockedAt = historicDate;
        stored[b.id] = historicDate;
        changed = true;
      }
    }
    return {
      ...b,
      unlocked: reached || !!unlockedAt,
      unlockedAt,
      currentValue,
    };
  });

  if (changed) {
    saveUnlockedMap(stored, userId);
    void pushCloudUnlockedMap(stored, userId);
  }
  return { badges, newlyUnlocked };
}
