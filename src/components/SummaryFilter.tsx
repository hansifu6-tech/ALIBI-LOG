import {Filter} from 'lucide-react'
export function SummaryFilter({open,toggle}:{open:boolean;toggle:()=>void}){
  return <button
              type="button" aria-expanded={open} onClick={toggle}
              className={`summary-filter flex items-center gap-2 px-5 py-2 rounded-lg text-base font-bold transition-all shadow-sm hover:shadow-md ${
                open ? 'bg-blue-600 text-white' : 'bg-white text-blue-600'
              }`}
            >
              <Filter size={20} />
              筛选记录
            </button>
}
