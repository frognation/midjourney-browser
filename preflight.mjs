import {ensure} from './errors.mjs';

// Offline, intentionally limited to a single V9 web image job. No I/O or credentials.
const aliases = new Map(Object.entries({
  ar:'aspect',v:'version',s:'stylize',w:'weird',c:'chaos',p:'profile'
}));
const numeric = {stylize:1000, chaos:100, weird:3000, seed:4294967295, iw:3, sw:1000};
const switches = new Set(['hd','sd','draft','raw','thinking','fast','relax']);
const modes = ['draft','sd','hd'];
export const costs = {draft:[0.5,null], sd:[1,2.5], hd:[2,3.5]};
export function validatePrompt(prompt) {
  ensure(typeof prompt==='string' && prompt.trim().length>0 && [...prompt].length<=4096 &&
    !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(prompt) && !/^\s*\/imagine\b/i.test(prompt),
    '프롬프트는 명령어를 제외한 한 줄로 1~4,096자까지 입력해 줘.');
  ensure(!/--(?:repeat|r)(?:\s|=|$)|\{[^{}]*,[^{}]*\}/iu.test(prompt),
    '반복이나 조합으로 여러 작업을 만드는 프롬프트는 전송하지 않아.');
  return prompt.trim();
}

function parseOptions(clean) {
  const [body,...flags]=clean.split(/(?:^|\s+)--/u);
  ensure(body.trim() && !body.includes('::') && !/--[a-z]/i.test(body),
    'V9 이미지 설명을 먼저 쓰고 옵션 앞에는 공백을 넣어 줘. 본문 멀티 프롬프트는 지원하지 않아.');
  const options=new Map();
  for (const flag of flags) {
    const [raw,...rest]=flag.split(/\s+/u);
    const name=aliases.get(raw.toLowerCase())??raw.toLowerCase();
    const value=rest.join(' ');
    ensure(!options.has(name),'같은 옵션이 두 번 들어 있어. 하나만 선택해 줘.');
    if (Object.hasOwn(numeric,name)) {
      ensure(/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) && Number(value)<=numeric[name]
        && (name!=='seed'||/^\d+$/.test(value)), '--'+name+' 값은 0~'+numeric[name]+' 범위에서 확인해 줘.');
    } else if (switches.has(name)) {
      ensure(!value,'--'+name+' 뒤에는 설명이나 값을 넣지 않아.');
    } else if (name==='version') {
      ensure(/^9(?:\.0)?$/.test(value),'이 도구는 웹의 V9 이미지 작업용이야.');
    } else if (name==='aspect') {
      ensure(/^[1-9]\d{0,7}:[1-9]\d{0,7}$/.test(value),'화면비는 양의 정수로 9:16처럼 지정해 줘.');
    } else if (name==='tile') {
      ensure(['','x','y'].includes(value),'반복 패턴은 --tile, --tile x, --tile y 중에서 선택해 줘.');
    } else if (['edit','profile','no','sref'].includes(name)) {
      ensure((value||['profile','edit'].includes(name)) && !value.includes('--'),'참조나 제외 옵션의 값을 확인해 줘.');
    } else {
      ensure(false,'V9 웹 이미지 도구가 확인할 수 없는 옵션이 있어. 영상·다른 버전·공개 범위 변경은 처리하지 않아.');
    }
    options.set(name,value);
  }
  ensure(modes.filter(m=>options.has(m)).length<=1,'Draft, SD, HD 중 하나만 지정해 줘.');
  ensure(!(options.has('fast') && options.has('relax')),'Fast와 Relax 중 하나만 선택해 줘.');
  ensure(!(options.has('edit') && options.has('tile')),'Edit 작업에 Tile을 함께 쓸 수 없어.');
  return {body:body.trim(),options};
}

export function preflight({prompt,resolution='current',thinking}={}) {
  const clean=validatePrompt(prompt);
  const {body,options:o}=parseOptions(clean);
  const selected=modes.find(m=>o.has(m))??resolution;
  ensure([...modes,'current'].includes(selected),'지원하는 해상도를 지정해 줘.');
  const thought=o.has('thinking')?true:thinking;
  const ratio=o.get('aspect');
  const notes=[];
  if (ratio) {
    const [a,b]=ratio.split(':').map(Number);
    const stretch=Math.max(a/b,b/a);
    ensure(stretch<=(selected==='hd'?4:14),'V9 화면비 한도는 HD에서 4:1, 그 외에서 14:1이야. 세로로도 같아.');
    if(selected==='current' && stretch>4)notes.push('HD에서는 이 화면비를 쓸 수 없어.');
  }
  if(o.has('seed')||o.has('edit')) notes.push('시드나 첨부를 사용하면 실시간 미리보기가 표시되지 않을 수 있어.');
  if(o.has('edit'))notes.push('V9 이미지 편집은 V8.2 Edit Model로 처리돼. 첨부와 비율을 화면에서 확인해 줘.');
  if(o.has('profile')||o.has('sref')||o.has('sw'))notes.push('프로필, 스타일 참조, 무드보드 조합은 화면에서 확인해 줘.');
  if(o.size)notes.push('웹이 옵션을 별도 설정으로 바꾸면 입력 내용이 달라질 수 있어. 보이는 설정과 본문을 다시 확인해 줘.');
  let gpuMinutes=null;
  if (selected==='current') notes.push('현재 Image 메뉴에서 해상도를 확인해 줘.');
  else if(o.has('edit')) gpuMinutes=({sd:1,hd:2.3})[selected]??null;
  else if(selected==='draft' && thought===true) notes.push('Draft와 Thinking 조합의 비용은 공식 표에서 확인되지 않아.');
  else if(selected==='draft') gpuMinutes=0.5;
  else if(thought===undefined) notes.push('Thinking 여부에 따라 비용이 달라져. 설정을 확인해 줘.');
  else gpuMinutes=costs[selected][Number(thought)];
  return {state:'checked',sent:false,prompt:clean,body,model:o.has('edit')?'V8.2 Edit':'V9',resolution:selected,
    thinking:thought??'current',aspect:ratio??'current',images:o.has('edit')||selected==='current'?null:selected==='draft'?24:4,
    estimatedGpuMinutes:gpuMinutes,notes};
}
