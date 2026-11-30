// v3.28.0 — Claude판(claude.ai 아티팩트): 로그인한 Claude 계정으로 AI 작성, 화면 안 확인 창, 파일 받기·인쇄 (가상 자료·가짜 답만 사용)
const {boot,ok,done,sleep}=require('./h.js');const {stored57}=require('./fix57.js');const {makeAI}=require('./fakeai.js');
const path=require('path'),fs=require('fs');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
const {asyncify}=require(path.join(DIR,'tools/make-claude-artifact.js'));
const APP=asyncify(fs.readFileSync(path.join(DIR,'app.js'),'utf8'));
const splitAI=ai=>body=>{const p=String(body.prompt);if(!/===== \[step1\]/.test(p))return ai(body);const parts=p.split(/===== \[step\d\] [^=]+ =====\n/).slice(1);const out={};parts.forEach((x,i)=>{out['step'+(i+1)]=ai({prompt:x})});return out};
function fakeHost({answer,fail}={}){const calls=[],saves=[];
 const sample=async(input,opts={})=>{calls.push({input:String(input),opts});if(fail)throw fail;const out=answer?answer(String(input)):splitAI(makeAI())({prompt:String(input)});const text=typeof out==='string'?out:JSON.stringify(out);opts.onText?.({text,delta:text});return {text,truncated:false,modelTierApplied:opts.modelTier||'default'}};
 sample.limits=async()=>({maxPromptBytes:262144});
 const downloads={save:async({filename,data})=>{saves.push({filename,size:data.size,type:data.type,data});return {}}};
 return {sample,downloads,calls,saves}}
// 화면 안 확인 창을 대신 눌러 주는 도우미: answers의 앞에서부터 하나씩(없으면 확인) 누르고 글을 기록한다.
function autoDialogs(t,answers=[]){const seen=[];let stop=false;
 (async()=>{while(!stop){const d=t.$('#hostDlg');if(d&&d.open){const msg=d.querySelector('.host-dlg-msg').textContent;seen.push(msg);const a=answers.length?answers.shift():true;
   const b=d.querySelector(`button[data-v="${a?1:(d.querySelector('button[data-v="0"]')?0:1)}"]`);b.click()}await sleep(5)}})();
 return {seen,stop:()=>{stop=true}}}
const ON={rehab_gemini_oneshot_v1:'off'}; // Claude판은 이 설정과 상관없이 한 번에 보냄
(async()=>{
 console.log('[1] Claude판 변환: confirm이 모두 화면 안 확인 창으로');
 {ok(APP.confirms>=80&&APP.problems.length===0,'confirm 전부 바꿈·사람이 볼 곳 없음',[APP.confirms,APP.problems]);
  ok(!/(?<![\w.])confirm\(/.test(APP.code.replace(/Promise\.resolve\(confirm\(msg\)\)/,'')),'남은 confirm( 없음');
  ok(/await uiConfirm\('AI로 보내기 전 확인/.test(APP.code)&&/async function piiSendCheck/.test(APP.code),'가명 처리 확인 창도 기다렸다가 진행');}

 console.log('[2] AI 작성: 로그인한 Claude 계정으로 한 번 요청, 서버(Gemini)는 부르지 않음');
 {const H=fakeHost();const t=boot(DIR,{stored:stored57(),storage:ON,ai:()=>{throw Error('서버를 부르면 안 됨')},host:{...H,app:APP.code}});const D=autoDialogs(t);
  await sleep(20);await t.ev("runLocalAI('plan-eval')");D.stop();
  ok(H.calls.length===1,'Claude에 한 번만 요청',H.calls.length);
  ok(t.prompts.length===0&&t.researchCalls.length===0&&t.guidanceCalls.length===0,'Gemini·자료 검색 서버 안 부름',[t.prompts.length,t.researchCalls.length]);
  const inp=H.calls[0]?.input||'';
  ok(/^\[작성 지침\]/.test(inp)&&/===== \[상담일지 전문\] =====/.test(inp)&&/===== \[step\d\] 재활평가 =====/.test(inp)&&/\[이번 답의 전체 형식\]/.test(inp),'지침·상담일지 전문·3단계·전체 형식이 한 글에 들어감',[/^\[작성 지침\]/.test(inp),/===== \[상담일지 전문\] =====/.test(inp),/===== \[step3\] 재활평가 =====/.test(inp),/\[이번 답의 전체 형식\]/.test(inp),inp.slice(0,200)]);
  ok(H.calls[0]?.opts.modelTier==='complex'&&H.calls[0]?.opts.cache===false,'긴 작성은 가장 좋은 모델 등급·캐시 안 씀',H.calls[0]?.opts.modelTier);
  ok(new TextEncoder().encode(inp).length<262144,'요청 한도 안');
  const p=t.ev('member().plan'),e=t.ev('member().evaluation');
  ok(p.goals.filter(g=>String(g.short||'').trim()).length>=3&&e.goals.length>=3,'계획서·평가서 채워짐');
  ok(/Claude\(로그인한 내 계정\)/.test(t.ev('aiMetaText')),'사용한 AI 표시',t.ev('aiMetaText'));
  ok(!D.seen.some(m=>/작성하지 못했습니다|실행 실패/.test(m)),'작성 성공',D.seen);
  ok(t.errors.length===0,'오류 없음',t.errors);}

 console.log('[3] 가명 처리: 회원 이름은 Claude에 가지 않음');
 {const H=fakeHost();const st=stored57();const m=st.members[0];m.piiNames='홍길동';m.notes[0].body=(m.notes[0].body||'')+' 홍길동 회원은 산책을 원함.';
  const t=boot(DIR,{stored:st,storage:ON,host:{...H,app:APP.code}});const D=autoDialogs(t);await sleep(20);await t.ev("runLocalAI('plan')");D.stop();
  const inp=H.calls.map(c=>c.input).join('\n');ok(H.calls.length===1&&!/홍길동/.test(inp),'이름이 가려진 채 보냄',H.calls.length);}

 console.log('[4] 화면 안 확인 창: 취소하면 지우지 않고, 확인하면 지움');
 {const H=fakeHost();const t=boot(DIR,{stored:stored57(),host:{...H,app:APP.code}});await sleep(20);t.ev("state.view='notes';paint()");
  const n0=t.ev('member().notes.length');const btn=t.$('[data-act="remove-note"]');ok(!!btn,'상담일지 삭제 단추 있음');
  if(btn){const D=autoDialogs(t,[false]);t.click(btn);await sleep(60);ok(t.ev('member().notes.length')===n0&&/삭제하시겠습니까/.test(D.seen[0]||''),'취소 → 그대로',D.seen);D.stop();
   const D2=autoDialogs(t,[true]);t.click(t.$('[data-act="remove-note"]'));await sleep(60);ok(t.ev('member().notes.length')===n0-1,'확인 → 삭제');D2.stop()}}

 console.log('[5] 파일 받기·인쇄는 Claude 파일 저장으로');
 {const H=fakeHost();const t=boot(DIR,{stored:stored57(),host:{...H,app:APP.code}});await sleep(20);const D=autoDialogs(t);
  t.ev("state.view='plan';paint()");
  t.click('[data-act="download-txt"]');await sleep(60);await t.ev("saveDocument(member(),'plan','rtf')");await sleep(30);t.click('[data-act="print"]');await sleep(80);D.stop();
  const names=H.saves.map(s=>s.filename);
  ok(names.some(n=>/^재활계획서_.*\.txt$/.test(n)),'메모장 파일',names);
  ok(names.filter(n=>/^재활계획서_.*\.html$/.test(n)).length===2&&!names.some(n=>/\.rtf$/.test(n)),'워드 파일(.rtf) 대신 .html, 인쇄도 .html',names);
  const pr=H.saves.at(-1);const html=pr?await new Promise(r=>{const fr=new t.w.FileReader();fr.onload=()=>r(String(fr.result));fr.readAsText(pr.data)}):'';ok(/window\.print\(\)/.test(html)&&/재활계획서/.test(html),'인쇄용 파일은 열면 인쇄 창');
  ok(!t.logs.some(l=>l[0]==='print'||l[0]==='download'),'브라우저 인쇄·바로 내려받기는 안 씀');}

 console.log('[6] Claude 사용량 한도 등 오류는 알려 주고 문서는 그대로');
 {const H=fakeHost({fail:{code:'rate_limited',message:'x'}});const t=boot(DIR,{stored:stored57(),storage:ON,host:{...H,app:APP.code}});const D=autoDialogs(t);await sleep(20);
  const before=JSON.stringify(t.ev('member().plan'));await t.ev("runLocalAI('plan')");await sleep(30);D.stop();
  ok(D.seen.some(m=>/사용량 한도/.test(m)),'사용량 한도 안내',D.seen);ok(JSON.stringify(t.ev('member().plan'))===before,'문서 그대로');}

 console.log('[7] 상담일지가 아주 길면 줄여서 보낼지 묻고, 한도 안으로 보냄');
 {const H=fakeHost();const st=stored57();const m=st.members[0];const long='회원은 산책 프로그램에 참여하고 생활리듬을 점검함. 복약을 스스로 챙겼다고 말함. '.repeat(60);
  for(let i=0;i<60;i++)m.notes.push({...m.notes[0],id:'long'+i,content:long+' ('+i+')',body:long+' ('+i+')'});
  const t=boot(DIR,{stored:st,storage:ON,host:{...H,app:APP.code}});const D=autoDialogs(t);await sleep(20);await t.ev("runLocalAI('plan')");D.stop();
  ok(D.seen.some(m=>/한도보다 길어/.test(m)),'줄여서 보낼지 물음',D.seen.map(x=>x.slice(0,40)));
  ok(H.calls.length===1&&new TextEncoder().encode(H.calls[0].input).length<=262144-6000,'한도 안으로 한 번 보냄',H.calls.map(c=>new TextEncoder().encode(c.input).length));}

 console.log('[8] AI 화면: Gemini 진단·선택 대신 Claude 안내');
 {const H=fakeHost();const t=boot(DIR,{stored:stored57(),host:{...H,app:APP.code}});await sleep(20);t.ev("state.view='ai';paint()");const txt=t.$('#content').textContent;
  ok(/로그인한 Claude 계정의 사용량으로 바로 작성/.test(txt)&&!t.$('#aiDiagBox')&&!t.$('input[name="aiEngine"]'),'Claude 안내만 보임');}

 console.log('[9] Vercel 사이트(Claude 밖)는 예전 그대로');
 {const t=boot(DIR,{stored:stored57()});ok(t.ev('HOST')===null&&t.ev("AI_PROVIDERS[aiConns[0].provider].kind")==='hosted','Gemini 서버 그대로');}
 done();
})().then(()=>process.exit(),e=>{console.error(e);process.exit(1)});
