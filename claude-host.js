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

window.RehabHost={kind:'claude',name:'Claude(로그인한 내 계정)',ready,ask,save,printFile,maxBytes,bytes,
 available:()=>!!sampleFn,canSave:()=>!!downloadsNs};
})();
