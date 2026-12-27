import {execFile} from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { BrowserStop, ensure } from './controls.mjs';

const binary='/Applications/Orca.app/Contents/Resources/bin/orca';
const app='com.google.Chrome';
export function runOrca(args,stdin) {
  return new Promise((resolve,reject)=>{
    const child=execFile(binary, args, {
      shell:false, encoding:'utf8', timeout:30000, maxBuffer:12*1024*1024,
      env:{...process.env, ORCA_ENVIRONMENT:'local', ORCA_PAIRING_CODE:''}
    },(err,stdout)=>{
      let reply;
      try {reply=JSON.parse(stdout);}
      catch {reject(new BrowserStop('Orca가 응답하지 않았어. 크롬 화면을 확인하고 이미 실행된 작업은 반복하지 마.'));return;}
      if(err || !reply.ok || !reply.result) {
        const raw=reply?.error?.code;
        const code=typeof raw==='string' && /^[a-z_]{2,50}$/.test(raw)?raw:'unavailable';
        if (code==='screen_locked') {
          reject(new BrowserStop('맥 화면이 잠겨 있어 (screen_locked). 기기에서 잠금을 푼 후 기존 작업을 확인해 줘. 전송을 반복하지 마.'));
          return;
        }
        reject(new BrowserStop('브라우저 상태 확인이 필요해 ('+code+'). 전달 여부가 불확실한 작업은 다시 실행하지 마.'));
      } else resolve(reply.result);
    });
    child.stdin.on('error',()=>{});
    child.stdin.end(stdin??'');
  });
}

// A fixed local browser, one window and one snapshot namespace per process.
// Neither prompts nor the rest of the Chrome tree are written to logs.
export class OrcaChrome {
  constructor(transport=runOrca) {
    this.transport=transport;
    this.session='mj-browser-'+randomUUID();
    this.windowId=null;
  }
  command(action, flags=[],input) {
    const selectors=this.windowId===null?[]:['--window-id',this.windowId];
    return this.transport(['computer',action,'--environment','local','--app',app,'--session',this.session,
      ...selectors,'--no-screenshot','--json',...flags],input);
  }
  async bind() {
    const result=await this.transport(['computer','list-windows','--environment','local','--app',app,'--json']);
    const windows=Array.isArray(result)?result:result?.windows;
    ensure(Array.isArray(windows) && windows.length,'열려 있는 크롬 창을 찾지 못했어.');
    const visible=windows.filter(w=>!w.isMinimized && !w.isOffscreen);
    const candidates=visible.filter(w=>/^(?:Archive|Create|Midjourney|Organize|보관함|만들기)(?:$|\s+[—–·|\-])/i.test(w.title??w.name??''));
    const target=visible.length===1?visible[0]:candidates.length===1?candidates[0]:null;
    ensure(target,'크롬 창을 한 개로 식별할 수 없어. 다른 창에 입력하지 않았어.');
    const id=String(target.id??target.windowId??'');
    ensure(/^\d+$/.test(id),'크롬 창의 고유 번호를 확인할 수 없어.');
    this.windowId=id;
  }
  async read() {
    if (this.windowId===null) await this.bind();
    let r;
    try {r=await this.command('get-app-state');}
    catch (error) {this.windowId=null; throw error;}
    const s=r?.snapshot;
    ensure(s && typeof s.treeText==='string' && !s.treeDiff,'완전한 화면 구조를 확인할 수 없어.');
    const windowId=String(r.window?.id??s.windowId??r.windowId??this.windowId);
    ensure(this.windowId===windowId,'크롬 창이 바뀌어서 중단했어.');
    return {tree:s.treeText,windowId};
  }
  click(id) {
    ensure(Number.isSafeInteger(id) && id>=0,'화면 버튼 번호가 잘못됐어.');
    return this.command('click',['--element-index',String(id),'--full-tree']);
  }
  write(id,prompt) {
    ensure(Number.isSafeInteger(id) && id>=0,'입력란 번호가 잘못됐어.');
    return this.command('set-value',['--element-index',String(id),'--value-stdin','--full-tree'],prompt);
  }
  enter() {return this.command('press-key',['--key','Return','--full-tree']);}
}
