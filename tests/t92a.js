// v3.31.3 — 가상 회원 202(6개월 일지 28건) 시험에서 찾은 문제 고치기 (가상 자료만 사용)
const {boot,ok,done}=require('./h.js');const {stored}=require('./fix202.js');const fs=require('fs');const path=require('path');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
const ANS=fs.readFileSync(path.join(__dirname,'fixtures','answer202.json'),'utf8');
const run=async(ai)=>{const t=boot(DIR,{stored:stored(),storage:{rehab_gemini_oneshot_v1:'on'},ai:ai||(()=>({}))});await t.ev("runLocalAI('plan-eval')");return t};
(async()=>{
 console.log('[1] 프로그램이 만든 가명을 이름으로 오인하지 않음');
 {const t=await run();const c=t.logs.filter(l=>l[0]==='confirm'&&/사람 이름일 수 있지만/.test(l[1]));
  ok(!c.length,'‘가명A 씨’·‘기관A’ 때문에 보내기 전 확인 창이 뜨지 않음',c.map(x=>x[1]).join(' / '));
  const P=(t.prompts[0]||{}).prompt||'';ok(/가명A 씨/.test(P)&&/기관A/.test(P)&&!/박미정|푸른마음/.test(P),'실명·병원 이름은 그대로 가려짐');
  ok(t.ev("piiLeftovers('동료 K 씨와 산책함.').includes('K회원')"),'진짜 이니셜(K 씨)은 여전히 확인 대상');}

 console.log('[2] 요청문: 위기 대응·빠진 영역·뒷일·지시 충돌');
 {const t=await run();const P=(t.prompts[0]||{}).prompt||'';
  ok(/\[위기 대응\] 상담일지\(기록 16\)/.test(P),'위기 기록이 있으면 계획서에 위기 대응 줄을 넣게 함');
  ok(/개입이 필요한 영역이 3개보다 많으면 버리지 않는다/.test(P),'목표 3개를 넘는 영역은 묶거나 남기게 함');
  ok(/뒷일을 아는 듯한 문장을 쓰지 않는다/.test(P),'같은 기간 계획서에 뒷날 일을 미리 쓰지 않게 함');
  ok(/심리사회·강점·약점은 평가어 칸이라 사건을 넣지 않음/.test(P)&&/행동에 대한 평가어/.test(P),'평가어 칸↔구체 사실, 단정↔내면 지시 충돌 정리');
  ok((P.match(/20년 일한 정신건강사회복지사로서/g)||[]).length===0&&(P.match(/기록에 없는 구체적 진술·사건·증상·금액/g)||[]).length===0,'겹치던 역할·근거 문장 삭제');
  ok(/얼버무림\(‘~하는 편임’\)/.test(P)&&/따옴표는 상담일지에 적힌 말 그대로일 때만/.test(P),'기계적·형식적 문장 규칙');
  ok(/\[실적 쓰기\] 계획서 plan에 쓴 지원이라도/.test(P)&&/두 칸에 되풀이하지 않음/.test(P)&&/목표 밖에서 다음 계획에 넣을 일/.test(P),'평가서: 계획을 실적으로 옮기지 않기·숫자 되풀이 금지·목표 밖 의견 허용');
  ok(/직원 칸 문장의 주어는 직원·기관이다/.test(P)&&/기록이 빠진 것은 방해 요인이 아니라/.test(P)&&/사회기술훈련은 사회심리재활/.test(P),'요인 칸 주어·기록 누락·영역 분류');
  ok(t.ev('AI_SYSTEM.length')<=4000,'시스템 지시는 서버 한도 안',t.ev('AI_SYSTEM.length'));
  ok(/\[목표별 재활 계획 문장 기준\]/.test(P)&&/\[실천모델 평가\]/.test(P),'단계를 알아보는 머리말은 그대로');}
 {const t=boot(DIR,{});ok(t.ev("RISK_RE.test('누가 나보고 죽으라고 해요')"),'명령 환청(‘죽으라고’)도 위험 기록으로 봄');}

 console.log('[3] 근거 대조: 오탐 줄이고 평가서 요인 칸 대조');
 {const t=await run(()=>ANS);const n=t.ev('member().aiReviewNotes')||{};const ch=(n.changes||[]).join('\n');
  ok(!/무기력과 활동 의욕 저하/.test(ch),'‘몸이 무겁고 다 귀찮아요’ 기록이 있으면 ‘무기력’ 문장을 근거 없음으로 잡지 않음',ch);
  ok(/평가 목표 1 달성 요인\(직원\) “생활관 직원이 매일 저녁 복약을 확인함\.”: ‘매일’ 같은 빈도는 상담일지에 없음/.test(ch),'계획을 실적으로 옮긴 ‘매일 확인’을 알림');
  ok(/평가 목표 2 방해 요인\(직원\) “10월 증상 악화 기간에는 프로그램 참여 지원이 멈춤\.”/.test(ch),'일지에 없는 ‘지원이 멈춤’을 알림');
  ok(!/작업 속도가 빨라졌다/.test(ch)&&!/9월 3일 견학/.test(ch),'일지에 있는 일은 알리지 않음');
  const g=t.ev('member().evaluation.goals[1].blockStaff');ok(/지원이 멈춤/.test(g),'문장은 바꾸지 않음(안내만)');}
 done();
})().catch(e=>{console.error(e);process.exit(1)});
// v3.31.3 추가 — 작성자가 직접 적은 규칙(추론 허용 등)이 문체만이 아니라 내용에도 적용되고, 근거 원칙보다 앞서며 잘리지 않음
(async()=>{
 const {boot:B,ok:O,done:D}=require('./h.js');
 console.log('[4] 작성자가 직접 지정한 규칙 우선');
 const rule='일지에 직접 나오지 않아도 재활계획서·평가서에 꼭 필요한 문장은 회원 상황에 맞게 그럴듯하게 추론해 쓴다. '+'가'.repeat(700)+' 끝표시';
 const st=stored();st.writerProfiles[0].planStyle=rule;st.writerProfiles[0].evaluationStyle=rule;
 const t=B(DIR,{stored:st,storage:{rehab_gemini_oneshot_v1:'on'},ai:()=>({})});await t.ev("runLocalAI('plan-eval')");const P=(t.prompts[0]||{}).prompt||'';
 O(/\[추론 범위\] 욕구·강점·약점·심리사회·의견 같은 해석과 앞으로의 계획은/.test(P)&&/평가서 실적\(횟수·날짜·참여·직원이 한 일\)은 일지에 있는 것만 쓴다/.test(P),'공통 지침에 추론 범위(해석·계획은 추론, 실적은 일지만)가 있음');
 O(/\[작성자가 직접 지정한 규칙 — 문체와 내용 작성 방식 모두 따른다/.test(P)&&P.includes('해석(욕구·강점·약점·심리사회·의견)과 계획 문장은 근거 원칙보다 이 규칙을 따른다. 평가서 실적'),'작성자 규칙은 해석·계획에서 근거 원칙보다 앞서고 실적은 일지만');
 O(P.includes('그럴듯하게 추론해 쓴다')&&P.includes('끝표시'),'450자 넘는 작성자 규칙도 잘리지 않음');
 O(t.ev('state.writerProfiles[0].planStyle.length')>700,'불러올 때도 450자에서 자르지 않음');
 O(t.ev("hintCut('[작성자가 직접 지정한 규칙 — x]\\n'+'나'.repeat(600)+'\\n[작성자 문체·승인 규칙·y]\\n'+'다'.repeat(600),100)").includes('나'.repeat(600)),'재시도로 줄여도 작성자 규칙은 그대로');
 O(t.ev('AI_SYSTEM.length')<=4000,'시스템 지시는 서버 한도 안',t.ev('AI_SYSTEM.length'));
 D();
})().catch(e=>{console.error(e);process.exit(1)});
