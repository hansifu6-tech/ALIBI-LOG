import {showNotice} from './Feedback'
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Utensils, MapPin, Star, Calendar, TrendingUp, CheckSquare, Square, Filter, Trophy, DollarSign, Store, Map as MapIcon, X, Share2, ChevronRight, Loader2 } from 'lucide-react';
import ReactECharts from 'echarts-for-react';
import type { EventRecord, RecordTag, FoodMetadata } from '../types';
import { FoodMap } from './FoodMap';
import { EXPORT_WIDTH, collectDocumentStyles, rasterizeElementToPng, snapshotECharts } from '../utils/longImageExport';
import './MemoryExport.css';

interface FoodSummaryProps {
  records: EventRecord[];
  tags: RecordTag[];
}

export const FoodSummary: React.FC<FoodSummaryProps> = ({ records, tags }) => {
  const navigate = useNavigate();
  const [selectedYears, setSelectedYears] = useState<string[]>([]);
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [leaderboardCollapsed, setLeaderboardCollapsed] = useState(false);
  const [overallRankMode, setOverallRankMode] = useState<'weighted' | 'single'>('weighted');
  const [exportResult, setExportResult] = useState<{ url: string; note: string }>();
  const [isPosterLoading, setIsPosterLoading] = useState(false);
  const summaryAreaRef = useRef<HTMLDivElement>(null);
  const pieChartRef = useRef<any>(null);
  const exportDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!exportResult) return;
    exportDialogRef.current?.showModal();
    return () => {
      if (exportResult.url) URL.revokeObjectURL(exportResult.url);
    };
  }, [exportResult]);

  // Food tags
  const foodTags = useMemo(() => tags.filter(t => t.tag_type === 'food'), [tags]);
  const foodTagNames = useMemo(() => new Set(foodTags.map(t => t.name)), [foodTags]);
  const [selectedTagNames, setSelectedTagNames] = useState<string[]>([]);

  // Auto-select all food tags on load
  React.useEffect(() => {
    if (foodTags.length > 0 && selectedTagNames.length === 0) {
      setSelectedTagNames(foodTags.map(t => t.name));
    }
  }, [foodTags]);

  // Available years
  const years = useMemo(() => {
    const s = new Set<string>();
    records.forEach(r => { const y = r.dateStr?.split('-')[0]; if (y) s.add(y); });
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [records]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      if (r.parent_tag !== '美食模式') return false;

      // Tag filter
      const rTags = r.tag_names?.filter(n => n !== '美食模式') || [];
      const hasSelectedTag = rTags.some(name => selectedTagNames.includes(name));
      const hasNoFoodSubTag = !rTags.some(name => foodTagNames.has(name));
      const allSelected = selectedTagNames.length === foodTags.length;
      if (!hasSelectedTag && !(hasNoFoodSubTag && allSelected)) return false;

      // Time filter
      const [y, m] = r.dateStr?.split('-') || [];
      const mStr = parseInt(m, 10).toString();
      if (selectedYears.length > 0 && !selectedYears.includes(y)) return false;
      if (selectedMonths.length > 0 && !selectedMonths.includes(mStr)) return false;

      return true;
    });
  }, [records, selectedTagNames, selectedYears, selectedMonths, foodTags, foodTagNames]);

  // ── Stats ──
  const stats = useMemo(() => {
    const uniqueRestaurants = new Set<string>();
    let totalSpend = 0;
    const citySet = new Set<string>();
    const categoryCount: Record<string, number> = {};
    // Intermediate: collect all ratings per restaurant per category
    const categoryRatingsRaw: Record<string, Record<string, { totalRating: number; count: number }>> = {};

    // Init categories
    foodTags.forEach(t => {
      categoryCount[t.name] = 0;
      categoryRatingsRaw[t.name] = {};
    });

    filteredRecords.forEach(r => {
      const extra = r.extra_data as FoodMetadata | undefined;
      const restaurant = extra?.restaurant || r.title || '';

      if (restaurant) uniqueRestaurants.add(restaurant);
      if (extra?.price) totalSpend += extra.price;

      // Extract city from extra_data.city field, fallback to address regex
      if (extra?.city) {
        if (Array.isArray(extra.city)) {
          // [province, city] format
          citySet.add(extra.city[1]);
        } else {
          citySet.add(extra.city);
        }
      } else if (extra?.address) {
        // Fallback: try to extract from address string (for old records)
        const cityMatch = extra.address.match(/^(.+?[市区县])/);
        if (cityMatch) citySet.add(cityMatch[1]);
      }

      // Category count & ratings (deduplicated by restaurant)
      const rTags = r.tag_names?.filter(n => n !== '美食模式') || [];
      rTags.forEach(tagName => {
        if (categoryCount[tagName] !== undefined) {
          categoryCount[tagName]++;
          if (extra?.rating && restaurant) {
            if (!categoryRatingsRaw[tagName]) categoryRatingsRaw[tagName] = {};
            const existing = categoryRatingsRaw[tagName][restaurant];
            if (existing) {
              existing.totalRating += extra.rating;
              existing.count += 1;
            } else {
              categoryRatingsRaw[tagName][restaurant] = { totalRating: extra.rating, count: 1 };
            }
          }
        }
      });
    });

    // Build deduplicated ratings with weighted score: count × avgRating
    const categoryRatings: Record<string, { name: string; rating: number; count: number; weightedScore: number }[]> = {};
    Object.keys(categoryRatingsRaw).forEach(key => {
      categoryRatings[key] = Object.entries(categoryRatingsRaw[key])
        .map(([name, data]) => {
          const avgRating = data.totalRating / data.count;
          return { name, rating: parseFloat(avgRating.toFixed(1)), count: data.count, weightedScore: data.count * avgRating };
        })
        .sort((a, b) => b.weightedScore - a.weightedScore);
    });

    return {
      uniqueCount: uniqueRestaurants.size,
      totalSpend,
      cityCount: citySet.size,
      cities: Array.from(citySet),
      categoryCount,
      categoryRatings,
    };
  }, [filteredRecords, foodTags]);

  // Pie chart
  const pieOption = useMemo(() => {
    const data = Object.entries(stats.categoryCount)
      .filter(([_, count]) => count > 0)
      .map(([name, value]) => ({ name, value }));

    // Adaptive layout: when legend items are many, shrink pie and give legend more space
    const itemCount = data.length;
    // Estimate legend rows: ~4 items per row on average
    const legendRows = Math.ceil(itemCount / 4);
    // Each legend row is about 22px; reserve space at bottom
    const legendHeightPct = Math.min(40, legendRows * 8); // max 40% for legend
    const pieTopPct = Math.max(35, 50 - legendHeightPct / 2); // pie center moves up
    const outerRadius = Math.max(45, 70 - legendRows * 4) + '%'; // pie shrinks
    const innerRadius = Math.max(25, 40 - legendRows * 2) + '%';

    return {
      tooltip: { trigger: 'item' },
      legend: {
        bottom: '2%',
        left: 'center',
        textStyle: { color: 'inherit', fontSize: 12 },
        itemGap: 8,
        itemWidth: 10,
        itemHeight: 10,
      },
      series: [{
        name: '类别占比',
        type: 'pie',
        radius: [innerRadius, outerRadius],
        center: ['50%', pieTopPct + '%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' } },
        labelLine: { show: false },
        data,
        color: [
          '#f59e0b', '#3b82f6', '#ef4444', '#10b981',
          '#8b5cf6', '#ec4899', '#06b6d4', '#f97316',
          '#6366f1', '#14b8a6', '#e11d48', '#84cc16',
          '#a855f7', '#0ea5e9', '#f43f5e', '#22c55e',
          '#d946ef', '#0891b2', '#fb7185', '#65a30d',
          '#7c3aed', '#2dd4bf', '#be123c', '#facc15',
        ],
      }],
    };
  }, [stats.categoryCount]);

  // Adaptive chart height based on number of categories
  const pieChartHeight = useMemo(() => {
    const itemCount = Object.entries(stats.categoryCount).filter(([_, c]) => c > 0).length;
    const legendRows = Math.ceil(itemCount / 4);
    // base 260px + extra height per legend row beyond 2
    return Math.max(280, 260 + Math.max(0, legendRows - 2) * 28);
  }, [stats.categoryCount]);

  // ── Poster Time Label ──
  const posterTimeLabel = useMemo(() => {
    // If specific filters are set, build label from filters
    if (selectedYears.length > 0 || selectedMonths.length > 0) {
      const yrs = selectedYears.length > 0 ? selectedYears.sort() : [];
      const mos = selectedMonths.length > 0 ? selectedMonths.map(Number).sort((a, b) => a - b) : [];
      if (yrs.length === 1 && mos.length === 0) return `${yrs[0]}年`;
      if (yrs.length === 1 && mos.length === 1) return `${yrs[0]}.${mos[0]}`;
      if (yrs.length === 1 && mos.length > 1) return `${yrs[0]}.${mos[0]} - ${yrs[0]}.${mos[mos.length - 1]}`;
      if (yrs.length > 1 && mos.length === 0) return `${yrs[0]} - ${yrs[yrs.length - 1]}`;
      return `${yrs[0]}.${mos.length > 0 ? mos[0] : 1} - ${yrs[yrs.length - 1]}.${mos.length > 0 ? mos[mos.length - 1] : 12}`;
    }
    // No filter — derive from actual data
    if (filteredRecords.length === 0) return '暂无记录';
    const dates = filteredRecords.map(r => r.dateStr).filter(Boolean).sort();
    const first = dates[0];
    const last = dates[dates.length - 1];
    const [fy, fm] = first.split('-').map(Number);
    const [ly, lm] = last.split('-').map(Number);
    if (fy === ly && fm === lm) return `${fy}.${fm}`;
    if (fy === ly) return `${fy}.${fm} - ${fy}.${lm}`;
    return `${fy}.${fm} - ${ly}.${lm}`;
  }, [selectedYears, selectedMonths, filteredRecords]);

  // ── Poster Export ──
  const handleExportPoster = async () => {
    if (isPosterLoading || !summaryAreaRef.current) return;
    setIsPosterLoading(true);
    try {
      const clone = summaryAreaRef.current.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.export-hide').forEach(el => el.remove());

      snapshotECharts(clone, [
        { selector: '[data-export-chart="pie"]', instance: pieChartRef.current?.getEchartsInstance?.(), alt: '标签占比' },
      ]);

      const headerBlock = clone.querySelector<HTMLElement>('[data-export-header="true"]');
      if (headerBlock) {
        const tagText = selectedTagNames.length === foodTags.length
          ? '全部标签'
          : (selectedTagNames.length > 0 ? selectedTagNames.join('、') : '未选标签');
        const caption = document.createElement('p');
        caption.textContent = `${posterTimeLabel} · ${tagText}`;
        caption.style.cssText = 'margin-top:6px;font-size:12px;font-weight:700;color:#d97706;';
        headerBlock.appendChild(caption);
      }

      const footer = document.createElement('footer');
      footer.className = 'food-export-footer';
      footer.textContent = 'ALIBI LOG  ·  美食总结';
      clone.appendChild(footer);

      const docStyles = collectDocumentStyles();
      const extraStyles = `
        body { margin: 0; background: #FDFCF9; color: #0f172a; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; }
        .food-export-page {
          --bg-color: #FDFCF9;
          --text-color: #0f172a;
          width: ${EXPORT_WIDTH}px;
          padding: 20px;
          background: #FDFCF9;
          color: #0f172a;
          box-sizing: border-box;
        }
        .food-export-footer {
          text-align: center;
          color: #d97706;
          font-size: 12px;
          letter-spacing: 3px;
          font-weight: 700;
          padding: 18px 10px 6px;
        }
      `;

      const blob = await rasterizeElementToPng({
        width: EXPORT_WIDTH,
        createPage: (doc) => {
          const page = doc.createElement('div');
          page.className = 'food-export-page';
          const style = doc.createElement('style');
          style.textContent = docStyles + '\n' + extraStyles;
          page.append(style, clone);
          return page;
        },
      });

      setExportResult({
        url: URL.createObjectURL(blob),
        note: '仅包含当前筛选条件下的统计内容，美食地图已略过。手机可长按图片保存。',
      });
    } catch {
      showNotice('长图生成失败，请尝试折叠评分榜、缩短筛选范围或使用其他浏览器');
    } finally {
      setIsPosterLoading(false);
    }
  };

  const visibleLeaderboardTags = useMemo(
    () => foodTags.filter(tag => selectedTagNames.includes(tag.name)),
    [foodTags, selectedTagNames]
  );

  // ── Overall Restaurant Top 5 (with ties) ──
  const overallTopRestaurants = useMemo(() => {
    const map = new Map<string, {
      name: string;
      totalRating: number;
      maxRating: number;
      count: number;
      cities: Set<string>;
      tags: Set<string>;
    }>();

    filteredRecords.forEach(r => {
      const extra = r.extra_data as FoodMetadata | undefined;
      const name = (extra?.restaurant || r.title || '').trim();
      const rating = extra?.rating;
      if (!name || typeof rating !== 'number' || rating <= 0) return;

      const entry = map.get(name) || {
        name,
        totalRating: 0,
        maxRating: 0,
        count: 0,
        cities: new Set<string>(),
        tags: new Set<string>(),
      };

      entry.totalRating += rating;
      entry.maxRating = Math.max(entry.maxRating, rating);
      entry.count += 1;

      if (extra?.city) {
        const cityName = Array.isArray(extra.city) ? extra.city[1] : extra.city;
        if (cityName) entry.cities.add(cityName);
      }

      (r.tag_names || []).forEach(tagName => {
        if (tagName !== '美食模式' && foodTagNames.has(tagName)) {
          entry.tags.add(tagName);
        }
      });

      map.set(name, entry);
    });

    const list = Array.from(map.values()).map(item => {
      const avgRating = item.totalRating / item.count;
      return {
        name: item.name,
        avgRating,
        maxRating: item.maxRating,
        weightedScore: item.totalRating,
        count: item.count,
        cities: Array.from(item.cities),
        tags: Array.from(item.tags),
      };
    });

    list.sort((a, b) => {
      if (overallRankMode === 'weighted') {
        return (
          b.weightedScore - a.weightedScore ||
          b.avgRating - a.avgRating ||
          b.count - a.count ||
          a.name.localeCompare(b.name, 'zh-CN')
        );
      }
      return (
        b.maxRating - a.maxRating ||
        b.count - a.count ||
        b.avgRating - a.avgRating ||
        a.name.localeCompare(b.name, 'zh-CN')
      );
    });

    if (list.length <= 5) return list;
    const cutoff = overallRankMode === 'weighted' ? list[4].weightedScore : list[4].maxRating;
    return list.filter(item =>
      (overallRankMode === 'weighted' ? item.weightedScore : item.maxRating) >= cutoff - 1e-9
    );
  }, [filteredRecords, foodTagNames, overallRankMode]);

  return (
    <div className="min-h-screen bg-[var(--bg-color)] text-[var(--text-color)] transition-colors duration-300">
      <div ref={summaryAreaRef} className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="p-2.5 bg-white hover:bg-gray-50 rounded-xl transition-all border border-gray-100 shadow-sm text-slate-900 export-hide"
            >
              <ArrowLeft size={20} />
            </button>
            <div data-export-header="true">
              <h1 className="text-2xl font-black tracking-tight flex items-center gap-2 text-[var(--text-color)]">
                <Utensils className="text-amber-500" />
                美食总结
              </h1>
              <p className="text-xs text-slate-400 font-medium tracking-widest uppercase">Food Analytics</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowFilterPanel(!showFilterPanel)}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-base font-bold transition-all shadow-sm hover:shadow-md export-hide ${showFilterPanel ? 'bg-amber-500 text-white' : 'bg-white text-amber-600'}`}
            >
              <Filter size={20} />
              筛选记录
            </button>
            <button
              onClick={handleExportPoster}
              disabled={isPosterLoading}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl shadow-lg shadow-amber-500/20 transition-all active:scale-95 disabled:opacity-50 export-hide"
            >
              {isPosterLoading ? <Loader2 size={18} className="animate-spin" /> : <Share2 size={18} />}
              <span className="text-sm font-bold">{isPosterLoading ? '生成中...' : '导出海报'}</span>
            </button>
          </div>
        </div>

        {/* Filter Panel */}
        {showFilterPanel && (
          <div className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm space-y-8 animate-in fade-in zoom-in duration-300 export-hide">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Year */}
              <div className="space-y-4">
                <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                  <Calendar size={14} className="text-amber-500" /> 年份
                </h4>
                <div className="flex flex-wrap gap-2">
                  {years.map(y => (
                    <button key={y} onClick={() => setSelectedYears(prev => prev.includes(y) ? prev.filter(v => v !== y) : [...prev, y])}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${selectedYears.includes(y) ? 'bg-amber-500 text-white border-transparent' : 'bg-gray-50 text-gray-500 border-gray-100'}`}
                    >{y}</button>
                  ))}
                </div>
              </div>

              {/* Month */}
              <div className="space-y-4">
                <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                  <Calendar size={14} className="text-amber-500" /> 月份
                </h4>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: 12 }, (_, i) => (i + 1).toString()).map(m => (
                    <button key={m} onClick={() => setSelectedMonths(prev => prev.includes(m) ? prev.filter(v => v !== m) : [...prev, m])}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${selectedMonths.includes(m) ? 'bg-amber-500 text-white border-transparent' : 'bg-gray-50 text-gray-500 border-gray-100'}`}
                    >{m}月</button>
                  ))}
                </div>
              </div>

              {/* Tags */}
              <div className="space-y-4">
                <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                  <TrendingUp size={14} className="text-amber-500" /> 标签
                </h4>
                <div className="flex flex-wrap gap-2">
                  {foodTags.map(tag => (
                    <button key={tag.id} onClick={() => setSelectedTagNames(prev => prev.includes(tag.name) ? prev.filter(n => n !== tag.name) : [...prev, tag.name])}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all ${selectedTagNames.includes(tag.name) ? 'bg-amber-500 text-white border-transparent' : 'bg-gray-50 text-gray-500 border-gray-100 hover:border-amber-200'}`}
                    >
                      {selectedTagNames.includes(tag.name) ? <CheckSquare size={12} /> : <Square size={12} />}
                      {tag.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white  rounded-2xl p-6 border border-gray-100  shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-amber-50  rounded-xl flex items-center justify-center text-amber-500">
                <Store size={20} />
              </div>
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">探店数</span>
            </div>
            <p className="text-3xl font-black text-slate-800">{stats.uniqueCount}</p>
            <p className="text-[10px] text-gray-400 mt-1">家不同的店</p>
          </div>

          <div className="bg-white  rounded-2xl p-6 border border-gray-100  shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-orange-50  rounded-xl flex items-center justify-center text-orange-500">
                <DollarSign size={20} />
              </div>
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">总花费</span>
            </div>
            <p className="text-3xl font-black text-slate-800">￥{stats.totalSpend.toLocaleString()}</p>
            <p className="text-[10px] text-gray-400 mt-1">累计消费</p>
          </div>

          <div className="bg-white  rounded-2xl p-6 border border-gray-100  shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-rose-50  rounded-xl flex items-center justify-center text-rose-500">
                <MapPin size={20} />
              </div>
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">城市</span>
            </div>
            <p className="text-3xl font-black text-slate-800">{stats.cityCount}</p>
            <p className="text-[10px] text-gray-400 mt-1">座城市</p>
          </div>

          <div className="bg-white  rounded-2xl p-6 border border-gray-100  shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-violet-50  rounded-xl flex items-center justify-center text-violet-500">
                <Utensils size={20} />
              </div>
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">记录</span>
            </div>
            <p className="text-3xl font-black text-slate-800">{filteredRecords.length}</p>
            <p className="text-[10px] text-gray-400 mt-1">条美食记录</p>
          </div>
        </div>

        {/* Category Pie + Map Placeholder */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pie Chart */}
          <div className="bg-white  rounded-2xl p-6 border border-gray-100  shadow-sm">
            <h3 className="text-base font-black text-slate-800  mb-4 flex items-center gap-2">
              <TrendingUp size={16} className="text-amber-500" />
              标签占比
            </h3>
            {Object.values(stats.categoryCount).some(v => v > 0) ? (
              <div data-export-chart="pie">
                <ReactECharts ref={pieChartRef} option={pieOption} style={{ height: pieChartHeight }} />
              </div>
            ) : (
              <div className="h-[280px] flex items-center justify-center text-gray-300 text-sm font-medium">暂无数据</div>
            )}
          </div>

          <div className="bg-white  rounded-2xl p-6 border border-gray-100  shadow-sm export-hide">
            <h3 className="text-base font-black text-slate-800  mb-4 flex items-center gap-2">
              <MapIcon size={16} className="text-amber-500" />
              美食地图
            </h3>
            <div className="h-[300px]">
              <FoodMap records={filteredRecords} />
            </div>
          </div>
        </div>

        {/* Overall Top 5 Restaurants */}
        <div className="bg-white text-slate-900 border border-gray-100 rounded-2xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
          <div className="absolute -top-20 -right-20 w-60 h-60 bg-amber-400/15 blur-[100px] rounded-full pointer-events-none" />
          <div className="absolute -bottom-20 -left-20 w-60 h-60 bg-orange-400/10 blur-[100px] rounded-full pointer-events-none" />

          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <h3 className="text-xl sm:text-2xl font-black italic tracking-tight flex items-center gap-2.5 text-slate-800">
                <Star className="text-amber-400 fill-amber-400" size={24} />
                美食评分总榜 · TOP 5
              </h3>

              <div className="inline-flex items-center bg-amber-50/80 p-1 rounded-xl border border-amber-100 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setOverallRankMode('weighted')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    overallRankMode === 'weighted'
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'text-slate-500 hover:text-amber-600'
                  }`}
                >
                  加权分
                </button>
                <button
                  type="button"
                  onClick={() => setOverallRankMode('single')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    overallRankMode === 'single'
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'text-slate-500 hover:text-amber-600'
                  }`}
                >
                  单次评分
                </button>
              </div>
            </div>

            <div className="space-y-5">
              {overallTopRestaurants.length > 0 ? overallTopRestaurants.map((item, i) => {
                const displayScore = overallRankMode === 'weighted' ? item.avgRating : item.maxRating;
                const metaParts = [
                  item.cities.join(' / '),
                  item.tags.join(' · '),
                ].filter(Boolean);
                return (
                  <div key={item.name} className="flex items-center gap-4 group">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-black shrink-0 shadow-sm ${
                      i === 0
                        ? 'bg-amber-500 text-white shadow-amber-500/20'
                        : i === 1
                          ? 'bg-orange-400 text-white shadow-orange-400/20'
                          : i === 2
                            ? 'bg-amber-400 text-white shadow-amber-400/20'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                      {i < 3 ? (i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉') : i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-slate-800 group-hover:text-amber-600 transition-colors truncate">
                        {item.name}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-bold mt-1">
                        {metaParts.length > 0 && <span className="truncate">{metaParts.join(' · ')}</span>}
                        {item.count > 1 && <span className="text-amber-600/80">{item.count}次打卡</span>}
                        {overallRankMode === 'weighted' && (
                          <span className="text-slate-400">加权 {item.weightedScore.toFixed(1)}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <div className="flex gap-0.5 text-amber-400">
                        {Array.from({ length: 5 }).map((_, si) => (
                          <Star
                            key={si}
                            size={18}
                            fill={si < Math.round(displayScore) ? 'currentColor' : 'none'}
                            className={si >= Math.round(displayScore) ? 'text-slate-200' : ''}
                          />
                        ))}
                      </div>
                      <span className="text-base font-black italic mt-1 text-amber-600 pr-0.5">
                        {displayScore.toFixed(1)} <span className="text-[10px] font-bold">/ 5.0</span>
                      </span>
                    </div>
                  </div>
                );
              }) : (
                <div className="py-8 text-center text-slate-400 font-bold italic text-sm">
                  暂无评分记录，去记录一顿难忘的美食吧 ✨
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Rating Leaderboard */}
        {visibleLeaderboardTags.length > 0 && (
          <div className={`space-y-4 ${leaderboardCollapsed ? 'export-hide' : ''}`}>
            <h3 className="text-lg font-black text-[var(--text-color)] flex items-center gap-2">
              <Trophy size={20} className="text-amber-500" />
              <span>评分榜 · 各类 TOP 3</span>
              <button
                type="button"
                className="ml-auto w-[30px] h-[30px] rounded-full bg-amber-50 text-amber-600 inline-flex items-center justify-center hover:bg-amber-100 transition-colors export-hide"
                aria-expanded={!leaderboardCollapsed}
                aria-label={leaderboardCollapsed ? '展开评分榜' : '收起评分榜'}
                onClick={() => setLeaderboardCollapsed(v => !v)}
              >
                <ChevronRight
                  size={17}
                  style={{ transform: leaderboardCollapsed ? undefined : 'rotate(90deg)', transition: 'transform 0.15s ease' }}
                />
              </button>
            </h3>
            {!leaderboardCollapsed && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleLeaderboardTags.map(tag => {
                  const topItems = (stats.categoryRatings[tag.name] || []).slice(0, 3);
                  return (
                    <div key={tag.id} className="bg-white  rounded-2xl p-5 border border-gray-100  shadow-sm">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="w-2 h-6 rounded-full bg-amber-400" />
                        <h4 className="text-sm font-black text-slate-700  uppercase tracking-wide">{tag.name}</h4>
                        <span className="text-[10px] text-gray-400 font-bold ml-auto">{stats.categoryCount[tag.name] || 0} 条</span>
                      </div>
                      {topItems.length > 0 ? (
                        <div className="space-y-3">
                          {topItems.map((item, i) => {
                            const medalColors = ['text-amber-500', 'text-gray-400', 'text-orange-400'];
                            const bgColors = ['bg-amber-50 ', 'bg-gray-50 ', 'bg-orange-50 '];
                            return (
                              <div key={`${tag.id}-${i}`} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl ${bgColors[i] || 'bg-gray-50'}`}>
                                <span className={`text-lg font-black ${medalColors[i] || 'text-gray-400'}`}>
                                  {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}
                                </span>
                                <span className="flex-1 text-sm font-bold text-slate-700  truncate">{item.name}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {item.count > 1 && (
                                    <span className="text-[10px] font-bold text-gray-400">{item.count}次</span>
                                  )}
                                  <Star size={12} className="text-amber-400" fill="currentColor" />
                                  <span className="text-sm font-black text-amber-600">{item.rating.toFixed(1)}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-300 italic text-center py-6">暂无评分记录</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Global Footer Disclaimer */}
        <div className="mt-8 pb-6 text-center export-hide">
          <p className="text-[12px] text-[#bbb]  leading-relaxed">
            本站为非营利性技术实验项目。地图数据由高德提供。用户评价数据存储于受保护的私有数据库。
          </p>
        </div>
      </div>

      {/* ═══ Poster Preview Modal ═══ */}
      {exportResult && (
        <dialog
          ref={exportDialogRef}
          className="memory-output"
          style={{ ['--memory-ink' as string]: '#d97706' }}
          onClose={() => setExportResult(undefined)}
          aria-label="长图预览"
        >
          <div>
            <strong>长图预览</strong>
            {exportResult.url && (
              <a href={exportResult.url} download="美食总结.png">
                保存长图
              </a>
            )}
            <button aria-label="关闭" onClick={() => exportDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <p>{exportResult.note}</p>
          {exportResult.url && (
            <section>
              <img
                src={exportResult.url}
                alt="美食总结长图"
                onClick={(e) => e.currentTarget.classList.toggle('zoom')}
              />
            </section>
          )}
        </dialog>
      )}
    </div>
  );
};
