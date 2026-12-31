import {showNotice} from './Feedback'
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Palmtree, MapPin, Ticket, Calendar, TrendingUp, Theater, Utensils, Globe, Map } from 'lucide-react';
import ReactECharts from 'echarts-for-react';
import * as echarts from 'echarts/core';
import 'echarts-wordcloud';
import type { EventRecord, RecordTag, TravelMetadata, CalendarRecord, FoodMetadata, TheaterMetadata, NormalLocationData } from '../types';
import { provinceData } from '../utils/cityData';
import { EXPORT_WIDTH, EXPORT_CARD_NORMALIZE_CSS, collectDocumentStyles, prependExportHeader, rasterizeElementToPng, snapshotECharts } from '../utils/longImageExport';
import { SummaryExportButton, SummaryFilter, SummaryPreviewDialog } from './SummaryFilter';
import { SummaryAwardsSection } from './SummaryAwards';
import { PastYearSelect, SummaryDateRange, SummaryFilterPanel, resolveSummaryDateBounds, summaryPresetsWithAll } from './SummaryDateRange';
import { dayKey, validDay } from './memoryModel';
import './SharedMemories.css';
import './MemoryExport.css';

const ensureFullName = (name: string): string => {
  if (!name) return "";
  let clean = name.trim();
  const autonomousRegions: Record<string, string> = {
    "内蒙古": "内蒙古自治区", "广西": "广西壮族自治区", "西藏": "西藏自治区",
    "宁夏": "宁夏回族自治区", "新疆": "新疆维吾尔自治区"
  };
  const specialRegions: Record<string, string> = { "香港": "香港特别行政区", "澳门": "澳门特别行政区" };
  const municipalities = ["北京", "上海", "天津", "重庆"];
  if (autonomousRegions[clean]) return autonomousRegions[clean];
  if (specialRegions[clean]) return specialRegions[clean];
  if (municipalities.includes(clean)) return clean + "市";
  if (clean.endsWith('省') || clean.endsWith('市') || clean.endsWith('自治区') || clean.endsWith('特别行政区')) return clean;
  return clean + "省";
};

const EXPENSE_CATS = [
  { key: 'transport', label: '交通', emoji: '🚆', color: '#3b82f6' },
  { key: 'accommodation', label: '住宿', emoji: '🏨', color: '#8b5cf6' },
  { key: 'tickets', label: '门票', emoji: '🎫', color: '#10b981' },
  { key: 'food', label: '饮食', emoji: '🍜', color: '#f59e0b' },
  { key: 'souvenirs', label: '纪念品', emoji: '🧧', color: '#ef4444' },
  { key: 'other', label: '其他', emoji: '📦', color: '#6b7280' },
];

const CHINA_REGIONS: Record<string, string[]> = {
  '华东': ['上海','江苏','浙江','安徽','福建','江西','山东','台湾'],
  '华北': ['北京','天津','河北','山西','内蒙古'],
  '东北': ['辽宁','吉林','黑龙江'],
  '华中': ['河南','湖北','湖南'],
  '华南': ['广东','广西','海南','香港','澳门'],
  '西南': ['重庆','四川','贵州','云南','西藏'],
  '西北': ['陕西','甘肃','青海','宁夏','新疆'],
};

const WORLD_REGIONS: Record<string, string> = {
  '日本':'亚洲','韩国':'亚洲','泰国':'亚洲','越南':'亚洲','新加坡':'亚洲','马来西亚':'亚洲','印度尼西亚':'亚洲','菲律宾':'亚洲','印度':'亚洲','尼泊尔':'亚洲','斯里兰卡':'亚洲','柬埔寨':'亚洲','缅甸':'亚洲','老挝':'亚洲','蒙古':'亚洲',
  '法国':'欧洲','英国':'欧洲','德国':'欧洲','意大利':'欧洲','西班牙':'欧洲','瑞士':'欧洲','荷兰':'欧洲','比利时':'欧洲','奥地利':'欧洲','葡萄牙':'欧洲','希腊':'欧洲','瑞典':'欧洲','挪威':'欧洲','丹麦':'欧洲','芬兰':'欧洲','冰岛':'欧洲','捷克':'欧洲','匈牙利':'欧洲','波兰':'欧洲','土耳其':'欧洲','俄罗斯':'欧洲','克罗地亚':'欧洲',
  '美国':'北美洲','加拿大':'北美洲','墨西哥':'北美洲',
  '巴西':'南美洲','阿根廷':'南美洲','智利':'南美洲','秘鲁':'南美洲','哥伦比亚':'南美洲',
  '澳大利亚':'大洋洲','新西兰':'大洋洲',
  '埃及':'非洲','南非':'非洲','摩洛哥':'非洲','肯尼亚':'非洲','坦桑尼亚':'非洲',
  '阿联酋':'中东','以色列':'中东','约旦':'中东','沙特阿拉伯':'中东','卡塔尔':'中东',
};

// Travel Summary Props
interface TravelSummaryProps {
  records: EventRecord[];
  tags: RecordTag[];
  isTheaterMode: boolean;
  isFoodMode: boolean;
  allRecords: CalendarRecord[];
}

// AMap Security Config (same as FoodMap)
if (typeof window !== 'undefined') {
  (window as any)._AMapSecurityConfig = {
    securityJsCode: import.meta.env.VITE_AMAP_SECURITY_CODE || '',
  };
}
const AMAP_KEY = import.meta.env.VITE_AMAP_KEY || '';

interface TravelAMapProps {
  markers: { name: string; lat: number; lng: number; type: string; detail?: string }[];
  colorMap: Record<string, { bg: string; border: string; emoji: string }>;
}

const TravelAMapSection: React.FC<TravelAMapProps> = ({ markers, colorMap }) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<any>(null);

  React.useEffect(() => {
    if (!containerRef.current || markers.length === 0) return;

    const loadAndInit = () => {
      const AMap = (window as any).AMap;
      if (!AMap) return;

      AMap.plugin(['AMap.InfoWindow'], () => {
        const map = new AMap.Map(containerRef.current, {
          zoom: 5, center: [104.0, 35.0],
          mapStyle: 'amap://styles/whitesmoke',
          resizeEnable: true,
        });
        mapRef.current = map;

        const infoWindow = new AMap.InfoWindow({
          isCustom: false, offset: new AMap.Pixel(0, -36), autoMove: true,
        });

        const aMarkers: any[] = [];

        markers.forEach(pt => {
          const style = colorMap[pt.type] || colorMap['地点'];
          const div = document.createElement('div');
          div.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.2));';
          div.innerHTML = `
            <div style="background:${style.bg};color:white;padding:5px 10px;border-radius:20px;font-size:12px;font-weight:900;white-space:nowrap;border:2px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.15);letter-spacing:-0.3px;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;">
              ${style.emoji} ${pt.name}
            </div>
            <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${style.border};margin-top:-1px;"></div>
          `;

          const marker = new AMap.Marker({
            position: new AMap.LngLat(pt.lng, pt.lat),
            content: div,
            anchor: 'bottom-center',
          });

          const infoContent = `
            <div style="padding:14px 18px;min-width:180px;max-width:260px;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;line-height:1.6;color:#334155;">
              <div style="font-size:15px;font-weight:800;color:#1e293b;margin-bottom:6px;letter-spacing:-0.3px;">${pt.name}</div>
              <div style="font-size:12px;color:#94a3b8;display:flex;align-items:center;gap:4px;margin-bottom:4px;"><span>${style.emoji}</span><span>${pt.type}</span></div>
              ${pt.detail ? `<div style="font-size:11px;color:#94a3b8;">📍 ${pt.detail}</div>` : ''}
            </div>
          `;

          marker.on('mouseover', () => { infoWindow.setContent(infoContent); infoWindow.open(map, marker.getPosition()); });
          marker.on('click', () => { infoWindow.setContent(infoContent); infoWindow.open(map, marker.getPosition()); });
          map.add(marker);
          aMarkers.push(marker);
        });

        map.setFitView(null, false, [60, 60, 60, 60]);
      });
    };

    const scriptId = 'amap-js-sdk';
    if (document.getElementById(scriptId)) {
      if ((window as any).AMap) { loadAndInit(); }
      else {
        const iv = setInterval(() => { if ((window as any).AMap) { clearInterval(iv); loadAndInit(); } }, 100);
        setTimeout(() => clearInterval(iv), 5000);
      }
    } else {
      const script = document.createElement('script');
      script.id = scriptId;
      script.src = `https://webapi.amap.com/maps?v=2.0&key=${AMAP_KEY}`;
      script.async = true;
      script.onload = loadAndInit;
      document.head.appendChild(script);
    }

    return () => { if (mapRef.current) { mapRef.current.destroy(); mapRef.current = null; } };
  }, [markers, colorMap]);

  return <div ref={containerRef} style={{ width: '100%', height: 400, borderRadius: 12, overflow: 'hidden' }} />;
};

export const TravelSummary: React.FC<TravelSummaryProps> = ({ records, tags, isTheaterMode, isFoodMode, allRecords }) => {
  const navigate = useNavigate();
  const today = useMemo(() => dayKey(new Date()), []);
  const thisYear = Number(today.slice(0, 4));
  const [summaryMode, setSummaryMode] = useState<'all' | 'single'>('all');
  const [range, setRange] = useState<string>('all');
  const [customStart, setCustomStart] = useState(`${thisYear}-01-01`);
  const [customEnd, setCustomEnd] = useState(today);
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [chinaGeo, setChinaGeo] = useState<any>(null);
  const [worldGeo, setWorldGeo] = useState<any>(null);
  const [mapScope, setMapScope] = useState<'china' | 'world'>('china');

  // Single trip filter state
  const [singleYear, setSingleYear] = useState('');
  const [singleMonth, setSingleMonth] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  // ── Poster state ───────────────────────────────────────────────
  const [exportResult, setExportResult] = useState<{ url: string; note: string }>();
  const [posterLoading, setPosterLoading] = useState(false);
  const summaryAreaRef = useRef<HTMLDivElement>(null);

  // ECharts refs for getDataURL()
  const chinaMapRef = useRef<any>(null);
  const worldMapRef = useRef<any>(null);
  const singlePieRef = useRef<any>(null);
  const wordCloudRef = useRef<any>(null);

  // Travel records only
  const travelRecords = useMemo(() => records.filter(r => r.parent_tag === '旅行模式'), [records]);

  const { years, yearNumbers, earliest, latest } = useMemo(() => {
    const startDates: string[] = [];
    const endDates: string[] = [];
    const yearSet = new Set<string>();
    travelRecords.forEach(r => {
      const ex = r.extra_data as TravelMetadata | undefined;
      const s = validDay(ex?.startDate) ? ex!.startDate : r.dateStr;
      const e = validDay(ex?.endDate) ? ex!.endDate : s;
      if (validDay(s)) {
        startDates.push(s);
        yearSet.add(s.slice(0, 4));
      }
      if (validDay(e)) endDates.push(e);
      const y = r.dateStr?.split('-')[0];
      if (y) yearSet.add(y);
    });
    startDates.sort();
    endDates.sort();
    const earliestDate = startDates[0] || `${thisYear}-01-01`;
    const latestDate = endDates[endDates.length - 1] || today;
    const firstYear = Math.min(thisYear, Number(earliestDate.slice(0, 4)));
    const numericYears = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);
    return {
      years: Array.from(yearSet).sort((a, b) => b.localeCompare(a)),
      yearNumbers: numericYears,
      earliest: earliestDate,
      latest: latestDate,
    };
  }, [travelRecords, thisYear, today]);

  const { start, end } = useMemo(
    () => resolveSummaryDateBounds({ range, customStart, customEnd, earliest, latest, today }),
    [range, customStart, customEnd, earliest, latest, today]
  );
  const validRange = validDay(start) && validDay(end) && start <= end;
  const rangeLabel = `${start.replaceAll('-', '.')} - ${end.replaceAll('-', '.')}`;

  // ── Generate long-image poster ──
  const handleGeneratePoster = async () => {
    if (posterLoading || !summaryAreaRef.current) return;
    setPosterLoading(true);
    try {
      const clone = summaryAreaRef.current.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.export-hide,.summary-options').forEach(el => el.remove());

      const activeMapRef = mapScope === 'china' ? chinaMapRef : worldMapRef;
      snapshotECharts(clone, [
        {
          selector: '[data-export-chart="travel-map"]',
          instance: activeMapRef.current?.getEchartsInstance?.(),
          alt: mapScope === 'china' ? '中国足迹' : '全球足迹',
        },
        {
          selector: '[data-export-chart="single-pie"]',
          instance: singlePieRef.current?.getEchartsInstance?.(),
          alt: '支出占比',
        },
        {
          selector: '[data-export-chart="wordcloud"]',
          instance: wordCloudRef.current?.getEchartsInstance?.(),
          alt: '旅行词云',
        },
      ]);

      let captionText = '';
      if (summaryMode === 'all') {
        const scopeText = mapScope === 'china' ? '中国地图' : '世界地图';
        captionText = `全部旅行 · ${rangeLabel} · ${scopeText}`;
      } else if (selectedTrip) {
        const ex = selectedTrip.extra_data as TravelMetadata | undefined;
        const dateRange = ex?.startDate && ex?.endDate ? ` · ${ex.startDate} ~ ${ex.endDate}` : '';
        captionText = `单次旅行 · ${selectedTrip.title}${dateRange}`;
      }
      prependExportHeader(clone, '旅行总结', captionText, '#059669');

      const footer = document.createElement('footer');
      footer.className = 'travel-export-footer';
      footer.textContent = 'ALIBI LOG · 你的生活本就值得记录';
      clone.appendChild(footer);

      const docStyles = collectDocumentStyles();
      const extraStyles = `
        ${EXPORT_CARD_NORMALIZE_CSS}
        .travel-export-page {
          --bg-color: #FDFCF9;
          --text-color: #0f172a;
          width: ${EXPORT_WIDTH}px;
          padding: 20px;
          background: #FDFCF9;
          color: #0f172a;
          box-sizing: border-box;
        }
        .travel-export-page .memory-body {
          padding: 0;
          gap: 16px;
        }
        .travel-export-page [data-export-chart="travel-map"] {
          height: auto !important;
          min-height: 0 !important;
        }
        .travel-export-page [data-export-chart="travel-map"] img {
          width: 100% !important;
          height: auto !important;
          display: block !important;
        }
        .travel-export-footer {
          text-align: center;
          color: #059669;
          font-size: 12px;
          letter-spacing: 3px;
          font-weight: 700;
          padding: 10px;
        }
      `;

      const blob = await rasterizeElementToPng({
        width: EXPORT_WIDTH,
        createPage: (doc) => {
          const page = doc.createElement('div');
          page.className = 'travel-export-page';
          const style = doc.createElement('style');
          style.textContent = docStyles + '\n' + extraStyles;
          page.append(style, clone);
          return page;
        },
      });

      setExportResult({
        url: URL.createObjectURL(blob),
        note: summaryMode === 'single'
          ? '仅包含当前选中旅行，交互地图已略过。手机可长按保存。'
          : '仅包含当前筛选条件下的内容。手机可长按保存。',
      });
    } catch {
      showNotice('长图生成失败，请尝试缩短筛选范围或使用其他浏览器');
    } finally {
      setPosterLoading(false);
    }
  };

  // Load maps — china deferred, world on-demand
  const worldLoadedRef = useRef(false);
  useEffect(() => {
    // Defer china map loading so initial render isn't blocked
    const loadChina = () => {
      fetch('/maps/china.json').then(r => r.json()).then(data => {
        setChinaGeo(data);
        echarts.registerMap('china', data);
      }).catch(() => {});
    };
    if ('requestIdleCallback' in window) {
      (window as any).requestIdleCallback(loadChina);
    } else {
      setTimeout(loadChina, 200);
    }
  }, []);

  // Load world map only when user switches to world scope
  useEffect(() => {
    if (mapScope === 'world' && !worldGeo && !worldLoadedRef.current) {
      worldLoadedRef.current = true;
      fetch('/maps/world.json').then(r => r.json()).then(data => {
        setWorldGeo(data);
        echarts.registerMap('world', data);
      }).catch(() => {});
    }
  }, [mapScope, worldGeo]);

  // Filtered records (all-trips mode)
  const filteredRecords = useMemo(() => {
    if (!validRange) return [];
    return travelRecords.filter(r => {
      const ex = r.extra_data as TravelMetadata | undefined;
      const recStart = validDay(ex?.startDate) ? ex!.startDate : r.dateStr;
      const recEnd = validDay(ex?.endDate) && ex!.endDate >= recStart ? ex!.endDate : recStart;
      if (!recStart || recStart > today) return false;
      if (range === 'all') return true;
      return recStart <= end && recEnd >= start;
    });
  }, [travelRecords, range, start, end, validRange, today]);

  // Resolve linked records
  const getLinkedRecords = (record: EventRecord): EventRecord[] => {
    const extra = record.extra_data as TravelMetadata | undefined;
    const ids = extra?.linkedRecordIds || [];
    if (ids.length === 0) return [];
    return allRecords.filter(r => r.type === 'special' && ids.includes(r.id)) as EventRecord[];
  };

  // All-trips stats
  const stats = useMemo(() => {
    let totalDays = 0;
    const allDests = new Set<string>();
    let totalSpend = 0;
    const expenseSums: Record<string, number> = {};
    EXPENSE_CATS.forEach(c => { expenseSums[c.key] = 0; });
    let linkedTheaterCount = 0;
    let linkedFoodCount = 0;
    const regionCounts: Record<string, number> = {};
    const theaterRanking: Record<string, { count: number; totalScore: number }> = {};
    const foodRanking: Record<string, { count: number; totalScore: number }> = {};

    filteredRecords.forEach(r => {
      const extra = r.extra_data as TravelMetadata | undefined;
      if (!extra) return;

      // Days (clamped to today for ongoing trips)
      if (extra.startDate && extra.endDate) {
        const effEndStr = extra.endDate > today ? today : extra.endDate;
        const s = new Date(extra.startDate);
        const e = new Date(effEndStr);
        if (e >= s) {
          totalDays += Math.ceil((e.getTime() - s.getTime()) / 86400000) + 1;
        }
      }

      // Destinations
      (extra.destinations || []).forEach(d => allDests.add(d));

      // Spend
      if (extra.totalSpend) totalSpend += Number(extra.totalSpend);

      // Expense breakdown
      if (extra.expenses) {
        Object.entries(extra.expenses).forEach(([key, items]) => {
          if (Array.isArray(items)) {
            items.forEach((item: any) => {
              expenseSums[key] = (expenseSums[key] || 0) + (Number(item.amount) || 0);
            });
          }
        });
      }

      // Regions — resolve city names to province first
      (extra.destinations || []).forEach(dest => {
        let foundRegion = '';
        // 1. Try to find province via provinceData (city→province lookup)
        const foundProv = provinceData.find(p => p.cities.includes(dest) || p.name === dest || dest.includes(p.name));
        const provinceName = foundProv ? foundProv.name : dest;
        // 2. Match province to region
        for (const [region, provinces] of Object.entries(CHINA_REGIONS)) {
          if (provinces.some(p => provinceName.includes(p) || p.includes(provinceName))) {
            foundRegion = region; break;
          }
        }
        if (!foundRegion) foundRegion = WORLD_REGIONS[dest] || '其他';
        regionCounts[foundRegion] = (regionCounts[foundRegion] || 0) + 1;
      });

      // Linked records
      const linked = getLinkedRecords(r);
      linked.forEach(lr => {
        if (lr.parent_tag === '演出模式') {
          linkedTheaterCount++;
          const tExtra = lr.extra_data as TheaterMetadata | undefined;
          const title = lr.title || '';
          const score = tExtra?.score || 0;
          if (title) {
            if (!theaterRanking[title]) theaterRanking[title] = { count: 0, totalScore: 0 };
            theaterRanking[title].count += 1;
            theaterRanking[title].totalScore += score;
          }
        }
        if (lr.parent_tag === '美食模式') {
          linkedFoodCount++;
          const foodExtra = lr.extra_data as FoodMetadata | undefined;
          const restaurant = foodExtra?.restaurant || lr.title || '';
          const rating = foodExtra?.rating || 0;
          if (restaurant) {
            if (!foodRanking[restaurant]) foodRanking[restaurant] = { count: 0, totalScore: 0 };
            foodRanking[restaurant].count += 1;
            foodRanking[restaurant].totalScore += rating;
          }
        }
      });
    });

    const favoriteRegion = Object.entries(regionCounts).sort((a, b) => b[1] - a[1])[0];
    // Weighted ranking: count * avgScore
    const topTheaters = Object.entries(theaterRanking)
      .map(([name, d]) => ({ name, count: d.count, weight: d.count * (d.totalScore / (d.count || 1)) }))
      .sort((a, b) => b.weight - a.weight).slice(0, 3);
    const topFoods = Object.entries(foodRanking)
      .map(([name, d]) => ({ name, count: d.count, weight: d.count * (d.totalScore / (d.count || 1)) }))
      .sort((a, b) => b.weight - a.weight).slice(0, 3);

    return {
      tripCount: filteredRecords.length,
      totalDays,
      destCount: allDests.size,
      totalSpend,
      expenseSums,
      linkedTheaterCount,
      linkedFoodCount,
      favoriteRegion: favoriteRegion ? { name: favoriteRegion[0], count: favoriteRegion[1] } : null,
      topTheaters,
      topFoods,
      regionCounts,
    };
  }, [filteredRecords, allRecords]);
  // China map option
  const chinaMapOption = useMemo(() => {
    const provinceStats: Record<string, number> = {};
    const geoNames = chinaGeo?.features?.map((f: any) => f.properties.name) || [];

    filteredRecords.forEach(r => {
      const extra = r.extra_data as TravelMetadata | undefined;
      (extra?.destinations || []).forEach(dest => {
        // Try to match dest to a province
        const foundProv = provinceData.find(p => p.cities.includes(dest) || p.name === dest || dest.includes(p.name));
        const provName = foundProv ? ensureFullName(foundProv.name) : ensureFullName(dest);
        if (geoNames.includes(provName)) {
          provinceStats[provName] = (provinceStats[provName] || 0) + 1;
        } else {
          const matched = geoNames.find((gn: string) =>
            gn.includes(dest) || dest.includes(gn.replace(/(省|市|自治区|特别行政区)/g, ''))
          );
          if (matched) provinceStats[matched] = (provinceStats[matched] || 0) + 1;
        }
      });
    });

    const data = Object.entries(provinceStats).map(([name, value]) => ({ name, value }));
    const max = Math.max(...data.map(d => d.value), 5);

    return {
      tooltip: { trigger: 'item' as const, formatter: (p: any) => `${p.name}: ${p.value || 0} 次` },
      visualMap: { min: 0, max, show: false, inRange: { color: ['#d1fae5', '#10b981', '#065f46'] } },
      series: [{
        name: '旅行足迹', type: 'map' as const, map: 'china', roam: false,
        label: { show: false },
        emphasis: { label: { show: true, color: '#059669' }, itemStyle: { areaColor: '#d1fae5' } },
        data,
        itemStyle: { borderColor: 'rgba(16,185,129,0.2)', areaColor: 'rgba(209,213,219,0.3)' }
      }],
      layoutCenter: ['50%', '51%'], layoutSize: '98%'
    };
  }, [filteredRecords, chinaGeo]);

  // World map option
  const worldMapOption = useMemo(() => {
    const countryStats: Record<string, number> = {};

    filteredRecords.forEach(r => {
      const extra = r.extra_data as TravelMetadata | undefined;
      (extra?.destinations || []).forEach(dest => {
        // For world map, use destination name directly
        if (WORLD_REGIONS[dest]) {
          countryStats[dest] = (countryStats[dest] || 0) + 1;
        }
      });
    });

    // Also mark China
    const chinaTrips = filteredRecords.filter(r => {
      const extra = r.extra_data as TravelMetadata | undefined;
      return (extra?.destinations || []).some(d => !WORLD_REGIONS[d]);
    }).length;
    if (chinaTrips > 0) countryStats['中国'] = chinaTrips;

    const data = Object.entries(countryStats).map(([name, value]) => ({ name, value }));
    const max = Math.max(...data.map(d => d.value), 5);

    return {
      tooltip: { trigger: 'item' as const, formatter: (p: any) => `${p.name}: ${p.value || 0} 次` },
      visualMap: { min: 0, max, show: false, inRange: { color: ['#d1fae5', '#10b981', '#065f46'] } },
      series: [{
        name: '全球足迹', type: 'map' as const, map: 'world', roam: true,
        label: { show: false },
        emphasis: { label: { show: true, color: '#059669', fontSize: 10 }, itemStyle: { areaColor: '#d1fae5' } },
        data,
        itemStyle: { borderColor: 'rgba(16,185,129,0.15)', areaColor: 'rgba(209,213,219,0.25)' }
      }],
    };
  }, [filteredRecords, worldGeo]);

  // Single trip data (defaults to showing all trips, newest first)
  const singleTripOptions = useMemo(() => {
    const filtered = travelRecords.filter(r => {
      const [y, m] = r.dateStr?.split('-') || [];
      if (singleYear && y !== singleYear) return false;
      if (singleMonth && parseInt(m, 10).toString() !== singleMonth) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      const aDate = (a.extra_data as TravelMetadata | undefined)?.startDate || a.dateStr || '';
      const bDate = (b.extra_data as TravelMetadata | undefined)?.startDate || b.dateStr || '';
      return bDate.localeCompare(aDate);
    });
  }, [travelRecords, singleYear, singleMonth]);

  const selectedTrip = useMemo(() => {
    if (!selectedTripId) return null;
    return travelRecords.find(r => r.id === selectedTripId) || null;
  }, [selectedTripId, travelRecords]);

  return (
    <main
      className="memory-page"
      style={{ ['--space' as string]: '#059669' }}
      aria-label="旅行总结"
    >
      <header className="memory-top">
        <button type="button" aria-label="返回主页" onClick={() => navigate('/')}>
          <ArrowLeft size={21} />
        </button>
        <h1>旅行总结</h1>
        <div className="summary-toolbar">
          <SummaryFilter
            open={showFilterPanel}
            toggle={() => setShowFilterPanel(!showFilterPanel)}
          />
          <SummaryExportButton
            busy={posterLoading}
            disabled={
              (summaryMode === 'all' && (!validRange || filteredRecords.length === 0)) ||
              (summaryMode === 'single' && !selectedTrip)
            }
            onClick={handleGeneratePoster}
          />
        </div>
      </header>

      <div ref={summaryAreaRef} className="memory-body">
        {/* Mode Switch Bar */}
        <div className="flex items-center justify-between gap-3 export-hide">
          <div className="inline-flex bg-white border border-gray-100 shadow-sm rounded-xl p-1">
            <button
              type="button"
              onClick={() => setSummaryMode('all')}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                summaryMode === 'all'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              全部旅行
            </button>
            <button
              type="button"
              onClick={() => {
                setSummaryMode('single');
                if (!selectedTripId) setShowFilterPanel(true);
              }}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                summaryMode === 'single'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              单次旅行
            </button>
          </div>
        </div>

        {/* ALL TRIPS MODE */}
        {summaryMode === 'all' && (
          <>
            {/* Filter Panel */}
            {showFilterPanel && (
              <SummaryFilterPanel
                range={
                  <SummaryDateRange
                    presets={summaryPresetsWithAll}
                    preset={range}
                    onPreset={setRange}
                    start={customStart}
                    end={customEnd}
                    maxStart={today}
                    maxEnd={today}
                    onStart={setCustomStart}
                    onEnd={setCustomEnd}
                    label={rangeLabel}
                    extra={
                      <PastYearSelect
                        years={yearNumbers}
                        thisYear={thisYear}
                        range={range}
                        onChange={setRange}
                      />
                    }
                  />
                }
              />
            )}

            {!validRange && (
              <p role="alert" className="memory-warning">请选择有效的日期范围</p>
            )}

            {/* Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-emerald-100 rounded-lg"><Palmtree size={18} className="text-emerald-600" /></div>
                  <span className="text-sm font-black text-slate-500 uppercase tracking-tighter">旅行次数</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black tracking-tighter text-slate-900">{stats.tripCount}</span>
                  <span className="text-xs font-bold text-gray-400 uppercase">次</span>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-blue-100 rounded-lg"><Calendar size={18} className="text-blue-600" /></div>
                  <span className="text-sm font-black text-slate-500 uppercase tracking-tighter">总天数</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black tracking-tighter text-slate-900">{stats.totalDays}</span>
                  <span className="text-xs font-bold text-gray-400 uppercase">天</span>
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-purple-100 rounded-lg"><MapPin size={18} className="text-purple-600" /></div>
                  <span className="text-sm font-black text-slate-500 uppercase tracking-tighter">目的地</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black tracking-tighter text-slate-900">{stats.destCount}</span>
                  <span className="text-xs font-bold text-gray-400 uppercase">个</span>
                </div>
              </div>
              <div className="bg-emerald-600 p-5 rounded-2xl shadow-xl shadow-emerald-500/20 text-white">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-white/20 rounded-lg"><Ticket size={18} className="text-white" /></div>
                  <span className="text-sm font-black text-emerald-100 uppercase tracking-tighter">总支出</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-xs font-black">￥</span>
                  <span className="text-3xl font-black tracking-tighter">{stats.totalSpend.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* Charts Section - 2-row balanced layout: Row 1 (Map + Expense/Region), Row 2 (Linked Theater & Food) */}
            {(() => {
              const sideCards: React.ReactNode[] = [];
              if (stats.totalSpend > 0) {
                const expenseItems = EXPENSE_CATS
                  .map((c) => ({ label: c.label, color: c.color, value: stats.expenseSums[c.key] || 0 }))
                  .filter((d) => d.value > 0)
                  .sort((a, b) => b.value - a.value);
                const expTotal = expenseItems.reduce((acc, d) => acc + d.value, 0);
                const expMax = expenseItems[0]?.value || 1;
                if (expenseItems.length > 0) {
                  sideCards.push(
                    <div key="expense" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                      <h3 className="text-lg font-black text-slate-800 flex items-center gap-2 mb-3.5">
                        <Ticket size={18} className="text-emerald-600" /> 支出类目占比
                      </h3>
                      <div className="space-y-3">
                        {expenseItems.map((item, idx) => {
                          const pct = expTotal > 0 ? Math.round((item.value / expTotal) * 100) : 0;
                          const barW = Math.max(6, Math.round((item.value / expMax) * 100));
                          return (
                            <div key={item.label} className="space-y-1.5">
                              <div className="flex items-baseline justify-between gap-2 text-sm">
                                <span className="font-bold text-slate-700">
                                  <span className="text-slate-400 font-black mr-1.5">{idx + 1}.</span>
                                  {item.label}
                                </span>
                                <span className="shrink-0 text-xs font-bold text-slate-500">
                                  <span className="font-black" style={{ color: item.color }}>¥{Math.round(item.value).toLocaleString()}</span> · {pct}%
                                </span>
                              </div>
                              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{ width: `${barW}%`, backgroundColor: item.color }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                }
              }
              if (stats.favoriteRegion) {
                sideCards.push(
                  <div key="region" className="bg-emerald-50  p-5 rounded-2xl border border-emerald-100">
                    <div className="text-sm font-black text-emerald-700  uppercase tracking-widest mb-3 flex items-center gap-2">
                      <MapPin size={16} className="text-emerald-600" /> 最爱地区
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xl font-black text-slate-800">{stats.favoriteRegion.name}</span>
                      <span className="text-sm font-bold text-slate-500"><span className="text-slate-900  text-lg mr-1 font-black">{stats.favoriteRegion.count}</span>次</span>
                    </div>
                  </div>
                );
              }

              const linkedCards: React.ReactNode[] = [];
              if (isTheaterMode && stats.linkedTheaterCount > 0) {
                linkedCards.push(
                  <div key="theater" className="bg-purple-50  p-5 rounded-2xl border border-purple-100">
                    <div className="text-sm font-black text-purple-700  uppercase tracking-widest mb-3 flex items-center gap-2">
                      <Theater size={16} className="text-purple-600" /> 关联观演记录
                    </div>
                    <div className="flex items-baseline gap-1 mb-3">
                      <span className="text-2xl font-black text-slate-800">{stats.linkedTheaterCount}</span>
                      <span className="text-sm font-bold text-gray-400">条</span>
                    </div>
                    {stats.topTheaters.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-black text-purple-600">🎭 最爱演出</div>
                        {stats.topTheaters.map((item, i) => (
                          <div key={item.name} className="flex items-center text-sm">
                            <span className="font-bold text-slate-700  truncate">{i + 1}. {item.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }
              if (isFoodMode && stats.linkedFoodCount > 0) {
                linkedCards.push(
                  <div key="food" className="bg-orange-50  p-5 rounded-2xl border border-orange-100">
                    <div className="text-sm font-black text-orange-700  uppercase tracking-widest mb-3 flex items-center gap-2">
                      <Utensils size={16} className="text-orange-600" /> 关联美食记录
                    </div>
                    <div className="flex items-baseline gap-1 mb-3">
                      <span className="text-2xl font-black text-slate-800">{stats.linkedFoodCount}</span>
                      <span className="text-sm font-bold text-gray-400">条</span>
                    </div>
                    {stats.topFoods.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-black text-orange-600">🍽️ 最爱美食</div>
                        {stats.topFoods.map((item, i) => (
                          <div key={item.name} className="flex items-center text-sm">
                            <span className="font-bold text-slate-700  truncate">{i + 1}. {item.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              const hasSide = sideCards.length > 0;
              return (
                <div className="space-y-6">
                  <div className={`grid gap-6 items-start ${hasSide ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'}`}>
                    <div className={`bg-white rounded-2xl border border-gray-100 shadow-sm p-5 relative overflow-hidden flex flex-col ${hasSide ? 'lg:col-span-2' : ''}`}>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-lg font-black flex items-center gap-2 text-slate-800">
                          <MapPin size={20} className="text-emerald-600" /> 旅行足迹
                        </h3>
                        <div className="flex bg-gray-100  rounded-lg p-0.5 export-hide">
                          <button onClick={() => setMapScope('china')} className={`px-3 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1 ${mapScope === 'china' ? 'bg-emerald-500 text-white shadow-sm' : 'text-gray-500'}`}>
                            <Map size={12} /> 中国
                          </button>
                          <button onClick={() => setMapScope('world')} className={`px-3 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1 ${mapScope === 'world' ? 'bg-emerald-500 text-white shadow-sm' : 'text-gray-500'}`}>
                            <Globe size={12} /> 世界
                          </button>
                        </div>
                      </div>
                      <div className="w-full h-[260px] overflow-hidden" data-export-chart="travel-map">
                        {mapScope === 'china' && chinaGeo ? (
                          <ReactECharts ref={chinaMapRef} option={chinaMapOption} style={{ height: '100%', width: '100%' }} echarts={echarts} notMerge={true} />
                        ) : mapScope === 'world' && worldGeo ? (
                          <ReactECharts ref={worldMapRef} option={worldMapOption} style={{ height: '100%', width: '100%' }} echarts={echarts} notMerge={true} />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400 animate-pulse">地图加载中...</div>
                        )}
                      </div>
                      {(() => {
                        const activeOption = mapScope === 'china' ? chinaMapOption : worldMapOption;
                        const regionList = [...((activeOption.series?.[0]?.data || []) as { name: string; value: number }[])]
                          .filter((d) => d.value > 0)
                          .sort((a, b) => b.value - a.value);
                        if (!regionList.length) return null;
                        return (
                          <div className="flex flex-wrap gap-1.5 pt-3 mt-1 border-t border-slate-100">
                            {regionList.map((p) => (
                              <span key={p.name} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100/80">
                                <span>{p.name.replace(/省$|市$|自治区$|特别行政区$|壮族|回族|维吾尔/g, '')}</span>
                                <span className="text-emerald-500 font-black">{p.value}次</span>
                              </span>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                    {hasSide && <div className="space-y-6">{sideCards}</div>}
                  </div>
                  {linkedCards.length > 0 && (
                    <div className={`grid gap-6 ${linkedCards.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
                      {linkedCards}
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}

        {/* SINGLE TRIP MODE */}
        {summaryMode === 'single' && (
          <div className="space-y-6">
            {/* Year/Month selector */}
            {showFilterPanel && (
            <div className="summary-options bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-6 animate-in fade-in zoom-in duration-300 export-hide">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                    <Calendar size={14} className="text-blue-500" /> 年份
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {years.map(y => (
                      <button key={y} type="button" onClick={() => { setSingleYear(singleYear === y ? '' : y); setSelectedTripId(null); }}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${singleYear === y ? 'bg-blue-600 text-white border-transparent shadow-sm' : 'bg-gray-50 text-gray-500 border-gray-100 hover:border-blue-200'}`}
                      >{y}年</button>
                    ))}
                  </div>
                </div>
                <div className="space-y-4">
                  <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                    <TrendingUp size={14} className="text-blue-500" /> 月份
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => { setSingleMonth(''); setSelectedTripId(null); }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${!singleMonth ? 'bg-blue-600 text-white border-transparent shadow-sm' : 'bg-gray-50 text-gray-500 border-gray-100 hover:border-blue-200'}`}>全部月份</button>
                    {Array.from({ length: 12 }, (_, i) => (i + 1).toString()).map(m => (
                      <button key={m} type="button" onClick={() => { setSingleMonth(singleMonth === m ? '' : m); setSelectedTripId(null); }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${singleMonth === m ? 'bg-blue-600 text-white border-transparent shadow-sm' : 'bg-gray-50 text-gray-500 border-gray-100 hover:border-blue-200'}`}
                      >{m}月</button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Trip selection */}
              {singleTripOptions.length > 0 && (
                <div className="space-y-4">
                  <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                    <Palmtree size={14} className="text-blue-500" /> 选择旅行 ({singleTripOptions.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {singleTripOptions.map(r => {
                      const ex = r.extra_data as TravelMetadata | undefined;
                      return (
                        <button key={r.id} type="button" onClick={() => {
                          const nextId = selectedTripId === r.id ? null : r.id;
                          setSelectedTripId(nextId);
                          if (nextId) setShowFilterPanel(false);
                        }}
                          className={`p-3 rounded-xl text-left transition-all border ${selectedTripId === r.id ? 'border-blue-500 bg-blue-50 shadow-sm' : 'border-gray-100 bg-gray-50/40 hover:border-blue-200'}`}>
                          <div className="text-sm font-black text-slate-800 truncate">{r.title}</div>
                          <div className="text-[10px] text-gray-400 mt-1">{ex?.startDate} ~ {ex?.endDate}</div>
                          {(ex?.destinations || []).length > 0 && (
                            <div className="text-[10px] text-emerald-600 mt-0.5 truncate">📍 {(ex?.destinations || []).join('、')}</div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Selected trip details */}
            {selectedTrip && (() => {
              const extra = selectedTrip.extra_data as TravelMetadata | undefined;
              if (!extra) return null;
              const days = extra.startDate && extra.endDate ? Math.ceil((new Date(extra.endDate).getTime() - new Date(extra.startDate).getTime()) / 86400000) + 1 : 0;
              const linkedRecs = getLinkedRecords(selectedTrip);
              const theaterRecs = linkedRecs.filter(r => r.parent_tag === '演出模式');
              const foodRecs = linkedRecs.filter(r => r.parent_tag === '美食模式');

              let singleTotalSpend = extra.totalSpend || 0;
              const singleExpenseSums: Record<string, number> = {};
              EXPENSE_CATS.forEach(c => { singleExpenseSums[c.key] = 0; });
              if (extra.expenses) {
                Object.entries(extra.expenses).forEach(([key, items]) => {
                  if (Array.isArray(items)) {
                    items.forEach((item: any) => { singleExpenseSums[key] = (singleExpenseSums[key] || 0) + (Number(item.amount) || 0); });
                  }
                });
              }

              const singlePieData = EXPENSE_CATS.map(c => ({ name: c.label, value: singleExpenseSums[c.key] || 0 })).filter(d => d.value > 0);
              const singlePieOption = {
                tooltip: { trigger: 'item' as const },
                legend: { bottom: '0%', left: 'center', textStyle: { color: 'inherit', fontSize: 11 }, itemGap: 10, itemWidth: 10, itemHeight: 10 },
                series: [{
                  type: 'pie' as const, radius: ['35%', '60%'], center: ['50%', '42%'],
                  itemStyle: { borderRadius: 8, borderColor: '#fff', borderWidth: 2 },
                  label: { show: false }, emphasis: { label: { show: true, fontSize: 13, fontWeight: 'bold' as const } },
                  data: singlePieData, color: EXPENSE_CATS.map(c => c.color),
                }]
              };

              return (
                <div className="space-y-6">
                  {/* Trip info cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="bg-white  p-4 rounded-xl border border-gray-100  shadow-sm">
                      <div className="text-xs font-black text-gray-400 uppercase mb-1">旅行主题</div>
                      <div className="text-lg font-black text-slate-900  truncate">{selectedTrip.title}</div>
                    </div>
                    <div className="bg-white  p-4 rounded-xl border border-gray-100  shadow-sm">
                      <div className="text-xs font-black text-gray-400 uppercase mb-1">持续时间</div>
                      <div className="text-lg font-black text-slate-900">{days} <span className="text-sm text-gray-400">天</span></div>
                      <div className="text-[10px] text-gray-400 mt-0.5">{extra.startDate} ~ {extra.endDate}</div>
                    </div>
                    <div className="bg-white  p-4 rounded-xl border border-gray-100  shadow-sm">
                      <div className="text-xs font-black text-gray-400 uppercase mb-1">目的地</div>
                      <div className="text-sm font-bold text-slate-700">{(extra.destinations || []).join('、') || '-'}</div>
                    </div>
                    <div className="bg-emerald-600 p-4 rounded-xl shadow-lg text-white">
                      <div className="text-xs font-black text-emerald-100 uppercase mb-1">总支出</div>
                      <div className="text-lg font-black">￥{singleTotalSpend.toLocaleString()}</div>
                    </div>
                  </div>

                  {/* Expense pie + Rankings - adaptive */}
                  {(() => {
                    const cards: React.ReactNode[] = [];
                    if (isTheaterMode && theaterRecs.length > 0) {
                      cards.push(
                        <div key="theater" className="bg-purple-50  p-5 rounded-2xl border border-purple-100">
                          <div className="text-sm font-black text-purple-700  uppercase tracking-widest mb-3 flex items-center gap-2">
                            <Theater size={16} className="text-purple-600" /> 观演排行榜
                          </div>
                          <div className="space-y-2">
                            {[...theaterRecs].sort((a, b) => ((b.extra_data as TheaterMetadata)?.score || 0) - ((a.extra_data as TheaterMetadata)?.score || 0)).map((r, i) => (
                              <div key={r.id} className="flex items-center justify-between text-sm">
                                <span className="font-bold text-slate-700  truncate pr-2">{i + 1}. {r.title}</span>
                                {(r.extra_data as TheaterMetadata)?.score && (() => { const s = (r.extra_data as TheaterMetadata).score!; return <span className="text-xs shrink-0 whitespace-nowrap">{Array.from({length:5},(_,i) => <span key={i} style={{color: i < Math.round(s) ? '#8b5cf6' : '#e5e7eb', fontSize: '13px', lineHeight: 1}}>★</span>)} <span className="font-bold text-purple-500">{s}</span></span>; })()}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    if (isFoodMode && foodRecs.length > 0) {
                      cards.push(
                        <div key="food" className="bg-orange-50  p-5 rounded-2xl border border-orange-100">
                          <div className="text-sm font-black text-orange-700  uppercase tracking-widest mb-3 flex items-center gap-2">
                            <Utensils size={16} className="text-orange-600" /> 美食排行榜
                          </div>
                          <div className="space-y-2">
                            {[...foodRecs].sort((a, b) => ((b.extra_data as FoodMetadata)?.rating || 0) - ((a.extra_data as FoodMetadata)?.rating || 0)).map((r, i) => {
                              const fe = r.extra_data as FoodMetadata | undefined;
                              return (
                                <div key={r.id} className="flex items-center justify-between text-sm">
                                  <span className="font-bold text-slate-700  truncate pr-2">{i + 1}. {fe?.restaurant || r.title}</span>
                                  {fe?.rating && (() => { const s = fe.rating!; return <span className="text-xs shrink-0 whitespace-nowrap">{Array.from({length:5},(_,i) => <span key={i} style={{color: i < Math.round(s) ? '#f59e0b' : '#e5e7eb', fontSize: '13px', lineHeight: 1}}>★</span>)} <span className="font-bold text-orange-500">{s}</span></span>; })()}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }
                    if (extra.attractions && extra.attractions.length > 0) {
                      cards.push(
                        <div key="attractions" className="bg-white  rounded-xl border border-gray-100  shadow-sm p-5">
                          <h3 className="text-lg font-black text-slate-800  flex items-center gap-2 mb-4">
                            <Palmtree size={18} className="text-emerald-600" /> 景点列表 ({extra.attractions.length})
                          </h3>
                          <div className="space-y-2">
                            {extra.attractions.map((att, i) => (
                              <div key={i} className="flex items-center gap-2 px-3 py-2 bg-emerald-50  rounded-lg">
                                <MapPin size={14} className="text-emerald-500 shrink-0" />
                                <div>
                                  <div className="text-sm font-bold text-slate-700">{att.name}</div>
                                  {att.address && <div className="text-[10px] text-gray-400">{att.address}</div>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    if (singlePieData.length > 0) {
                      cards.push(
                        <div key="pie" className="bg-white  rounded-xl border border-gray-100  shadow-sm p-4">
                          <h3 className="text-lg font-black text-slate-800  flex items-center gap-2 mb-2">
                            <Ticket size={18} className="text-emerald-600" /> 支出占比
                          </h3>
                          <div data-export-chart="single-pie">
                            <ReactECharts ref={singlePieRef} option={singlePieOption} style={{ height: '220px' }} />
                          </div>
                        </div>
                      );
                    }
                    if (cards.length === 0) return null;
                    const colClass = cards.length === 1 ? 'grid-cols-1' : cards.length === 2 ? 'grid-cols-1 lg:grid-cols-2' : cards.length === 3 ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4';
                    return <div className={`grid ${colClass} gap-6`}>{cards}</div>;
                  })()}

                  {/* AMap + Word Cloud - adaptive row */}
                  {(() => {
                    const rowItems: React.ReactNode[] = [];

                    // AMap section
                    (() => {
                      type MarkerPoint = { name: string; lat: number; lng: number; type: string; detail?: string };
                      const markerObj: Record<string, MarkerPoint> = {};
                      (extra.attractions || []).forEach(att => {
                        if (att.lat && att.lng && att.name) {
                          markerObj[att.name] = { name: att.name, lat: att.lat, lng: att.lng, type: '景点', detail: att.address || '' };
                        }
                      });
                      linkedRecs.forEach(lr => {
                        // Skip theater/food markers if respective mode is disabled
                        if (lr.parent_tag === '演出模式' && !isTheaterMode) return;
                        if (lr.parent_tag === '美食模式' && !isFoodMode) return;
                        const ed = lr.extra_data as any;
                        if (ed?.lat && ed?.lng) {
                          const n = ed.poiName || ed.restaurant || ed.theater || lr.title || '';
                          const t = lr.parent_tag === '美食模式' ? '美食' : lr.parent_tag === '演出模式' ? '剧场' : '地点';
                          if (n && !markerObj[n]) markerObj[n] = { name: n, lat: ed.lat, lng: ed.lng, type: t, detail: ed.address || '' };
                        }
                        const loc = ed?.location_data as NormalLocationData | undefined;
                        if (loc?.lat && loc?.lng && loc?.name && !markerObj[loc.name]) {
                          markerObj[loc.name] = { name: loc.name, lat: loc.lat, lng: loc.lng, type: '地点' };
                        }
                      });
                      // Add hotel markers from extra_data
                      (extra.hotels || []).forEach(hotel => {
                        if (hotel.lat && hotel.lng && hotel.name && !markerObj[hotel.name]) {
                          markerObj[hotel.name] = { name: hotel.name, lat: hotel.lat, lng: hotel.lng, type: '酒店', detail: hotel.address || '' };
                        }
                      });

                      const markers = Object.values(markerObj);
                      if (markers.length === 0) return;

                      const colorMap: Record<string, { bg: string; border: string; emoji: string }> = {
                        '景点': { bg: 'linear-gradient(135deg,#10b981,#059669)', border: '#059669', emoji: '📍' },
                        '美食': { bg: 'linear-gradient(135deg,#f59e0b,#ea580c)', border: '#ea580c', emoji: '🍜' },
                        '剧场': { bg: 'linear-gradient(135deg,#8b5cf6,#7c3aed)', border: '#7c3aed', emoji: '🎭' },
                        '酒店': { bg: 'linear-gradient(135deg,#3b82f6,#2563eb)', border: '#2563eb', emoji: '🏨' },
                        '地点': { bg: 'linear-gradient(135deg,#6b7280,#4b5563)', border: '#4b5563', emoji: '📌' },
                      };

                      rowItems.push(
                        <div key="amap" className="bg-white  rounded-xl border border-gray-100  shadow-sm p-4 export-hide">
                          <h3 className="text-lg font-black text-slate-800  flex items-center gap-2 mb-3">
                            <MapPin size={18} className="text-emerald-600" /> 地点标注 ({markers.length})
                          </h3>
                          <div className="flex flex-wrap gap-3 mb-3">
                            {Object.entries(colorMap).map(([type, style]) => {
                              const c = markers.filter((m: MarkerPoint) => m.type === type).length;
                              if (c === 0) return null;
                              return <span key={type} className="flex items-center gap-1 text-xs font-bold text-gray-500">{style.emoji} {type} {c}</span>;
                            })}
                          </div>
                          <TravelAMapSection markers={markers} colorMap={colorMap} />
                        </div>
                      );
                    })();

                    // Word Cloud section
                    (() => {
                      const freq: Record<string, number> = {};
                      const addToken = (s: string) => {
                        const t = s.trim();
                        if (t && t.length >= 2) freq[t] = (freq[t] || 0) + 1;
                      };
                      if (selectedTrip.title) addToken(selectedTrip.title);
                      (extra.destinations || []).forEach(d => addToken(d));
                      (extra.attractions || []).forEach(a => { addToken(a.name); if (a.address) addToken(a.address); });
                      linkedRecs.forEach(lr => {
                        if (lr.title) addToken(lr.title);
                        const ed = lr.extra_data as any;
                        if (ed?.restaurant) addToken(ed.restaurant);
                        if (ed?.theater) addToken(ed.theater);
                        if (ed?.actors) ed.actors.split(/[,，、；;.。\s\t\/|｜]+/).forEach((a: string) => addToken(a));
                        (ed?.dishes || []).forEach((d: any) => { if (d?.name) addToken(d.name); });
                        (lr.tagIds || []).forEach((tid: string) => {
                          const tag = tags.find(t => t.id === tid);
                          const parentNames = new Set(['演出模式','美食模式','旅行模式','普通模式']);
                          if (tag?.name && !parentNames.has(tag.name)) addToken(tag.name);
                        });
                      });
                      const longTexts: string[] = [];
                      if (selectedTrip.reflection) longTexts.push(selectedTrip.reflection);
                      if (extra.thought) longTexts.push(extra.thought);
                      linkedRecs.forEach(lr => {
                        if (lr.reflection) longTexts.push(lr.reflection);
                        const ed = lr.extra_data as any;
                        if (ed?.comment) longTexts.push(ed.comment);
                        if (ed?.thought) longTexts.push(ed.thought);
                      });
                      const stopWords = new Set(['的','了','是','在','有','和','我','也','不','就','都','他','她','这','那','中','会','对','与','为','上','到','说','要','等','你','它','把','从','被','让','给','其','已','而','又','但','还','自','去','来','能','可','很','没','些','什么','怎么','如果','因为','一个','可以','没有','这个','那个','还是','然后','所以','比较','真的','觉得','非常','特别','一下','之后','之前','时候','喜欢','不错','挺好','好的']);
                      longTexts.forEach(text => {
                        text.split(/[。！？，、；：\n\r,.!?;:\s]+/).forEach(phrase => {
                          const p = phrase.trim();
                          if (p.length >= 2 && p.length <= 8 && !stopWords.has(p)) addToken(p);
                        });
                      });
                      const wordData = Object.entries(freq)
                        .filter(([w, c]) => c >= 1 && w.length >= 2)
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 60)
                        .map(([word, count]) => ({ name: word, value: count }));
                      if (wordData.length < 3) return;

                      const wcOption = {
                        tooltip: { show: true },
                        series: [{
                          type: 'wordCloud' as any,
                          shape: 'circle',
                          sizeRange: [14, 48],
                          rotationRange: [-30, 30],
                          rotationStep: 15,
                          gridSize: 8,
                          drawOutOfBound: false,
                          textStyle: {
                            fontFamily: 'system-ui, sans-serif',
                            fontWeight: 'bold',
                            color: () => {
                              const colors = ['#10b981','#059669','#34d399','#6ee7b7','#065f46','#047857','#0d9488','#14b8a6','#2dd4bf','#f59e0b','#8b5cf6','#3b82f6'];
                              return colors[Math.floor(Math.random() * colors.length)];
                            }
                          },
                          data: wordData,
                        }]
                      };

                      rowItems.push(
                        <div key="wordcloud" className="bg-white  rounded-xl border border-gray-100  shadow-sm p-4 flex flex-col">
                          <h3 className="text-lg font-black text-slate-800  flex items-center gap-2 mb-2 flex-shrink-0">
                            ☁️ 旅行词云
                          </h3>
                          <div className="flex-1 flex items-center justify-center min-h-0" data-export-chart="wordcloud">
                            <ReactECharts ref={wordCloudRef} option={wcOption} style={{ height: '300px', width: '100%' }} />
                          </div>
                        </div>
                      );
                    })();

                    if (rowItems.length === 0) return null;
                    const gridCols = rowItems.length === 1 ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2';
                    return <div className={`grid ${gridCols} gap-6`}>{rowItems}</div>;
                  })()}
                </div>
              );
            })()}

            {!selectedTripId && (
              <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <div className="w-20 h-20 bg-emerald-50  rounded-3xl flex items-center justify-center">
                  <Palmtree size={40} className="text-emerald-500" />
                </div>
                <p className="text-sm text-gray-400 font-medium">请选择年月和旅行记录查看详情</p>
              </div>
            )}
          </div>
        )}

        {/* Private Awards */}
        <SummaryAwardsSection scope="travel" records={filteredRecords} periodKey={rangeLabel} />

        {/* Footer */}
        <div className="mt-4 pb-2 text-center export-hide">
          <p className="text-[12px] text-[#bbb] leading-relaxed">
            本站为非营利性技术实验项目。用户数据存储于受保护的私有数据库。
          </p>
        </div>
      </div>

      <SummaryPreviewDialog
        result={exportResult}
        filename="旅行总结.png"
        alt="旅行总结长图"
        accent="#059669"
        onClose={() => setExportResult(undefined)}
      />
    </main>
  );
};
