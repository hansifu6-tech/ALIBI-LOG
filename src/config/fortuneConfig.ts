import { supabase } from '../supabase';

export type FortuneRarity = 'R' | 'SR' | 'SSR';

export interface FortuneCard {
  id: string;
  num: string;
  name: string;
  rarity: FortuneRarity;
  art: string;
  icon: string;
  frame: string;
  message: string;
  yi: string;
}

export interface FortuneCollectionEntry {
  firstDate: string;
  count: number;
}

export interface DailyFortuneEntry {
  /** Card IDs drawn on this date (up to 2: login draw + first new-record bonus draw) */
  draws: string[];
  loginPrompted?: boolean;
  recordPrompted?: boolean;
}

export interface FortuneState {
  collection: Record<string, FortuneCollectionEntry>;
  daily: Record<string, DailyFortuneEntry>;
  dupStreak: number;
  updatedAt?: string;
}

export const FORTUNE_SERIES_TITLE = 'Vol.1 不在场证明档案';
export const FORTUNE_SERIES_SUB = 'ALIBI FILES';
export const DUP_PITY_THRESHOLD = 6;

const RAW_CARDS: Array<{
  n: number;
  name: string;
  rarity: FortuneRarity;
  message: string;
  yi: string;
}> = [
  // R · 常规线索 (20 张 · 65%)
  { n: 1, name: '指纹卡片', rarity: 'R', message: '今天走过的每一步都带着你的专属纹路，不必和别人比节奏。', yi: '按自己的步调做事' },
  { n: 2, name: '圆框眼镜', rarity: 'R', message: '换一个角度打量日常，原本普通的午后也会透出温柔的光。', yi: '留意身边的微小细节' },
  { n: 3, name: '掉落纽扣', rarity: 'R', message: '偶尔松开一颗紧绷的扣子也没关系，松弛感是今天最好的线索。', yi: '给自己留一段空白时间' },
  { n: 4, name: '格纹长伞', rarity: 'R', message: '无论晴雨，你手里都有一把稳稳的伞，足以护住今天的好心情。', yi: '慢悠悠地散一次步' },
  { n: 5, name: '红色图钉', rarity: 'R', message: '把今天最想完成的一件小事钉在心上，其他的交给时间慢慢展开。', yi: '专注完成一件小事' },
  { n: 6, name: '铜制火漆', rarity: 'R', message: '认真对待一个小仪式，能让平淡的一天拥有被妥善封存的质感。', yi: '给今天留一句简短记录' },
  { n: 7, name: '黄铜密码锁', rarity: 'R', message: '有些答案藏在耐心背后，轻轻转动一格，就会听见清脆的开启声。', yi: '多给自己一点耐心' },
  { n: 8, name: '复古听筒', rarity: 'R', message: '远方或许正有一句问候在路上，适合主动联系那个想念的人。', yi: '给朋友发一条轻松的消息' },
  { n: 9, name: '暖光手电', rarity: 'R', message: '不需要一下子照亮整条路，眼前这一小束暖光已经足够安心。', yi: '只看眼前的下一步' },
  { n: 10, name: '鉴证白手套', rarity: 'R', message: '轻拿轻放自己的情绪，像对待一件珍贵证物那样温柔待己。', yi: '整理桌面或一个小角落' },
  { n: 11, name: '透明证物袋', rarity: 'R', message: '把今天闪闪发光的小瞬间收好，它们会在未来的某天治愈你。', yi: '拍一张随手的生活照' },
  { n: 12, name: '泡泡烟斗', rarity: 'R', message: '允许思绪像彩色泡泡一样飘一会儿，灵感常常藏在发呆里。', yi: '光明正大地发呆五分钟' },
  { n: 13, name: '方糖银勺', rarity: 'R', message: '生活不需要太多复杂的调味，一颗恰到好处的甜就足以点亮今天。', yi: '喝一杯喜欢的饮品' },
  { n: 14, name: '折纸千纸鹤', rarity: 'R', message: '你悄悄许下的小愿望，正在顺着微风一点点飞向实现。', yi: '在心里默念一个小期待' },
  { n: 15, name: '伪装墨镜', rarity: 'R', message: '今天可以暂时摘下“必须完美”的标签，自在做一回轻松的自己。', yi: '拒绝一件消耗自己的小事' },
  { n: 16, name: '格纹领结', rarity: 'R', message: '一点小小的精致感，就能让今天像一场只属于自己的体面赴约。', yi: '穿一件让自己舒服的衣服' },
  { n: 17, name: '虚线脚印', rarity: 'R', message: '哪怕暂时看不清远方，你留下的每一串脚印都在把路越走越宽。', yi: '出门走一条没走过的小路' },
  { n: 18, name: '街角邮筒', rarity: 'R', message: '好消息有时像慢递的信件，虽然晚一点，但一定会准时抵达。', yi: '期待一件即将发生的好事' },
  { n: 19, name: '金属秒表', rarity: 'R', message: '不必追着时间跑，把这一分钟过得饱满，就已经赢过许多匆忙。', yi: '放下手机专心吃一顿饭' },
  { n: 20, name: '迷你录音带', rarity: 'R', message: '今天适合有一段好听的背景音乐，让思绪跟着旋律轻轻摇晃。', yi: '循环一首最近喜欢的歌' },

  // SR · 关键证物 (12 张 · 27%)
  { n: 21, name: '西洋棋·白后', rarity: 'SR', message: '棋盘很大，而你拥有向任何方向优雅移动的底气与自由。', yi: '果断做一个小决定' },
  { n: 22, name: '红线线索板', rarity: 'SR', message: '曾经看似零散的努力，正在你看不见的地方悄悄连成一条线。', yi: '复盘一下最近的收获' },
  { n: 23, name: '摩斯发报键', rarity: 'SR', message: '你发出的每一份真诚信号，都会被同频的世界稳稳接收到。', yi: '坦率表达一次喜欢' },
  { n: 24, name: '门牌 221B', rarity: 'SR', message: '推开日常这扇门，今天说不定会遇见一件意料之外的小惊喜。', yi: '去一家没去过的小店' },
  { n: 25, name: '绿罩台灯', rarity: 'SR', message: '在安静的一隅守住自己的小世界，慢功夫终会开出最稳的花。', yi: '安安静静读几页书' },
  { n: 26, name: '机械节拍器', rarity: 'SR', message: '稳定而从容的节拍，比一时冲刺更能带你抵达真正想去的地方。', yi: '延续一个正在坚持的小习惯' },
  { n: 27, name: '迷你保险箱', rarity: 'SR', message: '你心底珍藏的勇气和热爱，一直都在那里，从未少过半分。', yi: '夸一夸最近很努力的自己' },
  { n: 28, name: '幸运银币', rarity: 'SR', message: '抛起硬币的那一刻，你心里其实早就知道自己偏爱哪一面。', yi: '顺从第一直觉选一次' },
  { n: 29, name: '雾中路灯', rarity: 'SR', message: '即便偶尔起雾，总有一盏温暖的灯会在转角处安静地等着你。', yi: '早点休息，好好睡一觉' },
  { n: 30, name: '螺旋楼梯', rarity: 'SR', message: '看似绕圈的日子，其实每一圈都在把你悄悄带向更高的风景。', yi: '回头看看去年的自己' },
  { n: 31, name: '万花筒', rarity: 'SR', message: '轻轻转动视角，同样的一天也能折射出截然不同的斑斓心情。', yi: '尝试一件新鲜的小事' },
  { n: 32, name: '隐形墨水', rarity: 'SR', message: '许多美好的变化正在暗处悄悄显影，再给它一点点时间。', yi: '相信正在慢慢变好的事' },

  // SSR · 终极档案 (4 张 · 8%)
  { n: 33, name: '完美卷宗', rarity: 'SSR', message: '今天的你拥有最完美的“不在场证明”——远离焦虑，只与快乐同行。', yi: '彻底奖励自己一件喜欢的事' },
  { n: 34, name: '真相之门', rarity: 'SSR', message: '门缝里已经透出金色微光，你期待的好消息正在悄悄推门而入。', yi: '勇敢迈出一直想走的那一步' },
  { n: 35, name: '星夜钟楼', rarity: 'SSR', message: '当指针指向属于你的时刻，整片星河都会为你亮起温柔的灯火。', yi: '在夜晚抬头看一眼天空' },
  { n: 36, name: '黄金天平', rarity: 'SSR', message: '所有的认真与热爱都被世界妥帖称量，此刻正稳稳偏向好运这一边。', yi: '把这份好运分享给身边人' },
];

export const FORTUNE_CARDS: FortuneCard[] = RAW_CARDS.map((c) => {
  const num = String(c.n).padStart(2, '0');
  const frameKey = c.rarity.toLowerCase();
  return {
    id: `vol1_${num}`,
    num,
    name: c.name,
    rarity: c.rarity,
    art: `/decor/fortune/art/${num}.webp`,
    icon: `/decor/fortune/icons/${num}.webp`,
    frame: `/decor/fortune/frames/${frameKey}.webp`,
    message: c.message,
    yi: c.yi,
  };
});

export const FORTUNE_CARD_MAP: Record<string, FortuneCard> = Object.fromEntries(
  FORTUNE_CARDS.map((c) => [c.id, c]),
);

const STORAGE_KEY_PREFIX = 'alibi_fortune_v1_';
const CLOUD_SCOPE = 'fortune_v1';
const CLOUD_PERIOD_KEY = 'global';

export function createEmptyFortuneState(): FortuneState {
  return { collection: {}, daily: {}, dupStreak: 0 };
}

export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadLocalFortuneState(userId?: string | null): FortuneState {
  if (!userId) return createEmptyFortuneState();
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return createEmptyFortuneState();
    const parsed = JSON.parse(raw) as Partial<FortuneState>;
    return {
      collection: parsed.collection && typeof parsed.collection === 'object' ? parsed.collection : {},
      daily: parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : {},
      dupStreak: typeof parsed.dupStreak === 'number' ? parsed.dupStreak : 0,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return createEmptyFortuneState();
  }
}

export function saveLocalFortuneState(userId: string, state: FortuneState): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function mergeFortuneStates(a: FortuneState, b: FortuneState): FortuneState {
  const collection: Record<string, FortuneCollectionEntry> = { ...a.collection };
  for (const [id, entry] of Object.entries(b.collection)) {
    const prev = collection[id];
    if (!prev) {
      collection[id] = { ...entry };
    } else {
      collection[id] = {
        firstDate: prev.firstDate < entry.firstDate ? prev.firstDate : entry.firstDate,
        count: Math.max(prev.count, entry.count),
      };
    }
  }
  const daily: Record<string, DailyFortuneEntry> = { ...a.daily };
  for (const [dateStr, entry] of Object.entries(b.daily)) {
    const prev = daily[dateStr];
    if (!prev) {
      daily[dateStr] = { ...entry, draws: [...(entry.draws || [])] };
    } else {
      const mergedDraws = prev.draws.length >= (entry.draws?.length || 0) ? prev.draws : entry.draws;
      daily[dateStr] = {
        draws: [...mergedDraws],
        loginPrompted: Boolean(prev.loginPrompted || entry.loginPrompted),
        recordPrompted: Boolean(prev.recordPrompted || entry.recordPrompted),
      };
    }
  }
  const useB = (b.updatedAt || '') > (a.updatedAt || '');
  return {
    collection,
    daily,
    dupStreak: useB ? b.dupStreak : a.dupStreak,
    updatedAt: useB ? b.updatedAt : a.updatedAt,
  };
}

export async function syncFortuneStateFromCloud(userId: string): Promise<FortuneState> {
  const local = loadLocalFortuneState(userId);
  try {
    const { data, error } = await supabase
      .from('summary_awards')
      .select('awards')
      .eq('user_id', userId)
      .eq('scope', CLOUD_SCOPE)
      .eq('period_key', CLOUD_PERIOD_KEY)
      .maybeSingle();

    if (error || !data?.awards) return local;
    const cloud = data.awards as Partial<FortuneState>;
    const normalizedCloud: FortuneState = {
      collection: cloud.collection && typeof cloud.collection === 'object' ? cloud.collection : {},
      daily: cloud.daily && typeof cloud.daily === 'object' ? cloud.daily : {},
      dupStreak: typeof cloud.dupStreak === 'number' ? cloud.dupStreak : 0,
      updatedAt: cloud.updatedAt,
    };
    const merged = mergeFortuneStates(local, normalizedCloud);
    saveLocalFortuneState(userId, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function persistFortuneState(userId: string, state: FortuneState): Promise<void> {
  const next: FortuneState = { ...state, updatedAt: new Date().toISOString() };
  saveLocalFortuneState(userId, next);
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
    // non-fatal; local cache preserved
  }
}

function pickByRarity(pool: FortuneCard[]): FortuneCard {
  const rPool = pool.filter((c) => c.rarity === 'R');
  const srPool = pool.filter((c) => c.rarity === 'SR');
  const ssrPool = pool.filter((c) => c.rarity === 'SSR');

  const weights: Array<{ list: FortuneCard[]; w: number }> = [];
  if (rPool.length) weights.push({ list: rPool, w: 0.65 });
  if (srPool.length) weights.push({ list: srPool, w: 0.27 });
  if (ssrPool.length) weights.push({ list: ssrPool, w: 0.08 });

  const totalW = weights.reduce((s, item) => s + item.w, 0);
  let roll = Math.random() * totalW;
  for (const item of weights) {
    roll -= item.w;
    if (roll <= 0) {
      return item.list[Math.floor(Math.random() * item.list.length)];
    }
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface DrawResult {
  card: FortuneCard;
  isNew: boolean;
  triggeredPity: boolean;
  nextState: FortuneState;
}

export function performFortuneDraw(
  state: FortuneState,
  trigger: 'login' | 'record',
  dateStr = getTodayDateStr(),
): DrawResult {
  const unowned = FORTUNE_CARDS.filter((c) => !state.collection[c.id]);
  const triggeredPity = state.dupStreak >= DUP_PITY_THRESHOLD && unowned.length > 0;
  const card = triggeredPity ? pickByRarity(unowned) : pickByRarity(FORTUNE_CARDS);
  const isNew = !state.collection[card.id];

  const prevCol = state.collection[card.id];
  const nextCollection: Record<string, FortuneCollectionEntry> = {
    ...state.collection,
    [card.id]: prevCol
      ? { ...prevCol, count: prevCol.count + 1 }
      : { firstDate: dateStr, count: 1 },
  };

  const prevDaily = state.daily[dateStr] || { draws: [] };
  const nextDaily: Record<string, DailyFortuneEntry> = {
    ...state.daily,
    [dateStr]: {
      draws: [...prevDaily.draws, card.id],
      loginPrompted: trigger === 'login' ? true : prevDaily.loginPrompted,
      recordPrompted: trigger === 'record' ? true : prevDaily.recordPrompted,
    },
  };

  const nextState: FortuneState = {
    collection: nextCollection,
    daily: nextDaily,
    dupStreak: isNew ? 0 : state.dupStreak + 1,
    updatedAt: new Date().toISOString(),
  };

  return { card, isNew, triggeredPity, nextState };
}

export function markFortuneSkipped(
  state: FortuneState,
  trigger: 'login' | 'record',
  dateStr = getTodayDateStr(),
): FortuneState {
  const prevDaily = state.daily[dateStr] || { draws: [] };
  return {
    ...state,
    daily: {
      ...state.daily,
      [dateStr]: {
        ...prevDaily,
        loginPrompted: trigger === 'login' ? true : prevDaily.loginPrompted,
        recordPrompted: trigger === 'record' ? true : prevDaily.recordPrompted,
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function getDateFortuneCards(state: FortuneState, dateStr: string): FortuneCard[] {
  const ids = state.daily[dateStr]?.draws || [];
  return ids.map((id) => FORTUNE_CARD_MAP[id]).filter((c): c is FortuneCard => Boolean(c));
}
