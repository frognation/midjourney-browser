import { randomUUID } from 'node:crypto';

import {ensure} from './errors.mjs';
import {preflight} from './preflight.mjs';
export {BrowserStop,ensure} from './errors.mjs';
export {validatePrompt} from './preflight.mjs';

const wrongPage = '대상 탭이 미드저니가 아니거나 주소를 확인할 수 없어. 현재 탭에는 입력하지 않았어.';
const focused = /The focused UI element is (\d+) /;
const host = /^(?:https:\/\/)?(?:www\.)?midjourney\.com(\/[^\s,]*)?$/i;
const input = /^text (?:entry area|field) \(settable\) (?:Prompt|프롬프트)(?= |,|$)/i;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jobLink = /(?:^|, )Value: (?:https:\/\/)?(?:www\.)?midjourney\.com\/jobs\/([a-f\d-]{8,}(?:…|\.\.\.)?(?:[/?#][^ ,]*)?)(?=,| |$)/i;
const controls = {
  vary_subtle: /^button (?:Vary subtle|약한 변형)(?:, Help: .*)?$/i,
  vary_strong: /^button (?:Vary strong|강한 변형)(?:, Help: .*)?$/i,
  upscale_4k: /^button (?:Upscale|업스케일) \(4K\)(?:, Help: .*)?$/i,
};
const download = /^button (?:Download image|이미지 다운로드)(?:, Help: .*)?$/i;

function one(rows, regex) {
  const matches = rows.filter(r => regex.test(r.label));
  return matches.length === 1 ? matches[0] : undefined;
}
function getValue(line) {
  const start = line.indexOf('Value: ');
  if (start === -1) return '';
  // Chrome puts its placeholder either before or after the address.
  return line.slice(start + 7).replace(/, Placeholder: (?:Ask Google or type a URL|Google 검색 또는 URL 입력|What would you like to imagine\?)$/, '');
}

export function parseChrome(tree, windowId) {
  ensure(typeof tree === 'string' && tree.length > 0, '크롬 화면을 읽지 못했어.');
  const rows = tree.split('\n').flatMap(line => {
    const hit = /^(\s*)(\d+) (.+)$/.exec(line);
    return hit ? [{depth: hit[1].length, id: Number(hit[2]), label:hit[3]}] : [];
  });
  const htmlAt = rows.findIndex(r => /^HTML content(?: |,|$)/.test(r.label));
  ensure(htmlAt > 0, wrongPage);
  const top = rows.slice(0, htmlAt);
  const addr = one(top, /^text field \(settable\) (?:Address and search bar|주소창 및 검색창|주소 및 검색창)(?:,|$)/i);
  ensure(addr && !tree.includes('The focused UI element is ' + addr.id + ' '), wrongPage);
  const url = getValue(addr.label);
  const match = host.exec(url);
  ensure(match && !/[\\@]/.test(url), wrongPage);
  const route = (match[1] || '/').split(/[?#]/)[0].replace(/\/$/, '') || '/';
  const html = rows[htmlAt];
  // Use the actual page URL when exposed, and never accept a conflicting address.
  const docURL = /, URL: (\S+)/.exec(html.label)?.[1];
  if (docURL && docURL !== '…' && docURL !== '...') {
    const real = host.exec(docURL);
    ensure(real && ((real[1] || '/').split(/[?#]/)[0].replace(/\/$/,'') || '/') === route, wrongPage);
  }
  let end = htmlAt + 1;
  while (end < rows.length && rows[end].depth > html.depth) end++;
  const web = rows.slice(htmlAt + 1, end);
  const tab = one(rows.slice(end), /^tab \(selected,.*\) .+, Value: (?:1|on)$/);
  const tabs = rows.slice(end).filter(r=>/^tab \(/.test(r.label));
  const tabKey = JSON.stringify([String(windowId ?? ''), tabs.indexOf(tab)]);
  const scope = JSON.stringify([tabKey, tab?.label, route, url]);
  const field = one(web, input);
  // Chrome's compact accessibility provider appends the value directly to the field title.
  // The live-preview thumbnail can also insert nodes and renumber the original input.
  const rest = field?.label.replace(input, '');
  const value = field ? (rest.startsWith(' ') ? rest.slice(1) : getValue(rest)) : null;
  const focus = Number(focused.exec(tree)?.[1] ?? -1);
  const settings = web.filter(r => /^pop up button (?:Image|Video|Attachments|Styles|Personalization|Settings|이미지|동영상|첨부|개인화)(?: ·|,|$)/i.test(r.label))
    .map(r => r.label.slice(14));
  const jobs = [];
  for (const [i,r] of web.entries()) {
    if (!/^link /.test(r.label)) continue;
    const hit = jobLink.exec(r.label.slice(5));
    // The macOS CLI tree can omit URLs and expose an image as the direct child of each result.
    if (!hit) {
      const child=web[i+1];
      const caption=r.label.slice(5).trim();
      if (child && child.depth>r.depth && /^(?:unlabeled )?image(?: |$)/.test(child.label)
          && !/^(?:Midjourney|Explore|Create|Edit|Organize|Personalize|Moodboards|Style Creator|Tasks|Folders)$/.test(caption) && caption &&
          !/(?:^|, )Value: /.test(caption)) {
        jobs.push({id:r.id,key:'caption:'+caption,caption:caption.slice(0,100),byCaption:true});
      }
      continue;
    }
    const key = hit[1].split(/[/?#]/)[0].replace(/[….-]+$/,'').toLowerCase();
    const caption = r.label.slice(5).replace(jobLink, '').replace(/^, /,'').trim().slice(0,100);
    const index = /[?&]index=(\d{1,2})(?=&|$)/.exec(hit[1])?.[1];
    jobs.push({ id:r.id, key, caption, index:index===undefined?null:Number(index) });
  }
  const id = /^\/jobs\//i.test(route) ? route.slice(6).match(uuidPattern)?.[0]?.toLowerCase() : null;
  const indexes=new URLSearchParams(url.split('?')[1]?.split('#')[0]||'').getAll('index');
  const index=id && indexes.length===1 && /^\d{1,2}$/.test(indexes[0])?Number(indexes[0]):null;
  const page = ['/imagine','/create'].includes(route) ? 'create' : route === '/organize' ? 'archive'
    : id ? 'detail' : 'other';
  const blocked = web.some(r => /^(?:dialog|alert dialog|sheet|web dialog)(?: |$)/i.test(r.label)) ||
    rows.some(r=>/^sheet(?: |$)/.test(r.label));
  const progress = web.flatMap(r=>{
    const m=/^(?:text|progress indicator) (\d{1,3})% (?:Complete|완료)$/i.exec(r.label);
    return m && Number(m[1])<=100?[Number(m[1])]:[];
  });
  return {page, scope, tabKey, id, index, progress, web, jobs, field, value, focus, settings, blocked, tab:tab?.id,
    create: one(web,/^link (?:Create|만들기|생성)(?:, Value: (?:https:\/\/)?(?:www\.)?midjourney\.com\/(?:imagine|create)\/?)?$/i),
    download: one(web, download)
  };
}
function identity(job) {
  return job && [job.key, job.caption, job.index??null];
}
function matchesExpected(p,{expected_job_id,expected_index}={}) {
  return (expected_job_id===undefined || expected_job_id.toLowerCase()===p.id)
    && (expected_index===undefined || expected_index===p.index);
}
function captionMatches(label,text) {
  const normalize=s=>s.trim().replace(/\s+/gu,' ').replace(/(?:…|\.\.\.)$/u,'').toLowerCase();
  const excerpt=normalize(text).slice(0,40);
  return !!excerpt && normalize(label).includes(excerpt);
}

const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const stamp = (p) => [p.scope, p.value, p.settings];
const uncertain = {state:'unconfirmed', attempted:true, retry:false,
  note:'조작 결과가 아직 확인되지 않았어. 다시 실행하지 말고 화면에서 작업 접수 여부를 확인해 줘.'};

export class Controller {
  constructor(io, {clock=Date.now, downloads=null, withAction=fn=>fn()}={}) {
    this.withAction=withAction;
    this.io = io;
    this.clock = clock;
    this.downloads = downloads;
    this.pending = null;
    this.results = new Map();
    this.detail = null;
    this.before = null;
    this.busy = false;
  }
  async execute(name, args={}) {
    ensure(!this.busy,'이전 동작이 진행 중이야. 중복 실행하지 않았어.');
    this.busy=true;
    try {
      const methods = {mj_preflight:'inspectPrompt', mj_status:'status', mj_create:'create', mj_fill:'fill', mj_submit:'submit',
        mj_open_result:'open', mj_download:'download', mj_variant:'variant'};
      ensure(Object.hasOwn(methods,name),'지원하지 않는 요청이야.');
      const invoke=()=>this[methods[name]](args);
      return await (name==='mj_preflight'?invoke():this.withAction(invoke));
    } finally { this.busy=false; }
  }
  inspectPrompt(args) {return preflight(args);}
  async read() {
    const snapshot=await this.io.read();
    return parseChrome(snapshot.tree, snapshot.windowId);
  }
  check(p) {
    ensure(p.tab !== undefined, '선택된 탭을 확인할 수 없어. 중단했어.');
    ensure(!p.blocked,'팝업이나 확인 창이 열려 있어서 중단했어.');
  }
  requireField(p) {
    this.check(p);
    ensure(p.page==='create' && p.field,'Create 화면의 Prompt 입력란을 한 개로 식별하지 못했어.');
    ensure(p.settings.filter(x=>/^(Image|이미지)(?: ·|,|$)/i.test(x)).length===1,
      '웹 이미지 모드인지 확인할 수 없어. 동영상과 편집 입력란에는 전송하지 않아.');
  }
  issue(fields) { return { ...fields, ticket:randomUUID(), until:this.clock()+300000 }; }
  valid(item,token) { return !!item && token===item.ticket && this.clock() < item.until; }
  view(p, {include_results=false, limit=4}={}) {
    const status = {page:p.page, blocked:p.blocked, prompt:p.field?(p.value?'occupied':'empty'):'missing',
      inputFocused:!!p.field && p.focus===p.field.id, visibleResultCount:p.jobs.length,
      imageSettings:p.settings.filter(x=>/^(Image|Video|이미지|동영상)/.test(x)),
      downloadAvailable:!!p.download};
    if (p.progress.length) status.visibleProgress=p.progress;
    const tracking=this.before && this.clock()<this.before.until && p.scope===this.before.scope && p.page==='create';
    const isNew=job=>!this.before.keys.has(job.key) && captionMatches(job.caption,this.before.body);
    if (tracking) status.newResultCount=p.jobs.filter(isNew).length;
    if (include_results && ['create','archive'].includes(p.page)) {
      this.results.clear();
      status.results = p.jobs.slice(0,limit).map((job,i) => {
        const ref=this.issue({scope:p.scope, job, i});
        this.results.set(ref.ticket,ref);
        return {position:i+1,ref:ref.ticket,caption:job.caption,
          ...(tracking?{newSinceSubmit:isNew(job)}:{}),
          ...(uuidPattern.test(job.key)?{jobId:job.key,index:job.index}:{})};
      });
    }
    if (p.page==='detail' && !p.blocked && p.tab!==undefined) {
      if(!this.detail || this.detail.scope!==p.scope || this.detail.until<=this.clock()) {
        this.detail=this.issue({ scope:p.scope, id:p.id });
      }
      status.jobId=p.id;
      status.index=p.index;
      status.url='https://www.midjourney.com/jobs/'+p.id+(p.index===null?'':'?index='+p.index);
      status.detail=this.detail.ticket;
      status.availableVariants = Object.keys(controls).filter(key=>one(p.web,controls[key]));
    }
    return status;
  }
  async status(args) {return this.view(await this.read(),args);}
  async create() {
    const p=await this.read();
    this.check(p);
    if (p.page==='create') return this.view(p);
    ensure(p.create && !p.value,'Create 링크가 없거나 작성 중인 내용이 있어서 그대로 뒀어.');
    await this.io.click(p.create.id);
    const next=await this.read();
    ensure(next.page==='create' && next.tabKey===p.tabKey, 'Create로 이동했는지 확인되지 않아. 현재 화면을 다시 확인해 줘.');
    return this.view(next);
  }
  async fill({prompt,replace_ticket}) {
    const clean=preflight({prompt}).prompt;
    let p=await this.read();
    this.requireField(p);
    const start=stamp(p);
    const resolution=p.settings.find(x=>/^(Image|이미지)(?: ·|,|$)/i.test(x)).split(' · ').at(-1).toLowerCase();
    const selected=resolution==='standard'?'sd':resolution;
    const plan=preflight({prompt:clean,resolution:['hd','sd','draft'].includes(selected)?selected:'current'});
    if (p.value && p.value!==clean) {
      ensure(this.valid(this.pending,replace_ticket) && same(start,this.pending.stamp),
        '기존 초안을 덮어쓰지 않았어. 이전에 이 도구로 입력한 초안만 확인 후 바꿀 수 있어.');
    }
    if (p.focus!==p.field.id) {
      await this.io.click(p.field.id);
      p=await this.read();
      this.requireField(p);
      ensure(same(start,stamp(p)) && p.focus===p.field.id,'입력 대상이 바뀌거나 초안이 달라져서 중단했어.');
    }
    this.pending=null;
    if (p.value!==clean) await this.io.write(p.field.id,clean);
    const after=await this.read();
    this.requireField(after);
    ensure(after.scope===p.scope && after.value===clean && same(after.settings,p.settings),
      '입력한 문장과 설정이 그대로인지 확인하지 못했어. 추가 입력이나 전송은 하지 않았어.');
    this.pending=this.issue({stamp:stamp(after),body:plan.body});
    return { state:'draft', sent:false, prompt:after.value, ticket:this.pending.ticket,
      settings:after.settings.map(x=>/^(Personalization|개인화)/i.test(x)?x.split(' · ')[0]:x), notes:plan.notes, note:'현재 초안을 확인했어. 전송 요청이 있을 때만 한 번 실행해.' };
  }
  async submit({ticket,intent}) {
    ensure(intent==='generate_once','생성 한 건 요청이 확인되지 않았어.');
    ensure(this.valid(this.pending,ticket),'유효한 입력 확인 번호가 없어. 생성 요청을 보내지 않았어.');
    const proof=this.pending;
    this.pending=null;
    const p=await this.read();
    this.requireField(p);
    ensure(same(stamp(p),proof.stamp) && p.value && p.focus===p.field.id,
      '입력란, 내용, 탭 또는 설정이 바뀌어서 전송하지 않았어.');
    this.before={scope:p.scope,until:this.clock()+3600000,keys:new Set(p.jobs.map(j=>j.key)),body:proof.body};
    // Consume first. A timeout or a changed field never authorizes a second Return.
    try {
      await this.io.enter();
      const after=await this.read();
      const observed=this.view(after);
      return observed.newResultCount>0
        ? {state:'matching_results_visible',attempted:true,retry:false,after:observed}
        : {...uncertain, after:observed};
    } catch {return uncertain;}
  }
  async open({ref,...expected}) {
    const proof=this.results.get(ref);
    ensure(this.valid(proof,ref),'결과 목록이 바뀌었거나 오래됐어. 결과를 다시 확인해 줘.');
    this.results.delete(ref);
    const p=await this.read();
    this.check(p);
    const target=p.jobs[proof.i];
    ensure(p.scope===proof.scope && same(identity(target),identity(proof.job)),'결과 순서가 바뀌어서 선택하지 않았어.');
    ensure((!expected.expected_job_id || target.byCaption || expected.expected_job_id.toLowerCase().startsWith(target.key))
      && (target.index==null || expected.expected_index===undefined || target.index===expected.expected_index),
      '목록의 링크가 지정한 작업 또는 순서와 달라서 열지 않았어.');
    this.detail=null;
    await this.io.click(target.id);
    const after=await this.read();
    this.check(after);
    const matched=target.byCaption ? after.web.some(r=>captionMatches(r.label,target.caption)) : after.id?.startsWith(target.key);
    const fitsIndex=target.index==null || target.index===after.index;
    ensure(after.page==='detail' && after.tabKey===p.tabKey && matched && fitsIndex && matchesExpected(after,expected),
      '열린 결과와 선택한 작업이 같은지 확인할 수 없어. 후속 작업을 중단했어.');
    return this.view(after);
  }
  async checkedDetail(ticket,expected) {
    ensure(this.valid(this.detail,ticket),'상세 화면을 다시 확인해 줘. 이전 요청은 다시 실행하지 않았어.');
    const proof=this.detail;
    this.detail=null;
    const p=await this.read();
    this.check(p);
    ensure(p.page==='detail' && p.scope===proof.scope && p.id===proof.id && matchesExpected(p,expected),'선택한 이미지가 바뀌어서 멈췄어.');
    return p;
  }
  async download({detail,...expected}) {
    const p=await this.checkedDetail(detail,expected);
    ensure(p.download,'현재 이미지의 다운로드 버튼이 한 개로 확인되지 않아.');
    const tracker=this.downloads ? await this.downloads(p.id,p.index) : null;
    try {
      await this.io.click(p.download.id);
      const path=await tracker?.finish();
      return path ? {state:'downloaded',jobId:p.id,index:p.index,path} : {...uncertain,note:'새 원본 파일을 확인하지 못했어. Chrome 다운로드 목록을 확인하고 중복 클릭하지 마.'};
    } catch {return uncertain;}
    finally {tracker?.close();}
  }
  async variant({detail,action,intent,...expected}) {
    ensure(intent==='modify_once','이미지를 한 번 변형하라는 요청이 확인되지 않았어.');
    const p=await this.checkedDetail(detail,expected);
    ensure(Object.hasOwn(controls,action),'해당 변형은 지원하지 않아.');
    const button=one(p.web,controls[action]);
    ensure(button,'요청한 변형 버튼이 한 개로 확인되지 않아.');
    try {await this.io.click(button.id); return {...uncertain,attempted:true,action};}
    catch {return uncertain;}
  }
}
