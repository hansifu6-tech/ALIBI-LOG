// Run: node tests/shared-memories.mjs (after npm install)
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'
const result=buildSync({entryPoints:[fileURLToPath(new URL('../src/components/memoryModel.ts',import.meta.url))],bundle:true,write:false,platform:'node',format:'esm'})
const {filterMemories,summarizeMemories,validDay,stepDay}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))
const rec=(id,dateStr,parent_tag,extra_data={},participants=['a','b'])=>({id,type:'special',title:id,dateStr,parent_tag,extra_data,participants:participants.map(id=>({id}))})
const data=[
 rec('meal','2026-12-02','美食模式',{restaurant:'Cafe',city:['安徽','合肥市'],poiId:'p1',lat:31.8,lng:117.2}),
 rec('meal2','2026-12-03','美食模式',{restaurant:'Cafe',city:['安徽','合肥市'],poiId:'p1'}),
 rec('normal','2026-12-03','普通模式',{location:{name:'Park',city:['安徽','合肥'],poiId:'p2'}}),
 rec('travel','2026-12-01','旅行模式',{startDate:'2026-11-30',endDate:'2026-12-05',destinations:['南京市'],attractions:[{name:'Museum',poiId:'p3'}]}),
 rec('future','2026-12-25','普通模式',{location:{name:'Future'}}),
 rec('peer','2026-12-04','普通模式',{},['a','c']),
 rec('theatre','2026-12-04','演出模式',{club:'Company'}),
]
data.push(data[0])
const today='2026-12-24',start='2026-12-01',end=today
const all=filterMemories(data,'',start,end,()=>true,today)
assert.equal(all.length,6,'exclude future and duplicate ID')
const stats=summarizeMemories(all,start,end,today)
assert.equal(stats.days.size,5)
assert.equal(stats.days.get('2026-12-03').length,3)
assert.equal(stats.trips,1)
assert.equal(stats.places.length,3,'organizer is not a place')
assert.equal(stats.places[0].records.length,2)
assert.equal(stats.cities.length,2)
assert.equal(filterMemories(data,'b',start,end,mode=>mode!=='美食模式',today).length,3)
assert.equal(filterMemories(data,'c',start,end,()=>true,today).length,1)
assert.equal(filterMemories(data,'',end,start,()=>true,today).length,0)
assert.equal(validDay('2026-02-30'),false)
assert.equal(stepDay('2024-02-28',1),'2024-02-29')
console.log('Shared memories: dates, mode gates, participant filters, counts and footprints passed.')
