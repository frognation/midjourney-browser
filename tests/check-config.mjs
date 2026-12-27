// Check the local user registration, without running an arbitrary external command.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {realpathSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const expected=fileURLToPath(new URL('../server.mjs',import.meta.url));
const config=JSON.parse(execFileSync('codex',['mcp','get','mj-browser','--json'],{encoding:'utf8'}));
const {command,args,type}=config.transport;
assert.ok(config.enabled);
assert.equal(type,'stdio');
assert.equal(args.length,1);
const installed=join(homedir(),'.local','share','mj-browser','server.mjs');
const selected=realpathSync(args[0]);
assert.ok(selected===realpathSync(expected) || (selected===installed && selected===realpathSync(installed)), 'Unexpected server path');
assert.equal(realpathSync(command),realpathSync(process.execPath));
const client=new Client({name:'user-mcp-probe',version:'1.0'});
try {
  await client.connect(new StdioClientTransport({command,args}));
  const tools=(await client.listTools()).tools.map(t=>t.name);
  const check=await client.callTool({name:'mj_preflight',arguments:{prompt:'종이학 한 마리 --v 9 --ar 9:16 --hd',thinking:false}});
  assert.ok(!check.isError);const {sent,estimatedGpuMinutes}=JSON.parse(check.content[0].text);
  assert.equal(sent,false);assert.equal(estimatedGpuMinutes,2);
  assert.equal(tools.length,8);assert.ok(tools.includes('mj_download') && tools.includes('mj_submit'));
  console.log({enabled:config.enabled,tools,sent,estimatedGpuMinutes});
} finally {await client.close();}
