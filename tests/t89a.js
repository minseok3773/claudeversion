// v3.31.0 — Vercel 사이트 웹페이지 저장: 직원별 로그인, 브라우저 암호화, 서버(가짜 Vercel Blob)에는 암호문만 (가상 자료·가짜 저장소만 사용)
const {boot,ok,done,sleep}=require('./h.js');const {stored57}=require('./fix57.js');
const path=require('path');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
process.env.APP_SESSION_SECRET='t'.repeat(40);process.env.APP_ACCESS_CODE='기관코드-123456789';
const handler=require(path.join(DIR,'api/store.js'));
function fakeBlob(){const m=new Map();let n=0;const ops=[];
 return {m,ops,get:async p=>{ops.push(['get',p]);const v=m.get(p);return v?{text:v.text,etag:v.etag}:null},
  put:async(p,text,{ifMatch,create}={})=>{ops.push(['put',p]);const cur=m.get(p);if(create&&cur){const e=Error('already exists');e.name='BlobAlreadyExistsError';throw e}if(ifMatch&&(!cur||cur.etag!==ifMatch)){const e=Error('precondition failed');e.name='BlobPreconditionFailedError';throw e}const etag='e'+(++n);m.set(p,{text:String(text),etag});return {etag}},
  del:async ps=>{ops.push(['del',ps.length]);for(const p of ps)m.delete(p)}}}
// 가짜 서버: 쿠키 상자를 들고 api/store.js를 직접 부른다
function server(blob){handler.setBackend(blob);const jar={};
 const call=async(body,{origin='https://claude-rehab-plan.vercel.app',xrw='rehab-app'}={})=>{const headers={host:'claude-rehab-plan.vercel.app',origin,'x-requested-with':xrw,'x-forwarded-proto':'https','x-forwarded-for':'1.2.3.4',cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; ')};
  const res={statusCode:200,h:{},setHeader(k,v){this.h[k.toLowerCase()]=v},end(s){this.body=s}};
  await handler({method:'POST',headers,body,socket:{}},res);
  const sc=res.h['set-cookie'];if(sc){const [kv]=String(sc).split(';');const i=kv.indexOf('=');const k=kv.slice(0,i),v=kv.slice(i+1);if(/Max-Age=0/.test(sc))delete jar[k];else jar[k]=v}
  return {status:res.statusCode,data:JSON.parse(res.body||'{}')}};
 return {call,jar}}
const pill=t=>t.$('#savePill')?.textContent||'';
const until=async(f,ms=5000)=>{const t0=Date.now();while(Date.now()-t0<ms){try{if(f())return true}catch{}await sleep(20)}return false};
async function login(t,id,pw,{signup=false,code='기관코드-123456789'}={}){
 await until(()=>t.$('#webLoginBtn')&&!t.$('#webLoginBtn').hidden);t.click('#webLoginBtn');
 const d=t.$('#webLoginDlg');if(signup)t.click(d.querySelector('[data-wl="switch"]'));
 const D=t.$('#webLoginDlg');D.querySelector('#wlId').value=id;D.querySelector('#wlPw').value=pw;if(signup){D.querySelector('#wlPw2').value=pw;D.querySelector('#wlCode').value=code}
 D.querySelector('form').dispatchEvent(new t.w.Event('submit',{cancelable:true}));
 await until(()=>!D.open||/맞지|확인|이미|자/.test(D.querySelector('#wlMsg').textContent)&&!/확인 중/.test(D.querySelector('#wlMsg').textContent),15000);
 return D.querySelector('#wlMsg').textContent}
(async()=>{
 console.log('[1] 서버: 새 계정은 기관 접속 코드가 있어야, 아이디 존재 여부는 감춤');
 {const B=fakeBlob();const S=server(B);
  let r=await S.call({action:'status'});ok(r.data.configured===true&&r.data.loggedIn===false,'저장소 연결됨·로그인 안 됨',r.data);
  r=await S.call({action:'signup',id:'staff1',authKey:'QUJD',kdfSalt:'c2FsdHNhbHRzYWx0c2FsdA==',kdfIter:310000,code:'틀린코드'});ok(r.status===401,'코드 틀리면 계정 못 만듦',r);
  r=await S.call({action:'signup',id:'staff1',authKey:'QUJD',kdfSalt:'c2FsdHNhbHRzYWx0c2FsdA==',kdfIter:310000,code:process.env.APP_ACCESS_CODE});ok(r.status===200&&S.jar.rehab_user_session,'코드 맞으면 계정 생성·로그인',r);
  r=await S.call({action:'signup',id:'STAFF1',authKey:'QUJD',kdfSalt:'c2FsdHNhbHRzYWx0c2FsdA==',kdfIter:310000,code:process.env.APP_ACCESS_CODE});ok(r.status===409,'같은 아이디(대소문자 무시) 다시 못 만듦',r.status);
  const acct=[...B.m.entries()].find(([k])=>k.includes('/acct/'));ok(acct&&!/staff1/.test(acct[0])&&!/QUJD/.test(acct[1].text),'저장소에는 아이디·로그인 값이 그대로 안 남음',acct&&acct[0]);
  const p1=await S.call({action:'prelogin',id:'nobody'}),p2=await S.call({action:'prelogin',id:'nobody'});ok(p1.data.salt===p2.data.salt&&p1.data.salt.length>10,'없는 아이디도 늘 같은 값(있는지 알 수 없음)');
  r=await S.call({action:'login',id:'staff1',authKey:'WFla'});ok(r.status===401,'틀린 비밀번호는 거절');
  r=await S.call({action:'logout'});ok(!S.jar.rehab_user_session,'로그아웃하면 쿠키 지움');
  r=await S.call({action:'head'});ok(r.status===401,'로그인 없이 자료 못 읽음');
  r=await S.call({action:'login',id:'staff1',authKey:'QUJD'});ok(r.status===200,'맞는 값으로 로그인');
  r=await S.call({action:'head'},{origin:'https://evil.example'});ok(r.status===403,'다른 사이트에서 보낸 요청 거절');}

 console.log('[2] 서버: 조각 저장·확정, 다른 창이 먼저 저장하면 409');
 {const B=fakeBlob();const S=server(B);await S.call({action:'signup',id:'staff2',authKey:'QUJD',kdfSalt:'c2FsdHNhbHRzYWx0c2FsdA==',kdfIter:310000,code:process.env.APP_ACCESS_CODE});
  await S.call({action:'put',txn:'aaaaaaaa',part:0,data:'QUJDRA=='});let r=await S.call({action:'commit',txn:'aaaaaaaa',total:1,base:0});ok(r.status===200&&r.data.rev===1,'첫 저장 rev 1',r);
  r=await S.call({action:'head'});ok(r.data.exists&&r.data.txn==='aaaaaaaa','머리 정보');r=await S.call({action:'get',txn:'aaaaaaaa',part:0});ok(r.data.data==='QUJDRA==','조각 그대로 읽힘');
  await S.call({action:'put',txn:'bbbbbbbb',part:0,data:'RUZH'});r=await S.call({action:'commit',txn:'bbbbbbbb',total:1,base:0});ok(r.status===409,'옛 기준(rev 0)으로는 덮어쓰지 못함',r.status);
  r=await S.call({action:'commit',txn:'bbbbbbbb',total:1,base:0,force:true});ok(r.status===200&&r.data.rev===2,'재개(force)는 덮어씀');
  ok(![...B.m.keys()].some(k=>k.includes('aaaaaaaa')),'이전 판 조각은 지움');
  r=await S.call({action:'put',txn:'cccccccc',part:0,data:'<script>'});ok(r.status===400,'암호문 형식 아니면 거절');
  r=await S.call({action:'clear'});ok(r.status===200&&![...B.m.keys()].some(k=>k.includes('/data/')),'지우기')}

 console.log('[3] 화면: 새 계정 만들고 로그인하면 이 브라우저 자료를 웹페이지로 옮김(암호문만 저장)');
 const B=fakeBlob();const S=server(B);const store=b=>S.call(b);
 {const t=boot(DIR,{stored:stored57(),store});
  ok(await until(()=>t.$('#webLoginBtn')&&!t.$('#webLoginBtn').hidden),'상단에 ‘로그인 (웹페이지 저장)’ 단추',t.$('#webLoginBtn')?.textContent);
  ok(/로그인하면 기록이 웹페이지에 저장/.test(t.$('#content').textContent),'로그인 전 안내');
  const msg=await login(t,'staff3','pass-word-1',{signup:true});
  ok(await until(()=>/웹페이지에 저장됨/.test(pill(t)),8000),'로그인 후 ‘웹페이지에 저장됨’',[pill(t),msg]);
  ok(/staff3 · 로그아웃/.test(t.$('#webLoginBtn').textContent),'단추가 ‘아이디 · 로그아웃’');
  const all=[...B.m.values()].map(v=>v.text).join('\n');ok(all.length>100&&!/회원 001|산책|복약/.test(all),'저장소에는 회원 이름·상담 내용이 보이지 않음(암호문)');
  ok(/웹페이지에 저장 \(내 계정\)/.test(t.$('#autosave').parentElement.textContent),'체크 글 ‘웹페이지에 저장 (내 계정)’');
  t.ev("state.view='notes';paint()");t.change(t.$('textarea[data-bind$=".content"]'),'웹 저장으로 고친 내용');
  ok(await until(()=>/웹페이지에 저장됨/.test(pill(t))&&!t.ev('dirty'),6000),'고친 내용 저장됨');
  ok(t.errors.length===0,'오류 없음',t.errors)}

 console.log('[4] 다른 컴퓨터: 브라우저 자료 없이 로그인하면 웹 자료를 불러옴, 비밀번호 틀리면 못 들어감');
 {for(const k of Object.keys(S.jar))delete S.jar[k];const t=boot(DIR,{store});
  const bad=await login(t,'staff3','wrong-pass');ok(/맞지 않습니다/.test(bad),'틀린 비밀번호 안내',bad);
  t.click(t.$('#webLoginDlg').querySelector('[data-wl="cancel"]'));
  await login(t,'staff3','pass-word-1');
  ok(await until(()=>t.ev('member().notes.length')===6&&t.ev('member().notes').some(n=>n.content==='웹 저장으로 고친 내용'),8000),'고친 상담일지까지 불러옴');
  ok(t.ev("member().label")==='회원 001','회원 이름 그대로');
  ok(t.saved()===null,'이 브라우저에는 저장하지 않음')}

 console.log('[5] 새로 고침(같은 탭): 다시 로그인하지 않아도 불러옴');
 {const key=null;const t0=boot(DIR,{store});await login(t0,'staff3','pass-word-1');await until(()=>t0.ev('member().notes.length')===6);
  const ss=t0.w.sessionStorage.getItem('rehab_web_key_v1');
  const t=boot(DIR,{store,session:{rehab_web_key_v1:ss}});
  ok(/불러오는 중/.test(pill(t)),'처음엔 ‘불러오는 중’',pill(t));
  ok(await until(()=>t.ev('member().notes.length')===6&&t.ev('webMode'),8000),'로그인 창 없이 불러옴')}

 console.log('[6] 저장소가 연결 안 된 사이트는 예전 그대로(로그인 단추 없음)');
 {const t=boot(DIR,{stored:stored57(),store:async()=>({status:503,data:{error:'x'}})});await sleep(150);
  ok(!t.$('#webLoginBtn')||t.$('#webLoginBtn').hidden,'로그인 단추 안 보임');ok(/브라우저/.test(pill(t))&&!/로그인하면/.test(t.$('#content').textContent),'브라우저 저장·안내 없음',pill(t));
  t.ev("member().notes[0].content='로컬';persist()");await sleep(600);ok(t.saved()?.members?.[0]?.notes?.some(n=>n.content==='로컬'),'브라우저에 저장됨')}
 done();setTimeout(()=>process.exit(process.exitCode||0),50);
})().catch(e=>{console.error(e);process.exitCode=1});
