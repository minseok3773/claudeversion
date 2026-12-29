'use strict';
// v3.31.0 웹페이지 저장(Vercel 사이트, 기관 공용): 기관 접속 코드로 들어온 직원이 모두 같은 기록을 함께 쓴다.
// - 로그인은 지금의 기관 접속 코드(/api/auth, 쿠키 rehab_staff_session)를 그대로 쓴다. 따로 계정을 만들지 않는다(기관 결정 2026-12-23).
// - 자료는 Vercel Blob 비공개 저장소에 회원 한 명당 한 파일 + 공통 설정 한 파일로 둔다. 서버 열쇠(BLOB_READ_WRITE_TOKEN)가 있어야만 읽힌다.
// - 두 직원이 같은 회원을 동시에 고치면 나중 저장은 덮어쓰지 않고 거절한다(ETag 비교). 다른 회원끼리는 서로 막지 않는다.
// - 필요한 환경변수: BLOB_READ_WRITE_TOKEN(Vercel에서 Blob 저장소를 프로젝트에 연결하면 자동으로 생김) + 기존 APP_ACCESS_CODE·APP_SESSION_SECRET.
const {send,postSameOrigin,jsonBody,sessionValid,allowRequest}=require('./_shared.cjs');
const ROOT='rehab-shared/';
const TEXT_MAX=3500000; // 한 파일(회원 한 명) 글자 수 한도. Vercel 함수 요청 한도(4.5MB) 안
let backend=null;
// 시험에서는 가짜 저장소를 넣는다(실제 Vercel Blob에는 접속하지 않음).
function setBackend(b){backend=b}
// 2026-12-29 고침: Vercel Blob은 파일을 읽을 때(get) ETag를 약한 꼴 W/"…"로 주지만, 목록·저장(put)은 강한 꼴 "…"을 주고
// 저장 조건(ifMatch)은 강한 꼴만 받는다. 약한 꼴을 그대로 쓰면 다시 불러온 뒤 첫 저장부터 늘 '충돌'이 났다(2026-12-29 실제 저장소에서 확인).
// 그래서 이 파일을 드나드는 모든 ETag를 강한 꼴로 맞춘다. 값은 같고 앞의 W/만 다르다.
const strongTag=e=>typeof e==='string'?e.replace(/^\s*W\//i,''):e;
function blob(){
 if(backend)return backend;
 const B=require('@vercel/blob');
 backend={
  async list(prefix){const out=[];let cursor;do{const r=await B.list({prefix,cursor,limit:1000});for(const x of r.blobs)out.push({pathname:x.pathname,etag:strongTag(x.etag)});cursor=r.hasMore?r.cursor:undefined}while(cursor);return out},
  async get(path){const r=await B.get(path,{access:'private',useCache:false});if(!r||r.statusCode!==200)return null;return {text:await new Response(r.stream).text(),etag:strongTag(r.blob.etag)}},
  async put(path,text,{ifMatch,create}={}){const opt={access:'private',addRandomSuffix:false,allowOverwrite:!create,contentType:'application/json'};if(ifMatch)opt.ifMatch=strongTag(ifMatch);const r=await B.put(path,text,opt);return {etag:strongTag(r.etag)}},
  async del(paths){if(paths.length)await B.del(paths)}
 };
 return backend;
}
const configured=()=>(process.env.BLOB_READ_WRITE_TOKEN||'').length>10||!!backend;
const KEY_RE=/^(meta|m_[A-Za-z0-9_-]{1,80})$/;
const pathOf=k=>ROOT+k+'.json';
const keyOf=p=>p.startsWith(ROOT)&&p.endsWith('.json')?p.slice(ROOT.length,-5):null;
function blobErr(e){const s=String((e&&e.name||'')+' '+(e&&e.constructor&&e.constructor.name||'')+' '+(e&&e.message||''));return /precondition/i.test(s)?'conflict':/already exists/i.test(s)?'exists':'error'}

module.exports=async function(req,res){
 if(req.method!=='POST')return send(res,405,{error:'POST 요청만 허용합니다.'},{Allow:'POST'});
 if(!postSameOrigin(req)||req.headers['x-requested-with']!=='rehab-app')return send(res,403,{error:'허용되지 않은 요청입니다.'});
 const b=jsonBody(req)||{};const action=String(b.action||'');
 const loggedIn=sessionValid(req);
 if(action==='status')return send(res,200,{configured:configured(),loggedIn});
 // 나가기: 기관 접속 코드 쿠키를 지운다(AI 작성도 다시 코드를 넣어야 함).
 if(action==='logout')return send(res,200,{ok:true},{'Set-Cookie':'rehab_staff_session=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0'+(String(req.headers['x-forwarded-proto']||'').startsWith('https')?'; Secure':'')});
 if(!configured())return send(res,503,{error:'웹페이지 저장소가 아직 연결되지 않았습니다. 관리자가 Vercel에서 Blob 저장소를 연결해야 합니다.'});
 if(!loggedIn)return send(res,401,{error:'기관 접속 코드로 다시 들어와 주세요(접속 시간이 지났을 수 있습니다).',code:'login'});
 const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0];
 if(!allowRequest('store',ip,1500,10*60*1000))return send(res,429,{error:'저장 요청이 너무 많습니다. 잠시 뒤 다시 시도하세요.'});
 try{
  if(action==='list'){const items=(await blob().list(ROOT)).map(x=>({key:keyOf(x.pathname),etag:strongTag(x.etag)})).filter(x=>x.key&&KEY_RE.test(x.key));return send(res,200,{items})}
  const key=String(b.key||'');if(!KEY_RE.test(key))return send(res,400,{error:'잘못된 요청입니다.'});
  if(action==='get'){const r=await blob().get(pathOf(key));return send(res,200,r?{exists:true,text:r.text,etag:strongTag(r.etag)}:{exists:false})}
  if(action==='put'){const text=typeof b.text==='string'?b.text:'';
   if(!text)return send(res,400,{error:'빈 자료는 저장하지 않습니다.'});
   if(text.length>TEXT_MAX)return send(res,413,{error:'회원 한 명의 자료가 너무 커서 저장하지 못했습니다(약 350만 자 한도). 오래된 기록을 백업한 뒤 정리해 주세요.'});
   try{JSON.parse(text)}catch{return send(res,400,{error:'자료 형식이 올바르지 않습니다.'})}
   const etag=typeof b.etag==='string'?strongTag(b.etag):'';
   let opt;if(b.force){const cur=await blob().get(pathOf(key));opt=cur?{ifMatch:strongTag(cur.etag)}:{create:true}}else opt=etag?{ifMatch:etag}:{create:true};
   try{const r=await blob().put(pathOf(key),text,opt);return send(res,200,{ok:true,etag:strongTag(r.etag)})}
   catch(e){const k=blobErr(e);if(k==='conflict'||k==='exists')return send(res,409,{error:'다른 직원(또는 다른 창)이 같은 '+(key==='meta'?'공통 설정':'회원 자료')+'를 먼저 저장했습니다. 덮어쓰지 않으려고 저장을 멈췄습니다.',code:'conflict',key});throw e}}
  if(action==='del'){const etag=typeof b.etag==='string'?strongTag(b.etag):'';const cur=await blob().get(pathOf(key));if(!cur)return send(res,200,{ok:true});
   if(!b.force&&strongTag(cur.etag)!==etag)return send(res,409,{error:'다른 직원이 이 회원 자료를 고친 뒤라 지우지 않았습니다.',code:'conflict',key});
   await blob().del([pathOf(key)]);return send(res,200,{ok:true})}
  return send(res,400,{error:'알 수 없는 요청입니다.'});
 }catch(e){if(process.env.REHAB_STORE_DEBUG)console.error(e);return send(res,502,{error:'웹페이지 저장소 연결 실패. 잠시 뒤 다시 시도하세요.'})}
};
module.exports.setBackend=setBackend;
