// v3.31.0 웹페이지 저장(Vercel 사이트): 직원별 아이디·비밀번호로 로그인하고, 자료를 이 브라우저에서 암호화해 서버(Vercel Blob 비공개 저장소)에 둔다.
// - 비밀번호로 두 열쇠를 만든다(PBKDF2-SHA256): 앞 절반은 로그인 확인용으로 서버에 보내고, 뒤 절반(암호화 열쇠)은 이 브라우저 밖으로 나가지 않는다.
//   그래서 서버·Vercel·관리자도 상담 내용을 볼 수 없다. 비밀번호를 잊으면 자료를 되살릴 수 없으니 암호화 백업을 따로 받아 둔다.
// - 암호화 열쇠는 이 탭이 열려 있는 동안만(sessionStorage) 기억한다. 탭을 닫으면 다시 로그인한다.
// - app.js는 window.RehabWebStore가 있으면 Claude판 저장(claude-host.js store)과 같은 방식으로 쓴다(load/save/clear).
// - Claude판(claude.ai 아티팩트)에서는 이 파일을 싣지 않는다.
(function(){
'use strict';
if(typeof window==='undefined'||window.RehabHost)return;
const API='/api/store',KEY_SS='rehab_web_key_v1',ITER=310000,PART=3000000;
const subtle=()=>(window.crypto&&window.crypto.subtle)||null;
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=u8=>{let s='';const a=new Uint8Array(u8);for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode.apply(null,a.subarray(i,i+0x8000));return btoa(s)};
const unb64=s=>{const bin=atob(s);const a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a};
async function call(action,body={}){
 let r;try{r=await fetch(API,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-requested-with':'rehab-app'},body:JSON.stringify({action,...body})})}
 catch(e){const err=Error('서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.');err.code='network';throw err}
 let data={};try{data=await r.json()}catch{}
 if(!r.ok){const err=Error(data.error||('웹페이지 저장 요청 실패('+r.status+')'));err.code=data.code||(r.status===401?'login':r.status===409?'conflict':r.status===503?'unavailable':'error');err.status=r.status;throw err}
 return data;
}
async function deriveKeys(id,pw,saltB64,iter){
 const S=subtle();if(!S)throw Error('이 브라우저는 암호화를 지원하지 않습니다. 최신 크롬이나 엣지를 쓰세요.');
 const base=await S.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']);
 const bits=new Uint8Array(await S.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('rehab-web:'+id+':'+saltB64),iterations:iter},base,512));
 return {authKey:b64(bits.slice(0,32)),encRaw:b64(bits.slice(32,64))};
}
let keyCache=null;
async function encKey(){const s=sess();if(!s)return null;if(keyCache&&keyCache.raw===s.k)return keyCache.key;const key=await subtle().importKey('raw',unb64(s.k),{name:'AES-GCM'},false,['encrypt','decrypt']);keyCache={raw:s.k,key};return key}
function sess(){try{const v=JSON.parse(sessionStorage.getItem(KEY_SS)||'null');return v&&typeof v.k==='string'&&typeof v.id==='string'?v:null}catch{return null}}
function setSess(id,k){try{sessionStorage.setItem(KEY_SS,JSON.stringify({id,k}))}catch{}}
function clearSess(){keyCache=null;try{sessionStorage.removeItem(KEY_SS)}catch{}}
async function gzip(u8){if(typeof CompressionStream!=='function')return null;try{const s=new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip'));return new Uint8Array(await new Response(s).arrayBuffer())}catch{return null}}
async function gunzip(u8){const s=new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));return new Uint8Array(await new Response(s).arrayBuffer())}
// 봉투: [판 1][압축 1=gzip/0=없음][iv 12][암호문]
async function seal(text){const key=await encKey();if(!key)throw Object.assign(Error('로그인이 필요합니다.'),{code:'login'});
 const plain=enc.encode(text);const z=await gzip(plain);const body=z||plain;const iv=window.crypto.getRandomValues(new Uint8Array(12));
 const ct=new Uint8Array(await subtle().encrypt({name:'AES-GCM',iv},key,body));const out=new Uint8Array(14+ct.length);out[0]=1;out[1]=z?1:0;out.set(iv,2);out.set(ct,14);return b64(out)}
async function open(b){const key=await encKey();if(!key)throw Object.assign(Error('로그인이 필요합니다.'),{code:'login'});
 const a=unb64(b);if(a[0]!==1)throw Error('저장 형식을 알 수 없습니다.');const plain=new Uint8Array(await subtle().decrypt({name:'AES-GCM',iv:a.slice(2,14)},key,a.slice(14)));return dec.decode(a[1]?await gunzip(plain):plain)}
const rid=()=>{const a=window.crypto.getRandomValues(new Uint8Array(12));return Array.from(a,x=>(x%36).toString(36)).join('')};

let status=null,lastRev=null,saving=Promise.resolve();
async function getStatus(force){if(status&&!force)return status;try{status=await call('status')}catch{status={configured:false,loggedIn:false}}return status}
async function available(){const s=await getStatus();return !!(s.configured&&s.loggedIn&&sess())}
async function load(){
 const s=await getStatus(true);
 if(!s.configured)return {ok:false,reason:'unavailable',note:''};
 if(!s.loggedIn||!sess()){clearSessIfLoggedOut(s);return {ok:false,reason:'login',note:'로그인하면 기록이 웹페이지에 저장되어 시간이 지나도 사라지지 않고, 다른 컴퓨터에서도 이어서 쓸 수 있습니다. 지금은 이 브라우저에만 저장됩니다.'}}
 try{const h=await call('head');if(!h.exists){lastRev=0;return {ok:true,raw:null}}
  let txt='';for(let i=0;i<h.total;i++)txt+=(await call('get',{txn:h.txn,part:i})).data;
  let raw;try{raw=await open(txt)}catch(e){return {ok:false,reason:'damaged',message:'저장된 자료를 풀지 못했습니다(비밀번호가 바뀌었거나 자료가 망가짐)'}}
  lastRev=Number(h.rev)||0;return {ok:true,raw,savedAt:h.savedAt||''};
 }catch(e){if(e.code==='login')return {ok:false,reason:'login',note:'로그인 시간이 지났습니다. 다시 로그인해 주세요. 지금은 이 브라우저에만 저장됩니다.'};return {ok:false,reason:'error',message:e.message}}
}
function clearSessIfLoggedOut(s){if(!s.loggedIn)clearSess()}
async function saveNow(obj,opts){
 const box=await seal(JSON.stringify(obj));const parts=[];for(let i=0;i<box.length;i+=PART)parts.push(box.slice(i,i+PART));
 const txn=rid();for(let i=0;i<parts.length;i++)await call('put',{txn,part:i,data:parts[i]});
 const r=await call('commit',{txn,total:parts.length,base:lastRev||0,force:!!(opts&&opts.force)});lastRev=r.rev;return r;
}
function save(obj,opts){const p=saving.then(()=>saveNow(obj,opts));saving=p.then(()=>{},()=>{});return p}
async function clear(){const p=saving.then(async()=>{try{await call('clear');lastRev=0;return true}catch{return false}});saving=p.then(()=>{},()=>{});return p}
const quick=()=>!!sess();

// ---------- 로그인 창 ----------
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function dialog(mode){
 let d=document.getElementById('webLoginDlg');if(!d){d=document.createElement('dialog');d.id='webLoginDlg';d.className='host-dlg web-login-dlg';document.body.appendChild(d)}
 const signup=mode==='signup';
 d.innerHTML=`<form method="dialog" class="web-login-form"><h3 style="margin:0 0 8px">${signup?'새 계정 만들기':'로그인 (웹페이지 저장)'}</h3>
 <p class="muted" style="margin:0 0 10px;font-size:13px">${signup?'직원마다 계정을 하나씩 만듭니다. 기록은 이 브라우저에서 암호화해 저장하므로 서버도 내용을 볼 수 없습니다. <b>비밀번호를 잊으면 기록을 되살릴 수 없으니</b> 암호화 백업을 따로 받아 두세요.':'로그인하면 기록이 웹페이지에 저장되어 시간이 지나도 사라지지 않고, 다른 컴퓨터에서도 이어서 씁니다.'}</p>
 <label class="field">아이디<input id="wlId" autocomplete="username" maxlength="40" required></label>
 <label class="field">비밀번호<input id="wlPw" type="password" autocomplete="${signup?'new-password':'current-password'}" maxlength="200" required></label>
 ${signup?'<label class="field">비밀번호 다시<input id="wlPw2" type="password" autocomplete="new-password" maxlength="200" required></label><label class="field">기관 접속 코드<input id="wlCode" type="password" autocomplete="off" maxlength="256" required></label>':''}
 <p id="wlMsg" role="alert" style="color:#b42318;min-height:1.2em;margin:6px 0"></p>
 <div class="toolbar"><button type="button" class="btn small" data-wl="switch">${signup?'로그인으로':'새 계정 만들기'}</button><span class="grow"></span><button type="button" class="btn" data-wl="cancel">닫기</button><button type="submit" class="btn primary" data-wl="ok">${signup?'계정 만들기':'로그인'}</button></div></form>`;
 const msg=t=>{d.querySelector('#wlMsg').textContent=t};
 d.querySelector('[data-wl="cancel"]').onclick=()=>{try{d.close()}catch{}};
 d.querySelector('[data-wl="switch"]').onclick=()=>dialog(signup?'login':'signup');
 d.querySelector('form').onsubmit=async ev=>{ev.preventDefault();const btn=d.querySelector('[data-wl="ok"]');
  const id=d.querySelector('#wlId').value.trim().toLowerCase(),pw=d.querySelector('#wlPw').value;
  if(!/^[a-z0-9가-힣._-]{3,40}$/.test(id))return msg('아이디는 3~40자 영문·숫자·한글(. _ - 가능)로 입력하세요.');
  if(signup){if(pw.length<8)return msg('비밀번호는 8자 이상으로 정하세요.');if(pw!==d.querySelector('#wlPw2').value)return msg('두 비밀번호가 다릅니다.')}
  btn.disabled=true;msg('확인 중…');
  try{
   let salt,iter;if(signup){salt=b64(window.crypto.getRandomValues(new Uint8Array(18)));iter=ITER}else{const p=await call('prelogin',{id});salt=p.salt;iter=p.iter}
   const k=await deriveKeys(id,pw,salt,iter);
   if(signup)await call('signup',{id,authKey:k.authKey,kdfSalt:salt,kdfIter:iter,code:d.querySelector('#wlCode').value});else await call('login',{id,authKey:k.authKey});
   setSess(id,k.encRaw);status={configured:true,loggedIn:true};lastRev=null;try{d.close()}catch{}paintBar();
   window.dispatchEvent(new Event('rehab-web-login'));
  }catch(e){msg(e.message||'로그인하지 못했습니다.')}finally{btn.disabled=false}
 };
 try{d.showModal()}catch{d.setAttribute('open','')}
 const f=d.querySelector('#wlId');if(f)f.focus();
}
async function logout(){if(!window.confirm('로그아웃합니다. 저장되지 않은 변경이 있으면 먼저 저장 표시가 ‘웹페이지에 저장됨’인지 확인하세요. 로그아웃할까요?'))return;try{await call('logout')}catch{}clearSess();status=null;location.reload()}
function paintBar(){
 const pill=document.getElementById('savePill');if(!pill)return;
 let b=document.getElementById('webLoginBtn');
 if(!status||!status.configured){if(b)b.hidden=true;return}
 if(!b){b=document.createElement('button');b.type='button';b.id='webLoginBtn';b.className='btn small';pill.insertAdjacentElement('afterend',b);
  b.addEventListener('click',()=>{const s=sess();if(s&&status&&status.loggedIn)logout();else dialog('login')})}
 const s=sess();b.hidden=false;b.textContent=s&&status.loggedIn?`${s.id} · 로그아웃`:'로그인 (웹페이지 저장)';
 b.title=s&&status.loggedIn?'기록이 이 계정의 웹페이지 저장 공간에 암호화되어 저장됩니다.':'로그인하면 기록이 웹페이지에 저장됩니다.';
}
getStatus().then(paintBar);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{if(status)paintBar()});

window.RehabWebStore={available,load,save,clear,quick,where:'웹페이지(내 계정)',label:'내 계정',
 login:()=>dialog('login'),_derive:deriveKeys,_seal:seal,_open:open};
})();
