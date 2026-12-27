import {homedir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {lstat,mkdir,mkdtemp,writeFile,rename,readdir,unlink,rmdir} from 'node:fs/promises';
import {ensure,BrowserStop} from './errors.mjs';

const busy='다른 세션이 미드저니 Chrome을 조작 중이야. 이 요청은 실행하지 않았어. 이전 작업을 먼저 확인해 줘.';
const state=join(homedir(),'.local','state','mj-browser');
const occupied=err=>['ENOTEMPTY','EEXIST'].includes(err?.code);

// Each contender publishes a nonempty directory with one unique owner marker.
// A directory rename cannot replace another nonempty lock on macOS.
async function release(dir,owner) {
  try {await unlink(join(dir,owner));} catch {return;}
  // A new nonempty directory can already be in place. Never recursively remove it.
  try {await rmdir(dir);} catch {}
}
async function recover(dir){
  const stat=await lstat(dir);
  if(!stat.isDirectory() || stat.isSymbolicLink() || stat.uid!==process.getuid())return;
  const entries=await readdir(dir);
  if(entries.length!==1)return;
  const owner=entries[0];
  const hit=/^([1-9]\d{0,8})-[0-9a-f-]{36}$/.exec(owner);
  if(!hit)return;
  try {process.kill(Number(hit[1]),0);}
  catch(error) {if(error.code==='ESRCH') await release(dir,owner);}
}
export async function withChromeAction(action,root=state){
  await mkdir(root,{recursive:true,mode:0o700});
  const meta=await lstat(root);
  ensure(meta.isDirectory() && !meta.isSymbolicLink() && meta.uid===process.getuid(),'세션 잠금 위치를 확인할 수 없어.');
  const lock=join(root,'chrome.lock');
  const token=process.pid+'-'+randomUUID();
  const stage=await mkdtemp(join(root,'owner-'));
  let claimed=false;
  try {
    await writeFile(join(stage,token),'',{flag:'wx',mode:0o600});
    try {await rename(stage,lock);}
    catch(err){
      if(!occupied(err))throw err;
      try {await recover(lock);}catch {throw new BrowserStop(busy);}
      try {await rename(stage,lock);}catch {throw new BrowserStop(busy);}
    }
    claimed=true;
    return await action();
  }finally {await release(claimed?lock:stage,token);}
}
