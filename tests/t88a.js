// v3.31.0 — Claude판 웹페이지 저장: 자료를 로그인한 Claude 계정의 저장 공간(db, data/users/<id>/)에 두고 다시 열면 이어서 쓴다 (가상 자료·가짜 저장 공간만 사용)
const {boot,ok,done,sleep,KEY}=require('./h.js');const {stored57}=require('./fix57.js');
const path=require('path'),fs=require('fs');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
const {asyncify}=require(path.join(DIR,'tools/make-claude-artifact.js'));
const APP=asyncify(fs.readFileSync(path.join(DIR,'app.js'),'utf8')).code;
// 가짜 저장 공간: 문서 하나 256KiB 넘으면 거절, 다른 사람 자리(data/users/남의 id)는 못 씀
function fakeDb(uid='u1'){const docs=new Map();const writes=[];let failNext=null;
 const mk=(p)=>({id:p.split('/').pop(),path:p,
  get:async()=>{await sleep(1);const d=docs.get(p);return {id:p.split('/').pop(),exists:!!d,data:()=>d?JSON.parse(d):undefined,metadata:{fromCache:false,hasPendingWrites:false}}},
  set:async(data)=>{await sleep(1);if(failNext){const e=failNext;failNext=null;throw e}if(!p.startsWith('data/users/'+uid+'/')){const e=Error('not yours');e.code='invalid_argument';throw e}const j=JSON.stringify(data);if(Buffer.byteLength(j)>256*1024){const e=Error('too big '+Buffer.byteLength(j));e.code='invalid_argument';throw e}docs.set(p,j);writes.push(p)},
  delete:async()=>{docs.delete(p)}});
 return {docs,writes,failOnce:e=>{failNext=e},db:{collection:c=>({path:c,doc:id=>mk(c+'/'+id)}),doc:p=>mk(p)},user:{id:async()=>uid}}}
const host=(F)=>({sample:null,downloads:null,db:F?F.db:null,user:F?F.user:null,app:APP});
function autoDialogs(t,answers=[]){const seen=[];let stop=false;
 (async()=>{while(!stop){const d=t.$('#hostDlg');if(d&&d.open){seen.push(d.querySelector('.host-dlg-msg').textContent);const a=answers.length?answers.shift():true;const b=d.querySelector(`button[data-v="${a?1:(d.querySelector('button[data-v="0"]')?0:1)}"]`);b.click()}await sleep(5)}})();
 return {seen,stop:()=>{stop=true}}}
const pill=t=>t.$('#savePill')?.textContent||'';
const until=async(f,ms=4000)=>{const t0=Date.now();while(Date.now()-t0<ms){if(f())return true;await sleep(20)}return false};
(async()=>{
 const F=fakeDb();
 console.log('[1] 처음 열 때: 이 브라우저에 있던 자료를 웹페이지 저장 공간으로 옮김');
 {const t=boot(DIR,{stored:stored57(),host:host(F)});
  ok(await until(()=>F.docs.has('data/users/u1/rehab_head')),'저장 공간에 머리 문서가 생김',[...F.docs.keys()]);
  await until(()=>/웹페이지에 저장됨/.test(pill(t)));
  ok(/웹페이지에 저장됨/.test(pill(t)),'상단에 ‘웹페이지에 저장됨’',pill(t));
  ok(/웹페이지에 저장 \(내 Claude 계정\)/.test(t.$('#autosave').parentElement.textContent)&&t.$('#autosave').checked,'저장 체크 글이 웹페이지로 바뀌고 켜짐',t.$('#autosave').parentElement.textContent);
  ok(/옮겼습니다/.test(t.$('#content').textContent),'옮겼다는 안내');
  ok([...F.docs.keys()].every(k=>k.startsWith('data/users/u1/')),'모두 내 자리(data/users/내 id/)에만 씀');
  ok(t.errors.length===0,'오류 없음',t.errors)}

 console.log('[2] 다른 컴퓨터(브라우저 저장 없음)에서 열어도 자료가 그대로, 고치면 저장됨');
 {const t=boot(DIR,{host:host(F)});
  ok(await until(()=>t.ev('member().notes.length')===6),'상담일지 6건을 웹에서 불러옴',t.ev('member().notes.length'));
  ok(t.ev("member().label")==='회원 001','회원 이름도 그대로');
  t.ev("state.view='notes';paint()");const ta=t.$('textarea[data-bind$=".content"]');ok(!!ta,'상담내용 칸 있음');
  t.change(ta,'웹 저장 시험으로 고친 상담 내용');
  ok(/저장 (중|대기)/.test(pill(t)),'고치면 ‘웹페이지 저장 중/대기’',pill(t));
  ok(await until(()=>/웹페이지에 저장됨/.test(pill(t)),5000),'잠시 뒤 ‘웹페이지에 저장됨’',pill(t));
  const t2=boot(DIR,{host:host(F)});await until(()=>t2.ev('member().notes.length')===6);
  ok(t2.ev('member().notes').some(n=>n.content==='웹 저장 시험으로 고친 상담 내용'),'다시 열면 고친 내용이 있음');
  ok(t2.saved()===null,'브라우저(localStorage)에는 쓰지 않음')}

 console.log('[3] 긴 자료는 조각으로 나눠 저장(문서 하나 256KB 한도)');
 {const st=stored57();const m=st.members[0];for(let i=0;i<40;i++)m.notes.push({date:'2026-10-'+String(1+i%28).padStart(2,'0'),topic:'긴 상담 '+i,content:'가나다라마바사아자차카타파하 '.repeat(700)+i,result:'참여함.',included:false});
  const G=fakeDb();const t=boot(DIR,{stored:st,host:host(G)});
  ok(await until(()=>G.docs.has('data/users/u1/rehab_head'),6000),'저장됨');
  const sizes=[...G.docs.values()].map(v=>Buffer.byteLength(v));ok(sizes.length>5&&Math.max(...sizes)<256*1024,'여러 조각·모두 256KB 아래',[sizes.length,Math.max(...sizes)]);
  const t2=boot(DIR,{host:host(G)});ok(await until(()=>t2.ev('member().notes.length')===46,6000),'다시 열면 46건 모두',t2.ev('member().notes.length'));
  ok(t2.ev("member().notes.find(n=>n.topic==='긴 상담 39').content.endsWith('39')"),'긴 글 끝까지 그대로');
  // 한 회원만 고치면 바뀐 조각만 다시 씀
  await until(()=>/웹페이지에 저장됨/.test(pill(t2)));const before=G.writes.length;
  t2.ev("state.members.push(newMember(2));persist()");await until(()=>G.writes.length>before&&/웹페이지에 저장됨/.test(pill(t2)),5000);
  ok(G.writes.length-before<=3,'바뀐 부분만 다시 씀(전체를 다시 쓰지 않음)',G.writes.length-before)}

 console.log('[4] 다른 창에서 먼저 저장했으면 덮어쓰지 않고 멈춤');
 {const H=fakeDb();const a=boot(DIR,{stored:stored57(),host:host(H)});await until(()=>H.docs.has('data/users/u1/rehab_head'));await until(()=>/웹페이지에 저장됨/.test(pill(a)));
  const b=boot(DIR,{host:host(H)});await until(()=>b.ev('member().notes.length')===6);
  a.ev("member().notes[0].content='A 창에서 고침';persist()");await sleep(1700);await until(()=>/웹페이지에 저장됨/.test(pill(a)));
  b.ev("member().notes[0].content='B 창에서 고침';persist()");await until(()=>/보류/.test(pill(b)),5000);
  ok(/보류/.test(pill(b))&&/먼저 저장한 자료/.test(b.$('#content').textContent),'B 창은 저장 보류 안내',pill(b));
  const c=boot(DIR,{host:host(H)});await until(()=>c.ev('member().notes.length')===6);
  ok(c.ev('member().notes').some(n=>n.content==='A 창에서 고침')&&!c.ev('member().notes').some(n=>n.content==='B 창에서 고침'),'A 창 자료가 그대로 남음');
  // 백업 후 저장 재개를 누르면 B 내용으로 덮어씀
  const btn=b.$('[data-act="unblock-save"]');ok(!!btn,'‘백업 후 저장 재개’ 단추');if(btn){const D=autoDialogs(b);b.click(btn);await until(()=>/웹페이지에 저장됨/.test(pill(b)),5000);
   const d=boot(DIR,{host:host(H)});await until(()=>d.ev('member().notes.length')===6);ok(d.ev('member().notes').some(n=>n.content==='B 창에서 고침'),'재개하면 B 창 내용으로 저장');D.stop()}}

 console.log('[5] 저장된 조각이 망가졌으면 덮어쓰지 않음');
 {const H=fakeDb();const a=boot(DIR,{stored:stored57(),host:host(H)});await until(()=>H.docs.has('data/users/u1/rehab_head'));await until(()=>/웹페이지에 저장됨/.test(pill(a)));
  const k=[...H.docs.keys()].find(x=>/\/m_/.test(x));H.docs.set(k,JSON.stringify({s:'망가짐'}));const snap=JSON.stringify([...H.docs]);
  const b=boot(DIR,{host:host(H)});await until(()=>/보류/.test(pill(b)));
  ok(/읽지 못했습니다/.test(b.$('#content').textContent),'읽지 못했다는 안내');
  b.ev("member().notes.push({date:'2026-10-01',topic:'새 일지',content:'x',included:false});persist()");await sleep(1800);
  ok(JSON.stringify([...H.docs])===snap,'저장 공간은 손대지 않음')}

 console.log('[6] 저장을 끄면 웹페이지 자료를 지움');
 {const H=fakeDb();const a=boot(DIR,{stored:stored57(),host:host(H)});await until(()=>/웹페이지에 저장됨/.test(pill(a)));
  const D=autoDialogs(a);a.change('#autosave',false);ok(await until(()=>H.docs.size===0),'저장 공간이 비워짐',H.docs.size);ok(/웹페이지 저장 꺼짐/.test(pill(a)),'‘웹페이지 저장 꺼짐’',pill(a));D.stop()}

 console.log('[7] 저장 공간을 쓸 수 없으면(로그인 안 함 등) 예전처럼 브라우저 저장');
 {const t=boot(DIR,{stored:stored57(),host:host(null)});await sleep(80);
  ok(/브라우저/.test(pill(t))&&/이 브라우저에만 저장/.test(t.$('#content').textContent),'브라우저 저장 + 안내',pill(t));
  t.ev("member().notes[0].content='로컬 저장';persist()");await sleep(600);ok(t.saved()?.members?.[0]?.notes?.some(n=>n.content==='로컬 저장'),'브라우저에 저장됨')}

 console.log('[8] 저장 실패(공간 가득 등)는 알리고 다음 변경 때 다시 시도');
 {const H=fakeDb();const a=boot(DIR,{stored:stored57(),host:host(H)});await until(()=>/웹페이지에 저장됨/.test(pill(a)));
  const e=Error('full');e.code='quota_exceeded';H.failOnce(e);a.ev("member().notes[0].content='실패 시험';persist()");
  ok(await until(()=>/실패/.test(pill(a)),5000),'‘웹페이지 저장 실패’ 표시',pill(a));
  ok(a.logs.some(l=>l[0]==='alert'&&/가득/.test(l[1]))||/가득/.test(a.w.document.getElementById('hostDlg')?.textContent||''),'가득 찼다는 알림');
  a.ev("member().notes[0].content='다시 시도';persist()");ok(await until(()=>/웹페이지에 저장됨/.test(pill(a)),5000),'다음 변경 때 저장됨',pill(a))}

 console.log('[9] Vercel 사이트(Claude 밖)는 예전 그대로 브라우저 저장');
 {const t=boot(DIR,{stored:stored57()});await sleep(30);ok(/브라우저/.test(pill(t))&&!t.ev('webMode'),'브라우저 저장',pill(t));
  ok(/이 브라우저에 저장/.test(t.$('#autosave').parentElement.textContent),'체크 글 그대로')}
 done();setTimeout(()=>process.exit(process.exitCode||0),50);
})();
