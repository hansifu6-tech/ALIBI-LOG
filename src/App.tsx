import { useState, useEffect, useMemo } from 'react';
import { Calendar as CalendarView } from './components/Calendar';
import { TimelineView } from './components/TimelineView';
import { RecordModal } from './components/RecordModal';
import { AuthView } from './components/AuthView';
import { useSupabaseData } from './hooks/useSupabaseData';
import { supabase } from './supabase';
import './journal.css'
import { Bookmark, Sparkles, House, Heart, LogOut, User as UserIcon, LayoutGrid, List, Table2, X, Moon, Sun, ArrowUp, Settings, Plus, Filter, Utensils, Theater, CalendarCheck, ChevronDown, ChartNoAxesCombined, Palmtree } from 'lucide-react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { InvitePage } from './components/InvitePage';
import { TheaterSummary } from './components/TheaterSummary';
import { FoodSummary } from './components/FoodSummary';
import { FunctionHub } from './components/FunctionHub';
import { GlobalFilter } from './components/GlobalFilter';
import { TravelSummary } from './components/TravelSummary';
import { TableView } from './components/TableView';
import type { CalendarRecord, EventRecord } from './types';

// ── Inline component (avoids external file import issue on Vercel) ────
function ImageLightbox({ imageUrl, onClose }: { imageUrl: string; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center transition-opacity duration-500 cursor-zoom-out"
      onClick={onClose}
    >
      <button
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        className="absolute top-6 right-6 p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all z-[110] active:scale-90"
      >
        <X size={28} />
      </button>
      <div className="relative max-w-[95vw] max-h-[90vh] flex items-center justify-center transition-all duration-500 pointer-events-none">
        <img
          src={imageUrl}
          alt="Preview"
          className="max-w-full max-h-full object-contain shadow-[0_20px_50px_rgba(0,0,0,0.5)] rounded-lg pointer-events-auto transition-transform hover:scale-[1.01]"
        />
      </div>
    </div>
  );
}

function App() {
  const location = useLocation();
  const navigate = useNavigate();

  // ── Supabase Auth state ─────────────────────────────────────────────
  const [userId, setUserId]       = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    // 1. Get current session immediately (avoids flicker on refresh)
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUserId(session?.user?.id ?? null);
      setUserEmail(session?.user?.email ?? null);
      setAuthLoading(false);
    });

    // 2. Subscribe to auth state changes (login / logout / token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
      setUserEmail(session?.user?.email ?? null);
      // Don't re-set authLoading here — it's already false after the getSession call
    });

    return () => subscription.unsubscribe();
  }, []);

  // ── Data hook (unchanged — uses userId string) ──────────────────────
  const {
    records, tags, allAvailableTags,
    addRecord, updateRecord, deleteRecord, addTag, deleteTag, renameTag, ensureTheaterTags,
  } = useSupabaseData(userId);

  // ── UI state ────────────────────────────────────────────────────────
  const [isModalOpen, setIsModalOpen]         = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [selectedDate, setSelectedDate]       = useState<Date | null>(null);
  const [editingRecord, setEditingRecord]     = useState<{ record: CalendarRecord; dateStr: string } | null>(null);
  const [viewMode, setViewMode]               = useState<'calendar' | 'timeline' | 'table'>('calendar');
  const [selectedFunctionIds, setSelectedFunctionIds] = useState<string[]>([]);
  const [selectedSubTagIds, setSelectedSubTagIds] = useState<string[]>([]);
  const [previewImage, setPreviewImage]       = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop]     = useState(false);
  const [isFunctionHubOpen, setIsFunctionHubOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen]           = useState(false);
  const [panel,setPanel] = useState<'account'|'reports'|'collection'|null>(null);
  
  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || (document.body?.scrollTop || 0);
      setShowScrollTop(scrollPos > 200);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);
  
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const savedTheme = localStorage.getItem('alibi_theme');
    if (savedTheme) {
      return savedTheme as 'light' | 'dark';
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    localStorage.setItem('alibi_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // -- Rainbow Border Toggle --
  const [showRainbowBorder, setShowRainbowBorder] = useState<boolean>(() => {
    const saved = localStorage.getItem('alibi_show_rainbow_border');
    return saved !== null ? saved === 'true' : true;
  });

  useEffect(() => {
    localStorage.setItem('alibi_show_rainbow_border', showRainbowBorder.toString());
  }, [showRainbowBorder]);

  // -- Theater Mode Global Toggle --
  const [isTheaterMode, setIsTheaterMode] = useState<boolean>(() => {
    return localStorage.getItem('alibi_theater_mode') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('alibi_theater_mode', isTheaterMode.toString());
  }, [isTheaterMode]);

  // -- Habit Mode Global Toggle --
  const [isHabitMode, setIsHabitMode] = useState<boolean>(() => {
    return localStorage.getItem('alibi_habit_mode') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('alibi_habit_mode', isHabitMode.toString());
  }, [isHabitMode]);

  // -- Food Mode Global Toggle --
  const [isFoodMode, setIsFoodMode] = useState<boolean>(() => {
    return localStorage.getItem('alibi_food_mode') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('alibi_food_mode', isFoodMode.toString());
  }, [isFoodMode]);

  // -- Travel Mode Global Toggle --
  const [isTravelMode, setIsTravelMode] = useState<boolean>(() => {
    return localStorage.getItem('alibi_travel_mode') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('alibi_travel_mode', isTravelMode.toString());
  }, [isTravelMode]);

  // -- Automated Tag Completion for Theater Mode --
  useEffect(() => {
    if (isTheaterMode && userId) {
      ensureTheaterTags();
    }
  }, [isTheaterMode, userId, ensureTheaterTags]);

  // -- Filter Cleanup on Mode Toggle --
  useEffect(() => {
    if (!isTheaterMode) {
      const theaterParent = allAvailableTags.find(t => t.tag_type === 'function' && t.name === '演出模式');
      if (theaterParent) {
        setSelectedFunctionIds(prev => prev.filter(id => id !== theaterParent.id));
      }
      const theaterSubTags = allAvailableTags.filter(t => t.tag_type === 'theatre').map(t => t.id);
      setSelectedSubTagIds(prev => prev.filter(id => !theaterSubTags.includes(id)));
    }
  }, [isTheaterMode, allAvailableTags]);

  useEffect(() => {
    if (isFoodMode) {
      // Auto-add food parent + sub-tags to filter when mode is enabled (if filters are active)
      const foodParent = allAvailableTags.find(t => t.tag_type === 'function' && t.name === '美食模式');
      if (foodParent && (selectedFunctionIds.length > 0 || selectedSubTagIds.length > 0)) {
        setSelectedFunctionIds(prev => prev.includes(foodParent.id) ? prev : [...prev, foodParent.id]);
        const foodSubTags = allAvailableTags.filter(t => t.tag_type === 'food').map(t => t.id);
        setSelectedSubTagIds(prev => [...new Set([...prev, ...foodSubTags])]);
      }
    } else {
      const foodParent = allAvailableTags.find(t => t.tag_type === 'function' && t.name === '美食模式');
      if (foodParent) {
        setSelectedFunctionIds(prev => prev.filter(id => id !== foodParent.id));
      }
      const foodSubTags = allAvailableTags.filter(t => t.tag_type === 'food').map(t => t.id);
      setSelectedSubTagIds(prev => prev.filter(id => !foodSubTags.includes(id)));
    }
  }, [isFoodMode, allAvailableTags]);

  // -- Travel Mode Filter Cleanup --
  useEffect(() => {
    if (!isTravelMode) {
      const travelParent = allAvailableTags.find(t => t.tag_type === 'function' && t.name === '旅行模式');
      if (travelParent) {
        setSelectedFunctionIds(prev => prev.filter(id => id !== travelParent.id));
      }
      const travelSubTags = allAvailableTags.filter(t => t.tag_type === 'travel').map(t => t.id);
      setSelectedSubTagIds(prev => prev.filter(id => !travelSubTags.includes(id)));
    }
  }, [isTravelMode, allAvailableTags]);

  // Phase 159: Removed the Initialize Filter State useEffect that defaulted to "Select All".

  // -- Master Record Filtering Logic (Phase 164: Feature Toggle Safety Gates) --
  const filteredRecords = useMemo(() => {
    // 1. Module Level Gatekeeping (Safety Gates)
    // If a feature is disabled in Lab, hide ALL its records immediately.
    const gatedRecords = records.filter(record => {
      if (record.type === 'daily' && !isHabitMode) return false;
      if (record.type === 'special') {
        const ev = record as EventRecord;
        if (ev.parent_tag === '演出模式' && !isTheaterMode) return false;
        if (ev.parent_tag === '美食模式' && !isFoodMode) return false;
        if (ev.parent_tag === '旅行模式' && !isTravelMode) return false;
      }
      return true;
    });
    
    const selectedFull = [...selectedFunctionIds, ...selectedSubTagIds];
    
    // 2. Empty-Status All-Visible (Phase 159): If no filters are selected, show ALL (remaining) records
    if (selectedFull.length === 0) return gatedRecords;

    // 3. Prepare selection buckets
    const activeParents = new Set(
      selectedFunctionIds
        .map(id => allAvailableTags.find(t => t.id === id)?.name || "")
        .filter(Boolean)
    );

    // Phase 210: Separate general (global) tags from mode-specific sub-tags
    const selectedGeneralTagNames = new Set<string>();
    const subsByCategory = new Map<string, Set<string>>();
    selectedSubTagIds.forEach(id => {
      const tag = allAvailableTags.find(t => t.id === id);
      if (!tag) return;

      if (tag.tag_type === 'general') {
        selectedGeneralTagNames.add(tag.name.toLowerCase().trim());
        return;
      }

      let category = '普通模式';
      if (tag.tag_type === 'theatre') category = '演出模式';
      if (tag.tag_type === 'food') category = '美食模式';
      if (tag.tag_type === 'travel') category = '旅行模式';
      
      if (!subsByCategory.has(category)) subsByCategory.set(category, new Set());
      subsByCategory.get(category)!.add(tag.name.toLowerCase().trim());
    });

    const hasGeneralFilter = selectedGeneralTagNames.size > 0;
    const hasModeFilter = activeParents.size > 0 || subsByCategory.size > 0;

    // Pre-build Set of record IDs linked to travel records (O(n) instead of O(n²))
    const travelLinkedIds = new Set<string>();
    if (activeParents.has('旅行模式')) {
      gatedRecords.forEach(r => {
        if (r.type !== 'special') return;
        const ev = r as EventRecord;
        if (ev.parent_tag !== '旅行模式') return;
        const linked = (ev.extra_data as any)?.linkedRecordIds as string[] | undefined;
        linked?.forEach(id => travelLinkedIds.add(id));
      });
    }

    const result = gatedRecords.filter(record => {
      // Habits are currently exempt from tag filtering but passed the safety gate above
      if (record.type === 'daily') return true;

      const event = record as EventRecord;
      const pTag = event.parent_tag || "";
      const recordNames = (event.tag_names || []).map(n => String(n).toLowerCase().trim());

      // Phase 210: If ONLY general tags are selected (no mode parents/sub-tags),
      // show records across ALL modes that have the global tag.
      if (hasGeneralFilter && !hasModeFilter) {
        return recordNames.some(n => selectedGeneralTagNames.has(n));
      }

      // If both general and mode filters are active, record must match general tag
      if (hasGeneralFilter) {
        if (!recordNames.some(n => selectedGeneralTagNames.has(n))) return false;
      }

      // Rule: If any parent mode is selected, ignore records that don't belong to an active mode
      // EXCEPT: when travel mode is selected, also include records linked to a travel record
      if (activeParents.size > 0 && !activeParents.has(pTag)) {
        if (activeParents.has('旅行模式') && travelLinkedIds.has(event.id)) {
          // This record is linked to a travel record — keep it
        } else {
          return false;
        }
      }

      // Rule: If a category has sub-tags selected, the record must match at least one (Strict Match)
      const categorySubs = subsByCategory.get(pTag);
      if (categorySubs && categorySubs.size > 0) {
        return recordNames.some(n => categorySubs.has(n));
      }

      return true;
    });

    return result;
  }, [records, selectedFunctionIds, selectedSubTagIds, allAvailableTags, isTheaterMode, isHabitMode, isFoodMode, isTravelMode]);

  const handleOpenModal = (date: Date | null, recordToEdit?: { record: CalendarRecord; dateStr: string }) => {
    setSelectedDate(date);
    setEditingRecord(recordToEdit || null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedDate(null);
    setEditingRecord(null);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  // ── Public routes (no auth required) ─────────────────────────────────
  if (location.pathname === '/invite') {
    return <InvitePage />;
  }

  // ── Loading spinner ──────────────────────────────────────────────────
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // ── Auth gate ────────────────────────────────────────────────────────
  if (!userId) {
    return <AuthView />;
  }

  return (
      <Routes>
        <Route path="/theater-summary" element={<TheaterSummary records={records.filter(r => r.type === 'special') as EventRecord[]} tags={tags} />} />
        <Route path="/food-summary" element={<FoodSummary records={records.filter(r => r.type === 'special') as EventRecord[]} tags={tags} />} />
        <Route path="/travel-summary" element={<TravelSummary records={records.filter(r => r.type === 'special') as EventRecord[]} tags={tags} isTheaterMode={isTheaterMode} isFoodMode={isFoodMode} allRecords={records} />} />
        <Route path="/" element={
          <div className="min-h-screen bg-[var(--bg-color)] text-[var(--text-color)] transition-colors duration-300 relative overflow-x-clip">
            <header className="fixed inset-x-0 top-0 z-[55] flex h-14 md:h-18 items-center justify-between px-3 md:px-7 bg-[var(--bg-color)] border-b border-slate-400/10">
              <div className="flex items-center gap-3">
                <span className="hidden lg:block text-xs tracking-[.18em] font-black text-indigo-500">ALIBI LOG</span>
                <button className="flex items-center gap-2 font-bold text-sm" onClick={() => setPanel('account')}>
                  <House className="text-indigo-500" size={17}/>我的空间<ChevronDown size={14}/>
                </button>
              </div>
              <div className="view-tabs ml-auto flex items-center gap-1 md:absolute md:left-[36%] lg:left-1/2 md:-translate-x-1/2">
                {([['calendar','日历',LayoutGrid],['timeline','时间轴',List],['table','表格',Table2]] as const).map(([id,label,Icon]) =>
                  <button key={id} title={label} aria-label={label} aria-pressed={viewMode===id}
                    onClick={() => setViewMode(id)}
                    className="flex items-center justify-center gap-2 size-9 lg:w-auto lg:px-4 rounded-xl text-sm text-slate-500 dark:text-slate-400 aria-pressed:bg-slate-900 aria-pressed:text-white dark:aria-pressed:bg-indigo-600">
                    <Icon size={17}/><span className="hidden lg:inline">{label}</span>
                  </button>)}
              </div>
              <button aria-label="筛选" className="md:hidden size-9 ml-1 grid place-items-center rounded-xl text-slate-500 dark:text-slate-300 aria-pressed:bg-indigo-100 aria-pressed:text-indigo-600" onClick={()=>setIsFilterOpen(true)}
                aria-pressed={(selectedFunctionIds.length + selectedSubTagIds.length) < allAvailableTags.length}><Filter size={18}/></button>
            </header>
            <nav aria-label="常用操作" className="journal-nav fixed z-[56] bottom-0 inset-x-0 flex items-center justify-around border-t border-slate-400/15 bg-[var(--bg-color)] pt-1 pb-[max(6px,env(safe-area-inset-bottom))] md:inset-auto md:top-0 md:right-5 md:h-18 md:p-0 md:gap-0 lg:gap-3 md:border-none">
              <button className="md:hidden flex flex-col items-center gap-1 text-xs p-2 text-indigo-500" onClick={() => {setViewMode('calendar'); window.scrollTo({top:0,behavior:'smooth'})}}>
                <CalendarCheck size={20}/>日历
              </button>
              <button title="筛选" aria-label="筛选" className="hidden md:flex flex-col md:flex-row items-center gap-1 text-xs p-2 aria-pressed:text-indigo-500" onClick={() => setIsFilterOpen(true)}
                aria-pressed={(selectedFunctionIds.length + selectedSubTagIds.length) < allAvailableTags.length}><Filter size={19}/>筛选</button>
              <button className="flex flex-col md:flex-row items-center gap-1 text-xs p-2" onClick={()=>setPanel('collection')}><Bookmark size={20}/>收藏</button>
              <button aria-label="添加记录" className="size-12 md:size-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-white grid place-items-center shadow-md active:scale-95" onClick={() => handleOpenModal(new Date())}><Plus size={23}/></button>
              <button className="flex flex-col md:flex-row items-center gap-1 text-xs p-2" onClick={() => setPanel('reports')}><ChartNoAxesCombined size={20}/>回忆</button>
              <button className="flex flex-col md:flex-row items-center gap-1 text-xs p-2" onClick={() => setPanel('account')}><UserIcon size={20}/>我的</button>
            </nav>
            {panel && <dialog ref={el => {if(el && !el.open) el.showModal()}} aria-label={panel==='reports'?'回忆':panel==='collection'?'收藏':'我的'}
              onCancel={() => setPanel(null)} onClick={e=>{if(e.target===e.currentTarget)setPanel(null)}}
              className="journal-panel m-auto w-[min(90vw,380px)] rounded-[30px] bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl backdrop:bg-slate-900/35 backdrop:backdrop-blur-sm">
              <div className="p-6 space-y-4" onClick={e => e.stopPropagation()}>
                <div className="flex items-center gap-3 text-xl font-black">
                  <span className="grid place-items-center size-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-400 text-white shadow-md shadow-indigo-400/20">
                    {panel==='reports'?<Sparkles size={21}/>:panel==='collection'?<Bookmark size={21}/>:<Heart size={21}/>}
                  </span>
                  {panel==='reports'?'回忆':panel==='collection'?'我的收藏':'我的空间'}
                  <button aria-label="关闭" onClick={()=>setPanel(null)} className="ml-auto rounded-full bg-slate-400/10 text-slate-500 p-2"><X size={18}/></button>
                </div>
                <div className="journal-options grid gap-2.5 text-sm font-bold">
                {panel==='collection' ? <div className="text-center rounded-2xl bg-amber-400/10 p-5">
                  <Bookmark className="mx-auto mb-3 text-amber-500" size={28}/>
                  <p>收藏夹正在开发中</p>
                  <p className="mt-2 text-xs font-normal leading-5 text-slate-500 dark:text-slate-300">这里将收纳你挑选的餐厅、菜品和活动。<br/>日历记录不会自动加入收藏。</p>
                </div> : <div className="contents"
                  onClick={e=>{if((e.target as Element).closest('button')) setPanel(null)}}>
                  {panel==='reports' ? <>
                    {isHabitMode && <button data-tone="blue" onClick={()=>{setViewMode('calendar');setIsShareModalOpen(true)}}><CalendarCheck className="text-blue-500"/>打卡海报</button>}
                    {isTheaterMode && <button data-tone="purple" onClick={()=>navigate('/theater-summary')}><Theater className="text-purple-500"/>观演总结</button>}
                    {isFoodMode && <button data-tone="orange" onClick={()=>navigate('/food-summary')}><Utensils className="text-orange-500"/>美食总结</button>}
                    {isTravelMode && <button data-tone="green" onClick={()=>navigate('/travel-summary')}><Palmtree className="text-emerald-500"/>旅行总结</button>}
                    {!(isHabitMode||isTheaterMode||isFoodMode||isTravelMode) && <button onClick={()=>setIsFunctionHubOpen(true)}>开启记录模式以查看总结</button>}
                  </> : <>
                    <p className="truncate text-slate-500 pb-3 border-b border-slate-400/20">{userEmail}</p>
                    <button data-tone="blue" onClick={()=>setIsFunctionHubOpen(true)}><Settings size={18}/>记录模式与设置</button>
                    <button data-tone="purple" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}{theme==='dark'?'切换浅色模式':'切换深色模式'}</button>
                    {showScrollTop && <button data-tone="green" onClick={()=>window.scrollTo({top:0,behavior:'smooth'})}><ArrowUp size={18}/>回到顶部</button>}
                    <button data-tone="rose" className="text-red-500" onClick={handleSignOut}><LogOut size={18}/>退出登录</button>
                  </>}
                </div>}
                </div>
              </div>
            </dialog>}
            {/* Main Content Area */}
            <div className="pt-14 md:pt-18 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
              <GlobalFilter 
                tags={allAvailableTags}
                selectedFunctionIds={selectedFunctionIds}
                setSelectedFunctionIds={setSelectedFunctionIds}
                selectedSubTagIds={selectedSubTagIds}
                setSelectedSubTagIds={setSelectedSubTagIds}
                isOpen={isFilterOpen}
                onClose={() => setIsFilterOpen(false)}
                isTheaterMode={isTheaterMode}
                isHabitMode={isHabitMode}
                isFoodMode={isFoodMode}
                isTravelMode={isTravelMode}
              />
              {viewMode === 'calendar' ? (
                <CalendarView
                  onOpenModal={handleOpenModal}
                  records={filteredRecords}
                  tags={tags}
                  onUpdateRecord={updateRecord}
                  hideAllSpecialEvents={false}
                  isShareModalOpen={isShareModalOpen}
                  onCloseShareModal={() => setIsShareModalOpen(false)}
                  showRainbowBorder={showRainbowBorder}
                  isHabitMode={isHabitMode}
                />
              ) : viewMode === 'timeline' ? (
                <TimelineView
                  records={filteredRecords.filter((r: CalendarRecord) => r.type === 'special') as EventRecord[]}
                  onEditRecord={(record, dateStr) => handleOpenModal(null, { record, dateStr })}
                  onPreviewImage={setPreviewImage}
                  hideAllSpecialEvents={false}
                  isTheaterMode={isTheaterMode}
                />
              ) : (
                <TableView
                  records={filteredRecords}
                  isTheaterMode={isTheaterMode}
                  isFoodMode={isFoodMode}
                  isTravelMode={isTravelMode}
                  onEditRecord={(record, dateStr) => handleOpenModal(null, { record, dateStr })}
                  onDeleteRecord={deleteRecord}
                />
              )}
            </div>

            {/* Bottom-Right Global Action Cluster (Phase 140) */}
            <RecordModal
              isOpen={isModalOpen}
              onClose={handleCloseModal}
              selectedDate={selectedDate}
              onAddRecord={addRecord}
              onUpdateRecord={updateRecord}
              onDeleteRecord={deleteRecord}
              editingRecord={editingRecord}
              tags={tags}
              allAvailableTags={allAvailableTags}
              onAddTag={addTag}
              onDeleteTag={deleteTag}
              onRenameTag={renameTag}
              ensureTheaterTags={ensureTheaterTags}
              isTheaterMode={isTheaterMode}
              isHabitMode={isHabitMode}
              isFoodMode={isFoodMode}
              isTravelMode={isTravelMode}
              records={records}
              onPreviewImage={setPreviewImage}
              showRainbowBorder={showRainbowBorder}
              setShowRainbowBorder={setShowRainbowBorder}
            />

            {isFunctionHubOpen && (
              <FunctionHub 
                isHabitMode={isHabitMode}
                setIsHabitMode={setIsHabitMode}
                isTheaterMode={isTheaterMode}
                setIsTheaterMode={setIsTheaterMode}
                isFoodMode={isFoodMode}
                setIsFoodMode={setIsFoodMode}
                isTravelMode={isTravelMode}
                setIsTravelMode={setIsTravelMode}
                onClose={() => setIsFunctionHubOpen(false)}
              />
            )}

            {previewImage && (
              <ImageLightbox imageUrl={previewImage} onClose={() => setPreviewImage(null)} />
            )}

            {/* Global Footer Disclaimer */}
            <div className="mt-12 pb-6 text-center px-4">
              <p className="text-[12px] text-[#bbb] dark:text-[#555] leading-relaxed">
                本站为非营利性技术实验项目。地图数据由高德提供。用户评价数据存储于受保护的私有数据库。
              </p>
            </div>
          </div>
        } />
      </Routes>
  );
}

export default App;
