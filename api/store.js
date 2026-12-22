'use strict';
// v3.31.0 웹페이지 저장(Vercel 사이트): 직원별 계정으로 로그인하고, 브라우저에서 암호화한 자료만 Vercel Blob(비공개 저장소)에 둔다.
// - 서버는 비밀번호도, 암호를 푸는 열쇠도 받지 않는다. 브라우저가 비밀번호로 두 값을 만든다: 로그인 확인용(authKey)과 암호화용(받지 않음).
// - 서버는 authKey를 scrypt로 한 번 더 감싸 저장하고, 자료는 암호문 그대로 보관한다(서버·Vercel·관리자도 내용을 볼 수 없음).
// - 새 계정은 기관 접속 코드(APP_ACCESS_CODE)를 아는 직원만 만들 수 있다.
// - 필요한 환경변수: BLOB_READ_WRITE_TOKEN(Vercel Blob 저장소를 프로젝트에 연결하면 자동으로 생김), APP_SESSION_SECRET, APP_ACCESS_CODE.
const crypto=require('node:crypto');
const {send,timingEqual,postSameOrigin,jsonBody,isSecure,allowRequest,isLimited}=require('./_shared.cjs');
const COOKIE='rehab_user_session',SESSION_SECONDS=12*60*60;
const PART_MAX=3000000; // 한 번에 받는 암호문 조각(글자). Vercel 함수 요청 한도(4.5MB) 안
const PARTS_MAX=40;     // 조각 40개(약 120MB 암호문)까지
const ROOT='rehab-store/';
let backend=null;
// 시험에서는 가짜 저장소를 넣는다(실제 Vercel Blob에는 접속하지 않음).
function setBackend(b){backend=b}
function blob(){
 if(backend)return backend;
 const B=require('@vercel/blob');
 const readText=async r=>{if(!r||r.statusCode!==200)return null;return await new Response(r.stream).text()};
 backend={
  async get(path){const r=await B.get(path,{access:'private',useCache:false});if(!r)return null;return {text:await readText(r),etag:r.blob.etag}},
  async put(path,text,{ifMatch,create}={}){const opt={access:'private',addRandomSuffix:false,allowOverwrite:!create,contentType:'application/octet-stream'};if(ifMatch)opt.ifMatch=ifMatch;const r=await B.put(path,text,opt);return {etag:r.etag}},
  async del(paths){if(paths.length)await B.del(paths)}
 };
 return backend;
}
const configured=()=>(process.env.BLOB_READ_WRITE_TOKEN||'').length>10||!!backend;
const secretOk=()=>(process.env.APP_SESSION_SECRET||'').length>=32;
const idHash=id=>crypto.createHash('sha256').update('rehab-id:'+id).digest('hex').slice(0,40);
const normId=v=>typeof v==='string'?v.trim().toLowerCase():'';
const ID_RE=/^[a-z0-9가-힣._-]{3,40}$/;
const B64_RE=/^[A-Za-z0-9+/=_-]+$/;
function scrypt(key,salt){return new Promise((res,rej)=>crypto.scrypt(Buffer.from(key,'base64'),Buffer.from(salt,'base64'),32,{N:16384,r:8,p:1},(e,d)=>e?rej(e):res(d.toString('base64'))))}
// 없는 아이디에도 늘 같은 가짜 값을 돌려줘 아이디가 있는지 알아낼 수 없게 한다.
const fakeSalt=id=>crypto.createHmac('sha256',process.env.APP_SESSION_SECRET).update('fake-salt:'+id).digest('base64').slice(0,24);
function makeCookie(req,uid,clear){
 if(clear)return `${COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0`+(isSecure(req)?'; Secure':'');
 const exp=String(Math.floor(Date.now()/1000)+SESSION_SECONDS);
 const sig=crypto.createHmac('sha256',process.env.APP_SESSION_SECRET).update('rehab-user.'+exp+'.'+uid).digest('base64url');
 return `${COOKIE}=u1.${exp}.${uid}.${sig}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}`+(isSecure(req)?'; Secure':'');
}
function sessionUid(req){
 const raw=(String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))||'').slice(COOKIE.length+1);
 const m=/^u1\.(\d{10})\.([0-9a-f]{40})\.([A-Za-z0-9_-]{43})$/.exec(raw);if(!m)return null;
 const exp=Number(m[1]);if(exp<=Date.now()/1000||exp>Date.now()/1000+SESSION_SECONDS+60)return null;
 const sig=crypto.createHmac('sha256',process.env.APP_SESSION_SECRET).update('rehab-user.'+m[1]+'.'+m[2]).digest('base64url');
 return timingEqual(sig,m[3])?m[2]:null;
}
const acctPath=uid=>ROOT+'acct/'+uid+'.json';
const headPath=uid=>ROOT+'data/'+uid+'/head.json';
const partPath=(uid,txn,i)=>ROOT+'data/'+uid+'/'+txn+'-p'+i+'.bin';
async function readJson(path){const r=await blob().get(path);if(!r||r.text==null)return null;try{return {data:JSON.parse(r.text),etag:r.etag}}catch{return null}}
function blobErr(e){const n=String(e&&(e.name||e.constructor&&e.constructor.name)||'');return /PreconditionFailed/i.test(n)||/precondition/i.test(String(e&&e.message))?'conflict':/AlreadyExists|already exists/i.test(n+String(e&&e.message))?'exists':'error'}

module.exports=async function(req,res){
 if(req.method!=='POST')return send(res,405,{error:'POST 요청만 허용합니다.'},{Allow:'POST'});
 if(!postSameOrigin(req)||req.headers['x-requested-with']!=='rehab-app')return send(res,403,{error:'허용되지 않은 요청입니다.'});
 const b=jsonBody(req)||{};const action=String(b.action||'');
 if(action==='status'){const uid=configured()&&secretOk()?sessionUid(req):null;return send(res,200,{configured:configured()&&secretOk(),loggedIn:!!uid})}
 if(!configured()||!secretOk())return send(res,503,{error:'웹페이지 저장소가 아직 연결되지 않았습니다. 관리자가 Vercel에서 Blob 저장소를 연결해야 합니다.'});
 const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0];
 try{
  if(action==='prelogin'||action==='signup'||action==='login'){
   const id=normId(b.id);if(!ID_RE.test(id))return send(res,400,{error:'아이디는 3~40자 영문·숫자·한글(. _ - 가능)로 입력하세요.'});
   const uid=idHash(id);
   if(action==='prelogin'){if(!allowRequest('store-pre',ip,60,10*60*1000))return send(res,429,{error:'요청이 너무 많습니다. 잠시 뒤 다시 시도하세요.'});
    const a=await readJson(acctPath(uid));return send(res,200,{salt:a?a.data.kdfSalt:fakeSalt(id),iter:a?a.data.kdfIter:310000})}
   const authKey=typeof b.authKey==='string'&&b.authKey.length<=100&&B64_RE.test(b.authKey)?b.authKey:'';
   if(!authKey)return send(res,400,{error:'로그인 정보가 올바르지 않습니다.'});
   if(action==='signup'){
    if(isLimited('store-signup',ip,10))return send(res,429,{error:'시도 횟수가 많습니다. 10분 뒤 다시 시도하세요.'});
    const code=typeof b.code==='string'?b.code:'';
    if(!(process.env.APP_ACCESS_CODE||'').length||code.length>256||!timingEqual(code,process.env.APP_ACCESS_CODE)){allowRequest('store-signup',ip,10,10*60*1000);return send(res,401,{error:'기관 접속 코드를 확인하세요. 새 계정은 기관 접속 코드를 아는 직원만 만들 수 있습니다.'})}
    const kdfSalt=typeof b.kdfSalt==='string'&&/^[A-Za-z0-9+/=]{16,64}$/.test(b.kdfSalt)?b.kdfSalt:'';const kdfIter=Number(b.kdfIter);
    if(!kdfSalt||!(kdfIter>=100000&&kdfIter<=2000000))return send(res,400,{error:'계정 정보가 올바르지 않습니다.'});
    if(await readJson(acctPath(uid)))return send(res,409,{error:'이미 있는 아이디입니다. 로그인하거나 다른 아이디를 쓰세요.'});
    const salt=crypto.randomBytes(16).toString('base64');
    try{await blob().put(acctPath(uid),JSON.stringify({v:1,salt,hash:await scrypt(authKey,salt),kdfSalt,kdfIter,created:new Date().toISOString()}),{create:true})}
    catch(e){if(blobErr(e)==='exists')return send(res,409,{error:'이미 있는 아이디입니다.'});throw e}
    return send(res,200,{ok:true},{'Set-Cookie':makeCookie(req,uid)});
   }
   // login
   if(isLimited('store-login',ip,15))return send(res,429,{error:'로그인 시도가 많습니다. 10분 뒤 다시 시도하세요.'});
   const a=await readJson(acctPath(uid));
   const ok=a&&timingEqual(await scrypt(authKey,a.data.salt),a.data.hash);
   if(!ok){allowRequest('store-login',ip,15,10*60*1000);return send(res,401,{error:'아이디 또는 비밀번호가 맞지 않습니다.'})}
   return send(res,200,{ok:true},{'Set-Cookie':makeCookie(req,uid)});
  }
  if(action==='logout')return send(res,200,{ok:true},{'Set-Cookie':makeCookie(req,'',true)});
  const uid=sessionUid(req);if(!uid)return send(res,401,{error:'로그인이 필요합니다(로그인 시간이 지났을 수 있습니다).',code:'login'});
  if(!allowRequest('store-data',uid,600,10*60*1000))return send(res,429,{error:'저장 요청이 너무 많습니다. 잠시 뒤 다시 시도하세요.'});
  const txnOk=t=>typeof t==='string'&&/^[A-Za-z0-9]{8,32}$/.test(t);
  if(action==='head'){const h=await readJson(headPath(uid));return send(res,200,h?{exists:true,rev:h.data.rev,txn:h.data.txn,total:h.data.total,savedAt:h.data.savedAt}:{exists:false,rev:0})}
  if(action==='get'){const i=Number(b.part);if(!txnOk(b.txn)||!(i>=0&&i<PARTS_MAX))return send(res,400,{error:'잘못된 요청입니다.'});const r=await blob().get(partPath(uid,b.txn,i));if(!r||r.text==null)return send(res,404,{error:'저장된 자료 조각을 찾지 못했습니다.'});return send(res,200,{data:r.text})}
  if(action==='put'){const i=Number(b.part);const data=typeof b.data==='string'?b.data:'';
   if(!txnOk(b.txn)||!(i>=0&&i<PARTS_MAX)||!data||data.length>PART_MAX||!B64_RE.test(data))return send(res,400,{error:'잘못된 자료 조각입니다.'});
   await blob().put(partPath(uid,b.txn,i),data);return send(res,200,{ok:true})}
  if(action==='commit'){const total=Number(b.total),base=Number(b.base);
   if(!txnOk(b.txn)||!(total>=1&&total<=PARTS_MAX)||!(base>=0))return send(res,400,{error:'잘못된 요청입니다.'});
   const h=await readJson(headPath(uid));const curRev=h?Number(h.data.rev)||0:0;
   if(!b.force&&curRev!==base)return send(res,409,{error:'다른 창이나 다른 컴퓨터에서 먼저 저장한 자료가 있습니다. 덮어쓰지 않으려고 저장을 멈췄습니다.',code:'conflict'});
   const rev=curRev+1;
   try{await blob().put(headPath(uid),JSON.stringify({v:1,rev,txn:b.txn,total,savedAt:new Date().toISOString()}),h?{ifMatch:h.etag}:{create:true})}
   catch(e){const k=blobErr(e);if(k==='conflict'||k==='exists')return send(res,409,{error:'다른 창에서 동시에 저장했습니다. 덮어쓰지 않으려고 저장을 멈췄습니다.',code:'conflict'});throw e}
   if(h&&txnOk(h.data.txn)&&h.data.txn!==b.txn){const old=[];for(let k=0;k<Math.min(PARTS_MAX,Number(h.data.total)||0);k++)old.push(partPath(uid,h.data.txn,k));try{await blob().del(old)}catch{}}
   return send(res,200,{ok:true,rev})}
  if(action==='clear'){const h=await readJson(headPath(uid));const paths=[headPath(uid)];if(h&&txnOk(h.data.txn))for(let k=0;k<Math.min(PARTS_MAX,Number(h.data.total)||0);k++)paths.push(partPath(uid,h.data.txn,k));await blob().del(paths);return send(res,200,{ok:true})}
  return send(res,400,{error:'알 수 없는 요청입니다.'});
 }catch(e){if(process.env.REHAB_STORE_DEBUG)console.error(e);return send(res,502,{error:'웹페이지 저장소 연결 실패. 잠시 뒤 다시 시도하세요.'})}
};
module.exports.setBackend=setBackend;
