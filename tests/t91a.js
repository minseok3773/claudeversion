// v3.31.2 — 요청문 지시 줄이기 · '주 2~3회' 고정 문구 없애기 · 전문자료 자동 첨부 기본 끄기 (가상 자료만 사용)
const {boot,ok,done}=require('./h.js');const {stored57}=require('./fix57.js');
const DIR=process.argv[2]||require('path').resolve(__dirname,'..');
const oneShot=async st=>{const t=boot(DIR,{stored:st,storage:{rehab_gemini_oneshot_v1:'on'},ai:()=>({})});await t.ev("runLocalAI('plan-eval')");return {t,P:(t.prompts[0]||{}).prompt||''}};
const instr=P=>{const a=P.indexOf('===== [상담일지 전문]'),b=P.indexOf('===== [가장 먼저 지킬 원칙]');return a>=0&&b>a?P.length-(b-a):P.length};
(async()=>{
 console.log('[1] 전문자료 자동 첨부는 기본 끔');
 {const t=boot(DIR,{stored:stored57()});ok(t.ev('state.proAuto')===false,'예전 저장본(설정 없음) → 끔');}
 {const t=boot(DIR,{});ok(t.ev('state.proAuto')!==true,'처음 쓰는 브라우저 → 끔');}
 {const st=stored57();st.proAuto=true;st.proAuto92=true;const t=boot(DIR,{stored:st});ok(t.ev('state.proAuto')===true,'담당자가 켠 것은 그대로');}
 {const st=stored57();st.proAuto=true;const t=boot(DIR,{stored:st});ok(t.ev('state.proAuto')===false,'v3.31.2 전 저장본의 값은 한 번 끔으로 맞춤');}
 {const {P}=await oneShot(stored57());
  ok(P.length>1000&&!/\[관련 전문자료 — /.test(P)&&!/\[전문자료 쓰는 법\]/.test(P)&&!/금연전화/.test(P),'꺼져 있으면 요청문에 낱말로 찾은 전문자료가 없음');}
 {const st=stored57();st.proAuto=true;st.proAuto92=true;const {P}=await oneShot(st);
  ok(/\[관련 전문자료 — /.test(P),'켜면 예전처럼 함께 보냄');}
 {const t=boot(DIR,{stored:stored57()});t.ev("state.view='references';paint()");const h=t.ev("document.querySelector('#proAuto')?.outerHTML||''");
  ok(/type="checkbox"/.test(h)&&!/checked/.test(h),'전문자료 학습관리 화면에 켜기 단추(기본 꺼짐)');
  t.ev("(()=>{const c=document.querySelector('#proAuto');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}))})()");ok(t.ev('state.proAuto')===true,'단추로 켤 수 있음');
  t.ev("state.proAuto=false;state.view='ai';paint()");ok(/전문자료 함께 보내기가 꺼져 있어/.test(t.ev("document.body.textContent")),'AI 화면에 꺼져 있다고 알림');}

 console.log("[2] 기능 수준 '보통'의 '주 2~3회' 고정 문구 없음");
 {const t=boot(DIR,{stored:stored57()});const g=t.ev('ABILITY_GUIDE');
  ok(!/주 2~3회/.test(g['보통'])&&/기준선/.test(g['보통']),"'보통'은 지금 수준(기준선)에서 한 단계 올려 정함",g['보통']);
  ok(!/예: 주 1~2회/.test(g['낮음']),"'낮음'도 정해 둔 횟수를 주지 않음");}

 console.log('[3] 지시문 줄이기');
 {const {P}=await oneShot(stored57());const n=instr(P);
  ok(n<16000,'상담일지를 뺀 지시문이 16,000자 아래(예전 약 27,000자)',n);
  ok((P.match(/\[기본 재활 기록 원칙\]/g)||[]).length<=1&&(P.match(/\[담당자가 확인한 진단·증상 분류/g)||[]).length<=1,'진단 분류·기본 원칙은 한 번만');
  ok(!/\[문항별 뜻 — /.test(P),'욕구·강점 단계에 겹치는 문항 설명을 따로 싣지 않음');
  const s1=P.slice(P.indexOf('===== [step1]'),P.indexOf('===== [step2]'));ok(s1.length>0&&!/\[주 모델 자동 선택\]/.test(s1),'욕구·강점 단계에는 실천모델 목록 없음');
  ok(/\[목표별 재활 계획 문장 기준\]/.test(P)&&/\[실천모델 평가\]/.test(P)&&/상담일지의 진술·관찰·의사 소견을 종합하여/.test(P),'단계를 알아보는 머리말은 그대로');
  ok(/‘- 상담기록상 가족이 제시한 욕구 & 문제는 확인되지 않음\.’/.test(P)&&/‘▪ 해당사항 없음\.’/.test(P)&&/longRevise/.test(P)&&/수행 횟수 기록 확인 필요/.test(P),'빈 값 문구·장기목표 제안·기록 확인 필요 같은 핵심 규칙은 남음');
  const t=boot(DIR,{stored:stored57()});ok(t.ev('AI_SYSTEM').length<=4000,'시스템 지시는 서버 한도 안',t.ev('AI_SYSTEM').length);}
 done();
})().catch(e=>{console.error(e);process.exit(1)});
