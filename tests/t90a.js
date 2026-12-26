// v3.31.1 — AI 원문 그대로 넣기(임의 변경·글자 수 자르기 없음) · 칸 밀림 방지 · 실무자 글투 지침 (가상 자료만 사용)
const {boot,ok,done}=require('./h.js');const {stored57}=require('./fix57.js');const {makeAI,stepOf}=require('./fakeai.js');
const DIR=process.argv[2]||require('path').resolve(__dirname,'..');
const LONG='산책 프로그램에 3회 참여함. '.repeat(250).trim(); // 4천 자가 넘는 글
(async()=>{
 console.log('[1] 요청문: 실무자 글투 지침 · 시스템 한도');
 {const t=boot(DIR,{stored:stored57()});const sys=t.ev('AI_SYSTEM');
  ok(t.ev('AI_RAW')===true,'AI 원문 그대로 넣기 켜짐');
  ok(/칸마다 이 회원에게만 있는 사실/.test(sys)&&/칸마다 문장 수와 길이를 똑같이 맞추지 않는다/.test(sys)&&/낱말만 바꿔 베끼지 않는다/.test(sys),'회원마다 다른 사실·칸마다 다른 길이·틀 문장 베끼지 않기');
  ok(/프로그램은 답을 고치지 않고 그대로 칸에 넣는다/.test(sys),'AI에게 끝맺음까지 완성해 쓰라고 알림');
  ok(sys.length<=4000,'시스템 지시는 서버 한도(4000자) 안',sys.length);}

 console.log('[2] 심리사회 8영역: 영역 이름으로 맞춰 넣음(칸 밀림 방지)');
 {const t=boot(DIR,{stored:stored57()});
  const r=t.ev(`(()=>{const n=[];const v=psychoRaw({'주거의 욕구 & 문제':'▪ 체험홈 입주를 희망함.','경제':'▪ 용돈이 월말에 모자람.','primarySupport':'▪ 어머니와 월 1회 통화함.'},n);return {v,n}})()`);
  ok(r.v[4]==='▪ 체험홈 입주를 희망함.'&&r.v[5]==='▪ 용돈이 월말에 모자람.'&&r.v[0]==='▪ 어머니와 월 1회 통화함.','한글 영역 이름·짧은 이름·영어 키 모두 제자리',r.v);
  ok(r.n.some(x=>/비워 둔 영역 5개/.test(x)),'빈 영역은 채우지 않고 알림',r.n);
  const r2=t.ev(`(()=>{const n=[];const v=psychoRaw([{area:'직업적 욕구 & 문제',text:'▪ 취업을 원함.'},{area:'신체',text:'▪ 체중이 늘어남.'}],n);return {v,n}})()`);
  ok(r2.v[3]==='▪ 취업을 원함.'&&r2.v[6]==='▪ 체중이 늘어남.'&&r2.v[0]==='','[{area,text}] 모양도 제자리',r2.v);
  const r3=t.ev(`(()=>{const n=[];const v=psychoRaw(['a','b','c'],n);return {v,n}})()`);
  ok(r3.v.every(x=>x==='')&&r3.n.some(x=>/영역 이름 없이 3칸/.test(x)),'영역 이름 없이 8칸이 아니면 순서로 넣지 않음(밀림 방지)',r3);}

 console.log('[3] 끝까지: AI 글을 고치거나 자르지 않음');
 {const base=makeAI();
  const ai=b=>{const o=base(b);const st=stepOf(String(b.prompt||''));
   if(st==='A'||st==='A2'){o.psycho={'일차적 지지집단과의 욕구 & 문제':'▪ 보호자와 갈등이 잦음.','주거':'▪ 생활관 규칙을 어려워함.'};o.strength=['요리를 잘함.','인사를 먼저 함.','진료를 빠지지 않음.','동료를 잘 도움.'];o.memberNeed='- 혼자 장보기를 해 보고 싶다고 말함.\n- 돈 계산이 어렵다고 호소함.';}
   if(st==='B'){for(const g of o.goals){g.activity=[LONG];g.plan=['월 1회 함께 장을 봄.','주 1회 용돈 기입장을 확인함.']}}
   if(st==='C'){for(const g of o.goals){g.analysis=LONG;g.achMember='확인 필요';g.result=['산책에 주 1회 참여함. 성과목표 달성함.']}}
   return o};
  const t=boot(DIR,{stored:stored57(),ai,confirmFn:()=>true});await t.ev("runLocalAI('plan-eval')");
  const p=t.ev('member().plan'),e=t.ev('member().evaluation');const alertText=t.logs.filter(l=>l[0]==='alert').map(l=>l[1]).join('\n');
  ok(p.psycho[0]==='▪ 보호자와 갈등이 잦음.'&&p.psycho[4]==='▪ 생활관 규칙을 어려워함.'&&p.psycho[1]==='','심리사회: 한글 영역 이름으로 제자리, 빈 영역은 비워 둠(규칙 문장 안 채움)',p.psycho);
  ok(p.memberNeed==='- 혼자 장보기를 해 보고 싶다고 말함.\n- 돈 계산이 어렵다고 호소함.','회원 욕구: AI 글 그대로(끝맺음 안 바꿈)',p.memberNeed);
  const g=p.goals.find(x=>x.id==='g1');
  ok(g.activity.includes(LONG)&&g.activity.length>=LONG.length,'4천 자 넘는 세부활동도 자르지 않음',g.activity.length);
  ok(/함께 장을 봄\./.test(g.plan)&&!/본다\./.test(g.plan),'재활계획 끝맺음을 프로그램이 바꾸지 않음',g.plan);
  ok(p.strength[2]==='요리를 잘함.'&&/인사를 먼저 함/.test(alertText)&&/동료를 잘 도움/.test(alertText),'강점: 1년 유지 규칙으로 이어 쓴 빈 칸에만 AI 글, 넣지 못한 AI 강점은 완료 안내에 그대로 적음',[p.strength,alertText.split('\n').filter(l=>/강점/.test(l))]);
  const eg=e.goals.find(x=>x.goalId==='g1');
  ok(eg.analysis===LONG,'평가 분석: 4천 자 넘어도 그대로',eg.analysis.length);
  ok(eg.achMember==='확인 필요','달성 요인 ‘확인 필요’를 ‘해당사항 없음’으로 바꾸지 않음',eg.achMember);
  ok(/성과목표 달성함/.test(eg.result),'판정 문장을 프로그램이 낮추지 않음',eg.result);
  ok(/확인할 곳 — 프로그램은 AI 글을 고치지 않고 그대로 넣었습니다/.test(alertText),'완료 안내 제목',alertText.slice(0,200));
  ok(t.errors.length===0,'오류 없음',t.errors);}

 console.log('[4] 평가서: 목표 ID가 빠져도 순서로 이어 붙임');
 {const t=boot(DIR,{stored:stored57()});
  const e=t.ev(`(()=>{const goals=member().plan.goals.filter(g=>clean(g.short));const n=[];const e=rawEvalFromAI(goals,{goals:goals.map((g,i)=>({activity:'활동 '+(i+1),result:['결과 '+(i+1)]})),overall:'종합',opinion:'의견'},member(),n);return {ids:e.goals.map(x=>x.goalId),want:goals.map(g=>g.id),act:e.goals.map(x=>x.activity),res:e.goals.map(x=>x.result),o:e.overall}})()`);
  ok(JSON.stringify(e.ids)===JSON.stringify(e.want)&&e.act[0]==='활동 1'&&e.res[1]==='① 결과 2','ID 없이 온 평가를 순서대로, 글은 그대로',e);
  ok(e.o==='종합','종합 평가 그대로');}

 console.log('[5] 첫 화면 양식에 넣기: 강점이 3개를 넘어도 버리지 않음');
 {const src=require('fs').readFileSync(DIR+'/log-steps.js','utf8');ok(/마지막 칸에 함께 넣음/.test(src)&&!/const o=a\.slice\(0,n\);while/.test(src),'넘치는 강점·약점은 셋째 칸에 함께');}
 done();
})().catch(e=>{console.error(e);process.exitCode=1});
