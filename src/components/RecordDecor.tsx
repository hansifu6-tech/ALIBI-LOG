import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ALL_BADGES, type BadgeDefinition } from '../config/badgesConfig';
import {
  GACHA_SERIES,
  GACHA_STICKER_MAP,
  getUnlockedGachaStickersFromStorage,
} from '../config/gachaStickersConfig';

function getUnlockedBadgeIds(): Set<string> {
  const ids = new Set<string>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('alibi_badges_unlocked_v1_')) {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, string>;
          for (const id of Object.keys(parsed)) ids.add(id);
        }
      }
    }
  } catch {
    // ignore
  }
  return ids;
}

function getUnlockedBadgeOptions(): BadgeDefinition[] {
  const unlocked = getUnlockedBadgeIds();
  return ALL_BADGES.filter((b) => unlocked.has(b.id));
}

function findBadgeStamp(id?: string): BadgeDefinition | undefined {
  if (!id || !id.startsWith('badge-')) return undefined;
  return ALL_BADGES.find((b) => b.id === id);
}

export interface RecordDecor {
  tape?: string;
  tapePos?: 'corner' | 'top';
  sticker?: string;
  stamp?: string;
}

export function cleanDecor(decor?: RecordDecor | null): RecordDecor | undefined {
  if (!decor || typeof decor !== 'object') return undefined;
  const out: RecordDecor = {};
  if (typeof decor.tape === 'string' && decor.tape.trim()) {
    out.tape = decor.tape.trim();
    if (decor.tapePos === 'top' || decor.tapePos === 'corner') out.tapePos = decor.tapePos;
  }
  if (typeof decor.sticker === 'string' && decor.sticker.trim()) out.sticker = decor.sticker.trim();
  if (typeof decor.stamp === 'string' && decor.stamp.trim()) out.stamp = decor.stamp.trim();
  return Object.keys(out).length > 0 ? out : undefined;
}

export type ThemeId = 'all' | 'badge' | 'basic' | 'alibi' | 'pet' | 'scifi' | 'fantasy' | `gacha:${string}`;

export const DECOR_THEMES: { id: ThemeId; name: string; emoji: string }[] = [
  { id: 'all', name: '全部', emoji: '🗂️' },
  { id: 'badge', name: '纪念贴纸', emoji: '🏅' },
  { id: 'basic', name: '基础', emoji: '🏷️' },
  { id: 'alibi', name: '推理', emoji: '🔍' },
  { id: 'pet', name: '猫狗', emoji: '🐾' },
  { id: 'scifi', name: '科幻', emoji: '🚀' },
  { id: 'fantasy', name: '西幻', emoji: '✨' },
];

export type StampShape =
  | 'circle'
  | 'rect'
  | 'ticket'
  | 'postmark'
  | 'basic_pill'
  | 'basic_circle'
  | 'basic_char'
  | 'pet_paw'
  | 'pet_bone'
  | 'pet_fish'
  | 'scifi_hex'
  | 'scifi_hud'
  | 'fantasy_magic';

export interface TapeOption {
  id: string;
  label: string;
  theme: ThemeId;
  style: React.CSSProperties;
}

export interface StickerOption {
  id: string;
  label: string;
  theme: ThemeId;
  img: string;
}

export interface StampOption {
  id: string;
  label: string;
  theme: ThemeId;
  color: string;
  text: string;
  sub?: string;
  shape: StampShape;
}

const svgBg = (svg: string, bg: string, size = '24px 24px'): React.CSSProperties => ({
  backgroundColor: bg,
  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
  backgroundSize: size,
  backgroundRepeat: 'repeat',
});

export const TAPE_OPTIONS: TapeOption[] = [
  // ── 推理主题 ──
  {
    id: 'alibi-tape-caution',
    label: '警戒斜纹',
    theme: 'alibi',
    style: {
      backgroundImage:
        'repeating-linear-gradient(-45deg, rgba(254, 240, 138, 0.88) 0 8px, rgba(148, 163, 184, 0.28) 8px 16px)',
    },
  },
  {
    id: 'alibi-tape-grid',
    label: '线索方格',
    theme: 'alibi',
    style: {
      backgroundColor: 'rgba(224, 231, 255, 0.80)',
      backgroundImage:
        'linear-gradient(rgba(99, 102, 241, 0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(99, 102, 241, 0.18) 1px, transparent 1px)',
      backgroundSize: '8px 8px',
    },
  },
  {
    id: 'alibi-tape-stripe',
    label: '档案条纹',
    theme: 'alibi',
    style: {
      backgroundImage:
        'repeating-linear-gradient(90deg, rgba(254, 243, 199, 0.88) 0 6px, rgba(251, 191, 36, 0.28) 6px 12px)',
    },
  },
  {
    id: 'alibi-tape-rose',
    label: '玫瑰菱格',
    theme: 'alibi',
    style: {
      backgroundColor: 'rgba(255, 228, 230, 0.84)',
      backgroundImage:
        'repeating-linear-gradient(45deg, rgba(244, 63, 94, 0.18) 0 2px, transparent 2px 8px), repeating-linear-gradient(-45deg, rgba(244, 63, 94, 0.18) 0 2px, transparent 2px 8px)',
    },
  },
  // ── 猫狗主题 ──
  {
    id: 'pet-tape-paw',
    label: '暖杏肉垫',
    theme: 'pet',
    style: svgBg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='26' height='24' viewBox='0 0 26 24'><g fill='#f97316' fill-opacity='0.34'><ellipse cx='13' cy='15' rx='4.2' ry='3.2'/><circle cx='8' cy='10.5' r='1.7'/><circle cx='11.2' cy='8' r='1.7'/><circle cx='14.8' cy='8' r='1.7'/><circle cx='18' cy='10.5' r='1.7'/></g></svg>`,
      'rgba(255, 247, 237, 0.90)',
      '26px 24px',
    ),
  },
  {
    id: 'pet-tape-heart',
    label: '淡粉爱心',
    theme: 'pet',
    style: svgBg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'><path d='M11 16.5s-5.5-3.4-5.5-7a3 3 0 0 1 5.5-1.6A3 3 0 0 1 16.5 9.5c0 3.6-5.5 7-5.5 7Z' fill='#f43f5e' fill-opacity='0.30'/></svg>`,
      'rgba(255, 241, 242, 0.90)',
      '22px 22px',
    ),
  },
  {
    id: 'pet-tape-dots',
    label: '奶油波点',
    theme: 'pet',
    style: {
      backgroundColor: 'rgba(254, 249, 195, 0.84)',
      backgroundImage: 'radial-gradient(circle, rgba(217, 119, 6, 0.28) 2.2px, transparent 2.6px)',
      backgroundSize: '12px 12px',
    },
  },
  {
    id: 'pet-tape-mint',
    label: '薄荷格纹',
    theme: 'pet',
    style: {
      backgroundColor: 'rgba(236, 253, 245, 0.88)',
      backgroundImage:
        'linear-gradient(rgba(16, 185, 129, 0.16) 4px, transparent 4px), linear-gradient(90deg, rgba(16, 185, 129, 0.16) 4px, transparent 4px)',
      backgroundSize: '12px 12px',
    },
  },
  // ── 科幻主题 ──
  {
    id: 'scifi-tape-orbit',
    label: '星轨网格',
    theme: 'scifi',
    style: svgBg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='24' viewBox='0 0 28 24'><ellipse cx='14' cy='12' rx='11' ry='4.5' transform='rotate(-18 14 12)' fill='none' stroke='#6366f1' stroke-opacity='0.36' stroke-width='1.2'/><circle cx='14' cy='12' r='2.5' fill='#818cf8' fill-opacity='0.45'/></svg>`,
      'rgba(238, 242, 255, 0.90)',
      '28px 24px',
    ),
  },
  {
    id: 'scifi-tape-aurora',
    label: '极光渐层',
    theme: 'scifi',
    style: {
      backgroundImage:
        'linear-gradient(90deg, rgba(199,210,254,0.85), rgba(167,243,208,0.85), rgba(221,214,254,0.85))',
    },
  },
  {
    id: 'scifi-tape-circuit',
    label: '微光电路',
    theme: 'scifi',
    style: svgBg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M2 12h6l3-4h5M16 16h6' fill='none' stroke='#0284c7' stroke-opacity='0.32' stroke-width='1.3'/><circle cx='16' cy='8' r='1.8' fill='#0284c7' fill-opacity='0.36'/></svg>`,
      'rgba(224, 242, 254, 0.88)',
      '24px 24px',
    ),
  },
  {
    id: 'scifi-tape-stars',
    label: '银河星尘',
    theme: 'scifi',
    style: svgBg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M12 4l1.2 3.8L17 9l-3.8 1.2L12 14l-1.2-3.8L7 9l3.8-1.2Z' fill='#6366f1' fill-opacity='0.34'/><circle cx='20' cy='18' r='1.2' fill='#8b5cf6' fill-opacity='0.35'/></svg>`,
      'rgba(245, 243, 255, 0.90)',
      '24px 24px',
    ),
  },
  // ── 西幻魔法主题 ──
  {
    id: 'fantasy-tape-moon',
    label: '星月符文',
    theme: 'fantasy',
    style: svgBg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='24' viewBox='0 0 28 24'><path d='M13 6a6 6 0 1 0 5.4 8.6A4.8 4.8 0 0 1 13 6Z' fill='#9333ea' fill-opacity='0.34'/><circle cx='22' cy='9' r='1.4' fill='#d97706' fill-opacity='0.45'/></svg>`,
      'rgba(243, 232, 255, 0.90)',
      '28px 24px',
    ),
  },
  {
    id: 'fantasy-tape-diamond',
    label: '紫罗兰菱格',
    theme: 'fantasy',
    style: {
      backgroundColor: 'rgba(245, 243, 255, 0.88)',
      backgroundImage:
        'repeating-linear-gradient(45deg, rgba(139, 92, 246, 0.16) 0 2px, transparent 2px 9px), repeating-linear-gradient(-45deg, rgba(139, 92, 246, 0.16) 0 2px, transparent 2px 9px)',
    },
  },
  {
    id: 'fantasy-tape-bubble',
    label: '魔药泡泡',
    theme: 'fantasy',
    style: svgBg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='26' height='24' viewBox='0 0 26 24'><circle cx='8' cy='10' r='3.5' fill='none' stroke='#ec4899' stroke-opacity='0.35' stroke-width='1.3'/><circle cx='19' cy='16' r='2.4' fill='#f472b6' fill-opacity='0.26'/></svg>`,
      'rgba(253, 242, 248, 0.90)',
      '26px 24px',
    ),
  },
  {
    id: 'fantasy-tape-sparkle',
    label: '鎏金星芒',
    theme: 'fantasy',
    style: svgBg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M12 3l1.4 5.6L19 10l-5.6 1.4L12 17l-1.4-5.6L5 10l5.6-1.4Z' fill='#d97706' fill-opacity='0.36'/></svg>`,
      'rgba(255, 251, 235, 0.92)',
      '24px 24px',
    ),
  },
  // ── 临时对比测试：扁平版 15–24（无需抽卡直接可用） ──
  ...[
    { n: '15', label: '扁平·铃兰晨露', bgPos: '54% center' },
    { n: '16', label: '扁平·夏夜萤火' },
    { n: '17', label: '扁平·海浪白鸥' },
    { n: '18', label: '扁平·晚霞云山' },
    { n: '19', label: '扁平·落日橘海' },
    { n: '20', label: '扁平·星月流苏' },
    { n: '21', label: '扁平·春日花海' },
    { n: '22', label: '扁平·鎏金星河' },
    { n: '23', label: '扁平·莫奈睡莲' },
    { n: '24', label: '扁平·极光雪夜' },
  ].map((item) => ({
    id: `test-flat-tape-${item.n}`,
    label: item.label,
    theme: 'basic' as ThemeId,
    style: {
      backgroundImage: `url(/decor/gacha/sky_v2_flat/${item.n}.webp)`,
      backgroundSize: 'auto 100%',
      backgroundPosition: item.bgPos || 'center',
      backgroundRepeat: 'no-repeat',
    } as React.CSSProperties,
  })),
];

export const STICKER_OPTIONS: StickerOption[] = [
  // ── 基础日常贴纸（24 枚透明底 WebP） ──
  { id: 'basic-sticker-tv', label: '复古电视', theme: 'basic', img: '/decor/basic/tv.webp' },
  { id: 'basic-sticker-clapperboard', label: '场记板', theme: 'basic', img: '/decor/basic/clapperboard.webp' },
  { id: 'basic-sticker-headphones', label: '头戴耳机', theme: 'basic', img: '/decor/basic/headphones.webp' },
  { id: 'basic-sticker-gamepad', label: '游戏手柄', theme: 'basic', img: '/decor/basic/gamepad.webp' },
  { id: 'basic-sticker-tote', label: '购物袋', theme: 'basic', img: '/decor/basic/tote.webp' },
  { id: 'basic-sticker-suitcase', label: '行李箱', theme: 'basic', img: '/decor/basic/suitcase.webp' },
  { id: 'basic-sticker-shop', label: '探店小铺', theme: 'basic', img: '/decor/basic/shop.webp' },
  { id: 'basic-sticker-camera', label: '复古相机', theme: 'basic', img: '/decor/basic/camera.webp' },
  { id: 'basic-sticker-ticket', label: '演出票根', theme: 'basic', img: '/decor/basic/ticket.webp' },
  { id: 'basic-sticker-sneakers', label: '运动鞋', theme: 'basic', img: '/decor/basic/sneakers.webp' },
  { id: 'basic-sticker-tree', label: '小树花草', theme: 'basic', img: '/decor/basic/tree.webp' },
  { id: 'basic-sticker-mountain', label: '迷你雪山', theme: 'basic', img: '/decor/basic/mountain.webp' },
  { id: 'basic-sticker-dumbbell', label: '小哑铃', theme: 'basic', img: '/decor/basic/dumbbell.webp' },
  { id: 'basic-sticker-yoga', label: '瑜伽垫', theme: 'basic', img: '/decor/basic/yoga.webp' },
  { id: 'basic-sticker-badminton', label: '羽毛球', theme: 'basic', img: '/decor/basic/badminton.webp' },
  { id: 'basic-sticker-fruit-tea', label: '冰果茶', theme: 'basic', img: '/decor/basic/fruit_tea.webp' },
  { id: 'basic-sticker-coffee', label: '外带咖啡', theme: 'basic', img: '/decor/basic/coffee.webp' },
  { id: 'basic-sticker-wine', label: '小酌干杯', theme: 'basic', img: '/decor/basic/wine.webp' },
  { id: 'basic-sticker-notebook', label: '读书笔记', theme: 'basic', img: '/decor/basic/notebook.webp' },
  { id: 'basic-sticker-laptop', label: '笔记本电脑', theme: 'basic', img: '/decor/basic/laptop.webp' },
  { id: 'basic-sticker-calendar', label: '桌面台历', theme: 'basic', img: '/decor/basic/calendar.webp' },
  { id: 'basic-sticker-moyu', label: '摸鱼', theme: 'basic', img: '/decor/basic/moyu.webp' },
  { id: 'basic-sticker-shower', label: '泡泡浴', theme: 'basic', img: '/decor/basic/shower.webp' },
  { id: 'basic-sticker-sleep-cloud', label: '瞌睡云朵', theme: 'basic', img: '/decor/basic/sleep_cloud.webp' },
  // ── 推理主题（12 枚透明底 WebP） ──
  { id: 'alibi-sticker-magnifier', label: '放大镜', theme: 'alibi', img: '/decor/alibi/magnifier.webp' },
  { id: 'alibi-sticker-cat', label: '侦探小猫', theme: 'alibi', img: '/decor/alibi/cat.webp' },
  { id: 'alibi-sticker-letter', label: '爱心密函', theme: 'alibi', img: '/decor/alibi/letter.webp' },
  { id: 'alibi-sticker-key', label: '复古钥匙', theme: 'alibi', img: '/decor/alibi/key.webp' },
  { id: 'alibi-sticker-hat', label: '侦探小帽', theme: 'alibi', img: '/decor/alibi/hat.webp' },
  { id: 'alibi-sticker-clip', label: '档案夹', theme: 'alibi', img: '/decor/alibi/folder.webp' },
  { id: 'alibi-sticker-watch', label: '复古怀表', theme: 'alibi', img: '/decor/alibi/watch.webp' },
  { id: 'alibi-sticker-note', label: '线索便签', theme: 'alibi', img: '/decor/alibi/note.webp' },
  { id: 'alibi-sticker-fingerprint', label: '指纹卡片', theme: 'alibi', img: '/decor/alibi/fingerprint.webp' },
  { id: 'alibi-sticker-glasses', label: '圆框眼镜', theme: 'alibi', img: '/decor/alibi/glasses.webp' },
  { id: 'alibi-sticker-padlock', label: '密码挂锁', theme: 'alibi', img: '/decor/alibi/padlock.webp' },
  { id: 'alibi-sticker-pipe', label: '泡泡烟斗', theme: 'alibi', img: '/decor/alibi/pipe.webp' },
  // ── 猫狗主题（12 枚透明底 WebP） ──
  { id: 'pet-sticker-cat-heart', label: '贴贴小猫', theme: 'pet', img: '/decor/pet/cat_heart.webp' },
  { id: 'pet-sticker-puppy', label: '开心小狗', theme: 'pet', img: '/decor/pet/puppy.webp' },
  { id: 'pet-sticker-paw', label: '粉色肉垫', theme: 'pet', img: '/decor/pet/paw.webp' },
  { id: 'pet-sticker-coffee', label: '双人咖啡', theme: 'pet', img: '/decor/pet/coffee.webp' },
  { id: 'pet-sticker-yarn', label: '毛线球', theme: 'pet', img: '/decor/pet/yarn.webp' },
  { id: 'pet-sticker-bone', label: '蝴蝶骨头', theme: 'pet', img: '/decor/pet/bone.webp' },
  { id: 'pet-sticker-bento', label: '猫猫便当', theme: 'pet', img: '/decor/pet/bento.webp' },
  { id: 'pet-sticker-star-duo', label: '一起看星', theme: 'pet', img: '/decor/pet/star_duo.webp' },
  { id: 'pet-sticker-fish', label: '小鱼干', theme: 'pet', img: '/decor/pet/fish.webp' },
  { id: 'pet-sticker-collar', label: '铃铛项圈', theme: 'pet', img: '/decor/pet/collar.webp' },
  { id: 'pet-sticker-can', label: '猫咪罐头', theme: 'pet', img: '/decor/pet/can.webp' },
  { id: 'pet-sticker-bed', label: '软萌猫窝', theme: 'pet', img: '/decor/pet/bed.webp' },
  // ── 科幻主题（12 枚透明底 WebP） ──
  { id: 'scifi-sticker-rocket', label: '小火箭', theme: 'scifi', img: '/decor/scifi/rocket.webp' },
  { id: 'scifi-sticker-saturn', label: '土星环', theme: 'scifi', img: '/decor/scifi/saturn.webp' },
  { id: 'scifi-sticker-astro-cat', label: '宇航小猫', theme: 'scifi', img: '/decor/scifi/astro_cat.webp' },
  { id: 'scifi-sticker-pixel-star', label: '像素星星', theme: 'scifi', img: '/decor/scifi/pixel_star.webp' },
  { id: 'scifi-sticker-ufo', label: '飞碟', theme: 'scifi', img: '/decor/scifi/ufo.webp' },
  { id: 'scifi-sticker-capsule', label: '能量胶囊', theme: 'scifi', img: '/decor/scifi/capsule.webp' },
  { id: 'scifi-sticker-radar', label: '星空雷达', theme: 'scifi', img: '/decor/scifi/radar.webp' },
  { id: 'scifi-sticker-ticket', label: '星际船票', theme: 'scifi', img: '/decor/scifi/ticket.webp' },
  { id: 'scifi-sticker-robot', label: '迷你机器人', theme: 'scifi', img: '/decor/scifi/robot.webp' },
  { id: 'scifi-sticker-helmet', label: '宇航头盔', theme: 'scifi', img: '/decor/scifi/helmet.webp' },
  { id: 'scifi-sticker-laser', label: '激光小枪', theme: 'scifi', img: '/decor/scifi/laser.webp' },
  { id: 'scifi-sticker-satellite', label: '迷你卫星', theme: 'scifi', img: '/decor/scifi/satellite.webp' },
  // ── 西幻魔法主题（12 枚透明底 WebP） ──
  { id: 'fantasy-sticker-potion', label: '爱心魔药', theme: 'fantasy', img: '/decor/fantasy/potion.webp' },
  { id: 'fantasy-sticker-spellbook', label: '魔法书', theme: 'fantasy', img: '/decor/fantasy/spellbook.webp' },
  { id: 'fantasy-sticker-wand', label: '星星魔杖', theme: 'fantasy', img: '/decor/fantasy/wand.webp' },
  { id: 'fantasy-sticker-crystal', label: '水晶球', theme: 'fantasy', img: '/decor/fantasy/crystal.webp' },
  { id: 'fantasy-sticker-quill', label: '羽毛笔', theme: 'fantasy', img: '/decor/fantasy/quill.webp' },
  { id: 'fantasy-sticker-witch-hat', label: '巫师尖帽', theme: 'fantasy', img: '/decor/fantasy/witch_hat.webp' },
  { id: 'fantasy-sticker-broom', label: '飞天扫帚', theme: 'fantasy', img: '/decor/fantasy/broom.webp' },
  { id: 'fantasy-sticker-moon', label: '月亮挂坠', theme: 'fantasy', img: '/decor/fantasy/moon.webp' },
  { id: 'fantasy-sticker-candle', label: '魔法蜡烛', theme: 'fantasy', img: '/decor/fantasy/candle.webp' },
  { id: 'fantasy-sticker-egg', label: '小龙蛋', theme: 'fantasy', img: '/decor/fantasy/egg.webp' },
  { id: 'fantasy-sticker-scroll', label: '魔法卷轴', theme: 'fantasy', img: '/decor/fantasy/scroll.webp' },
  { id: 'fantasy-sticker-chest', label: '星星宝箱', theme: 'fantasy', img: '/decor/fantasy/chest.webp' },
];

export const STAMP_OPTIONS: StampOption[] = [
  // ── 基础无主题热梗印章（8 枚） ──
  { id: 'basic-stamp-hang', label: '夯', theme: 'basic', color: '#ea580c', text: '夯', sub: 'SOLID', shape: 'basic_circle' },
  { id: 'basic-stamp-top', label: '顶级', theme: 'basic', color: '#d97706', text: '顶级', sub: 'TOP TIER', shape: 'basic_pill' },
  { id: 'basic-stamp-elite', label: '人上人', theme: 'basic', color: '#7c3aed', text: '人上人', sub: 'S-RANK', shape: 'basic_pill' },
  { id: 'basic-stamp-npc', label: 'NPC', theme: 'basic', color: '#64748b', text: 'NPC', sub: 'ORDINARY', shape: 'basic_circle' },
  { id: 'basic-stamp-bad', label: '拉完了', theme: 'basic', color: '#e11d48', text: '拉完了', sub: 'NEVER AGAIN', shape: 'basic_pill' },
  { id: 'basic-stamp-great', label: '伟大', theme: 'basic', color: '#4f46e5', text: '伟大', sub: 'GREAT', shape: 'basic_circle' },
  { id: 'basic-stamp-guilty', label: '有罪', theme: 'basic', color: '#be123c', text: '有罪', sub: 'GUILTY', shape: 'rect' },
  { id: 'basic-stamp-innocent', label: '无罪', theme: 'basic', color: '#059669', text: '无罪', sub: 'NOT GUILTY', shape: 'rect' },
  // ── 基础日常单字印章（12 枚） ──
  { id: 'basic-char-rest', label: '休', theme: 'basic', color: '#0284c7', text: '休', shape: 'basic_char' },
  { id: 'basic-char-work', label: '班', theme: 'basic', color: '#b45309', text: '班', shape: 'basic_char' },
  { id: 'basic-char-holiday', label: '假', theme: 'basic', color: '#059669', text: '假', shape: 'basic_char' },
  { id: 'basic-char-busy', label: '忙', theme: 'basic', color: '#7c3aed', text: '忙', shape: 'basic_char' },
  { id: 'basic-char-home', label: '宅', theme: 'basic', color: '#d97706', text: '宅', shape: 'basic_char' },
  { id: 'basic-char-date', label: '约', theme: 'basic', color: '#db2777', text: '约', shape: 'basic_char' },
  { id: 'basic-char-play', label: '玩', theme: 'basic', color: '#9333ea', text: '玩', shape: 'basic_char' },
  { id: 'basic-char-buy', label: '买', theme: 'basic', color: '#e11d48', text: '买', shape: 'basic_char' },
  { id: 'basic-char-out', label: '出', theme: 'basic', color: '#ea580c', text: '出', shape: 'basic_char' },
  { id: 'basic-char-done', label: '完', theme: 'basic', color: '#10b981', text: '完', shape: 'basic_char' },
  { id: 'basic-char-todo', label: '待', theme: 'basic', color: '#64748b', text: '待', shape: 'basic_char' },
  { id: 'basic-char-moyu', label: '摸', theme: 'basic', color: '#0891b2', text: '摸', shape: 'basic_char' },
  // ── 推理主题（6 枚） ──
  { id: 'alibi-stamp-proof', label: '不在场证明', theme: 'alibi', color: '#6366f1', text: '不在场证明', sub: 'ALIBI LOG', shape: 'circle' },
  { id: 'alibi-stamp-joy', label: '快乐无罪', theme: 'alibi', color: '#d97706', text: '快乐无罪', sub: 'JOYFUL', shape: 'circle' },
  { id: 'alibi-stamp-secret', label: '绝密回忆', theme: 'alibi', color: '#e11d48', text: '绝密回忆', sub: 'TOP SECRET', shape: 'rect' },
  { id: 'alibi-stamp-closed', label: '已结案', theme: 'alibi', color: '#059669', text: '已结案', sub: 'CASE CLOSED', shape: 'circle' },
  { id: 'alibi-stamp-scene', label: '现场直击', theme: 'alibi', color: '#9333ea', text: '现场直击', sub: 'ON SCENE', shape: 'ticket' },
  { id: 'alibi-stamp-escape', label: '完美逃离', theme: 'alibi', color: '#ea580c', text: '完美逃离', sub: 'ESCAPED', shape: 'postmark' },
  // ── 猫狗主题（6 枚：肉垫/骨头/小鱼精致双线轮廓 + 英文副标） ──
  { id: 'pet-stamp-double', label: '双倍快乐', theme: 'pet', color: '#f97316', text: '双倍快乐', sub: 'DOUBLE JOY', shape: 'pet_paw' },
  { id: 'pet-stamp-stick', label: '黏在一起', theme: 'pet', color: '#ec4899', text: '黏在一起', sub: 'WITH YOU', shape: 'pet_paw' },
  { id: 'pet-stamp-bone', label: '快乐小狗', theme: 'pet', color: '#d97706', text: '快乐小狗', sub: 'HAPPY PUPPY', shape: 'pet_bone' },
  { id: 'pet-stamp-eat', label: '一起干饭', theme: 'pet', color: '#ea580c', text: '一起干饭', sub: 'YUMMY TIME', shape: 'pet_bone' },
  { id: 'pet-stamp-fish', label: '贴贴认证', theme: 'pet', color: '#0284c7', text: '贴贴认证', sub: 'CUDDLE OK', shape: 'pet_fish' },
  { id: 'pet-stamp-meow', label: '今日撒娇', theme: 'pet', color: '#9333ea', text: '今日撒娇', sub: 'MEOW TIME', shape: 'pet_fish' },
  // ── 科幻主题（6 枚：切角六边形 / HUD） ──
  { id: 'scifi-stamp-warp', label: '跃迁成功', theme: 'scifi', color: '#4f46e5', text: '跃迁成功', sub: 'WARP OK', shape: 'scifi_hex' },
  { id: 'scifi-stamp-log', label: '星际日志', theme: 'scifi', color: '#0284c7', text: '星际日志', sub: 'STAR LOG', shape: 'scifi_hud' },
  { id: 'scifi-stamp-signal', label: '信号满格', theme: 'scifi', color: '#059669', text: '信号满格', sub: 'SIGNAL 100%', shape: 'scifi_hud' },
  { id: 'scifi-stamp-uni', label: '平行宇宙', theme: 'scifi', color: '#7c3aed', text: '平行宇宙', sub: 'MULTIVERSE', shape: 'scifi_hex' },
  { id: 'scifi-stamp-energy', label: '能量补给', theme: 'scifi', color: '#ea580c', text: '能量补给', sub: 'RECHARGED', shape: 'scifi_hud' },
  { id: 'scifi-stamp-land', label: '着陆认证', theme: 'scifi', color: '#0d9488', text: '着陆认证', sub: 'LANDED', shape: 'scifi_hex' },
  // ── 西幻魔法主题（6 枚：星月魔法阵） ──
  { id: 'fantasy-stamp-cast', label: '魔法生效', theme: 'fantasy', color: '#7c3aed', text: '魔法生效', sub: 'CASTED', shape: 'fantasy_magic' },
  { id: 'fantasy-stamp-luck', label: '好运加持', theme: 'fantasy', color: '#d97706', text: '好运加持', sub: 'BLESSED', shape: 'fantasy_magic' },
  { id: 'fantasy-stamp-realm', label: '秘境探索', theme: 'fantasy', color: '#059669', text: '秘境探索', sub: 'REALM', shape: 'fantasy_magic' },
  { id: 'fantasy-stamp-star', label: '星辰指引', theme: 'fantasy', color: '#4f46e5', text: '星辰指引', sub: 'STARLIGHT', shape: 'fantasy_magic' },
  { id: 'fantasy-stamp-spell', label: '咒语达成', theme: 'fantasy', color: '#db2777', text: '咒语达成', sub: 'SPELL', shape: 'fantasy_magic' },
  { id: 'fantasy-stamp-mana', label: '魔力满格', theme: 'fantasy', color: '#0284c7', text: '魔力满格', sub: 'FULL MANA', shape: 'fantasy_magic' },
];

// Backward compatibility for legacy IDs
const LEGACY_STICKER_MAP: Record<string, string> = {
  'alibi-sticker-paw': 'pet-sticker-paw',
};

function StampSvg({ option, size = 74 }: { option: StampOption; size?: number }) {
  const c = option.color;
  if (option.shape === 'pet_paw') {
    return (
      <svg width={size * 1.12} height={size * 1.04} viewBox="0 0 104 96" fill="none">
        <circle cx="21" cy="34" r="9.5" stroke={c} strokeWidth="2.6" />
        <circle cx="40" cy="19" r="10" stroke={c} strokeWidth="2.6" />
        <circle cx="64" cy="19" r="10" stroke={c} strokeWidth="2.6" />
        <circle cx="83" cy="34" r="9.5" stroke={c} strokeWidth="2.6" />
        <path d="M20 64c0-15 14-26 32-26s32 11 32 26c0 13-13 23-32 23S20 77 20 64Z" stroke={c} strokeWidth="3" />
        <path d="M26 64c0-11 11-20 26-20s26 9 26 20c0 9-10 17-26 17S26 73 26 64Z" stroke={c} strokeWidth="1.2" strokeDasharray="3 2" />
        <text x="52" y="64" textAnchor="middle" fill={c} fontSize="13.5" fontWeight="900" letterSpacing="1">{option.text}</text>
        {option.sub && <text x="52" y="76" textAnchor="middle" fill={c} fontSize="6.8" fontWeight="800" letterSpacing="1.1">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'pet_bone') {
    return (
      <svg width={size * 1.38} height={size * 0.86} viewBox="-6 -8 146 90" fill="none">
        <path
          d="M28 22a11 11 0 1 1-9-16 11 11 0 0 1 14 11h68a11 11 0 1 1 14-11 11 11 0 1 1-9 16v30a11 11 0 1 1 9 16 11 11 0 0 1-14-11H33a11 11 0 1 1-14 11 11 11 0 1 1 9-16V22Z"
          stroke={c}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <rect x="31" y="23" width="72" height="28" rx="6" stroke={c} strokeWidth="1.1" strokeDasharray="3 2" />
        <text x="67" y="38" textAnchor="middle" fill={c} fontSize="14" fontWeight="900" letterSpacing="1">{option.text}</text>
        {option.sub && <text x="67" y="48.5" textAnchor="middle" fill={c} fontSize="6.6" fontWeight="800" letterSpacing="1">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'pet_fish') {
    return (
      <svg width={size * 1.38} height={size * 0.8} viewBox="0 0 136 76" fill="none">
        <path
          d="M12 38C28 13 74 11 100 31L122 15L116 38L122 61L100 45C74 65 28 63 12 38Z"
          stroke={c}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M21 38C34 19 71 18 93 34M21 38C34 57 71 58 93 42"
          stroke={c}
          strokeWidth="1.1"
          strokeDasharray="3 2"
        />
        <circle cx="28" cy="34" r="2.6" fill={c} />
        <text x="64" y="39" textAnchor="middle" fill={c} fontSize="14" fontWeight="900" letterSpacing="1">{option.text}</text>
        {option.sub && <text x="64" y="50.5" textAnchor="middle" fill={c} fontSize="6.8" fontWeight="800" letterSpacing="1">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'scifi_hex') {
    return (
      <svg width={size * 1.1} height={size * 0.96} viewBox="0 0 104 90" fill="none">
        <polygon points="26,4 78,4 100,45 78,86 26,86 4,45" stroke={c} strokeWidth="2.8" />
        <polygon points="30,10 74,10 93,45 74,80 30,80 11,45" stroke={c} strokeWidth="1.1" strokeDasharray="4 2" />
        <text x="52" y="45" textAnchor="middle" fill={c} fontSize="14.5" fontWeight="900" letterSpacing="1">{option.text}</text>
        {option.sub && <text x="52" y="61" textAnchor="middle" fill={c} fontSize="7.5" fontWeight="700" fontFamily="monospace" letterSpacing="1.2">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'scifi_hud') {
    return (
      <svg width={size * 1.24} height={size * 0.68} viewBox="0 0 118 64" fill="none">
        <path d="M14 4H104L114 14V50L104 60H14L4 50V14L14 4Z" stroke={c} strokeWidth="2.6" />
        <path d="M14 12H26M92 12H104M14 52H26M92 52H104" stroke={c} strokeWidth="2" strokeLinecap="round" />
        <text x="59" y="34" textAnchor="middle" fill={c} fontSize="16" fontWeight="900" letterSpacing="1.5">{option.text}</text>
        {option.sub && <text x="59" y="49" textAnchor="middle" fill={c} fontSize="8" fontWeight="700" fontFamily="monospace" letterSpacing="1.4">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'fantasy_magic') {
    return (
      <svg width={size * 1.05} height={size * 1.05} viewBox="0 0 96 96" fill="none">
        <circle cx="48" cy="48" r="43" stroke={c} strokeWidth="2.4" />
        <circle cx="48" cy="48" r="35" stroke={c} strokeWidth="1.2" strokeDasharray="3 3" />
        <polygon points="48,7 84,48 48,89 12,48" stroke={c} strokeWidth="1.1" opacity="0.7" />
        <text x="48" y="48" textAnchor="middle" fill={c} fontSize="13.5" fontWeight="900" letterSpacing="1">{option.text}</text>
        {option.sub && <text x="48" y="62" textAnchor="middle" fill={c} fontSize="7" fontWeight="700" letterSpacing="1.2">{option.sub}</text>}
        <circle cx="48" cy="18" r="2" fill={c} />
        <circle cx="48" cy="78" r="2" fill={c} />
      </svg>
    );
  }
  if (option.shape === 'basic_pill') {
    return (
      <svg width={size * 1.2} height={size * 0.64} viewBox="0 0 112 60" fill="none">
        <rect x="3" y="3" width="106" height="54" rx="27" stroke={c} strokeWidth="3.2" />
        <rect x="8" y="8" width="96" height="44" rx="22" stroke={c} strokeWidth="1.2" strokeDasharray="3 2" />
        <text x="56" y="34" textAnchor="middle" fill={c} fontSize="19" fontWeight="900" letterSpacing="2">{option.text}</text>
        {option.sub && <text x="56" y="47" textAnchor="middle" fill={c} fontSize="7.5" fontWeight="700" letterSpacing="1.4">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'basic_circle') {
    return (
      <svg width={size * 0.94} height={size * 0.94} viewBox="0 0 88 88" fill="none">
        <circle cx="44" cy="44" r="39" stroke={c} strokeWidth="3.2" />
        <circle cx="44" cy="44" r="32" stroke={c} strokeWidth="1.3" strokeDasharray="3 2" />
        <text x="44" y="48" textAnchor="middle" fill={c} fontSize={option.text.length === 1 ? '30' : '21'} fontWeight="900" letterSpacing="1">{option.text}</text>
        {option.sub && <text x="44" y="66" textAnchor="middle" fill={c} fontSize="7.2" fontWeight="700" letterSpacing="1.2">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'rect') {
    return (
      <svg width={size * 1.18} height={size * 0.66} viewBox="0 0 112 62" fill="none">
        <rect x="3" y="3" width="106" height="56" rx="8" stroke={c} strokeWidth="3.2" />
        <rect x="8" y="8" width="96" height="46" rx="5" stroke={c} strokeWidth="1.2" strokeDasharray="3 2" />
        <text x="56" y="34" textAnchor="middle" fill={c} fontSize="18" fontWeight="900" letterSpacing="2">{option.text}</text>
        {option.sub && <text x="56" y="48" textAnchor="middle" fill={c} fontSize="8.2" fontWeight="700" letterSpacing="1.5">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'basic_char') {
    return (
      <svg width={size * 0.92} height={size * 0.92} viewBox="0 0 88 88" fill="none">
        <circle cx="44" cy="44" r="38" stroke={c} strokeWidth="3.4" />
        <circle cx="44" cy="44" r="31.5" stroke={c} strokeWidth="1.2" strokeDasharray="3 2.2" />
        <text x="44" y="56" textAnchor="middle" fill={c} fontSize="34" fontWeight="900">{option.text}</text>
      </svg>
    );
  }
  if (option.shape === 'ticket') {
    return (
      <svg width={size * 1.18} height={size * 0.68} viewBox="0 0 112 64" fill="none">
        <path d="M6 10a4 4 0 0 1 4-4h92a4 4 0 0 1 4 4v14a8 8 0 0 0 0 16v14a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V40a8 8 0 0 0 0-16V10Z" stroke={c} strokeWidth="2.8" />
        <text x="56" y="33" textAnchor="middle" fill={c} fontSize="17" fontWeight="900" letterSpacing="1.8">{option.text}</text>
        {option.sub && <text x="56" y="49" textAnchor="middle" fill={c} fontSize="8.5" fontWeight="700" letterSpacing="1.5">{option.sub}</text>}
      </svg>
    );
  }
  if (option.shape === 'postmark') {
    return (
      <svg width={size * 1.24} height={size * 0.92} viewBox="0 0 116 86" fill="none">
        <circle cx="42" cy="43" r="36" stroke={c} strokeWidth="2.6" />
        <circle cx="42" cy="43" r="29" stroke={c} strokeWidth="1.2" strokeDasharray="3 2" />
        <path d="M78 30C88 26 98 34 110 30M78 43C88 39 98 47 110 43M78 56C88 52 98 60 110 56" stroke={c} strokeWidth="2" strokeLinecap="round" />
        <text x="42" y="43" textAnchor="middle" fill={c} fontSize="13.5" fontWeight="900" letterSpacing="0.8">{option.text}</text>
        {option.sub && <text x="42" y="57" textAnchor="middle" fill={c} fontSize="7.2" fontWeight="700" letterSpacing="1">{option.sub}</text>}
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      <circle cx="44" cy="44" r="39" stroke={c} strokeWidth="3" />
      <circle cx="44" cy="44" r="32" stroke={c} strokeWidth="1.3" strokeDasharray="3 2" />
      <text x="44" y="43" textAnchor="middle" fill={c} fontSize="13.5" fontWeight="900" letterSpacing="0.8">{option.text}</text>
      {option.sub && <text x="44" y="58" textAnchor="middle" fill={c} fontSize="7.4" fontWeight="700" letterSpacing="1">{option.sub}</text>}
      <circle cx="44" cy="21" r="1.8" fill={c} />
      <circle cx="44" cy="67" r="1.8" fill={c} />
    </svg>
  );
}

export function RecordDecorOverlay({
  decor,
  mode = 'all',
}: {
  decor?: RecordDecor | null;
  mode?: 'all' | 'top' | 'stamp';
}) {
  const d = cleanDecor(decor);
  if (!d) return null;
  const showTop = mode === 'all' || mode === 'top';
  const showStamp = mode === 'all' || mode === 'stamp';
  const tape =
    showTop && d.tape
      ? TAPE_OPTIONS.find((t) => t.id === d.tape) ||
        (() => {
          const g = GACHA_STICKER_MAP[d.tape];
          if (g && g.kind === 'tape') {
            return {
              id: g.id,
              label: g.name,
              theme: `gacha:${g.seriesId}` as ThemeId,
              style: {
                backgroundImage: `url(${g.image})`,
                backgroundSize: 'auto 100%',
                backgroundPosition: g.bgPos || 'center',
                backgroundRepeat: 'no-repeat',
              } as React.CSSProperties,
            };
          }
          return undefined;
        })()
      : undefined;
  const mappedStickerId = showTop && d.sticker ? (LEGACY_STICKER_MAP[d.sticker] || d.sticker) : undefined;
  const sticker = mappedStickerId
    ? STICKER_OPTIONS.find((s) => s.id === mappedStickerId) ||
      (() => {
        const b = findBadgeStamp(mappedStickerId);
        if (b) return { id: b.id, label: b.name, theme: 'badge' as ThemeId, img: b.image };
        const g = GACHA_STICKER_MAP[mappedStickerId];
        return g ? { id: g.id, label: g.name, theme: 'badge' as ThemeId, img: g.image } : undefined;
      })()
    : undefined;
  const stamp = showStamp && d.stamp ? STAMP_OPTIONS.find((s) => s.id === d.stamp) : undefined;
  if (!tape && !sticker && !stamp) return null;

  return (
    <div className="pointer-events-none select-none absolute inset-0 z-20" aria-hidden="true">
      {tape && (
        <div
          className={
            d.tapePos === 'top'
              ? 'absolute -top-2.5 sm:-top-3 left-1/2 -translate-x-1/2 w-32 sm:w-44 h-[22px] sm:h-6 -rotate-[1.2deg] drop-shadow-[0_1px_2px_rgba(15,23,42,0.10)] opacity-95'
              : 'absolute top-0 -left-3.5 sm:-left-4 w-14 sm:w-16 h-[22px] sm:h-6 -rotate-[35deg] drop-shadow-[0_1px_2px_rgba(15,23,42,0.10)] opacity-95'
          }
          style={{
            ...tape.style,
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45)',
            clipPath:
              'polygon(0% 0%, 98% 0%, 100% 16%, 97.5% 34%, 100% 50%, 97.5% 68%, 100% 84%, 98% 100%, 2% 100%, 0% 84%, 2.5% 68%, 0% 50%, 2.5% 34%, 0% 16%)',
          }}
        />
      )}
      {sticker && (
        <img
          src={sticker.img}
          alt=""
          loading="lazy"
          decoding="async"
          className={
            sticker.theme === 'badge'
              ? 'absolute -top-5 -right-4 w-[57px] h-[57px] object-contain rotate-12 drop-shadow-[0_2px_4px_rgba(15,23,42,0.10)]'
              : 'absolute -top-5 -right-4 w-[54px] h-[54px] object-contain rotate-12 drop-shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
          }
        />
      )}
      {stamp && (
        <div className={`absolute -rotate-12 opacity-[0.24] mix-blend-multiply ${mode === 'stamp' ? 'right-1 bottom-0' : 'right-3 bottom-3'}`}>
          <StampSvg option={stamp} size={74} />
        </div>
      )}
    </div>
  );
}

export function CalendarDayStamp({
  stampId,
  size = 54,
}: {
  stampId?: string;
  size?: number;
}) {
  if (!stampId) return null;
  const stamp = STAMP_OPTIONS.find((s) => s.id === stampId);
  if (!stamp) return null;
  return (
    <div
      className="pointer-events-none select-none absolute right-1.5 bottom-1.5 z-20 -rotate-12 opacity-[0.24] mix-blend-multiply"
      aria-hidden="true"
    >
      <StampSvg option={stamp} size={size} />
    </div>
  );
}

export function DayStampModal({
  dateStr,
  value,
  onSelect,
  onClose,
}: {
  dateStr: string;
  value?: string;
  onSelect: (stampId?: string) => void;
  onClose: () => void;
}) {
  const [theme, setTheme] = useState<ThemeId>('all');
  const themes = DECOR_THEMES.filter(
    (t) => t.id === 'all' || STAMP_OPTIONS.some((s) => s.theme === t.id),
  );
  const stamps =
    theme === 'all'
      ? STAMP_OPTIONS
      : STAMP_OPTIONS.filter((s) => s.theme === theme);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[80dvh] flex flex-col overflow-hidden border border-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 bg-gradient-to-r from-amber-50/70 via-rose-50/40 to-indigo-50/60">
          <div>
            <h3 className="text-sm font-black text-slate-800">给这一天盖个章</h3>
            <p className="text-[11px] font-semibold text-slate-400 mt-0.5">{dateStr}</p>
          </div>
          <div className="flex items-center gap-2">
            {value && (
              <button
                type="button"
                onClick={() => {
                  onSelect(undefined);
                  onClose();
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-500 bg-rose-50 hover:bg-rose-100 transition-colors"
              >
                清除印章
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="px-4 pt-3 pb-2 flex flex-wrap gap-1.5 shrink-0">
          {themes.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTheme(t.id)}
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                  active
                    ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                    : 'bg-white text-slate-500 border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <span>{t.emoji}</span>
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>

        <div className="p-4 pt-2 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 gap-2">
          {stamps.map((s) => {
            const active = value === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSelect(active ? undefined : s.id);
                  onClose();
                }}
                className={`flex flex-col items-center justify-center gap-1 p-2 rounded-xl border transition-all min-h-[78px] ${
                  active
                    ? 'border-indigo-400 bg-indigo-50/70 shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-indigo-200 hover:bg-slate-50/60'
                }`}
              >
                <div className="-rotate-6 opacity-85">
                  <StampSvg option={s} size={46} />
                </div>
                <span className="text-[10px] font-semibold text-slate-600">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function RecordDecorSummary({ decor }: { decor?: RecordDecor | null }) {
  const d = cleanDecor(decor);
  if (!d) return null;
  const parts: string[] = [];
  if (d.tape) parts.push('胶带');
  if (d.sticker) parts.push('贴纸');
  if (d.stamp) parts.push('印章');
  return <span className="text-[11px] font-bold text-indigo-500">{parts.join(' · ')}</span>;
}

export function RecordDecorPicker({
  value,
  onChange,
}: {
  value?: RecordDecor;
  onChange: (next: RecordDecor | undefined) => void;
}) {
  const [tab, setTab] = useState<'tape' | 'sticker' | 'stamp'>('stamp');
  const [theme, setTheme] = useState<ThemeId>('all');
  const current = cleanDecor(value) || {};

  const update = (key: 'tape' | 'sticker' | 'stamp', id?: string) => {
    const next: RecordDecor = { ...current };
    if (next[key] === id || !id) delete next[key];
    else next[key] = id;
    onChange(cleanDecor(next));
  };

  const unlockedBadges = getUnlockedBadgeOptions();
  const unlockedGachaStickers = getUnlockedGachaStickersFromStorage('sticker');
  const unlockedGachaTapes = getUnlockedGachaStickersFromStorage('tape');

  const gachaTapeOptions: TapeOption[] = unlockedGachaTapes.map((g) => ({
    id: g.id,
    label: g.name,
    theme: `gacha:${g.seriesId}` as ThemeId,
    style: {
      backgroundImage: `url(${g.image})`,
      backgroundSize: 'auto 100%',
      backgroundPosition: g.bgPos || 'center',
      backgroundRepeat: 'no-repeat',
    },
  }));

  const gachaThemePills: { id: ThemeId; name: string; emoji: string }[] =
    tab === 'sticker'
      ? GACHA_SERIES.filter(
          (s) => s.kind === 'sticker' && unlockedGachaStickers.some((g) => g.seriesId === s.id),
        ).map((s) => ({
          id: `gacha:${s.id}` as ThemeId,
          name: s.shortName,
          emoji: s.emoji,
        }))
      : tab === 'tape'
        ? GACHA_SERIES.filter(
            (s) => s.kind === 'tape' && unlockedGachaTapes.some((g) => g.seriesId === s.id),
          ).map((s) => ({
            id: `gacha:${s.id}` as ThemeId,
            name: s.shortName,
            emoji: s.emoji,
          }))
        : [];

  const availableThemes = [
    ...DECOR_THEMES.filter((t) => {
      if (t.id === 'all') return true;
      if (tab === 'tape') return TAPE_OPTIONS.some((x) => x.theme === t.id);
      if (tab === 'sticker') {
        if (t.id === 'badge') return unlockedBadges.length > 0;
        return STICKER_OPTIONS.some((x) => x.theme === t.id);
      }
      return STAMP_OPTIONS.some((x) => x.theme === t.id);
    }),
    ...gachaThemePills,
  ];

  const activeTheme = availableThemes.some((t) => t.id === theme)
    ? theme
    : 'all';

  const isGachaTheme = activeTheme.startsWith('gacha:');
  const activeGachaSeriesId = isGachaTheme ? activeTheme.slice('gacha:'.length) : null;

  const allTapes = [...TAPE_OPTIONS, ...gachaTapeOptions];
  const tapes = activeTheme === 'all' ? allTapes : allTapes.filter((x) => x.theme === activeTheme);
  const stickers =
    activeTheme === 'badge' || isGachaTheme
      ? []
      : activeTheme === 'all'
        ? STICKER_OPTIONS
        : STICKER_OPTIONS.filter((x) => x.theme === activeTheme);
  const showBadgeStickers = tab === 'sticker' && (activeTheme === 'all' || activeTheme === 'badge');
  const visibleGachaStickers =
    tab === 'sticker'
      ? activeTheme === 'all'
        ? unlockedGachaStickers
        : activeGachaSeriesId
          ? unlockedGachaStickers.filter((g) => g.seriesId === activeGachaSeriesId)
          : []
      : [];
  const stamps = activeTheme === 'all' ? STAMP_OPTIONS : STAMP_OPTIONS.filter((x) => x.theme === activeTheme);

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex p-0.5 rounded-xl bg-slate-100/90 gap-0.5">
          {([
            ['tape', '胶带'],
            ['sticker', '贴纸'],
            ['stamp', '印章'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                tab === key
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {label}
              {current[key] ? ' ·' : ''}
            </button>
          ))}
        </div>
        {(current.tape || current.sticker || current.stamp) && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-rose-500 transition-colors"
          >
            <X size={13} /> 清空装饰
          </button>
        )}
      </div>

      {/* Theme pills */}
      <div className="flex gap-1.5 flex-wrap pb-0.5">
        {availableThemes.map((t) => {
          const active = activeTheme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                active
                  ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                  : 'bg-white text-slate-500 border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <span>{t.emoji}</span>
              <span>{t.name}</span>
            </button>
          );
        })}
      </div>

      {tab === 'tape' && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-bold text-slate-400">粘贴位置</span>
          <div className="inline-flex shrink-0 p-0.5 rounded-lg bg-slate-100/90 gap-0.5">
            {([
              ['corner', '左上角'],
              ['top', '顶边'],
            ] as const).map(([pos, label]) => {
              const active = (current.tapePos || 'corner') === pos;
              return (
                <button
                  key={pos}
                  type="button"
                  onClick={() => onChange(cleanDecor({ ...current, tape: current.tape || tapes[0]?.id, tapePos: pos }))}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all ${
                    active ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'tape' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {tapes.map((t) => {
            const active = current.tape === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => update('tape', t.id)}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all ${
                  active
                    ? 'border-indigo-400 bg-indigo-50/60 shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <span className="w-full h-5 rounded-[3px] block" style={t.style} />
                <span className="text-[11px] font-semibold text-slate-600">{t.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'sticker' && (
        <div className="grid grid-cols-4 gap-2">
          {showBadgeStickers &&
            unlockedBadges.map((b) => {
              const active = current.sticker === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => update('sticker', b.id)}
                  className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all ${
                    active
                      ? 'border-rose-400 bg-rose-50/60 shadow-sm'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <img src={b.image} alt={b.name} className="w-11 h-11 object-contain drop-shadow-sm" />
                  <span className="text-[10px] font-semibold text-slate-600 truncate w-full text-center">{b.name}</span>
                </button>
              );
            })}
          {visibleGachaStickers.map((g) => {
              const active = current.sticker === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => update('sticker', g.id)}
                  className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all ${
                    active
                      ? 'border-emerald-400 bg-emerald-50/60 shadow-sm'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <img src={g.image} alt={g.name} className="w-11 h-11 object-contain drop-shadow-sm" />
                  <span className="text-[10px] font-semibold text-slate-600 truncate w-full text-center">{g.name}</span>
                </button>
              );
            })}
          {stickers.map((s) => {
            const active = current.sticker === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => update('sticker', s.id)}
                className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all ${
                  active
                    ? 'border-indigo-400 bg-indigo-50/60 shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <img src={s.img} alt={s.label} className="w-11 h-11 object-contain" />
                <span className="text-[10px] font-semibold text-slate-600 truncate w-full text-center">{s.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'stamp' && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {stamps.map((s) => {
            const active = current.stamp === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => update('stamp', s.id)}
                className={`flex flex-col items-center justify-center gap-1 p-2 rounded-xl border transition-all min-h-[78px] ${
                  active
                    ? 'border-indigo-400 bg-indigo-50/60 shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <div className="-rotate-6 opacity-85">
                  <StampSvg option={s} size={46} />
                </div>
                <span className="text-[10px] font-semibold text-slate-600">{s.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
