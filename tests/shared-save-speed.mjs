import {build} from 'esbuild'
import assert from 'node:assert/strict'
const result=await build({entryPoints:['src/components/sharedJournal.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'mock',setup(b){
 b.onResolve({filter:/^(react|\.\.\/supabase|\.\/Feedback|\.\/OriginChoice|\.\/duplicates)$/},args=>({path:args.path,namespace:'mock'}))
 b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='react'?'module.exports=globalThis.testHooks':args.path==='../supabase'?'module.exports={supabase:globalThis.testDb}':args.path==='./duplicates'?'module.exports={similar:()=>false}':args.path==='./Feedback'?'module.exports={showNotice:()=>{},askUser:async()=>true}':'module.exports={chooseOrigin:async()=>null}',loader:'js'}))
}}]})
let cursor=0, slots=[]
globalThis.testHooks={useState(initial){const i=cursor++;if(!(i in slots))slots[i]=initial;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]},useRef(initial){const i=cursor++;return slots[i]??=( {current:initial} )},useCallback(fn){cursor++;return fn},useEffect(){cursor++},useMemo(fn){cursor++;return fn()}}
const calls=[]
let data=[], delayed, signResolve
const me='user'
globalThis.testDb={rpc(name,{action}){calls.push([name,action]);if(name==='alibi_spaces')return Promise.resolve({data:{me,spaces:[]}});if(action==='list'&&delayed)return delayed;return Promise.resolve({data})},storage:{from(){return {createSignedUrls(paths){calls.push(['sign',paths]);return new Promise(r=>signResolve=r)}}}}}
const m={exports:{}}
new Function('module','exports',result.outputFiles[0].text)(m,m.exports)
const render=()=>{cursor=0;return m.exports.useSharedJournal(me,[],[])}
const entry=(title,paths=[])=>({id:'1',revision:1,created_at:'2026-01-01',facts:{title,dateStr:'2026-01-01',parent_tag:'普通模式',paths,extra_data:{}},audience:{},mine:{},others:[]})
data=[entry('old')]
await render().refresh()
assert.equal(render().entries[0].facts.title,'old')
let oldResolve
delayed=new Promise(r=>oldResolve=r)
const stale=render().refresh()
data=[entry('saved',['photo'])]
calls.length=0
await render().writeEvents('save_v4',{})
assert.equal(render().entries[0].facts.title,'saved')
assert.deepEqual(calls,[['alibi_events','save_v4'],['sign',['photo']]])
oldResolve({data:[entry('stale')]})
await stale
assert.equal(render().entries[0].facts.title,'saved')
signResolve({data:[{path:'photo',signedUrl:'https://example.com/photo'}]})
await Promise.resolve()
assert.equal(render().urls.photo,'https://example.com/photo')
data=[entry('second',['photo'])]
calls.length=0
await render().writeEvents('save_v4',{})
assert.equal(render().entries[0].facts.title,'second')
assert.deepEqual(calls,[['alibi_events','save_v4']])
console.log('PASS: mutation response, stale read, deferred image signing, reused URL')