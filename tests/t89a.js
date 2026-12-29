// v3.31.0 — Vercel 사이트 웹페이지 저장(기관 공용): 기관 접속 코드로 들어온 직원이 같은 기록을 함께 씀 (가상 자료·가짜 Vercel Blob만 사용)
const {boot,ok,done,sleep}=require('./h.js');const {stored57}=require('./fix57.js');
const path=require('path');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
process.env.APP_SESSION_SECRET='t'.repeat(40);process.env.APP_ACCESS_CODE='기관코드-123456789';process.env.GEMINI_API_KEY='g'.repeat(30);
const handler=require(path.join(DIR,'api/store.js'));const authH=require(path.join(DIR,'api/auth.js'));
function fakeBlob(){const m=new Map();let n=0;
 return {m,list:async pre=>[...m.keys()].filter(k=>k.startsWith(pre)).map(k=>({pathname:k,etag:m.get(k).etag})),get:async p=>{const v=m.get(p);return v?{text:v.text,etag:v.etag}:null},
  put:async(p,text,{ifMatch,create}={})=>{const cur=m.get(p);if(create&&cur){const e=Error('Vercel Blob: This blob already exists');throw e}if(ifMatch&&(!cur||cur.etag!==ifMatch)){const e=Error('Vercel Blob: Precondition failed: ETag mismatch.');throw e}const etag='e'+(++n);m.set(p,{text:String(text),etag});return {etag}},
  del:async ps=>{for(const p of ps)m.delete(p)}}}
// 가짜 서버: 쿠키 상자를 들고 api/store.js·api/auth.js를 직접 부른다(직원 한 사람 = 상자 하나)
function client(){const jar={};
 const run=async(h,body,{origin='https://claude-rehab-plan.vercel.app'}={})=>{const headers={host:'claude-rehab-plan.vercel.app',origin,'x-requested-with':'rehab-app','x-forwarded-proto':'https','x-forwarded-for':'1.2.3.'+Math.floor(Math.random()*200),cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; ')};
  const res={statusCode:200,h:{},setHeader(k,v){this.h[k.toLowerCase()]=v},end(s){this.body=s}};
  await h({method:'POST',headers,body,socket:{}},res);
  const sc=res.h['set-cookie'];if(sc){const [kv]=String(sc).split(';');const i=kv.indexOf('=');const k=kv.slice(0,i),v=kv.slice(i+1);if(/Max-Age=0/.test(sc))delete jar[k];else jar[k]=v}
  return {status:res.statusCode,data:JSON.parse(res.body||'{}')}};
 return {jar,store:b=>run(handler,b),auth:b=>run(authH,b),run}}
const pill=t=>t.$('#savePill')?.textContent||'';
const until=async(f,ms=5000)=>{const t0=Date.now();while(Date.now()-t0<ms){try{if(f())return true}catch{}await sleep(20)}return false};
async function enter(t,code='기관코드-123456789'){
 await until(()=>t.$('#webLoginBtn')&&!t.$('#webLoginBtn').hidden);t.click('#webLoginBtn');
 const D=t.$('#webLoginDlg');D.querySelector('#wlCode').value=code;D.querySelector('form').dispatchEvent(new t.w.Event('submit',{cancelable:true}));
 await until(()=>!D.open||(D.querySelector('#wlMsg').textContent&&!/확인 중/.test(D.querySelector('#wlMsg').textContent)),8000);
 return D.open?D.querySelector('#wlMsg').textContent:''}
const B=fakeBlob();handler.setBackend(B);
(async()=>{
 console.log('[1] 서버: 기관 접속 코드로 들어와야 읽고 쓸 수 있음');
 {const C=client();
  let r=await C.store({action:'status'});ok(r.data.configured&&!r.data.loggedIn,'저장소 연결됨·안 들어옴',r.data);
  r=await C.store({action:'list'});ok(r.status===401,'코드 없이 목록 못 봄');
  r=await C.auth({code:'틀린코드'});ok(r.status===401,'틀린 코드 거절');
  r=await C.auth({code:process.env.APP_ACCESS_CODE});ok(r.status===200&&C.jar.rehab_staff_session,'맞는 코드로 들어옴');
  r=await C.store({action:'put',key:'m_a',text:'{"id":"a","label":"회원 A"}'});ok(r.status===200&&r.data.etag,'회원 파일 저장');const e1=r.data.etag;
  r=await C.store({action:'put',key:'m_a',text:'{"id":"a","label":"회원 A2"}'});ok(r.status===409,'옛 기준 없이 덮어쓰기는 거절');
  r=await C.store({action:'put',key:'m_a',text:'{"id":"a","label":"회원 A2"}',etag:e1});ok(r.status===200,'기준(etag)이 맞으면 저장');
  r=await C.store({action:'put',key:'m_a',text:'{"id":"a","label":"회원 A3"}',etag:e1});ok(r.status===409,'다른 사람이 먼저 고친 뒤면 거절');
  r=await C.store({action:'put',key:'../x',text:'{}'});ok(r.status===400,'이상한 이름 거절');
  r=await C.store({action:'put',key:'m_b',text:'<html>'});ok(r.status===400,'JSON 아니면 거절');
  r=await C.store({action:'list'},{});ok(r.data.items.length===1&&r.data.items[0].key==='m_a','목록');
  r=await C.run(handler,{action:'list'},{origin:'https://evil.example'});ok(r.status===403,'다른 사이트 요청 거절');
  r=await C.store({action:'logout'});ok(!C.jar.rehab_staff_session,'나가기는 쿠키 지움');
  B.m.clear()}

 console.log('[2] 화면: 첫 직원이 코드로 들어오면 이 브라우저 자료가 공용 저장소로 옮겨짐');
 const A=client();
 {const t=boot(DIR,{stored:stored57(),store:A.store,auth:A.auth});
  ok(await until(()=>t.$('#webLoginBtn')&&!t.$('#webLoginBtn').hidden),'상단 ‘웹페이지 저장 (기관 접속 코드)’ 단추',t.$('#webLoginBtn')?.textContent);
  ok(/기관 공용/.test(t.$('#content').textContent),'들어오기 전 안내');
  const bad=await enter(t,'틀린코드');ok(/코드/.test(bad),'틀린 코드 안내',bad);t.click(t.$('#webLoginDlg [data-wl="cancel"]'));
  await enter(t);
  ok(await until(()=>/웹페이지에 저장됨/.test(pill(t)),8000),'‘웹페이지에 저장됨’',pill(t));
  ok(t.$('#webLoginBtn').hidden,'들어온 뒤 상단 단추는 숨김(‘웹페이지에 저장됨’ 표시만)');
  ok(!/나가기/.test(t.$('.tb-save').textContent),'상단에 ‘나가기’ 글자 없음',t.$('.tb-save').textContent);
  t.ev("state.view='backup';paint()");ok(!!t.$('[data-act="web-logout"]'),'‘백업·관리’ 화면에 ‘웹페이지 저장에서 나가기’');t.ev("state.view='notes';paint()");
  ok([...B.m.keys()].some(k=>/m_mem-a/.test(k))&&B.m.has('rehab-shared/meta.json'),'회원 파일·공통 설정 파일 생김',[...B.m.keys()]);
  ok(!/"memberId"/.test(B.m.get('rehab-shared/meta.json').text),'지금 보는 회원 같은 개인 설정은 공용 파일에 안 넣음');
  ok(/웹페이지에 저장 \(기관 공용 저장소\)/.test(t.$('#autosave').parentElement.textContent),'체크 글');
  t.ev("state.view='notes';paint()");t.change(t.$('textarea[data-bind$=".content"]'),'A 직원이 고친 내용');ok(/저장 대기 \(곧 저장\)/.test(pill(t))&&t.ev('WEB.debounceMs')===60000,'고친 뒤 1분 모아서 저장(무료 쓰기 횟수 아낌)',pill(t));t.flush();
  ok(await until(()=>/웹페이지에 저장됨/.test(pill(t))&&!t.ev('dirty'),6000),'고친 내용 저장됨');
  ok(t.errors.length===0,'오류 없음',t.errors)}

 console.log('[3] 다른 직원(다른 컴퓨터): 코드로 들어오면 같은 기록, 자기 브라우저에만 있던 회원은 더할지 물음');
 const Bc=client();let tb;
 {const st=stored57();st.members[0].id='mem-z';st.members[0].label='회원 099';
  tb=boot(DIR,{stored:st,store:Bc.store,auth:Bc.auth,confirmFn:m=>true});await enter(tb);
  ok(await until(()=>tb.ev('state.members.length')===2,8000),'공용 회원 + 내 회원 = 2명',tb.ev('state.members.length'));
  ok(tb.logs.some(l=>l[0]==='confirm'&&/이 브라우저에만 있는 회원 1명/.test(l[1])),'더할지 물어봄');
  ok(tb.ev("state.members.find(m=>m.id==='mem-a').notes").some(n=>n.content==='A 직원이 고친 내용'),'A 직원이 고친 내용이 보임');
  ok(await until(()=>[...B.m.keys()].some(k=>/m_mem-z/.test(k)),6000),'더한 회원도 공용 저장소에 저장')}

 console.log('[4] 두 직원이 같은 회원을 동시에 고치면 나중 저장은 멈춤, 다른 회원은 서로 안 막음');
 {const ta=boot(DIR,{store:A.store,auth:A.auth,session:{rehab_web_on_v1:'1'}});await until(()=>ta.ev('webMode')&&ta.ev('state.members.length')===2,8000);
  ta.ev("state.members.find(m=>m.id==='mem-a').notes[0].content='A가 먼저';persist();flushPersist()");await sleep(300);await until(()=>/웹페이지에 저장됨/.test(pill(ta)));
  tb.ev("state.members.find(m=>m.id==='mem-a').notes[0].content='B가 나중';persist();flushPersist()");
  ok(await until(()=>/보류/.test(pill(tb)),6000),'B는 ‘저장 보류’',pill(tb));
  ok(/먼저 저장/.test(tb.$('#content').textContent),'먼저 저장했다는 안내');
  ok(/A가 먼저/.test(B.m.get('rehab-shared/m_mem-a.json').text),'A 내용이 남음');
  ta.ev("state.members.find(m=>m.id==='mem-z').notes[0].content='A가 Z 회원 고침';persist();flushPersist()");
  ok(await until(()=>/A가 Z 회원 고침/.test(B.m.get('rehab-shared/m_mem-z.json').text),6000),'다른 회원 저장은 됨')}

 console.log('[5] 새로 고침(같은 탭)은 다시 코드 없이 불러옴, 저장 끄기는 공용 자료를 지우지 않음');
 {const t=boot(DIR,{store:A.store,auth:A.auth,session:{rehab_web_on_v1:'1'},confirmFn:()=>true});
  ok(/불러오는 중/.test(pill(t)),'처음엔 ‘불러오는 중’',pill(t));
  ok(await until(()=>t.ev('webMode')&&t.ev('state.members.length')===2,8000),'코드 없이 불러옴');
  const n=B.m.size;t.change('#autosave',false);await sleep(200);ok(B.m.size===n&&/저장 꺼짐/.test(pill(t)),'저장 끄기는 공용 자료 그대로',[B.m.size,n,pill(t)])}

 console.log('[6] 저장소가 연결 안 된 사이트는 예전 그대로');
 {const t=boot(DIR,{stored:stored57(),store:async()=>({status:200,data:{configured:false,loggedIn:false}})});await sleep(150);
  ok(!t.$('#webLoginBtn')||t.$('#webLoginBtn').hidden,'단추 안 보임');ok(/브라우저/.test(pill(t))&&!/기관 공용/.test(t.$('#content').textContent),'브라우저 저장·안내 없음',pill(t));
  t.ev("member().notes[0].content='로컬';persist()");await sleep(600);ok(t.saved()?.members?.[0]?.notes?.some(n=>n.content==='로컬'),'브라우저에 저장됨')}
 done();setTimeout(()=>process.exit(process.exitCode||0),50);
})().catch(e=>{console.error(e);process.exitCode=1});
