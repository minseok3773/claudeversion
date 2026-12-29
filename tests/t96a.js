// v3.31.6 — 대화체 칸·강점 빈칸 없이 쓰게 하는 요청문 (가상 자료만 사용)
const {boot,ok,done}=require('./h.js');const {stored}=require('./fix202.js');const path=require('path');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
(async()=>{
 const t=boot(DIR,{stored:stored(),storage:{rehab_gemini_oneshot_v1:'on'},ai:()=>({})});await t.ev("runLocalAI('plan-eval')");
 const P=(t.prompts[0]||{}).prompt||'';
 ok(!/회원의 말이 기록에 없으면 빈칸/.test(P)&&!/기록에 말이 없으면 빈 문자열로 두고 지어내지 않는다/.test(P),'예전 ‘말이 없으면 빈칸’ 지시 없음');
 ok(/없으면 기록에 드러난 바람·불편·행동\(가족은 연락·요청·태도\)을 바탕으로 쓰고 빈 문자열로 두지 않는다/.test(P),'회원 대화체: 말이 없으면 바람·행동으로 1인칭');
 ok(/가족 기록이 전혀 없을 때만 familyDialogue를 ‘가족 의견 확인 필요’로/.test(P),'가족 대화체: 기록 전혀 없을 때만 확인 필요');
 ok(/\[빈칸 금지\] 모든 칸을 채운다/.test(P)&&/‘기록 확인 필요: 확인할 것’/.test(P),'빈칸 금지·근거 없는 칸 표시');
 ok(/기록에 없는 사건·증상·금액은 넣지 않는다/.test(P),'지어낸 사건은 여전히 금지');
 done();
})().catch(e=>{console.error(e);process.exitCode=1});
