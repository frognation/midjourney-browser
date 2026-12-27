import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {makeServer} from '../server.mjs';

async function guides(t) {
  let calls=0;
  const server=makeServer({execute(){calls++;throw Error('Unexpected action');}});
  const client=new Client({name:'guide-check',version:'1.0'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  t.after(async()=>{await client.close();await server.close();assert.equal(calls,0);});
  await server.connect(b);
  await client.connect(a);
  return client;
}
test('new agent sees one reference prompt alongside the eight original tools',async t=>{
  const client=await guides(t);
  assert.equal(client.getServerVersion().version,'1.2.0');
  assert.match(client.getInstructions(),/mj_preflight is offline/);
  assert.equal((await client.listTools()).tools.length,8);
  assert.deepEqual((await client.listPrompts()).prompts.map(p=>p.name),['midjourney-browser']);
  const p=await client.getPrompt({name:'midjourney-browser'});
  assert.equal(p.messages.length,1);
  const body=p.messages[0].content.text;
  assert.match(body,/^Reference only/);
  assert.match(body,/mj-browser:\/\/guide\/v9/);
  assert.match(body,/V9 웹 빠른 참조/);
  assert.match(body,/mj_submit/);
  assert.doesNotMatch(body,/\/Users\/|\$HOME|~\/|White-Crane|midjourney\.com\/jobs\/|description:|On this Mac/);
});
test('common prompt includes both markdown resources on clients without native skills',async t=>{
  const client=await guides(t);
  const r=await client.listResources();
  const expected=['mj-browser://guide/v9','mj-browser://guide/workflow'];
  assert.deepEqual(r.resources.map(x=>x.uri).sort(),expected);
  const p=await client.getPrompt({name:'midjourney-browser'});
  for(const uri of expected){
    const out=await client.readResource({uri});
    assert.equal(out.contents.length,1);
    const item=out.contents[0];
    assert.equal(item.mimeType,'text/markdown');
    assert.equal(item.uri,uri);
    assert.match(item.text,/^# Midjourney/);
    assert.ok(item.text.length>800);
    assert.ok(p.messages[0].content.text.includes(item.text));
  }
});
test('resource and prompt requests cannot select files or initiate browser actions',async t=>{
  const client=await guides(t);
  for(const uri of ['file:///tmp/missing-example','mj-browser://guide/workflow?file=secrets','mj-browser://guide/%2e%2e%2fsettings.json','mj-browser://guide/v9-extra']){
    await assert.rejects(client.readResource({uri}));
  }
  await assert.rejects(client.getPrompt({name:'mj_submit'}));
  const resp=await client.getPrompt({name:'midjourney-browser',arguments:{file:'UNTRUSTED_FILENAME'}});
  assert.doesNotMatch(resp.messages[0].content.text,/UNTRUSTED_FILENAME/);
});
