import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as echarts from 'echarts';
import {
  ArrowLeft,
  Glasses,
  Globe,
  Languages,
  Star,
  Film,
  Sparkles,
  Users,
  Calendar,
  Layers,
} from 'lucide-react';
import type { EventRecord, MediaCategory, MediaMetadata } from '../types';
import {
  MEDIA_CATEGORIES,
  getMediaCategoryMeta,
  getCoverProxyUrl,
  normalizeCreatorList,
} from './MediaFormSection';

// Map Chinese country/region names to ECharts world.json English names
const ZH_TO_WORLD_NAME: Record<string, string> = {
  中国: 'China',
  中国香港: 'China',
  中国台湾: 'China',
  美国: 'United States of America',
  英国: 'United Kingdom',
  日本: 'Japan',
  韩国: 'South Korea',
  法国: 'France',
  德国: 'Germany',
  意大利: 'Italy',
  西班牙: 'Spain',
  俄罗斯: 'Russia',
  苏联: 'Russia',
  加拿大: 'Canada',
  澳大利亚: 'Australia',
  新西兰: 'New Zealand',
  印度: 'India',
  巴西: 'Brazil',
  墨西哥: 'Mexico',
  阿根廷: 'Argentina',
  智利: 'Chile',
  哥伦比亚: 'Colombia',
  秘鲁: 'Peru',
  瑞典: 'Sweden',
  挪威: 'Norway',
  丹麦: 'Denmark',
  芬兰: 'Finland',
  荷兰: 'Netherlands',
  比利时: 'Belgium',
  瑞士: 'Switzerland',
  奥地利: 'Austria',
  波兰: 'Poland',
  捷克: 'Czechia',
  爱尔兰: 'Ireland',
  葡萄牙: 'Portugal',
  希腊: 'Greece',
  土耳其: 'Turkey',
  伊朗: 'Iran',
  以色列: 'Israel',
  泰国: 'Thailand',
  越南: 'Vietnam',
  新加坡: 'Singapore',
  马来西亚: 'Malaysia',
  印度尼西亚: 'Indonesia',
  菲律宾: 'Philippines',
  南非: 'South Africa',
  埃及: 'Egypt',
  乌克兰: 'Ukraine',
};

const BAR_COLORS = ['#b45309', '#d97706', '#ea580c', '#0284c7', '#059669', '#7c3aed', '#db2777'];

interface MediaSummaryProps {
  records: EventRecord[];
}

export function MediaSummary({ records }: MediaSummaryProps) {
  const navigate = useNavigate();
  const [catFilter, setCatFilter] = useState<'all' | MediaCategory>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [worldLoaded, setWorldLoaded] = useState(false);
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapChartRef = useRef<echarts.ECharts | null>(null);

  const allMediaRecords = useMemo(
    () =>
      records
        .filter((r) => r.parent_tag === '书影音模式')
        .sort((a, b) => (b.dateStr || '').localeCompare(a.dateStr || '')),
    [records],
  );

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    allMediaRecords.forEach((r) => {
      const y = (r.dateStr || '').slice(0, 4);
      if (y) set.add(y);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allMediaRecords]);

  const filtered = useMemo(() => {
    return allMediaRecords.filter((r) => {
      const ex = r.extra_data as MediaMetadata | undefined;
      if (catFilter !== 'all' && (ex?.category || 'book') !== catFilter) return false;
      if (yearFilter !== 'all' && !(r.dateStr || '').startsWith(yearFilter)) return false;
      return true;
    });
  }, [allMediaRecords, catFilter, yearFilter]);

  const stats = useMemo(() => {
    const regionCounts = new Map<string, number>();
    const worldCounts = new Map<string, number>();
    const origLangCounts = new Map<string, number>();
    const readLangCounts = new Map<string, number>();
    const genreCounts = new Map<string, number>();
    const decadeCounts = new Map<string, number>();
    const creatorMap = new Map<string, { name: string; count: number }>();

    let scoreSum = 0;
    let scoreCount = 0;
    let cinemaCount = 0;
    let homeCount = 0;

    for (const r of filtered) {
      const ex = r.extra_data as MediaMetadata | undefined;
      if (!ex) continue;

      if (ex.score && ex.score > 0) {
        scoreSum += ex.score;
        scoreCount += 1;
      }
      if (ex.category === 'movie') {
        if (ex.watchMode === 'cinema') cinemaCount += 1;
        else if (ex.watchMode === 'home') homeCount += 1;
      }

      for (const reg of ex.regions || []) {
        regionCounts.set(reg, (regionCounts.get(reg) || 0) + 1);
        const en = ZH_TO_WORLD_NAME[reg];
        if (en) worldCounts.set(en, (worldCounts.get(en) || 0) + 1);
      }

      if (ex.originalLanguage) {
        origLangCounts.set(ex.originalLanguage, (origLangCounts.get(ex.originalLanguage) || 0) + 1);
      }
      if (ex.category === 'book' && ex.readingLanguage) {
        readLangCounts.set(ex.readingLanguage, (readLangCounts.get(ex.readingLanguage) || 0) + 1);
      }

      for (const g of ex.genres || []) {
        genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      }

      if (ex.year) {
        const decade =
          ex.year >= 2020
            ? '2020s'
            : ex.year >= 2010
              ? '2010s'
              : ex.year >= 2000
                ? '2000s'
                : ex.year >= 1990
                  ? '1990s'
                  : '更早经典';
        decadeCounts.set(decade, (decadeCounts.get(decade) || 0) + 1);
      }

      for (const c of normalizeCreatorList(ex.creators)) {
        const key = (c.canonicalId || c.name).toLowerCase();
        const prev = creatorMap.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          creatorMap.set(key, { name: c.name, count: 1 });
        }
      }
    }

    const toSorted = (m: Map<string, number>) =>
      Array.from(m.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);

    const topWorks = [...filtered]
      .filter((r) => ((r.extra_data as MediaMetadata | undefined)?.score || 0) > 0)
      .sort(
        (a, b) =>
          ((b.extra_data as MediaMetadata)?.score || 0) -
          ((a.extra_data as MediaMetadata)?.score || 0),
      )
      .slice(0, 5);

    const covers = filtered.filter((r) => !!(r.extra_data as MediaMetadata | undefined)?.coverUrl);

    return {
      total: filtered.length,
      avgScore: scoreCount > 0 ? (scoreSum / scoreCount).toFixed(1) : '—',
      regions: toSorted(regionCounts),
      worldData: Array.from(worldCounts.entries()).map(([name, value]) => ({ name, value })),
      origLanguages: toSorted(origLangCounts),
      readLanguages: toSorted(readLangCounts),
      genres: toSorted(genreCounts).slice(0, 8),
      decades: ['2020s', '2010s', '2000s', '1990s', '更早经典']
        .map((name) => ({ name, count: decadeCounts.get(name) || 0 }))
        .filter((d) => d.count > 0),
      creators: Array.from(creatorMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      cinemaCount,
      homeCount,
      topWorks,
      covers,
    };
  }, [filtered]);

  // Load ECharts world map once
  useEffect(() => {
    if (echarts.getMap('world')) {
      setWorldLoaded(true);
      return;
    }
    fetch('/maps/world.json')
      .then((r) => r.json())
      .then((data) => {
        echarts.registerMap('world', data);
        setWorldLoaded(true);
      })
      .catch(() => {});
  }, []);

  // Render world map
  useEffect(() => {
    if (!worldLoaded || !mapElRef.current) return;
    if (!mapChartRef.current) {
      mapChartRef.current = echarts.init(mapElRef.current);
    }
    const maxVal = Math.max(1, ...stats.worldData.map((d) => d.value));
    mapChartRef.current.setOption({
      tooltip: {
        trigger: 'item',
        formatter: (params: any) =>
          params.value ? `${params.name}: ${params.value} 部` : `${params.name}: 0`,
      },
      visualMap: {
        show: false,
        min: 0,
        max: maxVal,
        inRange: {
          color: ['#f1f5f9', '#fde68a', '#f59e0b', '#b45309'],
        },
      },
      series: [
        {
          type: 'map',
          map: 'world',
          roam: false,
          emphasis: {
            label: { show: false },
            itemStyle: { areaColor: '#92400e' },
          },
          itemStyle: {
            areaColor: '#f1f5f9',
            borderColor: '#e2e8f0',
            borderWidth: 0.6,
          },
          data: stats.worldData,
        },
      ],
    });

    const onResize = () => mapChartRef.current?.resize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [worldLoaded, stats.worldData]);

  useEffect(() => {
    return () => {
      mapChartRef.current?.dispose();
      mapChartRef.current = null;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#faf9f7] text-slate-800 pb-16">
      {/* Top Bar */}
      <div className="sticky top-0 z-30 bg-[#faf9f7]/85 backdrop-blur-md border-b border-amber-200/40 px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate(-1)}
              className="p-2 rounded-full hover:bg-amber-100/60 text-slate-600 transition-colors"
            >
              <ArrowLeft size={19} />
            </button>
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-amber-700 text-white grid place-items-center shadow-sm">
                <Glasses size={17} />
              </span>
              <h1 className="text-lg font-black tracking-tight text-slate-800">书影音总结</h1>
            </div>
          </div>

          {availableYears.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto">
              <button
                onClick={() => setYearFilter('all')}
                className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors ${
                  yearFilter === 'all'
                    ? 'bg-amber-700 text-white'
                    : 'bg-white text-slate-500 border border-slate-200/80'
                }`}
              >
                全部
              </button>
              {availableYears.map((y) => (
                <button
                  key={y}
                  onClick={() => setYearFilter(y)}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors ${
                    yearFilter === y
                      ? 'bg-amber-700 text-white'
                      : 'bg-white text-slate-500 border border-slate-200/80'
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setCatFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
              catFilter === 'all'
                ? 'bg-amber-700 text-white border-amber-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200/80 hover:border-amber-300'
            }`}
          >
            全部 ({allMediaRecords.length})
          </button>
          {MEDIA_CATEGORIES.map((c) => {
            const Icon = c.icon;
            const active = catFilter === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setCatFilter(c.id)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  active
                    ? 'bg-amber-700 text-white border-amber-700 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200/80 hover:border-amber-300'
                }`}
              >
                <Icon size={12} />
                {c.label}
              </button>
            );
          })}
        </div>

        {/* 2x2 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-white border border-slate-200/70 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
              <Layers size={14} className="text-amber-700" />
              累计记录
            </div>
            <div className="mt-2 text-2xl font-black text-slate-800">
              {stats.total} <span className="text-xs font-bold text-slate-400">部</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200/70 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
              <Globe size={14} className="text-sky-600" />
              文化版图
            </div>
            <div className="mt-2 text-2xl font-black text-slate-800">
              {stats.regions.length} <span className="text-xs font-bold text-slate-400">个国家/地区</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200/70 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
              <Star size={14} className="text-amber-500 fill-amber-500" />
              平均评分
            </div>
            <div className="mt-2 text-2xl font-black text-slate-800">
              {stats.avgScore} <span className="text-xs font-bold text-slate-400">/ 5.0</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-700 to-amber-600 text-white shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-100">
              <Film size={14} />
              {catFilter === 'book' ? '原著语种' : '影院观影'}
            </div>
            <div className="mt-2 text-2xl font-black">
              {catFilter === 'book' ? stats.origLanguages.length : stats.cinemaCount}{' '}
              <span className="text-xs font-bold text-amber-100">
                {catFilter === 'book' ? '种语言' : `场 (家看 ${stats.homeCount})`}
              </span>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 rounded-3xl bg-white border border-slate-200/70 text-center space-y-2">
            <Glasses size={32} className="mx-auto text-amber-700/35" />
            <p className="text-sm font-bold text-slate-500">当前筛选下还没有书影音记录</p>
            <p className="text-xs text-slate-400">点击底部 + 号切换到「书影音」开始记录你的第一部作品吧</p>
          </div>
        ) : (
          <>
            {/* 1. 瀑布流封面墙 */}
            {stats.covers.length > 0 && (
              <div className="p-5 rounded-3xl bg-white border border-slate-200/70 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                    <Sparkles size={15} className="text-amber-600" />
                    瀑布流封面墙
                  </h2>
                  <span className="text-xs font-bold text-slate-400">{stats.covers.length} 张封面</span>
                </div>
                <div className="columns-3 sm:columns-5 gap-2.5 space-y-2.5">
                  {stats.covers.map((r) => {
                    const ex = r.extra_data as MediaMetadata;
                    return (
                      <div
                        key={r.id}
                        className="break-inside-avoid relative rounded-xl overflow-hidden border border-slate-200/60 shadow-sm bg-slate-50 group"
                      >
                        <img
                          src={getCoverProxyUrl(ex.coverUrl)}
                          alt={r.title}
                          loading="lazy"
                          className="w-full h-auto block object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-2 pt-5 opacity-95">
                          <div className="text-[11px] font-bold text-white truncate">{r.title}</div>
                          {ex.score ? (
                            <div className="text-[10px] font-bold text-amber-300">★ {ex.score.toFixed(1)}</div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. 国家/地区世界地图 + 语言分布 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 p-5 rounded-3xl bg-white border border-slate-200/70 shadow-sm space-y-3">
                <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Globe size={15} className="text-amber-700" />
                  国家/地区文化版图
                </h2>
                <div ref={mapElRef} className="w-full h-[240px]" />
                {stats.regions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {stats.regions.map((reg) => (
                      <span
                        key={reg.name}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200/60"
                      >
                        {reg.name} {reg.count}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 p-5 rounded-3xl bg-white border border-slate-200/70 shadow-sm space-y-4">
                <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Languages size={15} className="text-amber-700" />
                  语言分布
                </h2>
                {stats.origLanguages.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-bold text-slate-400">原著 / 原声语言</div>
                    {stats.origLanguages.slice(0, 6).map((item, idx) => {
                      const pct = Math.round((item.count / Math.max(1, stats.total)) * 100);
                      return (
                        <div key={item.name} className="space-y-1">
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-slate-700">{item.name}</span>
                            <span className="text-slate-400">
                              {item.count} 部 · {pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">暂无语言统计数据</p>
                )}

                {stats.readLanguages.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-bold text-slate-400">图书阅读语言</div>
                    <div className="flex flex-wrap gap-1.5">
                      {stats.readLanguages.map((l) => (
                        <span
                          key={l.name}
                          className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200/60"
                        >
                          {l.name} · {l.count} 本
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 3. 题材构成 + 最爱创作者 + 年代分布 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {stats.genres.length > 0 && (
                <div className="p-5 rounded-3xl bg-white border border-slate-200/70 shadow-sm space-y-3">
                  <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                    <Layers size={15} className="text-amber-700" />
                    题材与流派构成
                  </h2>
                  <div className="space-y-2.5">
                    {stats.genres.map((g, idx) => {
                      const maxG = stats.genres[0]?.count || 1;
                      const pct = Math.round((g.count / maxG) * 100);
                      return (
                        <div key={g.name} className="space-y-1">
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-slate-700">
                              {idx + 1}. {g.name}
                            </span>
                            <span className="text-slate-400">{g.count} 部</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-4">
                {stats.creators.length > 0 && (
                  <div className="p-5 rounded-3xl bg-white border border-slate-200/70 shadow-sm space-y-3">
                    <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                      <Users size={15} className="text-amber-700" />
                      最常相遇的创作者
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {stats.creators.map((c, idx) => (
                        <span
                          key={c.name}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                            idx === 0
                              ? 'bg-amber-700 text-white border-amber-700'
                              : 'bg-amber-50/70 text-amber-900 border-amber-200/70'
                          }`}
                        >
                          <span>{c.name}</span>
                          <span className="opacity-75">{c.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {stats.decades.length > 0 && (
                  <div className="p-5 rounded-3xl bg-white border border-slate-200/70 shadow-sm space-y-2.5">
                    <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                      <Calendar size={15} className="text-amber-700" />
                      作品年代分布
                    </h2>
                    {stats.decades.map((d, idx) => {
                      const pct = Math.round((d.count / Math.max(1, stats.total)) * 100);
                      return (
                        <div key={d.name} className="flex items-center gap-3 text-xs font-bold">
                          <span className="w-16 text-slate-600 shrink-0">{d.name}</span>
                          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                            />
                          </div>
                          <span className="w-10 text-right text-slate-400">{d.count}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 4. 最爱作品 TOP 5 */}
            {stats.topWorks.length > 0 && (
              <div className="p-5 rounded-3xl bg-white border border-slate-200/70 shadow-sm space-y-3">
                <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Star size={15} className="text-amber-500 fill-amber-500" />
                  最爱作品 · TOP 5
                </h2>
                <div className="divide-y divide-slate-100">
                  {stats.topWorks.map((r, idx) => {
                    const ex = r.extra_data as MediaMetadata;
                    const catMeta = getMediaCategoryMeta(ex.category);
                    const creators = normalizeCreatorList(ex.creators)
                      .map((c) => c.name)
                      .join(' / ');
                    return (
                      <div key={r.id} className="py-2.5 flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-xs font-black grid place-items-center shrink-0">
                          {idx + 1}
                        </span>
                        {ex.coverUrl && (
                          <img
                            src={getCoverProxyUrl(ex.coverUrl)}
                            alt={r.title}
                            className="w-9 h-12 rounded-md object-cover shrink-0 border border-slate-200/60"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-800 truncate">{r.title}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {[catMeta.label, creators, ex.year].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-black text-amber-600">
                            ★ {(ex.score || 0).toFixed(1)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
