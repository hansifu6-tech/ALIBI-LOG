import { useState } from 'react';
import { FUNCTION_MAP } from '../types';
import {
  X,
  SlidersHorizontal,
  ChevronDown,
  FileText,
  Theater,
  Utensils,
  Luggage,
  Glasses,
  Globe,
} from 'lucide-react';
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

type ModeKey = 'default' | 'theatre' | 'food' | 'travel' | 'media';

const MODE_STYLE: Record<
  ModeKey,
  { color: string; tint: string; border: string; Icon: typeof FileText }
> = {
  default: { color: '#475569', tint: '#f1f5f9', border: '#cbd5e1', Icon: FileText },
  theatre: { color: '#9333ea', tint: '#f3e8ff', border: '#d8b4fe', Icon: Theater },
  food:    { color: '#ea580c', tint: '#ffedd5', border: '#fdba74', Icon: Utensils },
  travel:  { color: '#059669', tint: '#d1fae5', border: '#6ee7b7', Icon: Luggage },
  media:   { color: '#f43f5e', tint: '#ffe4e6', border: '#fda4af', Icon: Glasses },
};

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

  const toggleSubTag = (id: string, type: ModeKey) => {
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

  const renderSection = (parentName: string, type: ModeKey) => {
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
    const { color, tint, border, Icon } = MODE_STYLE[type];

    return (
      <div
        key={parentTag.id}
        className="rounded-2xl border transition-all overflow-hidden"
        style={{
          borderColor: isParentSelected ? border : '#e2e8f0',
          backgroundColor: isParentSelected ? `${tint}55` : '#ffffff',
        }}
      >
        <div
          onClick={() => relatedSubTags.length > 0 && toggleExpand(type)}
          className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 select-none ${
            relatedSubTags.length > 0 ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: tint, color }}
            >
              <Icon size={16} />
            </div>
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-[14px] font-bold text-slate-800 truncate">{parentName}</span>
              {counts && counts[parentTag.id] != null && (
                <span className="text-[11px] font-semibold text-slate-400">
                  {counts[parentTag.id]}
                </span>
              )}
              {relatedSubTags.length > 0 && (
                <span
                  className="text-[11px] font-semibold shrink-0"
                  style={{ color: selectedCount > 0 ? color : '#94a3b8' }}
                >
                  {selectedCount > 0
                    ? `已选 ${selectedCount}/${relatedSubTags.length}`
                    : `${relatedSubTags.length} 项`}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {relatedSubTags.length > 0 && (
              <ChevronDown
                size={15}
                className={`text-slate-400 transition-transform duration-200 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            )}
            <button
              type="button"
              role="switch"
              aria-label={parentName}
              aria-checked={isParentSelected}
              onClick={(e) => {
                e.stopPropagation();
                toggleFunction(parentTag.id);
              }}
              className="relative w-9 h-5 rounded-full transition-colors duration-200 focus:outline-none shrink-0"
              style={{ backgroundColor: isParentSelected ? color : '#e2e8f0' }}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  isParentSelected ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {isExpanded && relatedSubTags.length > 0 && (
          <div className="px-3.5 pb-3 pt-2.5 border-t border-dashed border-slate-200/80 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!isParentSelected) setSelectedFunctionIds((prev) => [...prev, parentTag.id]);
                  const ids = relatedSubTags.map((t) => t.id);
                  setSelectedSubTagIds((prev) => [...new Set([...prev, ...ids])]);
                }}
                className="text-[11px] font-semibold text-slate-400 hover:text-blue-600 transition-colors"
              >
                全选
              </button>
              <span className="text-slate-200 text-[10px]">|</span>
              <button
                type="button"
                onClick={() => {
                  const ids = relatedSubTags.map((t) => t.id);
                  setSelectedSubTagIds((prev) => prev.filter((id) => !ids.includes(id)));
                }}
                className="text-[11px] font-semibold text-slate-400 hover:text-rose-500 transition-colors"
              >
                清空
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {relatedSubTags.map((tag) => {
                const active = selectedSubTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleSubTag(tag.id, type)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all border flex items-center gap-1 ${
                      active
                        ? 'text-white border-transparent shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                    style={active ? { backgroundColor: color } : undefined}
                  >
                    {tag.name}
                    {counts && counts[tag.id] != null && (
                      <span className="opacity-70">{counts[tag.id]}</span>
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
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-[28px] shadow-2xl border border-slate-200/80 flex flex-col max-h-[85dvh] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center">
              <SlidersHorizontal size={18} />
            </div>
            <div>
              <h3 className="text-[17px] font-extrabold text-slate-800 tracking-tight leading-tight">
                标签筛选
              </h3>
              <p className="text-[11px] font-medium text-slate-400">分模块与标签查看记录</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Area */}
        <div className="px-5 py-4 overflow-y-auto custom-scrollbar flex-1 space-y-2">
          {renderSection('普通模式', 'default')}
          {renderSection('演出模式', 'theatre')}
          {renderSection('美食模式', 'food')}
          {renderSection('旅行模式', 'travel')}
          {renderSection('书影音模式', 'media')}

          {/* Global Tags Section */}
          {globalTags.length > 0 && (
            <div
              className="rounded-2xl border transition-all overflow-hidden"
              style={{
                borderColor: globalSelectedCount > 0 ? '#93c5fd' : '#e2e8f0',
                backgroundColor: globalSelectedCount > 0 ? '#eff6ff77' : '#ffffff',
              }}
            >
              <div
                onClick={() => toggleExpand('global')}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer select-none"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <Globe size={16} />
                  </div>
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="text-[14px] font-bold text-slate-800">全局标签</span>
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: globalSelectedCount > 0 ? '#2563eb' : '#94a3b8' }}
                    >
                      {globalSelectedCount > 0
                        ? `已选 ${globalSelectedCount}/${globalTags.length}`
                        : `${globalTags.length} 项`}
                    </span>
                  </div>
                </div>
                <ChevronDown
                  size={15}
                  className={`text-slate-400 transition-transform duration-200 ${
                    globalExpanded ? 'rotate-180' : ''
                  }`}
                />
              </div>

              {globalExpanded && (
                <div className="px-3.5 pb-3 pt-2.5 border-t border-dashed border-slate-200/80 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ids = globalTags.map((t) => t.id);
                        setSelectedSubTagIds((prev) => [...new Set([...prev, ...ids])]);
                      }}
                      className="text-[11px] font-semibold text-slate-400 hover:text-blue-600 transition-colors"
                    >
                      全选
                    </button>
                    <span className="text-slate-200 text-[10px]">|</span>
                    <button
                      type="button"
                      onClick={() => {
                        const ids = globalTags.map((t) => t.id);
                        setSelectedSubTagIds((prev) => prev.filter((tid) => !ids.includes(tid)));
                      }}
                      className="text-[11px] font-semibold text-slate-400 hover:text-rose-500 transition-colors"
                    >
                      清空
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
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
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all border flex items-center gap-1 ${
                            active
                              ? 'text-white border-transparent shadow-sm bg-blue-600'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {tag.name}
                          {counts && counts[tag.id] != null && (
                            <span className="opacity-70">{counts[tag.id]}</span>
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
            <div className="pt-1">
              <p className="text-[11px] text-slate-400 font-medium text-center">
                更多模式可在【功能实验室】中开启
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setSelectedFunctionIds([]);
                setSelectedSubTagIds([]);
              }}
              className="px-3 py-2 text-xs font-bold text-slate-500 hover:text-rose-500 hover:bg-rose-50/70 rounded-xl transition-colors"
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
              className="px-3 py-2 text-xs font-bold text-slate-600 hover:text-blue-600 hover:bg-blue-50/70 rounded-xl transition-colors"
            >
              全选
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-7 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-500 hover:brightness-105 text-white rounded-xl font-bold shadow-md shadow-indigo-500/20 active:scale-[0.98] text-sm transition-all"
          >
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}
