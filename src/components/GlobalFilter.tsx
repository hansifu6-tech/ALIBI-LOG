import { useState } from 'react';
import { FUNCTION_MAP } from '../types';
import { X, SlidersHorizontal, CheckCircle2, ChevronDown } from 'lucide-react';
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

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const toggleExpand = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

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

    const selectedCount = relatedSubTags.filter((t) => selectedSubTagIds.includes(t.id)).length;
    const isExpanded = !!expanded[type];

    let accentHex = '#6b7280';
    if (type === 'theatre') accentHex = '#9333ea';
    if (type === 'food') accentHex = '#ffa500';
    if (type === 'travel') accentHex = '#10b981';
    if (type === 'media') accentHex = '#f43f5e';

    return (
      <div
        key={parentTag.id}
        className="section-container pb-4 mb-4 border-b border-gray-100 last:border-0 last:pb-0 last:mb-0"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => relatedSubTags.length > 0 && toggleExpand(type)}
            className={`flex items-center gap-3 min-w-0 flex-1 text-left ${relatedSubTags.length > 0 ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <div className="w-1.5 h-6 rounded-full shrink-0" style={{ backgroundColor: accentHex }} />
            <h4 className="text-lg font-black text-gray-800 tracking-tight leading-none truncate">
              {parentName}
              {counts && <span className="ml-2 text-sm text-slate-400">{counts[parentTag.id]}</span>}
            </h4>
            {relatedSubTags.length > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 shrink-0">
                {selectedCount > 0 ? (
                  <span style={{ color: accentHex }}>已选 {selectedCount}</span>
                ) : (
                  <span>{relatedSubTags.length} 项</span>
                )}
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                />
              </span>
            )}
          </button>

          <button
            type="button"
            aria-label={parentName}
            aria-pressed={isParentSelected}
            onClick={() => toggleFunction(parentTag.id)}
            className={`p-2 rounded-xl transition-all border-2 flex items-center justify-center shrink-0 ${
              isParentSelected
                ? 'border-transparent text-white shadow-lg'
                : 'bg-white border-slate-200 text-slate-300 hover:border-slate-300 hover:text-slate-400'
            }`}
            style={{
              backgroundColor: isParentSelected ? accentHex : undefined,
              boxShadow: isParentSelected ? `0 4px 12px ${accentHex}40` : undefined,
            }}
          >
            <CheckCircle2 size={22} />
          </button>
        </div>

        {isExpanded && relatedSubTags.length > 0 && (
          <div className="mt-3 pl-4.5 space-y-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!isParentSelected) setSelectedFunctionIds((prev) => [...prev, parentTag.id]);
                  const ids = relatedSubTags.map((t) => t.id);
                  setSelectedSubTagIds((prev) => [...new Set([...prev, ...ids])]);
                }}
                className="px-2 py-0.5 bg-gray-50 rounded-md text-[10px] font-bold text-gray-500/80 hover:text-blue-500 transition-colors border border-gray-100"
              >
                全选
              </button>
              <button
                type="button"
                onClick={() => {
                  const ids = relatedSubTags.map((t) => t.id);
                  setSelectedSubTagIds((prev) => prev.filter((id) => !ids.includes(id)));
                }}
                className="px-2 py-0.5 bg-gray-50 rounded-md text-[10px] font-bold text-gray-500/80 hover:text-red-500 transition-colors border border-gray-100"
              >
                全不选
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {relatedSubTags.map((tag) => {
                const active = selectedSubTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleSubTag(tag.id, type)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border flex items-center gap-1.5 ${
                      active
                        ? 'text-white border-transparent shadow-md'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                    style={
                      active
                        ? { backgroundColor: accentHex, boxShadow: `0 2px 6px ${accentHex}40` }
                        : undefined
                    }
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
      </div>
    );
  };

  if (!isOpen) return null;

  const globalTags = tags.filter((t) => t.tag_type === 'general');
  const globalSelectedCount = globalTags.filter((t) => selectedSubTagIds.includes(t.id)).length;
  const globalExpanded = !!expanded.global;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-white rounded-[32px] shadow-2xl border border-white/20 flex flex-col max-h-[85dvh] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-6 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl">
              <SlidersHorizontal size={20} />
            </div>
            <div>
              <h3 className="text-xl font-black text-gray-800 tracking-tight">标签筛选</h3>
              <p className="text-xs font-medium text-gray-400">分模块查看记录</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full text-gray-400 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
          {renderSection('普通模式', 'default')}
          {renderSection('演出模式', 'theatre')}
          {renderSection('美食模式', 'food')}
          {renderSection('旅行模式', 'travel')}
          {renderSection('书影音模式', 'media')}

          {/* Global Tags Section */}
          {globalTags.length > 0 && (
            <div className="section-container pb-4 mb-4 border-b border-gray-100 last:border-0 last:pb-0 last:mb-0">
              <button
                type="button"
                onClick={() => toggleExpand('global')}
                className="w-full flex items-center gap-3 text-left cursor-pointer"
              >
                <div className="w-1.5 h-6 rounded-full bg-blue-500 shrink-0" />
                <h4 className="text-lg font-black text-gray-800 tracking-tight leading-none">
                  🌐 全局标签
                </h4>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-400">
                  {globalSelectedCount > 0 ? (
                    <span className="text-blue-600">已选 {globalSelectedCount}</span>
                  ) : (
                    <span>{globalTags.length} 项</span>
                  )}
                  <ChevronDown
                    size={15}
                    className={`transition-transform duration-200 ${globalExpanded ? 'rotate-180' : ''}`}
                  />
                </span>
              </button>

              {globalExpanded && (
                <div className="mt-3 pl-4.5 space-y-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ids = globalTags.map((t) => t.id);
                        setSelectedSubTagIds((prev) => [...new Set([...prev, ...ids])]);
                      }}
                      className="px-2 py-0.5 bg-gray-50 rounded-md text-[10px] font-bold text-gray-500/80 hover:text-blue-500 transition-colors border border-gray-100"
                    >
                      全选
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const ids = globalTags.map((t) => t.id);
                        setSelectedSubTagIds((prev) => prev.filter((tid) => !ids.includes(tid)));
                      }}
                      className="px-2 py-0.5 bg-gray-50 rounded-md text-[10px] font-bold text-gray-500/80 hover:text-red-500 transition-colors border border-gray-100"
                    >
                      全不选
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border flex items-center gap-1.5 ${
                            active
                              ? 'text-white border-transparent shadow-md bg-gradient-to-r from-blue-600 to-indigo-500'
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
            </div>
          )}

          {(!isTheaterMode || !isFoodMode || !isTravelMode || !isMediaMode) && (
            <div className="mt-4 p-4 bg-blue-50/50 rounded-2xl border border-blue-100/50">
              <p className="text-[10px] text-blue-500/70 font-bold text-center">
                更多模式可在【功能实验室】中开启
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-6 bg-gray-50/80 border-t border-gray-100 shrink-0 flex gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedFunctionIds([]);
              setSelectedSubTagIds([]);
            }}
            className="flex-1 py-4 text-sm font-black uppercase tracking-widest text-slate-400 hover:text-red-500 transition-colors border-2 border-transparent hover:border-red-100 rounded-xl"
          >
            全不选
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedFunctionIds(functionTags.map((t) => t.id));
              setSelectedSubTagIds([
                ...subTags.map((t) => t.id),
                ...(isMediaMode ? mediaSubIds : []),
              ]);
            }}
            className="flex-1 py-4 text-sm font-black uppercase tracking-widest text-slate-500 hover:text-blue-600 transition-colors border-2 border-transparent hover:border-blue-100 rounded-xl"
          >
            全选
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-[2] py-4 bg-gradient-to-r from-blue-600 to-indigo-500 hover:brightness-105 text-white rounded-xl font-black shadow-lg shadow-indigo-500/25 active:scale-[0.98] text-base uppercase tracking-widest transition-all"
          >
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}
