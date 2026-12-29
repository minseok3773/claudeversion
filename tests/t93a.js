// 웹페이지 저장: 실제 Vercel Blob처럼 읽기(get)는 약한 ETag W/"…", 목록·저장은 강한 ETag "…", 저장 조건은 강한 꼴만 받는 가짜 저장소로 시험
// (2026-12-29 실제 저장소에서 다시 불러온 뒤 회원 자료 두 번째 저장부터 늘 '충돌'이 나던 문제)
const {boot,ok,done,sleep}=require('./h.js');const {stored57}=require('./fix57.js');
const path=require('path');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
process.env.APP_SESSION_SECRET='t'.repeat(40);process.env.APP_ACCESS_CODE='기관코드-123456789';process.env.GEMINI_API_KEY='g'.repeat(30);
const handler=require(path.join(DIR,'api/store.js'));const authH=require(path.join(DIR,'api/auth.js'));
function realLikeBlob(){const m=new Map();let n=0;
 return {m,list:async pre=>[...m.keys()].filter(k=>k.startsWith(pre)).map(k=>({pathname:k,etag:m.get(k).etag})),
  get:async p=>{const v=m.get(p);return v?{text:v.text,etag:'W/'+v.etag}:null},
  put:async(p,text,{ifMatch,create}={})=>{const cur=m.get(p);if(create&&cur)throw Error('Vercel Blob: This blob already exists');
   if(ifMatch&&(!cur||cur.etag!==ifMatch))throw Error('Vercel Blob: Precondition failed: ETag mismatch.');
   const etag='"e'+(++n)+'"';m.set(p,{text:String(text),etag});return {etag}},
  del:async ps=>{for(const p of ps)m.delete(p)}}}
function client(){const jar={};
 const run=async(h,body)=>{const headers={host:'claude-rehab-plan.vercel.app',origin:'https://claude-rehab-plan.vercel.app','x-requested-with':'rehab-app','x-forwarded-proto':'https','x-forwarded-for':'1.2.3.'+Math.floor(Math.random()*200),cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; ')};
  const res={statusCode:200,h:{},setHeader(k,v){this.h[k.toLowerCase()]=v},end(s){this.body=s}};
  await h({method:'POST',headers,body,socket:{}},res);
  const sc=res.h['set-cookie'];if(sc){const [kv]=String(sc).split(';');const i=kv.indexOf('=');const k=kv.slice(0,i),v=kv.slice(i+1);if(/Max-Age=0/.test(sc))delete jar[k];else jar[k]=v}
  return {status:res.statusCode,data:JSON.parse(res.body||'{}')}};
 return {jar,store:b=>run(handler,b),auth:b=>run(authH,b)}}
const pill=t=>t.$('#savePill')?.textContent||'';
const until=async(f,ms=5000)=>{const t0=Date.now();while(Date.now()-t0<ms){try{if(f())return true}catch{}await sleep(20)}return false};
async function enter(t){await until(()=>t.$('#webLoginBtn')&&!t.$('#webLoginBtn').hidden);t.click('#webLoginBtn');
 const D=t.$('#webLoginDlg');D.querySelector('#wlCode').value='기관코드-123456789';D.querySelector('form').dispatchEvent(new t.w.Event('submit',{cancelable:true}));
 await until(()=>!D.open,8000)}
const B=realLikeBlob();handler.setBackend(B);
const FILE='rehab-shared/m_mem-a.json';
const edit=(t,txt)=>t.ev("state.members.find(m=>m.id==='mem-a').notes[0].content="+JSON.stringify(txt)+";persist();flushPersist()");
(async()=>{
 console.log('[1] 서버: 읽기에서 받은 ETag(약한 꼴)로도 저장·지우기가 됨');
 {const C=client();await C.auth({code:process.env.APP_ACCESS_CODE});
  let r=await C.store({action:'put',key:'m_x',text:'{"id":"x"}'});ok(r.status===200,'처음 저장');
  r=await C.store({action:'get',key:'m_x'});ok(r.data.etag&&!/^W\//.test(r.data.etag),'읽기 ETag는 강한 꼴로 돌려줌',r.data.etag);
  r=await C.store({action:'put',key:'m_x',text:'{"id":"x","v":2}',etag:r.data.etag});ok(r.status===200,'읽기 ETag로 두 번째 저장 됨',r.data);
  r=await C.store({action:'put',key:'m_x',text:'{"id":"x","v":3}',etag:'W/'+r.data.etag});ok(r.status===200,'예전 창이 W/ 붙은 ETag를 보내도 저장 됨',r.data);
  const e3=r.data.etag;r=await C.store({action:'put',key:'m_x',text:'{"id":"x","v":4}',etag:e3});ok(r.status===200,'세 번째 연속 저장 됨');
  r=await C.store({action:'put',key:'m_x',text:'{"id":"x","v":5}',etag:e3});ok(r.status===409,'옛 ETag면 여전히 충돌로 멈춤');
  r=await C.store({action:'put',key:'m_x',text:'{"id":"x","v":5}',force:true});ok(r.status===200,'다시 이어서 저장(force) 됨',r.data);
  r=await C.store({action:'get',key:'m_x'});const g=r.data.etag;r=await C.store({action:'del',key:'m_x',etag:g});ok(r.status===200&&!B.m.has('rehab-shared/m_x.json'),'읽기 ETag로 지우기 됨');
  B.m.clear()}

 console.log('[2] 화면: 다시 불러온 뒤에도 같은 회원을 여러 번 이어서 저장');
 const A=client();
 {const t=boot(DIR,{stored:stored57(),store:A.store,auth:A.auth});await enter(t);
  ok(await until(()=>/웹페이지에 저장됨/.test(pill(t)),8000)&&B.m.has(FILE),'처음 옮겨 저장',pill(t))}
 let ta;
 {ta=boot(DIR,{store:A.store,auth:A.auth,session:{rehab_web_on_v1:'1'},confirmFn:()=>true});
  ok(await until(()=>ta.ev('webMode')&&ta.ev('state.members.length')===1,8000),'새로 고침 뒤 웹에서 불러옴');
  for(const k of [1,2,3]){edit(ta,'이어서 저장 '+k);
   ok(await until(()=>new RegExp('이어서 저장 '+k).test(B.m.get(FILE).text)&&/웹페이지에 저장됨/.test(pill(ta)),6000),k+'번째 저장 됨',pill(ta))}
  ok(!/보류/.test(pill(ta)),'‘저장 보류’ 안 나옴',pill(ta))}

 console.log('[3] 다른 창이 정말 먼저 저장했으면 여전히 멈추고 덮어쓰지 않음');
 {const Bc=client();await Bc.auth({code:process.env.APP_ACCESS_CODE});const tb=boot(DIR,{store:Bc.store,auth:Bc.auth,session:{rehab_web_on_v1:'1'},confirmFn:()=>true});
  ok(await until(()=>tb.ev('webMode')&&tb.ev('state.members.length')===1,8000),'다른 창도 불러옴');
  edit(ta,'A 창이 먼저');ok(await until(()=>/A 창이 먼저/.test(B.m.get(FILE).text),6000),'A 창 저장');
  edit(tb,'B 창이 나중');ok(await until(()=>/보류/.test(pill(tb)),6000),'B 창은 ‘저장 보류’',pill(tb));
  ok(/A 창이 먼저/.test(B.m.get(FILE).text),'A 창 내용이 남음');
  edit(ta,'A 창 또 저장');ok(await until(()=>/A 창 또 저장/.test(B.m.get(FILE).text)&&/웹페이지에 저장됨/.test(pill(ta)),6000),'A 창은 계속 저장 됨');
  ok(ta.errors.length===0&&tb.errors.length===0,'오류 없음',[ta.errors,tb.errors])}
 done();setTimeout(()=>process.exit(process.exitCode||0),50);
})().catch(e=>{console.error(e);process.exitCode=1});
