import {makeSelection} from './components/spaceFilter'
import {FUNCTION_MAP} from './types'
import {useSharedJournal, isJoint} from './components/sharedJournal'
import { JournalNav } from './components/JournalNav'
import { Spaces } from './components/Spaces'
import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { Calendar as CalendarView } from './components/Calendar';
import { TimelineView } from './components/TimelineView';
import { RecordModal } from './components/RecordModal';
import { AuthView } from './components/AuthView';
import { useSupabaseData } from './hooks/useSupabaseData';
import { supabase } from './supabase';
import './journal.css'
import { Sparkles, LogOut, User as UserIcon, X, ArrowUp, Settings, Utensils, Theater, CalendarCheck, CalendarHeart, Palmtree, Glasses, Award } from 'lucide-react';
import { evaluateBadges, fetchCloudUnlockedMap, type EvaluatedBadge } from './config/badgesConfig';
import { BadgeGalleryModal } from './components/BadgeGalleryModal';
import {
  FORTUNE_CARDS,
  FORTUNE_CARD_MAP,
  type FortuneState,
  createEmptyFortuneState,
  getTodayDateStr,
  loadLocalFortuneState,
  syncFortuneStateFromCloud,
  persistFortuneState,
  performFortuneDraw,
  markFortuneSkipped,
  getDateFortuneCards,
} from './config/fortuneConfig';
import { FortuneModal } from './components/FortuneModal';
import { FortuneGalleryModal } from './components/FortuneGalleryModal';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { InvitePage } from './components/InvitePage';
import { FunctionHub } from './components/FunctionHub';
import { GlobalFilter } from './components/GlobalFilter';
import { TableView } from './components/TableView';
import type { CalendarRecord, DailyRecord, EventRecord } from './types';

const loadTheaterSummary = () => import('./components/TheaterSummary')
const loadFoodSummary = () => import('./components/FoodSummary')
const loadTravelSummary = () => import('./components/TravelSummary')
const loadMediaSummary = () => import('./components/MediaSummary')
const loadPersonalSummary = () => import('./components/PersonalSummary')
const loadHabitSummary = () => import('./components/HabitSummary')

const TheaterSummary = lazy(() => loadTheaterSummary().then(m => ({ default: m.TheaterSummary })));
const FoodSummary = lazy(() => loadFoodSummary().then(m => ({ default: m.FoodSummary })));
const TravelSummary = lazy(() => loadTravelSummary().then(m => ({ default: m.TravelSummary })));
const MediaSummary = lazy(() => loadMediaSummary().then(m => ({ default: m.MediaSummary })));
const PersonalSummary = lazy(() => loadPersonalSummary().then(m => ({ default: m.PersonalSummary })));
const HabitSummary = lazy(() => loadHabitSummary().then(m => ({ default: m.HabitSummary })));

function SummaryLoading() {
  return (
    <div className="min-h-screen bg-[var(--bg-color)] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-slate-400">
        <div className="w-9 h-9 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-bold">页面加载中…</span>
      </div>
    </div>
  );
}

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
    records: privateRecords, tags, allAvailableTags,
    addRecord, updateRecord, deleteRecord, addTag, deleteTag, renameTag, ensureTheaterTags, fetchRecords,
  } = useSupabaseData(userId);

  // ── UI state ────────────────────────────────────────────────────────
  const shared = useSharedJournal(userId,tags,privateRecords)
  const records = useMemo(()=>{
    const converted=new Set(shared.entries.map(e=>e.id))
    return [...privateRecords.filter(r=>!converted.has(r.id)&&!shared.aliases.has(r.id)).map(r=>{
      if(r.type!=='special'||!Array.isArray(r.extra_data?.linkedRecordIds))return r
      return {...r,extra_data:{...r.extra_data,linkedRecordIds:r.extra_data.linkedRecordIds.map((id:string)=>shared.aliases.get(id)??(converted.has(id)?'shared:'+id:id))}}
    }),...shared.personal]
  },[privateRecords,shared.personal,shared.entries])
  const [isModalOpen, setIsModalOpen]         = useState(false);
  const [selectedDate, setSelectedDate]       = useState<Date | null>(null);
  const [editingRecord, setEditingRecord]     = useState<{ record: CalendarRecord; dateStr: string } | null>(null);
  const [viewMode, setViewMode]               = useState<'calendar' | 'timeline' | 'table'>('calendar');
  const [selectedFunctionIds, setSelectedFunctionIds] = useState<string[]>([]);
  const [selectedSubTagIds, setSelectedSubTagIds] = useState<string[]>([]);
  const [previewImage, setPreviewImage]       = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop]     = useState(false);
  const [isFunctionHubOpen, setIsFunctionHubOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen]           = useState(false);
  const [panel,setPanel] = useState<'account'|'reports'|null>(null);
  
  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || (document.body?.scrollTop || 0);
      setShowScrollTop(scrollPos > 200);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);
  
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

  // -- Media Mode Global Toggle (default ON) --
  const [isMediaMode, setIsMediaMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('alibi_media_mode');
    return saved === null ? true : saved === 'true';
  });

  useEffect(() => {
    localStorage.setItem('alibi_media_mode', isMediaMode.toString());
  }, [isMediaMode]);

  // -- Daily Fortune Mode Global Toggle (default ON) --
  const [isFortuneMode, setIsFortuneMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('alibi_fortune_mode');
    return saved === null ? true : saved === 'true';
  });

  useEffect(() => {
    localStorage.setItem('alibi_fortune_mode', isFortuneMode.toString());
  }, [isFortuneMode]);

  const [fortuneState, setFortuneState] = useState<FortuneState>(() => createEmptyFortuneState());
  const [fortuneSynced, setFortuneSynced] = useState(false);
  const [fortuneDrawTrigger, setFortuneDrawTrigger] = useState<'login' | 'record' | null>(null);
  const [fortuneViewDate, setFortuneViewDate] = useState<string | null>(null);
  const [isFortuneGalleryOpen, setIsFortuneGalleryOpen] = useState(false);

  useEffect(() => {
    if (!userId) {
      setFortuneState(createEmptyFortuneState());
      setFortuneSynced(false);
      return;
    }
    setFortuneState(loadLocalFortuneState(userId));
    let active = true;
    syncFortuneStateFromCloud(userId).then((merged) => {
      if (!active) return;
      setFortuneState(merged);
      setFortuneSynced(true);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  // Auto-open daily login fortune once per day on personal home
  useEffect(() => {
    if (!isFortuneMode || !userId || !fortuneSynced) return;
    if (location.pathname !== '/') return;
    const today = getTodayDateStr();
    if (!fortuneState.daily[today]?.loginPrompted) {
      setFortuneDrawTrigger('login');
    }
  }, [isFortuneMode, userId, fortuneSynced, location.pathname, fortuneState.daily]);

  const handleFortuneDraw = (trigger: 'login' | 'record') => {
    const result = performFortuneDraw(fortuneState, trigger);
    setFortuneState(result.nextState);
    if (userId) void persistFortuneState(userId, result.nextState);
    return { card: result.card, isNew: result.isNew, triggeredPity: result.triggeredPity };
  };

  const handleFortuneSkip = (trigger: 'login' | 'record') => {
    const next = markFortuneSkipped(fortuneState, trigger);
    setFortuneState(next);
    if (userId) void persistFortuneState(userId, next);
  };

  const handleAddRecordWithFortune = async (record: Parameters<typeof addRecord>[0]) => {
    await addRecord(record);
    if (isFortuneMode && userId) {
      const today = getTodayDateStr();
      if (!fortuneState.daily[today]?.recordPrompted) {
        setFortuneDrawTrigger('record');
      }
    }
  };

  const fortuneIcons = useMemo(() => {
    if (!isFortuneMode) return undefined;
    const map: Record<string, string> = {};
    for (const [dateStr, entry] of Object.entries(fortuneState.daily)) {
      const lastId = entry.draws?.[entry.draws.length - 1];
      if (lastId && FORTUNE_CARD_MAP[lastId]) {
        map[dateStr] = FORTUNE_CARD_MAP[lastId].icon;
      }
    }
    return map;
  }, [isFortuneMode, fortuneState.daily]);

  // -- Commemorative Badges & Gallery --
  const [isBadgeGalleryOpen, setIsBadgeGalleryOpen] = useState(false);
  const [badgeToast, setBadgeToast] = useState<EvaluatedBadge | null>(null);
  const [badgeSyncTick, setBadgeSyncTick] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    fetchCloudUnlockedMap(userId).then((cloud) => {
      if (active && cloud) setBadgeSyncTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const badgeEvaluation = useMemo(() => {
    const map = new Map<string, EventRecord>();
    for (const r of records) {
      if (r.type === 'special') map.set(r.id, r as EventRecord);
    }
    for (const r of shared.personal) {
      map.set(r.id, r);
    }
    const sharedDates = shared.entries
      .filter((e) => isJoint(e))
      .map((e) => e.facts.dateStr || '');
    return evaluateBadges([...map.values()], userId || undefined, sharedDates);
  }, [records, shared.personal, shared.entries, userId, badgeSyncTick]);

  useEffect(() => {
    if (badgeEvaluation.newlyUnlocked.length > 0 && records.length > 0) {
      setBadgeToast(badgeEvaluation.newlyUnlocked[0]);
      const timer = setTimeout(() => setBadgeToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [badgeEvaluation.newlyUnlocked, records.length]);

  // -- Automated Tag Completion for Theater Mode --
  useEffect(() => {
    if (isTheaterMode && userId) {
      ensureTheaterTags();
    }
  }, [isTheaterMode, userId, ensureTheaterTags]);

  const filterTags=useMemo(()=>{
    const enabled=['普通模式',...(isTheaterMode?['演出模式']:[]),...(isFoodMode?['美食模式']:[]),...(isTravelMode?['旅行模式']:[]),...(isMediaMode?['书影音模式']:[])]
    for(const record of shared.personal)if(record.parent_tag&&!enabled.includes(record.parent_tag))enabled.push(record.parent_tag)
    return allAvailableTags.filter(t=>t.tag_type==='general'||enabled.some(name=>
      t.tag_type==='function'?t.name===name:t.tag_type===FUNCTION_MAP[name]))
  },[allAvailableTags,isTheaterMode,isFoodMode,isTravelMode,isMediaMode,shared.personal])
  const selection=useMemo(()=>makeSelection(filterTags,[...selectedFunctionIds,...selectedSubTagIds]),[filterTags,selectedFunctionIds,selectedSubTagIds])
  const filteredRecords = useMemo(() => {
    // 1. Module Level Gatekeeping (Safety Gates)
    // If a feature is disabled in Lab, hide ALL its records immediately.
    const gatedRecords = records.filter(record => {
      if (record.type === 'daily' && !isHabitMode) return false;
      if (record.type === 'special') {
        const ev = record as EventRecord;
        if (ev.id.startsWith('shared:')) return true;
        if (ev.parent_tag === '演出模式' && !isTheaterMode) return false;
        if (ev.parent_tag === '美食模式' && !isFoodMode) return false;
        if (ev.parent_tag === '旅行模式' && !isTravelMode) return false;
        if (ev.parent_tag === '书影音模式' && !isMediaMode) return false;
      }
      return true;
    });
    
    const selectedMediaCats = selectedSubTagIds
      .filter((id) => id.startsWith('media:'))
      .map((id) => id.slice(6));

    if(!selection.filtered && selectedMediaCats.length === 0)return gatedRecords
    return gatedRecords.filter(event=>{
      if(event.type==='daily')return true
      if(event.parent_tag==='书影音模式' && selectedMediaCats.length > 0){
        const cat = (event.extra_data as any)?.category || 'book';
        if(!selectedMediaCats.includes(cat)) return false;
      }
      if(!selection.filtered) return true;
      return selection.matches(event.parent_tag||'普通模式',(id,name)=>
        event.tagIds?.includes(id)||(!event.tagIds?.length&&event.tag_names?.includes(name)))
    })
  },[records,selection,selectedSubTagIds,isTheaterMode,isHabitMode,isFoodMode,isTravelMode,isMediaMode])

  const handleOpenModal = (date: Date | null, recordToEdit?: { record: CalendarRecord; dateStr: string }) => {
    setSelectedDate(date);
    setEditingRecord(recordToEdit || null);
    setIsModalOpen(true);
  };

  const removeRecord: typeof deleteRecord = async (id,type,content)=>{
    if(id.startsWith('shared:')) { await shared.remove(id); return }
    return deleteRecord(id,type,content)
  }
  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedDate(null);
    setEditingRecord(null);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  useEffect(() => {
    if (!userId) return;
    const prefetch = () => {
      void loadPersonalSummary();
      void loadHabitSummary();
      void loadTheaterSummary();
      void loadFoodSummary();
      void loadTravelSummary();
    };
    const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(prefetch, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = globalThis.setTimeout(prefetch, 1500);
    return () => globalThis.clearTimeout(timer);
  }, [userId]);

  // ── Public routes (no auth required) ─────────────────────────────────
  if (location.pathname === '/invite') {
    return <InvitePage />;
  }

  // ── Loading spinner ──────────────────────────────────────────────────
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 ">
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
        <Route path="/theater-summary" element={<Suspense fallback={<SummaryLoading />}><TheaterSummary records={records.filter(r => r.type === 'special') as EventRecord[]} tags={tags} /></Suspense>} />
        <Route path="/food-summary" element={<Suspense fallback={<SummaryLoading />}><FoodSummary records={records.filter(r => r.type === 'special') as EventRecord[]} tags={tags} /></Suspense>} />
        <Route path="/travel-summary" element={<Suspense fallback={<SummaryLoading />}><TravelSummary records={records.filter(r => r.type === 'special') as EventRecord[]} tags={tags} isTheaterMode={isTheaterMode} isFoodMode={isFoodMode} allRecords={records} /></Suspense>} />
        <Route path="/media-summary" element={<Suspense fallback={<SummaryLoading />}><MediaSummary records={records.filter(r => r.type === 'special') as EventRecord[]} /></Suspense>} />
        <Route path="/personal-summary" element={<Suspense fallback={<SummaryLoading />}><PersonalSummary records={records} enabled={mode=>mode==='打卡模式'?isHabitMode:mode==='美食模式'?isFoodMode:mode==='演出模式'?isTheaterMode:mode==='旅行模式'?isTravelMode:mode==='书影音模式'?isMediaMode:true} /></Suspense>} />
        <Route path="/habit-summary" element={<Suspense fallback={<SummaryLoading />}><HabitSummary records={records.filter(r => r.type === 'daily') as DailyRecord[]} /></Suspense>} />
        <Route path="/" element={
          <Spaces converted={fetchRecords} key={userId} userId={userId} view={viewMode} setView={setViewMode} journal={{
            ...shared,open:handleOpenModal,preview:setPreviewImage,
            modal:(space,enabled)=><>
            {isModalOpen && (
            <RecordModal
              key={editingRecord?.record.id || space?.id || 'personal'}
              isOpen
              sharing={{...shared,space}}
              onClose={handleCloseModal}
              selectedDate={selectedDate}
              onAddRecord={handleAddRecordWithFortune}
              onUpdateRecord={updateRecord}
              onDeleteRecord={removeRecord}
              onConverted={fetchRecords}
              editingRecord={editingRecord}
              tags={tags}
              allAvailableTags={allAvailableTags}
              onAddTag={addTag}
              onDeleteTag={deleteTag}
              onRenameTag={renameTag}
              ensureTheaterTags={ensureTheaterTags}
              isTheaterMode={space ? enabled('演出模式') : isTheaterMode}
              isHabitMode={!space && isHabitMode}
              isFoodMode={space ? enabled('美食模式') : isFoodMode}
              isTravelMode={space ? enabled('旅行模式') : isTravelMode}
              isMediaMode={space ? enabled('书影音模式') : isMediaMode}
              records={records}
              onPreviewImage={setPreviewImage}
              showRainbowBorder={showRainbowBorder}
              setShowRainbowBorder={setShowRainbowBorder}
            />
            )}
            {previewImage && (
              <ImageLightbox imageUrl={previewImage} onClose={() => setPreviewImage(null)} />
            )}
            </>
          }}>{(openSpaces,openFavorites)=>(
          <div className="min-h-screen bg-[var(--bg-color)] text-[var(--text-color)] transition-colors duration-300 relative overflow-x-clip">
            <JournalNav viewMode={viewMode} setViewMode={setViewMode}
              switchSpace={button=>openSpaces('switch',button)} tools={()=>setIsFilterOpen(true)}
              filtered={selection.filtered}
              add={()=>handleOpenModal(new Date())} panel={item=>item==='collection'?openFavorites():setPanel(item)}/>
            {panel && <dialog ref={el => {if(el && !el.open) el.showModal()}} aria-label={panel==='reports'?'回忆':'设置'}
              onCancel={() => setPanel(null)} onClick={e=>{if(e.target===e.currentTarget)setPanel(null)}}
              className="journal-panel m-auto w-[min(90vw,380px)] rounded-[30px] bg-white  text-slate-800  shadow-2xl backdrop:bg-slate-900/35 backdrop:backdrop-blur-sm">
              <div className="p-6 space-y-4" onClick={e => e.stopPropagation()}>
                <div className="flex items-center gap-3 text-xl font-black">
                  <span
                    className={`grid place-items-center size-11 rounded-2xl text-white shadow-md ${
                      panel === 'reports'
                        ? 'bg-gradient-to-br from-rose-400 to-amber-400 shadow-rose-300/35'
                        : 'bg-gradient-to-br from-indigo-500 to-violet-400 shadow-indigo-400/20'
                    }`}
                  >
                    {panel==='reports'?<CalendarHeart size={21}/>:<Settings size={21}/>}
                  </span>
                  <span className={panel === 'reports' ? 'text-rose-700' : ''}>
                    {panel==='reports'?'回忆':'设置'}
                  </span>
                  <button aria-label="关闭" onClick={()=>setPanel(null)} className="ml-auto rounded-full bg-slate-400/10 text-slate-500 p-2"><X size={18}/></button>
                </div>
                {panel==='reports' ? (
                  <div className="space-y-4">
                    {/* Tier 1: Hero Personal Summary Card */}
                    <button
                      type="button"
                      onClick={() => { setPanel(null); navigate('/personal-summary'); }}
                      className="w-full text-left p-4 rounded-2xl bg-gradient-to-r from-rose-400 via-rose-400/95 to-amber-400 text-white shadow-lg shadow-rose-300/30 hover:brightness-[1.03] active:scale-[0.99] transition-all flex items-center gap-3.5"
                    >
                      <span className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                        <Sparkles size={22} className="text-white" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[16px] font-black tracking-tight leading-tight">个人总结</div>
                        <div className="text-[11.5px] font-medium text-white/85 mt-0.5">
                          全局生活切片、足迹地图与年度回顾
                        </div>
                      </div>
                      <span className="text-white/80 text-lg font-bold pr-0.5">›</span>
                    </button>

                    {/* Tier 2: Compact 2-Column Topic Summaries */}
                    {(isHabitMode || isTheaterMode || isFoodMode || isTravelMode || isMediaMode) ? (
                      <div className="space-y-2">
                        <div className="text-[11px] font-bold text-slate-400 px-1 tracking-wide">专题总结</div>
                        <div className="grid grid-cols-2 gap-2.5">
                          {isHabitMode && (
                            <button
                              type="button"
                              onClick={() => { setPanel(null); navigate('/habit-summary'); }}
                              className="flex items-center gap-2.5 p-3 rounded-2xl bg-blue-50/75 hover:bg-blue-50 border border-blue-100/90 text-left transition-all active:scale-[0.98]"
                            >
                              <span className="w-8 h-8 rounded-xl bg-blue-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/20">
                                <CalendarCheck size={16} />
                              </span>
                              <span className="text-[13px] font-bold text-slate-700 truncate">打卡总结</span>
                            </button>
                          )}
                          {isTheaterMode && (
                            <button
                              type="button"
                              onClick={() => { setPanel(null); navigate('/theater-summary'); }}
                              className="flex items-center gap-2.5 p-3 rounded-2xl bg-purple-50/75 hover:bg-purple-50 border border-purple-100/90 text-left transition-all active:scale-[0.98]"
                            >
                              <span className="w-8 h-8 rounded-xl bg-purple-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-purple-500/20">
                                <Theater size={16} />
                              </span>
                              <span className="text-[13px] font-bold text-slate-700 truncate">观演总结</span>
                            </button>
                          )}
                          {isFoodMode && (
                            <button
                              type="button"
                              onClick={() => { setPanel(null); navigate('/food-summary'); }}
                              className="flex items-center gap-2.5 p-3 rounded-2xl bg-amber-50/80 hover:bg-amber-50 border border-amber-100/90 text-left transition-all active:scale-[0.98]"
                            >
                              <span className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/20">
                                <Utensils size={16} />
                              </span>
                              <span className="text-[13px] font-bold text-slate-700 truncate">美食总结</span>
                            </button>
                          )}
                          {isTravelMode && (
                            <button
                              type="button"
                              onClick={() => { setPanel(null); navigate('/travel-summary'); }}
                              className="flex items-center gap-2.5 p-3 rounded-2xl bg-emerald-50/75 hover:bg-emerald-50 border border-emerald-100/90 text-left transition-all active:scale-[0.98]"
                            >
                              <span className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/20">
                                <Palmtree size={16} />
                              </span>
                              <span className="text-[13px] font-bold text-slate-700 truncate">旅行总结</span>
                            </button>
                          )}
                          {isMediaMode && (
                            <button
                              type="button"
                              onClick={() => { setPanel(null); navigate('/media-summary'); }}
                              className="flex items-center gap-2.5 p-3 rounded-2xl bg-rose-50/75 hover:bg-rose-50 border border-rose-100/90 text-left transition-all active:scale-[0.98]"
                            >
                              <span className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-rose-500/20">
                                <Glasses size={16} />
                              </span>
                              <span className="text-[13px] font-bold text-slate-700 truncate">书影音总结</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setPanel(null); setIsFunctionHubOpen(true); }}
                        className="w-full py-3 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs font-bold text-slate-500 hover:text-slate-700"
                      >
                        开启记录模式以查看专题总结
                      </button>
                    )}

                    {/* Tier 3: Commemorative Sticker Gallery Showcase */}
                    {(() => {
                      const unlocked = badgeEvaluation.badges.filter((b) => b.unlocked);
                      const total = badgeEvaluation.badges.length;
                      const pct = total > 0 ? Math.round((unlocked.length / total) * 100) : 0;
                      const preview = unlocked.slice(-3).reverse();
                      return (
                        <button
                          type="button"
                          onClick={() => { setPanel(null); setIsBadgeGalleryOpen(true); }}
                          className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-amber-50/80 via-orange-50/40 to-rose-50/60 border border-amber-200/70 hover:border-amber-300 text-left transition-all active:scale-[0.99] flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="w-9 h-9 rounded-xl bg-white text-amber-500 border border-amber-100 shadow-sm flex items-center justify-center shrink-0">
                              <Award size={19} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-[13.5px] font-extrabold text-slate-800">纪念贴纸图鉴</span>
                                <span className="text-[10.5px] font-bold text-amber-700 bg-amber-100/80 px-1.5 py-0.5 rounded-full">
                                  {unlocked.length}/{total}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full max-w-[140px] rounded-full bg-amber-100/90 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400 transition-all"
                                  style={{ width: `${Math.max(pct, unlocked.length > 0 ? 8 : 0)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                          {preview.length > 0 ? (
                            <div className="flex items-center -space-x-2 shrink-0 pr-0.5">
                              {preview.map((b) => (
                                <img
                                  key={b.id}
                                  src={b.image}
                                  alt={b.name}
                                  className="w-8 h-8 object-contain drop-shadow-sm"
                                />
                              ))}
                            </div>
                          ) : (
                            <span className="text-amber-400 text-base font-bold pr-1">›</span>
                          )}
                        </button>
                      );
                    })()}

                    {/* Tier 3b: Daily Fortune Card Gallery */}
                    {isFortuneMode && (() => {
                      const collectedCount = FORTUNE_CARDS.filter((c) => Boolean(fortuneState.collection[c.id])).length;
                      const total = FORTUNE_CARDS.length;
                      const pct = Math.round((collectedCount / total) * 100);
                      const recentIcons = Object.entries(fortuneState.collection)
                        .sort((a, b) => b[1].firstDate.localeCompare(a[1].firstDate))
                        .slice(0, 3)
                        .map(([id]) => FORTUNE_CARD_MAP[id])
                        .filter(Boolean);
                      return (
                        <button
                          type="button"
                          onClick={() => { setPanel(null); setIsFortuneGalleryOpen(true); }}
                          className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50/80 via-purple-50/40 to-slate-50/70 border border-indigo-200/70 hover:border-indigo-300 text-left transition-all active:scale-[0.99] flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="w-9 h-9 rounded-xl bg-white text-indigo-500 border border-indigo-100 shadow-sm flex items-center justify-center shrink-0">
                              <Sparkles size={18} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-[13.5px] font-extrabold text-slate-800">运势签图鉴</span>
                                <span className="text-[10.5px] font-bold text-indigo-700 bg-indigo-100/80 px-1.5 py-0.5 rounded-full">
                                  {collectedCount}/{total}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full max-w-[140px] rounded-full bg-indigo-100/90 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-purple-400 transition-all"
                                  style={{ width: `${Math.max(pct, collectedCount > 0 ? 8 : 0)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                          {recentIcons.length > 0 ? (
                            <div className="flex items-center -space-x-1.5 shrink-0 pr-0.5">
                              {recentIcons.map((c) => (
                                <img
                                  key={c.id}
                                  src={c.icon}
                                  alt={c.name}
                                  className="w-7 h-7 rounded-full object-contain ring-2 ring-white shadow-sm"
                                />
                              ))}
                            </div>
                          ) : (
                            <span className="text-indigo-400 text-base font-bold pr-1">›</span>
                          )}
                        </button>
                      );
                    })()}
                  </div>
                ) : (
                <div className="journal-options grid gap-2.5 text-sm font-bold">
                <div className="contents"
                  onClick={e=>{if((e.target as Element).closest('button')) setPanel(null)}}>
                    <p className="truncate text-slate-500 pb-3 border-b border-slate-400/20">{userEmail}</p>
                    <button data-tone="purple" onClick={()=>openSpaces('profile')}><UserIcon size={18}/>个人资料</button>
                    <button data-tone="blue" onClick={()=>setIsFunctionHubOpen(true)}><Settings size={18}/>功能实验室</button>
                    {showScrollTop && <button data-tone="green" onClick={()=>window.scrollTo({top:0,behavior:'smooth'})}><ArrowUp size={18}/>回到顶部</button>}
                    <button data-tone="rose" className="text-red-500" onClick={handleSignOut}><LogOut size={18}/>退出登录</button>
                </div>
                </div>
                )}
              </div>
            </dialog>}
            {/* Main Content Area */}
            <div className="pt-[58px] md:pt-18 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">
              <GlobalFilter 
                tags={filterTags}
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
                isMediaMode={isMediaMode}
              />
              {viewMode === 'calendar' ? (
                <CalendarView
                  spaceId="personal"
                  onOpenModal={handleOpenModal}
                  records={filteredRecords}
                  tags={tags}
                  onUpdateRecord={updateRecord}
                  hideAllSpecialEvents={false}
                  showRainbowBorder={showRainbowBorder}
                  isHabitMode={isHabitMode}
                  fortuneIcons={fortuneIcons}
                  onOpenFortune={setFortuneViewDate}
                />
              ) : viewMode === 'timeline' ? (
                <TimelineView
                  records={filteredRecords.filter((r: CalendarRecord) => r.type === 'special') as EventRecord[]}
                  onEditRecord={(record, dateStr) => handleOpenModal(null, { record, dateStr })}
                  onPreviewImage={setPreviewImage}
                  hideAllSpecialEvents={false}
                  isTheaterMode={isTheaterMode||shared.personal.some(r=>r.parent_tag==='演出模式')}
                  fortuneIcons={fortuneIcons}
                  onOpenFortune={setFortuneViewDate}
                />
              ) : (
                <TableView
                  records={filteredRecords}
                  isTheaterMode={isTheaterMode}
                  isFoodMode={isFoodMode}
                  isTravelMode={isTravelMode}
                  isMediaMode={isMediaMode}
                  onEditRecord={(record, dateStr) => handleOpenModal(null, { record, dateStr })}
                />
              )}
            </div>

            {/* Bottom-Right Global Action Cluster (Phase 140) */}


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
                isMediaMode={isMediaMode}
                setIsMediaMode={setIsMediaMode}
                isFortuneMode={isFortuneMode}
                setIsFortuneMode={setIsFortuneMode}
                onClose={() => setIsFunctionHubOpen(false)}
              />
            )}

            <BadgeGalleryModal
              isOpen={isBadgeGalleryOpen}
              onClose={() => setIsBadgeGalleryOpen(false)}
              badges={badgeEvaluation.badges}
            />

            {isFortuneMode && fortuneDrawTrigger && (
              <FortuneModal
                mode="draw"
                trigger={fortuneDrawTrigger}
                onDraw={() => handleFortuneDraw(fortuneDrawTrigger)}
                onSkip={() => handleFortuneSkip(fortuneDrawTrigger)}
                onClose={() => setFortuneDrawTrigger(null)}
              />
            )}

            {isFortuneMode && fortuneViewDate && (
              <FortuneModal
                mode="view"
                cards={getDateFortuneCards(fortuneState, fortuneViewDate)}
                dateLabel={fortuneViewDate}
                onClose={() => setFortuneViewDate(null)}
              />
            )}

            {isFortuneMode && isFortuneGalleryOpen && (
              <FortuneGalleryModal
                state={fortuneState}
                onDrawToday={() => handleFortuneDraw('login')}
                onClose={() => setIsFortuneGalleryOpen(false)}
              />
            )}

            {badgeToast && (
              <button
                type="button"
                onClick={() => {
                  setBadgeToast(null);
                  setIsBadgeGalleryOpen(true);
                }}
                className="fixed bottom-20 md:bottom-6 right-4 z-[120] flex items-center gap-3 px-4 py-3 rounded-2xl bg-white/95 backdrop-blur-md border border-rose-200 shadow-xl shadow-rose-500/15 text-left animate-in fade-in slide-in-from-bottom-3 duration-300"
              >
                <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
                  <Award size={19} />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-slate-800">
                    解锁纪念贴纸 · {badgeToast.name}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">
                    点击打开图鉴查看 ({badgeToast.threshold}{badgeToast.unit})
                  </div>
                </div>
              </button>
            )}



            {/* Global Footer Disclaimer */}
            <div className="mt-12 pb-6 text-center px-4">
              <p className="text-[12px] text-[#bbb]  leading-relaxed">
                本站为非营利性技术实验项目。地图数据由高德提供。用户评价数据存储于受保护的私有数据库。
              </p>
            </div>
          </div>
          )}</Spaces>
        } />
      </Routes>
  );
}

export default App;
