// v3.31.0 웹페이지 저장(Vercel 사이트, 기관 공용): 기관 접속 코드로 들어온 직원이 모두 같은 기록을 함께 쓴다(기관 결정 2026-12-23).
// - 로그인은 지금의 기관 접속 코드(/api/auth)를 그대로 쓴다. 들어오면 이 탭이 열려 있는 동안 웹페이지 저장을 쓴다.
// - 서버(/api/store)에는 회원 한 명당 한 파일 + 공통 설정 한 파일로 저장한다. 바뀐 회원 파일만 다시 보낸다.
// - 두 직원이 같은 회원을 동시에 고치면 나중 저장은 덮어쓰지 않고 멈춘다(다른 회원끼리는 서로 막지 않음).
// - 다른 직원이 고친 내용은 화면을 새로 고치면 보인다.
// - app.js는 window.RehabWebStore가 있으면 Claude판 저장(claude-host.js store)과 같은 방식으로 쓴다(load/save).
// - Claude판(claude.ai 아티팩트)에서는 이 파일을 싣지 않는다.
(function(){
'use strict';
if(typeof window==='undefined'||window.RehabHost)return;
const API='/api/store',ON_SS='rehab_web_on_v1';
async function post(url,body){
 let r;try{r=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-requested-with':'rehab-app'},body:JSON.stringify(body)})}
 catch(e){const err=Error('서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.');err.code='network';throw err}
 let data={};try{data=await r.json()}catch{}
 if(!r.ok){const err=Error(data.error||('웹페이지 저장 요청 실패('+r.status+')'));err.code=data.code||(r.status===401?'login':r.status===409?'conflict':r.status===503?'unavailable':'error');err.status=r.status;throw err}
 return data;
}
const call=(action,body={})=>post(API,{action,...body});
function hash(s){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16)+':'+s.length}
const safe=s=>String(s||'').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,80)||'x';
const on=()=>{try{return sessionStorage.getItem(ON_SS)==='1'}catch{return false}};
const setOn=v=>{try{if(v)sessionStorage.setItem(ON_SS,'1');else sessionStorage.removeItem(ON_SS)}catch{}};
// 사람마다 다른 것(지금 보는 회원·작성자)은 공용 파일에 넣지 않는다.
const PERSONAL=['memberId','writerId','save'];
let status=null,known=new Map(),saving=Promise.resolve();
async function getStatus(force){if(status&&!force)return status;try{status=await call('status')}catch{status={configured:false,loggedIn:false}}return status}
async function available(){const s=await getStatus();return !!(s.configured&&s.loggedIn)}
const natural=(a,b)=>String(a.label||'').localeCompare(String(b.label||''),'ko',{numeric:true});
async function load(){
 const s=await getStatus(true);
 if(!s.configured)return {ok:false,reason:'unavailable',note:''};
 if(!s.loggedIn){setOn(false);paintBar();return {ok:false,reason:'login',note:'‘웹페이지 저장 (기관 접속 코드)’ 단추로 들어오면 기록이 웹페이지(기관 공용)에 저장되어 시간이 지나도 사라지지 않고, 다른 직원·다른 컴퓨터에서도 같은 기록을 씁니다. 지금은 이 브라우저에만 저장됩니다.'}}
 setOn(true);paintBar();
 try{
  const {items}=await call('list');known=new Map();
  if(!items.length)return {ok:true,raw:null};
  const got=new Map();
  for(let i=0;i<items.length;i+=6)await Promise.all(items.slice(i,i+6).map(async it=>{const r=await call('get',{key:it.key});if(r.exists)got.set(it.key,r)}));
  let meta={};const members=[];
  for(const [k,r] of got){let v;try{v=JSON.parse(r.text)}catch{return {ok:false,reason:'damaged',message:'저장된 자료 형식이 맞지 않습니다('+k+')'}}
   known.set(k,{etag:r.etag,h:hash(r.text)});if(k==='meta')meta=v;else members.push(v)}
  if(!members.length)return {ok:true,raw:null};
  members.sort(natural);
  return {ok:true,raw:JSON.stringify({...meta,members,save:true})};
 }catch(e){if(e.code==='login'){setOn(false);paintBar();return {ok:false,reason:'login',note:'접속 시간이 지났습니다. ‘웹페이지 저장 (기관 접속 코드)’ 단추로 다시 들어와 주세요. 지금은 이 브라우저에만 저장됩니다.'}}return {ok:false,reason:'error',message:e.message}}
}
function pieces(obj){const {members,...rest}=obj||{};const meta={...rest};for(const k of PERSONAL)delete meta[k];
 const out=[['meta',JSON.stringify(meta)]];const used=new Set(['meta']);
 (Array.isArray(members)?members:[]).forEach((m,i)=>{let k='m_'+safe(m&&m.id);if(used.has(k))k=('m_'+safe(m&&m.id)).slice(0,70)+'_'+i;used.add(k);out.push([k,JSON.stringify(m)])});
 return out;
}
async function saveNow(obj,opts){
 const force=!!(opts&&opts.force);const list=pieces(obj);const keep=new Set(list.map(([k])=>k));let written=0;
 for(const [k,text] of list){const h=hash(text);const cur=known.get(k);if(cur&&cur.h===h)continue;
  const r=await call('put',{key:k,text,etag:cur?cur.etag:'',force});known.set(k,{etag:r.etag,h});written++}
 for(const [k,v] of [...known])if(k!=='meta'&&!keep.has(k)){await call('del',{key:k,etag:v.etag,force});known.delete(k);written++}
 return {ok:true,written};
}
function save(obj,opts){const p=saving.then(()=>saveNow(obj,opts));saving=p.then(()=>{},()=>{});return p}
// 공용 자료이므로 한 사람이 ‘저장 끄기’를 해도 서버 자료는 지우지 않는다.
async function clear(){return false}
const quick=()=>on();

// ---------- 기관 접속 코드 창 ----------
function dialog(){
 let d=document.getElementById('webLoginDlg');if(!d){d=document.createElement('dialog');d.id='webLoginDlg';d.className='host-dlg web-login-dlg';document.body.appendChild(d)}
 d.innerHTML=`<form method="dialog" class="web-login-form"><h3 style="margin:0 0 8px">웹페이지 저장 (기관 공용)</h3>
 <p class="muted" style="margin:0 0 10px;font-size:13px">기관 접속 코드를 넣으면 기록이 웹페이지에 저장됩니다. 같은 코드로 들어온 직원은 모두 같은 기록을 봅니다. 공용 PC에서는 다 쓴 뒤 ‘백업·관리’ 화면의 ‘웹페이지 저장에서 나가기’를 누르세요.</p>
 <label class="field">기관 접속 코드<input id="wlCode" type="password" autocomplete="off" maxlength="256" required></label>
 <p id="wlMsg" role="alert" style="color:#b42318;min-height:1.2em;margin:6px 0"></p>
 <div class="toolbar"><span class="grow"></span><button type="button" class="btn" data-wl="cancel">닫기</button><button type="submit" class="btn primary" data-wl="ok">들어가기</button></div></form>`;
 const msg=t=>{d.querySelector('#wlMsg').textContent=t};
 d.querySelector('[data-wl="cancel"]').onclick=()=>{try{d.close()}catch{}};
 d.querySelector('form').onsubmit=async ev=>{ev.preventDefault();const btn=d.querySelector('[data-wl="ok"]');const code=d.querySelector('#wlCode').value;
  if(!code)return msg('기관 접속 코드를 넣어 주세요.');btn.disabled=true;msg('확인 중…');
  try{await post('/api/auth',{code});setOn(true);status={configured:true,loggedIn:true};try{d.close()}catch{}paintBar();window.dispatchEvent(new Event('rehab-web-login'))}
  catch(e){msg(e.message||'들어가지 못했습니다.')}finally{btn.disabled=false}};
 try{d.showModal()}catch{d.setAttribute('open','')}
 const f=d.querySelector('#wlCode');if(f)f.focus();
}
async function logout(){if(!window.confirm('웹페이지 저장에서 나갑니다. 상단 표시가 ‘웹페이지에 저장됨’인지 먼저 확인하세요. 나갈까요?'))return;try{await call('logout')}catch{}setOn(false);status=null;location.reload()}
function paintBar(){
 const pill=document.getElementById('savePill');if(!pill)return;
 let b=document.getElementById('webLoginBtn');
 if(!status||!status.configured){if(b)b.hidden=true;return}
 if(!b){b=document.createElement('button');b.type='button';b.id='webLoginBtn';b.className='btn small';pill.insertAdjacentElement('afterend',b);
  b.addEventListener('click',()=>{if(status&&status.loggedIn&&on())logout();else dialog()})}
 // 들어와 있을 때는 단추를 숨긴다(옆 표시가 ‘웹페이지에 저장됨’을 보여 줌). 나가기는 ‘백업·관리’ 화면에 있다.
 const inside=status.loggedIn&&on();b.hidden=inside;b.textContent='웹페이지 저장 (기관 접속 코드)';
 b.title=inside?'기록이 기관 공용 웹페이지 저장소에 저장됩니다.':'기관 접속 코드로 들어오면 기록이 웹페이지에 저장됩니다.';
}
getStatus().then(paintBar);
// Vercel Blob 무료 요금제는 쓰기(put)가 한 달 2,000번이라, 고친 뒤 1분 모아서 한 번에 저장한다(창을 닫거나 다른 탭으로 가면 바로 저장).
window.RehabWebStore={available,load,save,clear,quick,shared:true,debounceMs:60000,where:'웹페이지(기관 공용)',label:'기관 공용 저장소',login:dialog,logout,inside:()=>!!(status&&status.loggedIn&&on())};
})();
