import { FUNCTION_MAP } from '../types';
import { X, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
import type { RecordTag } from '../types';
import { MEDIA_CATEGORIES } from './MediaFormSection';

export const MEDIA_SUB_TAG_PREFIX = 'media:';

interface GlobalFilterProps {
  counts?: Record<string, number>;
  tags: RecordTag[];
  selectedFunctionIds: string[];
  setSelectedFunctionIds: React.Dispatch<React.SetStateAction<string[]>>;
  selectedSubTagIds: string[];
  setSelectedSubTagIds: React.Dispatch<React.SetStateAction<string[]>>;
}

export function GlobalFilter({
  counts,
  tags,
  selectedFunctionIds,
  setSelectedFunctionIds,
  selectedSubTagIds,
  setSelectedSubTagIds,
  isOpen,
  onClose,
  isTheaterMode,
  isHabitMode,
  isFoodMode,
  isTravelMode,
  isMediaMode = true,
}: GlobalFilterProps & {
  isOpen: boolean;
  onClose: () => void;
  isTheaterMode: boolean;
  isHabitMode: boolean;
  isFoodMode: boolean;
  isTravelMode: boolean;
  isMediaMode?: boolean;
}) {
  if (isHabitMode) {
    /* Placeholder for future habit tags */
  }

  const functionTags = tags.filter((t) => t.tag_type === 'function');
  const subTags = tags.filter((t) => t.tag_type && t.tag_type !== 'function');
  const mediaSubIds = MEDIA_CATEGORIES.map((c) => `${MEDIA_SUB_TAG_PREFIX}${c.id}`);

  const toggleFunction = (id: string) => {
    const isSelected = selectedFunctionIds.includes(id);
    const tag = functionTags.find((t) => t.id === id);
    if (!tag) return;

    if (isSelected) {
      setSelectedFunctionIds(selectedFunctionIds.filter((fId) => fId !== id));
      if (tag.name === '书影音模式') {
        setSelectedSubTagIds((prev) => prev.filter((sid) => !sid.startsWith(MEDIA_SUB_TAG_PREFIX)));
      } else {
        const children = subTags.filter((t) => t.tag_type === FUNCTION_MAP[tag.name]);
        setSelectedSubTagIds((prev) => prev.filter((sid) => !children.some((t) => t.id === sid)));
      }
    } else {
      setSelectedFunctionIds([...selectedFunctionIds, id]);
    }
  };

  const toggleSubTag = (id: string, type: string) => {
    const parentTag = functionTags.find(
      (t) =>
        (t.name === '演出模式' && type === 'theatre') ||
        (t.name === '普通模式' && type === 'default') ||
        (t.name === '美食模式' && type === 'food') ||
        (t.name === '旅行模式' && type === 'travel') ||
        (t.name === '书影音模式' && type === 'media'),
    );
    if (!parentTag) return;
    if (!selectedFunctionIds.includes(parentTag.id)) toggleFunction(parentTag.id);

    if (selectedSubTagIds.includes(id)) {
      setSelectedSubTagIds(selectedSubTagIds.filter((tId) => tId !== id));
    } else {
      setSelectedSubTagIds([...selectedSubTagIds, id]);
    }
  };

  const renderSection = (
    parentName: string,
    type: 'default' | 'theatre' | 'food' | 'travel' | 'media',
  ) => {
    const parentTag = functionTags.find((t) => t.name === parentName);
    if (!parentTag) return null;

    if (parentName === '演出模式' && !isTheaterMode) return null;
    if (parentName === '美食模式' && !isFoodMode) return null;
    if (parentName === '旅行模式' && !isTravelMode) return null;
    if (parentName === '书影音模式' && !isMediaMode) return null;

    const isParentSelected = selectedFunctionIds.includes(parentTag.id);
    const relatedSubTags =
      type === 'media'
        ? MEDIA_CATEGORIES.map((c) => ({ id: `${MEDIA_SUB_TAG_PREFIX}${c.id}`, name: c.label }))
        : subTags.filter((t) => t.tag_type === type);

    let accentHex = '#6b7280';
    if (type === 'theatre') accentHex = '#9333ea';
    if (type === 'food') accentHex = '#ffa500';
    if (type === 'travel') accentHex = '#10b981';
    if (type === 'media') accentHex = '#f43f5e';

    return (
      <div
        key={parentTag.id}
        className="pb-3.5 mb-3.5 border-b border-gray-100 last:border-0 last:pb-0 last:mb-0"
      >
        {/* Single compact header row: color bar + title + select-all/clear + check button */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-1 h-4 rounded-full shrink-0" style={{ backgroundColor: accentHex }} />
            <h4 className="text-sm font-black text-gray-800 tracking-tight truncate">
              {parentName}
              {counts && <span className="ml-1.5 text-xs font-bold text-slate-400">{counts[parentTag.id]}</span>}
            </h4>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {relatedSubTags.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (!isParentSelected) setSelectedFunctionIds((prev) => [...prev, parentTag.id]);
                    const ids = relatedSubTags.map((t) => t.id);
                    setSelectedSubTagIds((prev) => [...new Set([...prev, ...ids])]);
                  }}
                  className="px-2 py-0.5 bg-gray-50 rounded text-[10px] font-bold text-gray-500 hover:text-blue-600 transition-colors border border-gray-100"
                >
                  全选
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ids = relatedSubTags.map((t) => t.id);
                    setSelectedSubTagIds((prev) => prev.filter((id) => !ids.includes(id)));
                  }}
                  className="px-2 py-0.5 bg-gray-50 rounded text-[10px] font-bold text-gray-500 hover:text-rose-500 transition-colors border border-gray-100"
                >
                  清空
                </button>
              </>
            )}
            <button
              type="button"
              aria-label={parentName}
              aria-pressed={isParentSelected}
              onClick={() => toggleFunction(parentTag.id)}
              className={`p-1 rounded-lg transition-all border flex items-center justify-center ${
                isParentSelected
                  ? 'border-transparent text-white shadow-sm'
                  : 'bg-white border-slate-200 text-slate-300 hover:border-slate-300 hover:text-slate-400'
              }`}
              style={{
                backgroundColor: isParentSelected ? accentHex : undefined,
              }}
            >
              <CheckCircle2 size={18} />
            </button>
          </div>
        </div>

        {/* Sub-tags compact wrap */}
        {relatedSubTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pl-3">
            {relatedSubTags.map((tag) => {
              const active = selectedSubTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleSubTag(tag.id, type)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all border ${
                    active
                      ? 'text-white border-transparent shadow-xs'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                  style={active ? { backgroundColor: accentHex } : undefined}
                >
                  {tag.name}
                  {counts && counts[tag.id] != null && (
                    <span className="opacity-70"> {counts[tag.id]}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  if (!isOpen) return null;

  const globalTags = tags.filter((t) => t.tag_type === 'general');

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-white/20 flex flex-col max-h-[85dvh] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <SlidersHorizontal size={18} />
            </div>
            <div>
              <h3 className="text-base font-black text-gray-800 tracking-tight">标签筛选</h3>
              <p className="text-[11px] font-medium text-gray-400">分模块查看记录</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-gray-100 rounded-full text-gray-400 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Area */}
        <div className="px-5 py-4 overflow-y-auto custom-scrollbar flex-1">
          {renderSection('普通模式', 'default')}
          {renderSection('演出模式', 'theatre')}
          {renderSection('美食模式', 'food')}
          {renderSection('旅行模式', 'travel')}
          {renderSection('书影音模式', 'media')}

          {/* Global Tags Section */}
          {globalTags.length > 0 && (
            <div className="pt-1">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-1 h-4 rounded-full bg-blue-500" />
                  <h4 className="text-sm font-black text-gray-800 tracking-tight">🌐 全局标签</h4>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const ids = globalTags.map((t) => t.id);
                      setSelectedSubTagIds((prev) => [...new Set([...prev, ...ids])]);
                    }}
                    className="px-2 py-0.5 bg-gray-50 rounded text-[10px] font-bold text-gray-500 hover:text-blue-600 border border-gray-100"
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = globalTags.map((t) => t.id);
                      setSelectedSubTagIds((prev) => prev.filter((tid) => !ids.includes(tid)));
                    }}
                    className="px-2 py-0.5 bg-gray-50 rounded text-[10px] font-bold text-gray-500 hover:text-rose-500 border border-gray-100"
                  >
                    清空
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 pl-3">
                {globalTags.map((tag) => {
                  const active = selectedSubTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() =>
                        setSelectedSubTagIds(
                          active
                            ? selectedSubTagIds.filter((tId) => tId !== tag.id)
                            : [...selectedSubTagIds, tag.id],
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all border ${
                        active
                          ? 'text-white border-transparent shadow-xs bg-blue-600'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {tag.name}
                      {counts && counts[tag.id] != null && (
                        <span className="opacity-70"> {counts[tag.id]}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(!isTheaterMode || !isFoodMode || !isTravelMode || !isMediaMode) && (
            <div className="mt-3 p-3 bg-blue-50/50 rounded-xl border border-blue-100/50">
              <p className="text-[11px] text-blue-500/80 font-bold text-center">
                更多模式可在【功能实验室】中开启
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-gray-50/80 border-t border-gray-100 shrink-0 flex gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedFunctionIds([]);
              setSelectedSubTagIds([]);
            }}
            className="flex-1 py-2.5 text-xs font-black text-slate-400 hover:text-rose-500 transition-colors rounded-xl"
          >
            全不选
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedFunctionIds(functionTags.map((t) => t.id));
              setSelectedSubTagIds([...subTags.map((t) => t.id), ...(isMediaMode ? mediaSubIds : [])]);
            }}
            className="flex-1 py-2.5 text-xs font-black text-slate-500 hover:text-blue-600 transition-colors rounded-xl"
          >
            全选
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-[2] py-2.5 bg-gradient-to-r from-blue-600 to-indigo-500 hover:brightness-105 text-white rounded-xl font-black shadow-md shadow-indigo-500/20 active:scale-[0.98] text-sm transition-all"
          >
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}
