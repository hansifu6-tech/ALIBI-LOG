import {showNotice} from './Feedback'
import React, { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Utensils, MapPin, Star, TrendingUp, CheckSquare, Square, Trophy, DollarSign, Store, Map as MapIcon, ChevronRight } from 'lucide-react';
import type { EventRecord, RecordTag, FoodMetadata } from '../types';
import { FoodMap } from './FoodMap';
import { EXPORT_WIDTH, EXPORT_CARD_NORMALIZE_CSS, collectDocumentStyles, prependExportHeader, rasterizeElementToPng } from '../utils/longImageExport';
import { SummaryExportButton, SummaryFilter, SummaryPreviewDialog } from './SummaryFilter';
import { SummaryAwardsSection } from './SummaryAwards';
import { PastYearSelect, SummaryDateRange, SummaryFilterPanel, resolveSummaryDateBounds, summaryPresetsWithAll } from './SummaryDateRange';
import { dayKey, validDay } from './memoryModel';
import './SharedMemories.css';
import './MemoryExport.css';

interface FoodSummaryProps {
  records: EventRecord[];
  tags: RecordTag[];
}

export const FoodSummary: React.FC<FoodSummaryProps> = ({ records, tags }) => {
  const navigate = useNavigate();
  const today = useMemo(() => dayKey(new Date()), []);
  const thisYear = Number(today.slice(0, 4));
  const [range, setRange] = useState<string>('all');
  const [customStart, setCustomStart] = useState(`${thisYear}-01-01`);
  const [customEnd, setCustomEnd] = useState(today);
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [leaderboardCollapsed, setLeaderboardCollapsed] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  const [overallRankMode, setOverallRankMode] = useState<'weighted' | 'single'>('weighted');
  const [exportResult, setExportResult] = useState<{ url: string; note: string }>();
  const [isPosterLoading, setIsPosterLoading] = useState(false);
  const summaryAreaRef = useRef<HTMLDivElement>(null);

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

  const foodPool = useMemo(() => records.filter(r => r.parent_tag === '美食模式'), [records]);

  const { years, earliest, latest } = useMemo(() => {
    const dates = foodPool.map(r => r.dateStr).filter(validDay).sort();
    const earliestDate = dates[0] || `${thisYear}-01-01`;
    const latestDate = dates[dates.length - 1] || today;
    const firstYear = Math.min(thisYear, Number(earliestDate.slice(0, 4)));
    const yearList = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);
    return { years: yearList, earliest: earliestDate, latest: latestDate };
  }, [foodPool, thisYear, today]);

  const { start, end } = useMemo(
    () => resolveSummaryDateBounds({ range, customStart, customEnd, earliest, latest, today }),
    [range, customStart, customEnd, earliest, latest, today]
  );
  const validRange = validDay(start) && validDay(end) && start <= end;
  const rangeLabel = `${start.replaceAll('-', '.')} - ${end.replaceAll('-', '.')}`;

  const getRecordFoodTags = (r: EventRecord): string[] => {
    if (r.tagIds && r.tagIds.length > 0) {
      return r.tagIds
        .map(id => tags.find(t => t.id === id)?.name)
        .filter((n): n is string => Boolean(n) && n !== '美食模式');
    }
    return r.tag_names?.filter(n => n !== '美食模式') || [];
  };

  const asText = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  const getRestaurantIdentity = (r: EventRecord) => {
    const extra = r.extra_data as FoodMetadata | undefined;
    const name = asText(extra?.restaurant) || asText(r.title);
    if (!name) return null;
    const city = Array.isArray(extra?.city) ? asText(extra.city[1]) : asText(extra?.city);
    const address = asText(extra?.address);
    const poiId = asText(extra?.poiId);
    const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    const key = poiId ? `poi:${poiId}` : `text:${norm(name)}|${norm(city)}|${norm(address)}`;
    return { key, name, city };
  };

  // Filtered records
  const filteredRecords = useMemo(() => {
    if (!validRange) return [];
    return foodPool.filter(r => {
      if (!r.dateStr || r.dateStr > today) return false;
      // Tag filter
      const rTags = getRecordFoodTags(r);
      const hasSelectedTag = rTags.some(name => selectedTagNames.includes(name));
      const hasNoFoodSubTag = !rTags.some(name => foodTagNames.has(name));
      const allSelected = selectedTagNames.length === foodTags.length;
      if (!hasSelectedTag && !(hasNoFoodSubTag && allSelected)) return false;

      if (range !== 'all') {
        if (r.dateStr < start || r.dateStr > end) return false;
      }
      return true;
    });
  }, [foodPool, tags, selectedTagNames, foodTags.length, foodTagNames, range, start, end, validRange, today]);

  // ── Stats ──
  const stats = useMemo(() => {
    const uniqueRestaurants = new Set<string>();
    let totalSpend = 0;
    const citySet = new Set<string>();
    const categoryCount: Record<string, number> = {};
    // Intermediate: collect all ratings per restaurant per category
    const categoryRatingsRaw: Record<string, Record<string, { name: string; totalRating: number; count: number }>> = {};

    // Init categories
    foodTags.forEach(t => {
      categoryCount[t.name] = 0;
      categoryRatingsRaw[t.name] = {};
    });

    filteredRecords.forEach(r => {
      const extra = r.extra_data as FoodMetadata | undefined;
      const identity = getRestaurantIdentity(r);

      if (identity) uniqueRestaurants.add(identity.key);
      const price = Number(extra?.price);
      if (Number.isFinite(price)) totalSpend += price;

      // Extract city from extra_data.city field, fallback to address regex
      if (extra?.city) {
        if (Array.isArray(extra.city)) {
          // [province, city] format
          const c = asText(extra.city[1]);
          if (c) citySet.add(c);
        } else {
          const c = asText(extra.city);
          if (c) citySet.add(c);
        }
      } else if (typeof extra?.address === 'string' && extra.address) {
        // Fallback: try to extract from address string (for old records)
        const cityMatch = extra.address.match(/^(.+?[市区县])/);
        if (cityMatch) citySet.add(cityMatch[1]);
      }

      // Category count & ratings (deduplicated by restaurant identity)
      const rating = Number(extra?.rating);
      const rTags = getRecordFoodTags(r);
      rTags.forEach(tagName => {
        if (categoryCount[tagName] !== undefined) {
          categoryCount[tagName]++;
          if (Number.isFinite(rating) && rating > 0 && identity) {
            if (!categoryRatingsRaw[tagName]) categoryRatingsRaw[tagName] = {};
            const existing = categoryRatingsRaw[tagName][identity.key];
            if (existing) {
              existing.totalRating += rating;
              existing.count += 1;
            } else {
              categoryRatingsRaw[tagName][identity.key] = {
                name: identity.name,
                totalRating: rating,
                count: 1,
              };
            }
          }
        }
      });
    });

    // Build deduplicated ratings with weighted score: count × avgRating
    const categoryRatings: Record<string, { name: string; rating: number; count: number; weightedScore: number }[]> = {};
    Object.keys(categoryRatingsRaw).forEach(key => {
      categoryRatings[key] = Object.values(categoryRatingsRaw[key])
        .map((data) => {
          const avgRating = data.totalRating / data.count;
          return { name: data.name, rating: parseFloat(avgRating.toFixed(1)), count: data.count, weightedScore: data.count * avgRating };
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
  }, [filteredRecords, foodTags, tags]);

  // Tag distribution sorted by count
  const tagDistribution = useMemo(() => {
    const sorted = Object.entries(stats.categoryCount)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
    const total = sorted.reduce((sum, [, count]) => sum + count, 0);
    const maxCount = sorted[0]?.[1] || 1;
    return sorted.map(([name, count]) => ({
      name,
      count,
      pct: total > 0 ? Math.round((count / total) * 100) : 0,
      widthPct: (count / maxCount) * 100,
    }));
  }, [stats.categoryCount]);

  // ── Poster Export ──
  const handleExportPoster = async () => {
    if (isPosterLoading || !summaryAreaRef.current) return;
    setIsPosterLoading(true);
    try {
      const clone = summaryAreaRef.current.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.export-hide,.summary-options').forEach(el => el.remove());

      const tagText = selectedTagNames.length === foodTags.length
        ? '全部标签'
        : (selectedTagNames.length > 0 ? selectedTagNames.join('、') : '未选标签');
      prependExportHeader(clone, '美食总结', `${rangeLabel} · ${tagText}`, '#d97706');

      const footer = document.createElement('footer');
      footer.className = 'food-export-footer';
      footer.textContent = 'ALIBI LOG · 你的生活本就值得记录';
      clone.appendChild(footer);

      const docStyles = collectDocumentStyles();
      const extraStyles = `
        ${EXPORT_CARD_NORMALIZE_CSS}
        .food-export-page {
          --bg-color: #FDFCF9;
          --text-color: #0f172a;
          width: ${EXPORT_WIDTH}px;
          padding: 20px;
          background: #FDFCF9;
          color: #0f172a;
          box-sizing: border-box;
        }
        .food-export-page .memory-body {
          padding: 0;
          gap: 16px;
        }
        .food-export-footer {
          text-align: center;
          color: #d97706;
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
          page.className = 'food-export-page';
          const style = doc.createElement('style');
          style.textContent = docStyles + '\n' + extraStyles;
          page.append(style, clone);
          return page;
        },
      });

      setExportResult({
        url: URL.createObjectURL(blob),
        note: '仅包含当前筛选条件下的内容，交互地图已略过。手机可长按保存。',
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
      const identity = getRestaurantIdentity(r);
      const rating = Number(extra?.rating);
      if (!identity || !Number.isFinite(rating) || rating <= 0) return;

      const entry = map.get(identity.key) || {
        name: identity.name,
        totalRating: 0,
        maxRating: 0,
        count: 0,
        cities: new Set<string>(),
        tags: new Set<string>(),
      };

      entry.totalRating += rating;
      entry.maxRating = Math.max(entry.maxRating, rating);
      entry.count += 1;

      if (identity.city) entry.cities.add(identity.city);

      getRecordFoodTags(r).forEach(tagName => {
        if (foodTagNames.has(tagName)) {
          entry.tags.add(tagName);
        }
      });

      map.set(identity.key, entry);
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
    <main
      className="memory-page"
      style={{ ['--space' as string]: '#d97706' }}
      aria-label="美食总结"
    >
      <header className="memory-top">
        <button type="button" aria-label="返回主页" onClick={() => navigate('/')}>
          <ArrowLeft size={21} />
        </button>
        <h1>美食总结</h1>
        <div className="summary-toolbar">
          <SummaryFilter
            open={showFilterPanel}
            toggle={() => setShowFilterPanel(!showFilterPanel)}
          />
          <SummaryExportButton
            busy={isPosterLoading}
            disabled={!validRange || filteredRecords.length === 0}
            onClick={handleExportPoster}
          />
        </div>
      </header>

      <div ref={summaryAreaRef} className="memory-body">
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
                    years={years}
                    thisYear={thisYear}
                    range={range}
                    onChange={setRange}
                  />
                }
              />
            }
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                  <TrendingUp size={14} className="text-blue-500" /> 标签筛选
                </h4>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTagNames(foodTags.map(t => t.name))}
                    className="text-xs font-bold text-blue-600 hover:underline"
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTagNames([])}
                    className="text-xs font-bold text-slate-400 hover:underline"
                  >
                    清空
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {foodTags.map(tag => {
                  const active = selectedTagNames.includes(tag.name);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      title="双击仅看此标签"
                      onDoubleClick={() => setSelectedTagNames([tag.name])}
                      onClick={() => setSelectedTagNames(prev =>
                        prev.includes(tag.name) ? prev.filter(n => n !== tag.name) : [...prev, tag.name]
                      )}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all ${
                        active
                          ? 'bg-blue-50 text-blue-700 border-blue-500 shadow-sm'
                          : 'bg-gray-50 text-gray-400 border-gray-100 hover:border-blue-200'
                      }`}
                    >
                      {active ? <CheckSquare size={12} /> : <Square size={12} />}
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </SummaryFilterPanel>
        )}

        {!validRange && (
          <p role="alert" className="memory-warning">请选择有效的日期范围</p>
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

        {/* Tag Distribution + Food Map */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Tag Distribution Bar List */}
          <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm flex flex-col">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
                <TrendingUp size={16} className="text-amber-500" />
                标签占比
              </h3>
              {tagDistribution.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllTags(v => !v)}
                  className="text-xs font-bold text-amber-600 bg-amber-50 hover:bg-amber-100 px-3 py-1 rounded-full transition-colors export-hide"
                >
                  {showAllTags ? '收起' : `查看全部 (${tagDistribution.length})`}
                </button>
              )}
            </div>
            {tagDistribution.length > 0 ? (
              <div className="space-y-3.5 my-auto">
                {(showAllTags ? tagDistribution : tagDistribution.slice(0, 6)).map((item, idx) => (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 text-xs font-black text-amber-500 tabular-nums shrink-0">{idx + 1}.</span>
                        <span className="font-bold text-slate-700 truncate">{item.name}</span>
                      </div>
                      <span className="text-xs font-bold text-slate-500 tabular-nums shrink-0">
                        <span className="text-amber-600 font-black">{item.count}</span> 次 · {item.pct}%
                      </span>
                    </div>
                    <div className="h-2.5 bg-amber-50 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-400 transition-all duration-300"
                        style={{ width: `${Math.max(item.widthPct, 4)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-[240px] flex items-center justify-center text-gray-300 text-sm font-medium">暂无数据</div>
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
        {visibleLeaderboardTags.length > 0 && (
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
        )}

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

        {/* Private Awards */}
        <SummaryAwardsSection scope="food" records={filteredRecords} periodKey={rangeLabel} />

        {/* Global Footer Disclaimer */}
        <div className="mt-4 pb-2 text-center export-hide">
          <p className="text-[12px] text-[#bbb] leading-relaxed">
            本站为非营利性技术实验项目。地图数据由高德提供。用户评价数据存储于受保护的私有数据库。
          </p>
        </div>
      </div>

      <SummaryPreviewDialog
        result={exportResult}
        filename="美食总结.png"
        alt="美食总结长图"
        accent="#d97706"
        onClose={() => setExportResult(undefined)}
      />
    </main>
  );
};
