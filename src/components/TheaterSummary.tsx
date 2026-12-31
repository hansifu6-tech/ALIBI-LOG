import {showNotice} from './Feedback'
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Theater, MapPin, Ticket, Star, LayoutGrid, Calendar, TrendingUp, CheckSquare, Square, Users } from 'lucide-react';
import ReactECharts from 'echarts-for-react';
import * as echarts from 'echarts/core';
import type { EventRecord, RecordTag, TheaterMetadata } from '../types';
import { EXPORT_WIDTH, EXPORT_CARD_NORMALIZE_CSS, collectDocumentStyles, prependExportHeader, rasterizeElementToPng, snapshotECharts } from '../utils/longImageExport';
import { provinceData } from '../utils/cityData';
import { SummaryExportButton, SummaryFilter, SummaryPreviewDialog } from './SummaryFilter';
import { SummaryAwardsSection } from './SummaryAwards';
import { PastYearSelect, SummaryDateRange, SummaryFilterPanel, resolveSummaryDateBounds, summaryPresetsWithAll } from './SummaryDateRange';
import { dayKey, validDay } from './memoryModel';
import './SharedMemories.css';
import './MemoryExport.css';

const ensureFullName = (name: string): string => {
  if (!name) return "";
  let clean = name.trim();
  
  // Official names in GeoJSON
  const autonomousRegions: Record<string, string> = {
    "内蒙古": "内蒙古自治区", "广西": "广西壮族自治区", "西藏": "西藏自治区", 
    "宁夏": "宁夏回族自治区", "新疆": "新疆维吾尔自治区"
  };
  const specialRegions: Record<string, string> = {
    "香港": "香港特别行政区", "澳门": "澳门特别行政区"
  };
  const municipalities = ["北京", "上海", "天津", "重庆"];

  if (autonomousRegions[clean]) return autonomousRegions[clean];
  if (specialRegions[clean]) return specialRegions[clean];
  if (municipalities.includes(clean)) return clean + "市";
  
  // Check if ends with standard suffixes
  if (clean.endsWith('省') || clean.endsWith('市') || clean.endsWith('自治区') || clean.endsWith('特别行政区')) {
    return clean;
  }

  // Final fallback (most common case is "广东" -> "广东省")
  return clean + "省";
};

interface TheaterSummaryProps {
  records: EventRecord[];
  tags: RecordTag[];
}



export const TheaterSummary: React.FC<TheaterSummaryProps> = ({ records, tags }) => {
  const navigate = useNavigate();
  const today = useMemo(() => dayKey(new Date()), []);
  const thisYear = Number(today.slice(0, 4));
  const [range, setRange] = useState<string>('all');
  const [customStart, setCustomStart] = useState(`${thisYear}-01-01`);
  const [customEnd, setCustomEnd] = useState(today);

  // Phase 208: Dynamically derive theater tags from DB
  const theaterTags = useMemo(() => tags.filter(t => t.tag_type === 'theatre'), [tags]);
  const theaterTagNames = useMemo(() => new Set(theaterTags.map(t => t.name)), [theaterTags]);
  const [selectedTagNames, setSelectedTagNames] = useState<string[]>([]);

  // Auto-select all theater tags when they load/change
  useEffect(() => {
    setSelectedTagNames(Array.from(theaterTagNames));
  }, [theaterTagNames]);
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [chinaGeo, setChinaGeo] = useState<any>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportResult, setExportResult] = useState<{ url: string; note: string }>();
  const summaryAreaRef = useRef<HTMLDivElement>(null);
  const echartsRef = useRef<any>(null);

  // Load China Map Data
  useEffect(() => {
    fetch('/maps/china.json')
      .then(res => res.json())
      .then(data => {
        setChinaGeo(data);
        echarts.registerMap('china', data);
      })
      .catch(() => {});
  }, []);

  const theaterPool = useMemo(() => {
    return records.filter(r => {
      const rTags = r.tagIds?.map(id => tags.find(t => t.id === id)?.name).filter(Boolean) as string[];
      return r.parent_tag === '演出模式' || rTags.some(name => theaterTagNames.has(name));
    });
  }, [records, tags, theaterTagNames]);

  const { years, earliest, latest } = useMemo(() => {
    const dates = theaterPool.map(r => r.dateStr).filter(validDay).sort();
    const earliestDate = dates[0] || `${thisYear}-01-01`;
    const latestDate = dates[dates.length - 1] || today;
    const firstYear = Math.min(thisYear, Number(earliestDate.slice(0, 4)));
    const yearList = Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i);
    return { years: yearList, earliest: earliestDate, latest: latestDate };
  }, [theaterPool, thisYear, today]);

  const { start, end } = useMemo(
    () => resolveSummaryDateBounds({ range, customStart, customEnd, earliest, latest, today }),
    [range, customStart, customEnd, earliest, latest, today]
  );
  const validRange = validDay(start) && validDay(end) && start <= end;
  const rangeLabel = `${start.replaceAll('-', '.')} - ${end.replaceAll('-', '.')}`;

  const filteredRecords = useMemo(() => {
    if (!validRange) return [];
    return records.filter(r => {
      if (!r.dateStr || r.dateStr > today) return false;
      const rTags = r.tagIds?.map(id => tags.find(t => t.id === id)?.name).filter(Boolean) as string[];
      const hasSelectedTag = rTags.some(name => selectedTagNames.includes(name));
      const isTheaterWithNoSubTag = r.parent_tag === '演出模式' && !rTags.some(name => theaterTagNames.has(name));
      const allTagsSelected = selectedTagNames.length === theaterTags.length;
      if (!hasSelectedTag && !(isTheaterWithNoSubTag && allTagsSelected)) return false;

      if (range !== 'all') {
        if (r.dateStr < start || r.dateStr > end) return false;
      }
      return true;
    });
  }, [records, tags, theaterTags.length, theaterTagNames, selectedTagNames, range, start, end, validRange, today]);

  // Aggregated Data
  const stats = useMemo(() => {
    let spend = 0;
    // Phase 208: Dynamic category count from actual theater tags
    const categoryCount: Record<string, number> = {};
    theaterTags.forEach(t => { categoryCount[t.name] = 0; });
    
    filteredRecords.forEach(r => {
      const extra = r.extra_data as TheaterMetadata | undefined;
      if (extra?.price) spend += Number(extra.price);
      
      // Category count
      r.tagIds?.forEach(id => {
        const tag = tags.find(t => t.id === id);
        if (tag && theaterTagNames.has(tag.name)) {
          categoryCount[tag.name] = (categoryCount[tag.name] || 0) + 1;
        }
      });
    });

    // --- New Weighted Loyalty Stats Logic ---
    const categoryScores: Record<string, { total: number; count: number }> = {};
    filteredRecords.forEach(r => {
      const extra = r.extra_data as TheaterMetadata | undefined;
      const score = extra?.score || 0;
      if (score > 0) {
        r.tagIds?.forEach(id => {
          const tag = tags.find(t => t.id === id);
          if (tag && theaterTagNames.has(tag.name)) {
            if (!categoryScores[tag.name]) categoryScores[tag.name] = { total: 0, count: 0 };
            categoryScores[tag.name].total += score;
            categoryScores[tag.name].count += 1;
          }
        });
      }
    });

    const categoryAverages: Record<string, number> = {};
    Object.entries(categoryScores).forEach(([cat, data]) => {
      categoryAverages[cat] = data.total / data.count;
    });

    const actorWeights: Record<string, number> = {};
    const theaterCounts: Record<string, number> = {};
    
    filteredRecords.forEach(r => {
      const extra = r.extra_data as TheaterMetadata | undefined;
      let recordScore = extra?.score || 0;
      
      // Fallback to category average if no score
      if (recordScore === 0) {
        const catTag = tags.find(t => r.tagIds?.includes(t.id) && theaterTagNames.has(t.name));
        if (catTag) recordScore = categoryAverages[catTag.name] || 0;
      }

      if (extra?.actors) {
        extra.actors.split(/[,，、；;.。\s\t\/|｜]+/).map(a => a.trim()).filter(Boolean).forEach(actor => {
          actorWeights[actor] = (actorWeights[actor] || 0) + recordScore;
        });
      }
      if (extra?.theater) {
        const t = extra.theater.trim();
        if (t && !['未知','undefined','null'].some(k => t.includes(k))) {
          theaterCounts[t] = (theaterCounts[t] || 0) + 1;
        }
      }
    });

    // Get Top 3 Actors by Weighted Score and total count for overflow check
    const allActorsOrdered = Object.entries(actorWeights)
      .sort((a, b) => b[1] - a[1]);
    
    const topActors = allActorsOrdered
      .slice(0, 3)
      .map(([name, score]) => ({ name, score }));

    const hasMoreActors = allActorsOrdered.length > 3;

    let spiritualHome = { name: '-', count: 0 };
    Object.entries(theaterCounts).forEach(([name, count]) => {
      if (count > spiritualHome.count) spiritualHome = { name, count };
    });

    // Additional stats for mirror component
    const uniqueProvinces = new Set<string>();
    let totalDays = 0;
    let firstDate: Date | null = null;
    let lastDate: Date | null = null;

    filteredRecords.forEach(r => {
      const extra = r.extra_data as TheaterMetadata | undefined;
      if (extra?.city) {
        let provinceValue = '';
        if (Array.isArray(extra.city)) {
          provinceValue = extra.city[0];
        } else {
          const inputCity = extra.city as string;
          const foundProv = provinceData.find(p => p.cities.includes(inputCity) || p.name === inputCity);
          provinceValue = foundProv ? foundProv.name : inputCity;
        }
        if (provinceValue) {
          uniqueProvinces.add(ensureFullName(provinceValue));
        }
      }

      if (r.dateStr) {
        const recordDate = new Date(r.dateStr);
        if (!firstDate || recordDate < firstDate) firstDate = recordDate;
        if (!lastDate || recordDate > lastDate) lastDate = recordDate;
      }
    });

    if (firstDate && lastDate) {
      totalDays = Math.ceil(Math.abs((lastDate as Date).getTime() - (firstDate as Date).getTime()) / (1000 * 60 * 60 * 24)) + 1;
    }

    const avgPrice = filteredRecords.length > 0 ? spend / filteredRecords.length : 0;

    return {
      total: filteredRecords.length,
      spend,
      categoryCount,
      loyalty: {
        actors: topActors, // Top 3 Weighted Actors
        hasMoreActors, 
        theater: spiritualHome
      },
      // Stats for mirror
      totalShows: filteredRecords.length,
      provinceCount: uniqueProvinces.size,
      totalDays: totalDays,
      activeHabitCount: filteredRecords.length, // Simplified, could be more complex
      avgPrice: avgPrice.toFixed(2),
      totalSpent: spend,
      favoriteActors: topActors,
      favoriteTheater: spiritualHome.name,
      maxTheaterCount: spiritualHome.count,
    };
  }, [filteredRecords, tags, theaterTags, theaterTagNames]);

  const topShows = useMemo(() => {
    const scored = [...filteredRecords]
      .filter(r => (r.extra_data as TheaterMetadata)?.score)
      .sort((a, b) => {
        const scoreA = (a.extra_data as TheaterMetadata).score || 0;
        const scoreB = (b.extra_data as TheaterMetadata).score || 0;
        return scoreB - scoreA;
      });
      
    if (scored.length <= 5) return scored;
    
    const fifthScore = (scored[4].extra_data as TheaterMetadata).score || 0;
    return scored.filter(r => ((r.extra_data as TheaterMetadata).score || 0) >= fifthScore);
  }, [filteredRecords]);

  // ECharts Map Option
  const mapOption = useMemo(() => {
    const provinceStats: Record<string, number> = {};
    const geoNames = chinaGeo?.features?.map((f: any) => f.properties.name) || [];

    // Map logic: Inclusive - any record with city counts towards footprint
    filteredRecords.forEach(r => {
      const extra = r.extra_data as TheaterMetadata | undefined;
      let provinceValue = '';

      if (extra?.city) {
        if (Array.isArray(extra.city)) {
          // New format: [Province, City]
          provinceValue = extra.city[0];
        } else {
          // Compatibility logic for old format: "CityName"
          const inputCity = extra.city as string;
          const foundProv = provinceData.find(p => p.cities.includes(inputCity) || p.name === inputCity);
          provinceValue = foundProv ? foundProv.name : inputCity;
        }
      }
      
      if (provinceValue) {
        const standardName = ensureFullName(provinceValue);
        if (geoNames.includes(standardName)) {
          provinceStats[standardName] = (provinceStats[standardName] || 0) + 1;
        } else {
          // Dynamic fuzzy check if strict fail
          const matched = geoNames.find((gn: string) => 
            gn.includes(provinceValue) || provinceValue.includes(gn.replace(/(省|市|自治区|特别行政区)/g, ''))
          );
          if (matched) provinceStats[matched] = (provinceStats[matched] || 0) + 1;
        }
      }
    });

    const data = Object.entries(provinceStats).map(([name, value]) => ({ name, value }));
    const max = Math.max(...data.map(d => d.value), 10); // Standardize scale

    return {
      tooltip: { 
        trigger: 'item', 
        formatter: (params: any) => {
          const val = params.value || 0;
          return `${params.name}: ${val} 场`;
        }
      },
      visualMap: {
        min: 0,
        max: max,
        left: 'right',
        top: 'bottom',
        text: ['高', '低'],
        calculable: true,
        inRange: { color: ['#f3e8ff', '#9333ea', '#6b21a8'] },
        show: false
      },
      series: [
        {
          name: '演出足迹',
          type: 'map',
          map: 'china',
          roam: false,
          label: { show: false },
          emphasis: {
            label: { show: true, color: '#9333ea' },
            itemStyle: { areaColor: '#f3e8ff' }
          },
          data: data,
          itemStyle: {
            borderColor: 'rgba(147, 51, 234, 0.2)',
            areaColor: 'rgba(209, 213, 219, 0.3)'
          }
        }
      ],
      layoutCenter: ['50%', '51%'],
      layoutSize: '96%'
    };
  }, [filteredRecords, chinaGeo]);

  const handleExport = async () => {
    if (isExporting || !summaryAreaRef.current) return;
    setIsExporting(true);

    try {
      const clone = summaryAreaRef.current.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.export-hide,.summary-options').forEach(el => el.remove());

      // Replace live ECharts canvases with crisp PNG snapshots
      snapshotECharts(clone, [
        { selector: '[data-export-chart="map"]', instance: echartsRef.current?.getEchartsInstance?.(), alt: '各省足迹分布' },
      ]);

      const tagText = selectedTagNames.length === theaterTags.length
        ? '全部类别'
        : (selectedTagNames.length > 0 ? selectedTagNames.join('、') : '未选类别');
      prependExportHeader(clone, '观演总结', `${rangeLabel} · ${tagText}`, '#7c3aed');

      const footer = document.createElement('footer');
      footer.className = 'theater-export-footer';
      footer.textContent = 'ALIBI LOG · 你的生活本就值得记录';
      clone.appendChild(footer);

      const docStyles = collectDocumentStyles();
      const extraStyles = `
        ${EXPORT_CARD_NORMALIZE_CSS}
        .theater-export-page {
          --bg-color: #FDFCF9;
          --text-color: #0f172a;
          width: ${EXPORT_WIDTH}px;
          padding: 20px;
          background: #FDFCF9;
          color: #0f172a;
          box-sizing: border-box;
        }
        .theater-export-page .memory-body {
          padding: 0;
          gap: 16px;
        }
        .theater-export-page [data-export-stats="true"] > div {
          grid-column: span 1 / span 1 !important;
        }
        .theater-export-page [data-export-chart="map"] {
          height: 250px !important;
        }
        .theater-export-page [data-export-chart="map"] img {
          width: 100% !important;
          height: 100% !important;
          object-fit: contain !important;
        }
        .theater-export-footer {
          text-align: center;
          color: #7c3aed;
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
          page.className = 'theater-export-page';
          const style = doc.createElement('style');
          style.textContent = docStyles + '\n' + extraStyles;
          page.append(style, clone);
          return page;
        },
      });

      setExportResult({
        url: URL.createObjectURL(blob),
        note: '仅包含当前筛选条件下的内容。手机可长按保存。',
      });
    } catch {
      showNotice('长图生成失败，请尝试缩短筛选范围或使用其他浏览器');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <main
      className="memory-page"
      style={{ ['--space' as string]: '#7c3aed' }}
      aria-label="观演总结"
    >
      <header className="memory-top">
        <button type="button" aria-label="返回主页" onClick={() => navigate('/')}>
          <ArrowLeft size={21} />
        </button>
        <h1>观演总结</h1>
        <div className="summary-toolbar">
          <SummaryFilter
            open={showFilterPanel}
            toggle={() => setShowFilterPanel(!showFilterPanel)}
          />
          <SummaryExportButton
            busy={isExporting}
            disabled={!validRange || filteredRecords.length === 0}
            onClick={handleExport}
          />
        </div>
      </header>

      <div className="memory-body" ref={summaryAreaRef} data-summary-area="true">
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
                  <LayoutGrid size={14} className="text-blue-500" /> 标签筛选
                </h4>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTagNames(theaterTags.map(t => t.name))}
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
                {theaterTags.map(t => t.name).map(tagName => {
                  const active = selectedTagNames.includes(tagName);
                  return (
                    <button
                      key={tagName}
                      type="button"
                      title="双击仅看此标签"
                      onDoubleClick={() => setSelectedTagNames([tagName])}
                      onClick={() => setSelectedTagNames(prev =>
                        prev.includes(tagName) ? prev.filter(t => t !== tagName) : [...prev, tagName]
                      )}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all ${
                        active
                          ? 'bg-blue-50 text-blue-700 border-blue-500 shadow-sm'
                          : 'bg-gray-50 text-gray-400 border-gray-100 hover:border-blue-200'
                      }`}
                    >
                      {active ? <CheckSquare size={12} /> : <Square size={12} />}
                      {tagName}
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

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-export-stats="true">
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-purple-100 rounded-lg">
                <LayoutGrid size={18} className="text-purple-600" />
              </div>
              <span className="text-sm font-black text-slate-500 uppercase tracking-tighter">观看场次</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-black tracking-tighter text-slate-900">{stats.total}</span>
              <span className="text-xs font-bold text-gray-400 uppercase">场</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-blue-100 rounded-lg">
                <MapPin size={18} className="text-blue-600" />
              </div>
              <span className="text-sm font-black text-slate-500 uppercase tracking-tighter">足迹省份</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-black tracking-tighter text-slate-900">
                {mapOption.series[0].data.length}
              </span>
              <span className="text-xs font-bold text-gray-400 uppercase">个</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-green-100 rounded-lg">
                <TrendingUp size={18} className="text-green-600" />
              </div>
              <span className="text-sm font-black text-slate-500 uppercase tracking-tighter">平均消费</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-black tracking-tighter text-slate-900">
                {stats.total > 0 ? (stats.spend / stats.total).toFixed(0) : 0}
              </span>
              <span className="text-xs font-bold text-gray-400 uppercase">￥/场</span>
            </div>
          </div>

          <div className="bg-purple-600 p-5 rounded-2xl shadow-xl shadow-purple-500/20 text-white">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-white/20 rounded-lg">
                <Ticket size={18} className="text-white" />
              </div>
              <span className="text-sm font-black text-purple-100 uppercase tracking-tighter">总支出</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-xs font-black">￥</span>
              <span className="text-3xl font-black tracking-tighter">{stats.spend.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Charts Middle Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Map Chart */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 relative overflow-hidden flex flex-col transition-all">
            <h3 className="text-lg font-black flex items-center gap-2 text-slate-800 mb-2">
              <MapPin size={20} className="text-purple-600" />
              各省足迹分布
            </h3>
            <div className="w-full h-[260px] overflow-hidden" data-export-chart="map">
              {chinaGeo ? (
                <ReactECharts 
                  ref={echartsRef}
                  option={mapOption} 
                  style={{ height: '100%', width: '100%' }}
                  echarts={echarts}
                  notMerge={true}
                  theme="light"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400 animate-pulse">
                  地图加载中...
                </div>
              )}
            </div>
            {(() => {
              const provList = [...((mapOption.series?.[0]?.data || []) as { name: string; value: number }[])]
                .filter((d) => d.value > 0)
                .sort((a, b) => b.value - a.value);
              if (!provList.length) return null;
              return (
                <div className="flex flex-wrap gap-1.5 pt-3 mt-1 border-t border-slate-100">
                  {provList.map((p) => (
                    <span key={p.name} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-100/80">
                      <span>{p.name.replace(/省$|市$|自治区$|特别行政区$|壮族|回族|维吾尔/g, '')}</span>
                      <span className="text-purple-400 font-black">{p.value}次</span>
                    </span>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Loyalty Section */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 relative overflow-hidden flex flex-col transition-all">
            <h3 className="text-lg font-black flex items-center gap-2 text-slate-800 mb-4">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="red" stroke="red" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              演出忠诚度
            </h3>

            <div className="flex-1 flex flex-col justify-center space-y-3.5">
              <div className="bg-purple-50 p-4 rounded-2xl border border-purple-100">
                <div className="text-xs font-black text-purple-700 uppercase tracking-widest mb-2 flex items-center gap-2">
                  <Users size={15} className="text-purple-600" /> 最爱演员
                </div>
                <div className="flex flex-wrap items-center gap-y-1">
                  {stats.loyalty.actors.length > 0 ? (
                    <>
                      <span className="text-base font-black text-slate-800 break-all leading-tight">
                        {stats.loyalty.actors.map((actor: { name: string; score: number }) => actor.name).join(' | ')}
                        {stats.loyalty.hasMoreActors && ' ...'}
                      </span>
                    </>
                  ) : (
                    <div className="text-slate-400 font-bold italic text-sm py-1">暂无演员信息</div>
                  )}
                </div>
              </div>

              <div className="bg-purple-50 p-4 rounded-2xl border border-purple-100">
                <div className="text-xs font-black text-purple-700 uppercase tracking-widest mb-2 flex items-center gap-2">
                  <Theater size={15} className="text-purple-600" /> 精神老家
                </div>
                <div className="flex items-baseline justify-between overflow-hidden">
                  <span className="text-lg font-black text-slate-800 truncate pr-2" title={stats.loyalty.theater.name}>{stats.loyalty.theater.name}</span>
                  <span className="text-sm font-bold text-slate-500 shrink-0"><span className="text-slate-900 text-lg mr-1 font-black">{stats.loyalty.theater.count}</span>次</span>
                </div>
              </div>
            </div>
          </div>

          {/* Category Horizontal Progress Bars */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 relative overflow-hidden flex flex-col transition-all">
            <h3 className="text-lg font-black flex items-center gap-2 text-slate-800 mb-4">
              <Calendar size={20} className="text-purple-600" />
              观看类别构成
            </h3>
            {(() => {
              const items = Object.entries(stats.categoryCount)
                .filter(([, count]) => count > 0)
                .sort((a, b) => b[1] - a[1]);
              const totalCount = items.reduce((acc, [, c]) => acc + c, 0);
              const maxCount = items[0]?.[1] || 1;
              const palette = ['#9333ea', '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4'];
              if (!items.length) {
                return <div className="text-sm text-slate-400 italic py-6 text-center">暂无类别统计</div>;
              }
              return (
                <div className="space-y-3">
                  {items.map(([name, count], idx) => {
                    const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                    const barW = Math.max(6, Math.round((count / maxCount) * 100));
                    const color = palette[idx % palette.length];
                    return (
                      <div key={name} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="font-bold text-slate-700 truncate">
                            <span className="text-slate-400 font-black mr-1.5">{idx + 1}.</span>
                            {name}
                          </span>
                          <span className="shrink-0 text-xs font-bold text-slate-500">
                            <span className="font-black" style={{ color }}>{count}</span> 场 · {pct}%
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${barW}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Bottom Section: Top 5 */}
        <div className="bg-white text-slate-900 border border-slate-100 rounded-2xl p-8 sm:p-10 shadow-sm relative overflow-hidden transition-all">
          {/* Accent decoration */}
          <div className="absolute -top-20 -right-20 w-60 h-60 bg-purple-500/20 blur-[100px] rounded-full" />
          <div className="absolute -bottom-20 -left-20 w-60 h-60 bg-blue-500/10 blur-[100px] rounded-full" />
          
          <div className="relative">
            <h3 className="text-2xl font-black italic tracking-tighter mb-8 flex items-center gap-3">
              <Star className="text-yellow-400 fill-yellow-400" size={28} />
              最爱演出 · TOP 5
            </h3>

            <div className="space-y-6">
              {topShows.length > 0 ? topShows.map((r, i) => {
                const extra = r.extra_data as TheaterMetadata;
                return (
                  <div key={r.id} className="flex items-center gap-4 group">
                    <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-sm font-black text-white shadow-lg shadow-purple-500/20 transition-all group-hover:scale-110">
                      {i + 1}
                    </div>
                    <div className="flex-1">
                      <h4 className="font-bold text-slate-800 group-hover:text-purple-600 transition-colors truncate">
                        {r.title}
                      </h4>
                      <div className="flex items-center gap-3 text-[13px] text-slate-400 font-bold uppercase tracking-wider mt-1.5 line-height-relaxed">
                        <span>{Array.isArray(extra.city) ? extra.city.join(' · ') : extra.city}</span>
                        <span>{extra.theater}</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end">
                      <div className="flex gap-0.5 text-yellow-500">
                        {Array.from({ length: 5 }).map((_, si) => (
                          <Star key={si} size={20} fill={si < (extra.score || 0) ? 'currentColor' : 'none'} className={si >= (extra.score || 0) ? 'text-slate-100' : ''} />
                        ))}
                      </div>
                      <span className="text-base font-black italic mt-1 text-purple-600 pr-0.5">{extra.score} <span className="text-[10px] font-bold">/ 5.0</span></span>
                    </div>
                  </div>
                );
              }) : (
                <div className="py-10 text-center text-slate-400 font-bold italic">
                  暂无高分记录，去记录一场难忘的演出吧 ✨
                </div>
              )}
            </div>
          </div>
        </div>
        {/* Private Awards */}
        <SummaryAwardsSection scope="theater" records={filteredRecords} periodKey={rangeLabel} />

        {/* Global Footer Disclaimer */}
        <div className="mt-4 pb-2 text-center px-4 export-hide">
          <p className="text-[12px] text-[#bbb] leading-relaxed">
            本站为非营利性技术实验项目。地图数据由高德提供。用户评价数据存储于受保护的私有数据库。
          </p>
        </div>
      </div>

      <SummaryPreviewDialog
        result={exportResult}
        filename="观演总结.png"
        alt="观演总结长图"
        accent="#7c3aed"
        onClose={() => setExportResult(undefined)}
      />
    </main>
  );
};
