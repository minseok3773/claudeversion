// v3.31.4 — 실제 회원 작성(2026-12-29)에서 찾은 프로그램 문제 고치기 + 평가서 종합평가(영역별)·담당자 의견(서술형) (가상 자료만 사용)
const {boot,ok,done}=require('./h.js');const {stored57}=require('./fix57.js');const {stored}=require('./fix202.js');const path=require('path');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
const setup=`(()=>{const m=member();m.periodStart='2026-02-04';m.periodEnd='2026-08-04';
 m.plan=normPlan({memberNeed:'- 씻기를 미룸',goals:[{id:'gA',long:'지난 장기목표 위생',short:'주 3회 샤워한다',plan:'- 점검',activity:'- 샤워',target:'주 3회'}]});m.planArchive=[];
 m.evaluation=normEvaluation({goals:[{goalId:'gA',short:'주 3회 샤워한다',activity:'- 샤워 점검',result:'- 샤워 주 3회 기록 확인됨, 성과목표 달성함',analysis:'- 기준 도달'}],overall:'▪ 목표 1 위생\\n- 달성 여부: 달성함',opinion:'위생 습관이 자리 잡음.'});
 delete m.finalizedDocs;return 1})()`;
const newPlan=`normPlan({memberNeed:'- 다음 기간 욕구',goals:[{id:'gB',long:'새 장기목표 체험홈',short:'월 1회 체험홈 이용한다',plan:'- 동행',activity:'- 체험홈',target:'월 1회'}]})`;
(async()=>{
 console.log('[1] 계획서만 새로 쓸 때 실적을 적은 평가서는 새 계획 목표로 바뀌지 않고 이전 계획서 평가로 남음');
 {const t=boot(DIR,{stored:stored57()});t.ev(setup);
  t.ev(`(()=>{const m=member();const w=JSON.parse(JSON.stringify(m));w.plan=${newPlan};commitAIDocuments(m,w,'plan');return 1})()`);
  ok(t.ev("member().evaluation.pastPlan===true"),'평가서가 ‘이전 계획 평가’로 표시됨');
  ok(t.ev("member().evaluation.goals[0].short==='주 3회 샤워한다'&&/달성함/.test(member().evaluation.goals[0].result)"),'단기목표·실적이 그대로 남음',t.ev("member().evaluation.goals[0].short"));
  ok(t.ev("evalPlanOf(member()).goals[0].long==='지난 장기목표 위생'"),'평가서는 보관된 지난 계획서와 묶임');
  ok(t.ev("aiFormatNotes.some(x=>/이전 계획서를 평가한 기록/.test(x))"),'완료 창 안내');
  console.log('[2] 평가서 화면·메모장 출력의 장기목표 제목은 평가한 계획서에서');
  t.ev("state.view='evaluation';paint()");const html=t.$('#content').innerHTML;
  ok(/지난 장기목표 위생/.test(html)&&!/새 장기목표 체험홈/.test(html),'화면 제목이 지난 장기목표');
  const txt=t.ev("blocksToTxt(buildDocument(member(),'evaluation'))");ok(/장기목표: 지난 장기목표 위생/.test(txt),'메모장 출력도 지난 장기목표')}
 {const t=boot(DIR,{stored:stored57()});t.ev(setup);
  t.ev("(()=>{const e=member().evaluation;e.goals[0].result='';e.goals[0].analysis='';e.overall='';e.opinion='';return 1})()");
  t.ev(`(()=>{const m=member();const w=JSON.parse(JSON.stringify(m));w.plan=${newPlan};commitAIDocuments(m,w,'plan');return 1})()`);
  ok(t.ev("!member().evaluation.pastPlan"),'실적 없는 빈 평가서는 예전처럼 새 계획에 맞춤')}

 console.log('[3] 평가서는 쓸 때의 평가기간을 따로 지님');
 {const t=boot(DIR,{stored:stored57()});t.ev(setup);
  t.ev(`(()=>{const m=member();const w=JSON.parse(JSON.stringify(m));commitAIDocuments(m,w,'eval');return 1})()`);
  ok(t.ev("member().evaluation.periodStart==='2026-02-04'&&member().evaluation.periodEnd==='2026-08-04'"),'평가서에 평가기간 저장');
  t.ev("member().periodStart='2026-08-04';member().periodEnd='2027-02-04'");
  const txt=t.ev("blocksToTxt(buildDocument(member(),'evaluation'))");ok(/평가기간: 2026-02-04 ~ 2026-08-04/.test(txt),'회원 기간을 바꿔도 평가서 출력은 지난 기간',txt.slice(0,200));
  ok(/평가기간: 2026-08-04 ~ 2027-02-04/.test(t.ev("blocksToTxt(buildDocument(member(),'plan'))")),'계획서 출력은 회원 기간');
  t.ev("state.view='evaluation';paint()");ok(t.$('input[data-bind="evaluation.periodStart"]')?.value==='2026-02-04','평가서 화면에 이 평가서의 기간 칸');
  t.change('input[data-bind="evaluation.periodEnd"]','2026-08-03');ok(t.ev("member().evaluation.periodEnd")==='2026-08-03','기간 칸을 고치면 저장됨');
  ok(t.ev("normEvaluation(JSON.parse(JSON.stringify(member().evaluation))).periodStart")==='2026-02-04','저장·불러오기에서 유지')}

 console.log('[4] 요청문을 미리 모으는 단계에서는 확인 창을 띄우지 않음');
 {const t=boot(DIR,{stored:stored57()});
  const r=t.ev("(()=>{claudeBatch={mode:'capture',steps:[]};try{return applyLongRevisions([{id:'a',long:'〔목표 1 장기목표〕'}],[{id:'a',neu:'〔목표 2 장기목표〕',old:'x',index:0}],[])}finally{claudeBatch=null}})()");
  ok(r===0&&!t.logs.some(l=>l[0]==='confirm'),'장기목표 바꾸기 확인 창 없음');
  const r2=t.ev("applyLongRevisions([{id:'a',long:'x'}],[{id:'a',neu:'y',old:'x',index:0}],[])");ok(t.logs.some(l=>l[0]==='confirm'&&/바꿀까요/.test(l[1])),'실제 답을 넣을 때는 확인 창이 뜸')}

 console.log('[5] 빈 계획서는 이전 계획으로 보관하지 않음');
 {const t=boot(DIR,{stored:stored57()});
  ok(t.ev("!planHasContent(emptyPlan())&&!planHasContent(normPlan({}))"),'기본값만 있는 계획서는 빈 것으로 봄');
  ok(t.ev("(()=>{const m=member();m.plan=emptyPlan();const n=m.planArchive.length;archivePlan(m);return m.planArchive.length===n})()"),'빈 계획서는 보관 안 함');
  ok(t.ev("(()=>{const m=member();m.plan=normPlan({goals:[{long:'장기 보관 확인'}]});archivePlan(m);return m.planArchive[0]?.plan?.goals?.[0]?.long==='장기 보관 확인'})()"),'내용 있는 계획서는 보관')}

 console.log('[6] 근거 대조: 요체·비슷한 말');
 {const t=boot(DIR,{stored:stored57()});
  ok(t.ev("hasGround('다리가 아파요',{key:normKey('회원이 다리가 아프다고 함'),sents:['회원이 다리가 아프다고 함']})"),'“아파요” ↔ “아프다”');
  ok(t.ev("hasGround('보행 기능 저하',{key:normKey('걷는 데 어려움이 있음'),sents:['걷는 데 어려움이 있음']})"),'“보행” ↔ “걷는 데”');
  ok(!t.ev("hasGround('요리 실력이 좋음',{key:normKey('걷는 데 어려움이 있음'),sents:['걷는 데 어려움이 있음']})"),'관련 없는 문장은 여전히 알림')}

 console.log('[7] 평가서 요청문: 종합평가는 영역별, 담당자 의견은 서술형');
 {const t=boot(DIR,{stored:stored(),storage:{rehab_gemini_oneshot_v1:'on'},ai:()=>({})});await t.ev("runLocalAI('plan-eval')");
  const P=(t.prompts[0]||{}).prompt||'';
  ok(/overall\(종합평가\)은 영역별로 정리/.test(P)&&/‘▪ 영역 이름’/.test(P)&&/거주환경, 가족관계, 수면/.test(P)&&/기록도 목표도 없는 영역은 쓰지 않는다/.test(P),'종합평가 영역별 지시(프로그램 12개 영역, 기록 없는 영역 제외)');
  ok(/opinion\(담당자 의견 및 특이사항\)은 글머리 기호·번호·소제목 없이 3~6문장의 서술형 문단/.test(P),'담당자 의견 서술형 지시');
  ok(!/opinion은 목표마다 ‘- ’ 한 줄/.test(P),'예전 ‘목표마다 한 줄’ 지시 없음')}
 done();
})().catch(e=>{console.error(e);process.exitCode=1});
