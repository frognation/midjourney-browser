import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,readdir,mkdir,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {withChromeAction} from '../browser-lock.mjs';
import {Controller,BrowserStop} from '../controls.mjs';
import {MockChrome,prompt} from './mock.mjs';

const dir=async t=>{
  const root=await mkdtemp(join(tmpdir(),'mj session lock '));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return root;
};
const child=(root,body)=>promisify(execFile)(process.execPath,['--input-type=module','-e',
  "import {withChromeAction} from "+JSON.stringify(new URL('../browser-lock.mjs',import.meta.url).href)+"; const root=process.argv[1]; "+body,root]);
test('two separate processes cannot control Chrome at the same time',async t=>{
  const root=await dir(t);
  await withChromeAction(async()=>{
    const r=await child(root,'try {await withChromeAction(()=>console.log("entered"),root);}catch(e){console.log("busy");}');
    assert.equal(r.stdout.trim(),'busy');
  },root);
  assert.deepEqual(await readdir(root),[]);
  const valid=await child(root,'await withChromeAction(()=>console.log("entered"),root);');
  assert.equal(valid.stdout.trim(),'entered');
});
test('unexpected exit leaves no permanent Chrome lock',async t=>{
  const root=await dir(t);
  await child(root,'await withChromeAction(()=>process.exit(0),root);');
  assert.deepEqual(await readdir(root),['chrome.lock']);
  assert.equal(await withChromeAction(()=>42,root),42);
  assert.deepEqual(await readdir(root),[]);
});
test('failed actions release their lock and the lock contains no prompt',async t=>{
  const root=await dir(t);
  await assert.rejects(withChromeAction(async()=>{
    const entries=await readdir(join(root,'chrome.lock'));
    assert.equal(entries.length,1);assert.ok(!entries[0].includes(prompt));
    throw new Error('lost window');
  },root),/lost window/);
  assert.deepEqual(await readdir(root),[]);
});
test('unrecognized lock ownership and symlinks are left intact',async t=>{
  const root=await dir(t);
  const lock=join(root,'chrome.lock');await mkdir(lock);await writeFile(join(lock,'keep'),'');
  await assert.rejects(withChromeAction(()=>1,root),BrowserStop);
  assert.deepEqual(await readdir(lock),['keep']);
  const linked=join(root,'linked');await symlink(lock,linked,'dir');
  await assert.rejects(withChromeAction(()=>1,linked),BrowserStop);
});
test('a second session can preflight locally, cannot take a first session ticket or overwrite a live draft',async t=>{
  const root=await dir(t);const io=new MockChrome();
  const make=()=>new Controller(io,{withAction:fn=>withChromeAction(fn,root)});
  const a=make(),b=make();
  await withChromeAction(async()=>{
    assert.equal((await b.execute('mj_preflight',{prompt})).sent,false);
    await assert.rejects(b.execute('mj_fill',{prompt}),BrowserStop);
  },root);
  const {ticket}=await a.execute('mj_fill',{prompt});
  await assert.rejects(b.execute('mj_submit',{ticket,intent:'generate_once'}),BrowserStop);
  await assert.rejects(b.execute('mj_fill',{prompt:'another',replace_ticket:ticket}),BrowserStop);
  assert.equal(io.value,prompt);assert.equal(io.events.filter(e=>e[0]==='enter').length,0);
});
