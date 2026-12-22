// v3.28.0 Claude판: 이 파일은 claude.ai 아티팩트로 올린 화면에서만 실을 수 있다(tools/make-claude-artifact.js가 넣음).
// Vercel 사이트(forms.html)는 이 파일을 싣지 않으며, app.js는 window.RehabHost가 없으면 예전처럼 움직인다.
// 하는 일
//  1) AI: 로그인한 Claude 계정의 사용량으로 Claude를 부른다(claude.use('sample')). API 키·서버가 필요 없다.
//  2) 확인·알림 창: Claude 화면 안에서는 브라우저의 confirm/alert 창이 뜨지 않으므로 화면 안 창으로 대신한다.
//  3) 파일 받기: 브라우저가 바로 내려받지 못하므로 Claude의 ‘파일 저장’ 확인을 거쳐 내려받는다.
//  4) 인쇄: Claude 화면 안에서는 인쇄 창이 열리지 않으므로 인쇄용 파일(.html)을 받아 열어서 인쇄한다.
(function(){
'use strict';
const C=window.claude;
if(!C||typeof C.use!=='function')return; // Claude 화면 밖(예: 파일을 직접 연 경우)에서는 아무것도 바꾸지 않음
let sampleFn=null,downloadsNs=null,limits=null;
const ready=Promise.all([
 C.use('sample').then(f=>{sampleFn=f||null;if(f&&f.limits)return f.limits().then(l=>{limits=l}).catch(()=>{})}).catch(()=>{}),
 C.use('downloads').then(d=>{downloadsNs=d||null}).catch(()=>{})
]);

// ---------- 화면 안 확인·알림 창 ----------
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
let queue=Promise.resolve();
function boxDialog(msg,{ok='확인',cancel=null}={}){
 const run=()=>new Promise(res=>{
  let d=document.getElementById('hostDlg');
  if(!d){d=document.createElement('dialog');d.id='hostDlg';d.className='host-dlg';document.body.appendChild(d)}
  d.innerHTML=`<form method="dialog"><div class="host-dlg-msg">${esc(msg).replace(/\n/g,'<br>')}</div><div class="toolbar"><span class="grow"></span>${cancel?`<button type="button" class="btn" data-v="0">${esc(cancel)}</button>`:''}<button type="button" class="btn primary" data-v="1">${esc(ok)}</button></div></form>`;
  let done=false;const fin=v=>{if(done)return;done=true;try{d.close()}catch{}res(v)};
  d.querySelectorAll('button[data-v]').forEach(b=>b.onclick=()=>fin(b.dataset.v==='1'));
  d.oncancel=e=>{e.preventDefault();fin(false)};
  try{d.showModal()}catch{d.setAttribute('open','')}
  const okBtn=d.querySelector('button[data-v="1"]');if(okBtn)okBtn.focus();
 });
 const p=queue.then(run);queue=p.then(()=>{},()=>{});return p}
// 알림은 기다리지 않아도 되므로 window.alert를 화면 안 창으로 바꾼다(코드는 바로 다음으로 진행).
window.alert=msg=>{boxDialog(msg)};
// 확인은 답을 기다려야 하므로 app.js가 await uiConfirm(...)으로 부른다.
window.uiConfirm=msg=>boxDialog(msg,{ok:'확인',cancel:'취소'});

// ---------- Claude 부르기 ----------
const ERR={
 not_granted:'Claude 사용을 허락하지 않았습니다. 화면을 새로 고친 뒤 AI 작성 때 나오는 허락 창에서 ‘허용’을 눌러 주세요.',
 rate_limited:'Claude 사용량 한도에 도달했거나 요청이 너무 잦습니다. 잠시 뒤(사용량 한도라면 한도가 풀린 뒤) 다시 시도해 주세요.',
 prompt_too_large:'보낼 글이 Claude 한 번 요청 한도보다 깁니다. 체크한 상담일지를 줄여 다시 시도해 주세요.',
 session_expired:'Claude 로그인이 끊겼습니다. claude.ai에 다시 로그인한 뒤 화면을 새로 고쳐 주세요.',
 sampling_disabled:'이 계정(또는 조직)에서는 화면 안 Claude 사용이 꺼져 있습니다. 관리자에게 확인해 주세요.',
 refused:'Claude가 이 요청에 답하지 않았습니다. 상담일지에 민감한 표현이 많으면 일부를 줄여 다시 시도해 주세요.',
 empty_completion:'Claude가 빈 답을 보냈습니다. 다시 시도해 주세요.',
 cancelled:'작성을 취소했습니다.',
 upstream_error:'Claude 연결이 잠시 끊겼습니다. 다시 시도해 주세요.'
};
async function ask(prompt,{signal,big=false,onText}={}){
 await ready;
 if(!sampleFn){const e=Error('이 화면에서는 Claude를 부를 수 없습니다. claude.ai에 로그인한 상태로 이 아티팩트 화면을 열어 주세요.');e.status=0;throw e}
 try{
  const r=await sampleFn(String(prompt),{signal,modelTier:big?'complex':'default',cache:false,onText:onText?({text})=>{try{onText(text)}catch{}}:undefined});
  return {text:String(r?.text||''),truncated:!!r?.truncated,tier:r?.modelTierApplied||''};
 }catch(e){
  const code=e?.code||'';const err=Error(ERR[code]||('Claude 요청 실패: '+String(e?.message||e||code||'알 수 없는 오류').slice(0,200)));
  err.status=code==='upstream_error'?0:400; // 사용량 한도·허락 안 함 등은 앱이 자동으로 다시 보내지 않게(사용량 낭비 방지)
  err.hostCode=code;throw err;
 }
}
const maxBytes=()=>Math.max(50000,(limits?.maxPromptBytes||262144)-6000);
const bytes=s=>{s=String(s||'');if(typeof TextEncoder==='function')return new TextEncoder().encode(s).length;let n=0;for(const ch of s){const c=ch.codePointAt(0);n+=c<0x80?1:c<0x800?2:c<0x10000?3:4}return n};

// ---------- 파일 저장 ----------
async function save(blob,name){
 await ready;
 if(!downloadsNs){window.alert('이 화면에서는 파일을 내려받을 수 없습니다. 컴퓨터의 브라우저(claude.ai)에서 열어 주세요.');return false}
 try{await downloadsNs.save({filename:name,data:blob});return true}
 catch(e){const c=e?.code;if(c==='declined')return false;
  window.alert(c==='rejected_extension'?'이 파일 형식은 Claude 화면에서 내려받을 수 없습니다: '+name:c==='host_unavailable'?'이 앱에서는 파일을 저장할 수 없습니다. 컴퓨터의 브라우저에서 열어 주세요.':'파일을 저장하지 못했습니다: '+String(e?.message||c||'').slice(0,150));return false}
}
// 인쇄용 파일: 지금 화면의 양식 부분과 글꼴·꾸밈을 한 파일에 담고, 열면 인쇄 창이 뜨게 한다.
async function printFile(title){
 const main=document.getElementById('content');if(!main){window.alert('인쇄할 양식을 찾지 못했습니다.');return false}
 const clone=main.cloneNode(true);
 const srcEls=[...main.querySelectorAll('input,textarea,select')];
 [...clone.querySelectorAll('input,textarea,select')].forEach((el,i)=>{const src=srcEls[i]||el;const v=src.value??'';
  if(el.tagName==='TEXTAREA'){const div=document.createElement('div');div.className='print-text';div.style.whiteSpace='pre-wrap';div.textContent=v;el.replaceWith(div)}
  else if(el.tagName==='SELECT'){const span=document.createElement('span');span.textContent=src.options?.[src.selectedIndex]?.text||v;el.replaceWith(span)}
  else if(el.type==='checkbox'||el.type==='radio'){if(src.checked)el.setAttribute('checked','');else el.removeAttribute('checked')}
  else el.setAttribute('value',v)});
 let css='';for(const sh of document.styleSheets){try{for(const r of sh.cssRules)css+=r.cssText+'\n'}catch{}}
 css=css.replace(/@font-face\s*\{[^}]*\}/g,''); // 글꼴 파일은 함께 가지 않으므로 컴퓨터 글꼴로 인쇄
 const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}\nbody{background:#fff;font-family:'Malgun Gothic','맑은 고딕',sans-serif}.noprint{display:none!important}</style></head><body class="print-file"><div class="shell"><main class="panel">${clone.innerHTML}</main></div><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),300))<\/script></body></html>`;
 return save(new Blob([html],{type:'text/html'}),title+'.html');
}

// ---------- v3.31.0 웹페이지 저장: 로그인한 Claude 계정의 이 앱 저장 공간(db)에 자료를 둔다 ----------
// 브라우저(localStorage)는 Claude 화면 안에서 막히거나 지워질 수 있어서, 자료를 claude.ai 쪽 저장 공간에 둔다.
// 자리: data/users/<내 계정 id>/ — 그 사람만 읽고 쓸 수 있다(아티팩트 주인·다른 직원도 못 봄). 로그인은 claude.ai 로그인을 그대로 쓴다.
// 문서 하나는 256KB까지라 회원마다 나누고, 긴 회원 자료는 다시 조각(CHUNK 글자)으로 나눈다. 바뀐 조각만 다시 쓴다.
const CHUNK=40000,HEAD='rehab_head',STORE_VER=1;
let dbNs=null,userId=null;
const storeReady=Promise.all([C.use('db').catch(()=>null),C.use('user').catch(()=>null)]).then(async([d,u])=>{
 dbNs=d||null;try{userId=u&&typeof u.id==='function'?await u.id():null}catch{userId=null}
}).catch(()=>{});
function hash(s){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')+':'+s.length}
const safeSeg=s=>String(s||'').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,60)||'x';
const withTimeout=(p,ms,what)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>{const e=Error(what+' 응답이 없습니다(시간 초과).');e.code='timeout';rej(e)},ms))]);
let lastRev=null,known=new Map(),saving=Promise.resolve();
const col=()=>dbNs.collection('data/users/'+userId);
async function retry(fn){try{return await fn()}catch(e){if(e&&e.code==='unavailable'){await new Promise(r=>setTimeout(r,400+Math.random()*600));return fn()}throw e}}
function storeErr(e){const c=e&&e.code||'';const err=Error(c==='quota_exceeded'?'웹페이지 저장 공간이 가득 찼습니다. 오래된 회원 자료를 백업한 뒤 지워 주세요.':c==='revoked'?'이 화면의 저장 권한이 끊겼습니다. 화면을 새로 고쳐 주세요.':c==='timeout'?String(e.message):c==='invalid_argument'?'웹페이지에 저장할 권한이 없거나 자료 형식이 맞지 않습니다.':'웹페이지 저장 실패: '+String(e&&e.message||c||'알 수 없는 오류').slice(0,150));err.code=c||'unknown';return err}
// 저장 공간을 쓸 수 있는지: claude.ai에 로그인한 상태로 이 아티팩트를 열었을 때만 true
async function storeAvailable(){await storeReady;return !!(dbNs&&userId)}
// 불러오기: {ok:true, raw:JSON 글|null, savedAt} 또는 {ok:false, reason}
async function storeLoad(){
 if(!await storeAvailable())return {ok:false,reason:'unavailable'};
 try{
  const h=await withTimeout(retry(()=>col().doc(HEAD).get()),15000,'웹페이지 저장 공간');
  if(!h.exists){lastRev=0;known=new Map();return {ok:true,raw:null}}
  const head=h.data()||{};const pieces=Array.isArray(head.pieces)?head.pieces:[];
  const keys=[];for(const p of pieces)for(const [i,hh] of (p.h||[]).entries())keys.push([p.key+'_'+i,hh]);
  const got=new Map();
  for(let i=0;i<keys.length;i+=6){await Promise.all(keys.slice(i,i+6).map(async([k,hh])=>{const s=await withTimeout(retry(()=>col().doc(k).get()),15000,'웹페이지 저장 공간');const txt=s.exists?String(s.data()?.s??''):null;if(txt==null||hash(txt)!==hh){const e=Error('저장된 자료 조각이 맞지 않습니다('+k+').');e.code='damaged';throw e}got.set(k,txt)}))}
  const text=p=>(p.h||[]).map((_,i)=>got.get(p.key+'_'+i)).join('');
  const metaP=pieces.find(p=>p.key==='meta');const meta=metaP?JSON.parse(text(metaP)):{};
  meta.members=pieces.filter(p=>p.key!=='meta').map(p=>JSON.parse(text(p)));
  lastRev=Number(head.rev)||0;known=new Map(keys);
  return {ok:true,raw:JSON.stringify(meta),savedAt:String(head.savedAt||'')};
 }catch(e){return {ok:false,reason:e&&e.code==='damaged'?'damaged':'error',message:storeErr(e).message}}
}
function splitPieces(obj){
 const {members,...meta}=obj||{};const out=[['meta',JSON.stringify(meta)]];const used=new Set(['meta']);
 (Array.isArray(members)?members:[]).forEach((m,i)=>{let k='m_'+safeSeg(m&&m.id);if(used.has(k))k+='_'+i;used.add(k);out.push([k,JSON.stringify(m)])});
 return out.map(([key,s])=>{const parts=[];for(let i=0;i<s.length||i===0;i+=CHUNK)parts.push(s.slice(i,i+CHUNK));return {key,parts,h:parts.map(hash)}});
}
async function storeSaveNow(obj,opts){
 if(!await storeAvailable()){const e=Error('웹페이지 저장 공간을 쓸 수 없습니다. claude.ai에 로그인한 상태로 열어 주세요.');e.code='unavailable';throw e}
 const pieces=splitPieces(obj);
 try{
  const cur=await withTimeout(retry(()=>col().doc(HEAD).get()),15000,'웹페이지 저장 공간');
  const curRev=cur.exists?Number(cur.data()?.rev)||0:0;
  if(!(opts&&opts.force)&&lastRev!=null&&curRev!==lastRev){const e=Error('다른 창이나 다른 컴퓨터에서 먼저 저장한 자료가 있습니다. 덮어쓰지 않으려고 저장을 멈췄습니다.');e.code='conflict';throw e}
  const prevKeys=new Set(known.keys());const next=new Map();const todo=[];
  for(const p of pieces)p.parts.forEach((s,i)=>{const k=p.key+'_'+i;next.set(k,p.h[i]);if(known.get(k)!==p.h[i])todo.push([k,s])});
  for(let i=0;i<todo.length;i+=4)await Promise.all(todo.slice(i,i+4).map(([k,s])=>withTimeout(retry(()=>col().doc(k).set({s})),30000,'웹페이지 저장 공간')));
  const rev=curRev+1;
  await withTimeout(retry(()=>col().doc(HEAD).set({v:STORE_VER,rev,savedAt:new Date().toISOString(),pieces:pieces.map(p=>({key:p.key,h:p.h}))})),30000,'웹페이지 저장 공간');
  lastRev=rev;known=next;
  for(const k of prevKeys)if(!next.has(k))try{await col().doc(k).delete()}catch{}
  return {ok:true,rev,written:todo.length};
 }catch(e){throw e&&e.code==='conflict'?e:storeErr(e)}
}
// 저장은 한 번에 하나씩(같은 문서에 겹쳐 쓰지 않게) 차례로
function storeSave(obj,opts){const p=saving.then(()=>storeSaveNow(obj,opts));saving=p.then(()=>{},()=>{});return p}
async function storeClear(){if(!await storeAvailable())return false;
 const run=async()=>{try{const h=await col().doc(HEAD).get();const keys=new Set(known.keys());if(h.exists)for(const p of (h.data()?.pieces||[]))(p.h||[]).forEach((_,i)=>keys.add(p.key+'_'+i));await col().doc(HEAD).delete();for(const k of keys)try{await col().doc(k).delete()}catch{}lastRev=0;known=new Map();return true}catch{return false}};
 const p=saving.then(run);saving=p.then(()=>{},()=>{});return p}
const store={available:storeAvailable,load:storeLoad,save:storeSave,clear:storeClear,where:'웹페이지(내 Claude 계정)',label:'내 Claude 계정'};

window.RehabHost={kind:'claude',name:'Claude(로그인한 내 계정)',ready,ask,save,printFile,maxBytes,bytes,store,
 available:()=>!!sampleFn,canSave:()=>!!downloadsNs};
})();
