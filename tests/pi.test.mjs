import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {makeServer} from '../server.mjs';
import register from '../pi-adapter.cjs';

function fixture(t) {
  const tools=new Map(),hooks=new Map();
  register({registerTool:tool=>tools.set(tool.name,tool),on:(id,fn)=>hooks.set(id,fn)});
  t.after(()=>hooks.get('session_shutdown')());
  return {tools,hooks};
}
test('Pi exposes only the eight current MCP schemas and one session cleanup handler',async t=>{
  const {tools,hooks}=fixture(t);
  assert.equal(tools.size,8);
  assert.deepEqual([...hooks.keys()],['session_shutdown']);
  const client=new Client({name:'pi-schema-check',version:'1.0'}),server=makeServer({});
  const [a,b]=InMemoryTransport.createLinkedPair();
  t.after(async()=>{await client.close();await server.close();});
  await server.connect(b);await client.connect(a);
  const {tools:original}=await client.listTools();
  const schema=original.map(({name,title,description,inputSchema})=>({name,label:title,description,parameters:inputSchema}));
  assert.deepEqual([...tools.values()].map(({execute,...tool})=>tool),schema);
});
test('Pi extension dispatches an offline call via the local stdio server and reopens after shutdown',async t=>{
  const {tools,hooks}=fixture(t);
  const execute=tools.get('mj_preflight').execute;
  const signal=new AbortController().signal;
  for(let i=0;i<2;i++){
    const resp=await execute('test',{prompt:'Paper crane --hd --ar 9:16 --v 9',thinking:false},signal);
    const data=JSON.parse(resp.content[0].text);
    assert.deepEqual([data.estimatedGpuMinutes,data.images,data.sent],[2,4,false]);
    assert.equal(resp.details.tool,'mj_preflight');
    await hooks.get('session_shutdown')();
  }
});
test('Pi stops on cancelled requests or invalid input',async t=>{
  const {tools}=fixture(t);
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(tools.get('mj_preflight').execute('check',{prompt:'stop'},controller.signal),/abort/i);
  await assert.rejects(tools.get('mj_preflight').execute('check',{prompt:''}));
});
