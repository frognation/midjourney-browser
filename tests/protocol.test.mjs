import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {makeServer} from '../server.mjs';
import {Controller} from '../controls.mjs';
import {OrcaChrome} from '../orca.mjs';
import {MockChrome,prompt} from './mock.mjs';

const methods=['mj_preflight','mj_status','mj_create','mj_fill','mj_submit','mj_open_result','mj_download','mj_variant'];
test('launch the real stdio server and call only its offline tool',async t=>{
  const client=new Client({name:'offline-validation',version:'1.0'});
  t.after(async()=>client.close());
  await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../server.mjs',import.meta.url))]}));
  const tools=(await client.listTools()).tools;
  assert.deepEqual(tools.map(t=>t.name),methods);
  assert.equal(tools.find(t=>t.name==='mj_submit').annotations.destructiveHint,true);
  assert.equal(tools.find(t=>t.name==='mj_preflight').annotations.openWorldHint,false);
  const out=await client.callTool({name:'mj_preflight',arguments:{prompt,resolution:'hd',thinking:false}});
  assert.equal(JSON.parse(out.content[0].text).estimatedGpuMinutes,2);
});
test('MCP schema blocks invalid intents, refs and limits and preserves drafted text',async t=>{
  const io=new MockChrome();
  const server=makeServer(new Controller(io));
  const client=new Client({name:'memory-test',version:'1.0'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  t.after(async()=>{await client.close();await server.close();});
  await server.connect(b);await client.connect(a);
  const call=(name,args={})=>client.callTool({name,arguments:args});
  for(const [name,args] of [['mj_status',{limit:25}],['mj_submit',{ticket:'wrong'}],['mj_fill',{prompt:'bad --r 2'}],
      ['mj_variant',{detail:'wrong',action:'rerun'}],['mj_fill',{prompt:''}],['mj_open_result',{ref:'bad'}]]){
    assert.equal((await call(name,args)).isError,true);
  }
  assert.equal(io.events.length,0);
  const result=await call('mj_fill',{prompt});const draft=JSON.parse(result.content[0].text);
  assert.ok(draft.ticket);assert.equal(draft.sent,false);
  assert.equal((await call('mj_submit',{ticket:draft.ticket,intent:'repeat'})).isError,true);
  assert.equal(io.events.filter(x=>x[0]==='enter').length,0);
  const confirmed=await call('mj_submit',{ticket:draft.ticket,intent:'generate_once'});
  assert.equal(JSON.parse(confirmed.content[0].text).retry,false);
  assert.equal(io.events.filter(x=>x[0]==='enter').length,1);
  io.read=async()=>{throw Error('DO_NOT_LEAK_RAW_SNAPSHOT');};
  const err=await call('mj_status');assert.equal(err.isError,true);assert.doesNotMatch(err.content[0].text,/DO_NOT_LEAK/);
});
test('adapter fixes Chrome and local window, prompt is stdin only',async()=>{
  const log=[];
  const browser=new OrcaChrome(async (args,stdin)=>{
    log.push([args,stdin]);
    if(args[1]==='list-windows')return [{id:8,title:'Personal'},{id:42,title:'Create'}];
    return {window:{id:42},snapshot:{treeText:'test'}};
  });
  await browser.read();await browser.click(12);await browser.write(12,prompt);await browser.enter();
  for(const [args] of log) {
    assert.ok(args.includes('com.google.Chrome'));assert.ok(args.includes('local'));assert.ok(!args.includes(prompt));
    if(args[1]!=='list-windows') {
      assert.ok(args.includes('--no-screenshot'));assert.equal(args[args.indexOf('--window-id')+1],'42');
    }
  }
  assert.ok(log[3][0].includes('--value-stdin'));assert.equal(log[3][1],prompt);
  assert.deepEqual(log.map(x=>x[0][1]),['list-windows','get-app-state','click','set-value','press-key']);
  assert.throws(()=>browser.click(-1));assert.throws(()=>browser.write('1',prompt));
});
test('adapter refuses multiple plausible windows, window drift and partial AX snapshot',async()=>{
  for(const current of [[{id:1,title:'Create'},{id:2,title:'Archive'}],[],[{id:23,isMinimized:true}]]){
    const browser=new OrcaChrome(async()=>current);await assert.rejects(browser.read());
  }
  for(const r of [{window:{id:24},snapshot:{treeText:'test'}},{snapshot:{treeText:'test',treeDiff:'partial'}}]){
    const browser=new OrcaChrome(async args=>args[1]==='list-windows'?[{id:2,title:'Create'}]:r);
    await assert.rejects(browser.read());
  }
});
