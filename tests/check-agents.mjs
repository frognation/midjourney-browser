// Offline smoke check. Read ONLY the registered mj-browser entry from supported local configurations.
// Never execute a config-provided binary, environment override or alternate entry point.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {readFile,realpath} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import assert from 'node:assert/strict';
const home=homedir();
const bin='/usr/local/bin/node',script=join(home,'.local/share/mj-browser/server.mjs');
const target='mj-browser';
const paths=[
 ['Codex','.codex/config.toml','mcp_servers'],
 ['Claude Code','.claude.json','mcpServers'],
 ['Claude Desktop','Library/Application Support/Claude/claude_desktop_config.json','mcpServers'],
 ['Cursor','.cursor/mcp.json','mcpServers'],
 ['VS Code','Library/Application Support/Code/User/mcp.json','servers'],
 ['GitHub Copilot CLI','.copilot/mcp-config.json','mcpServers'],
 ['Antigravity','.gemini/config/mcp_config.json','mcpServers'],
 ['Gemini CLI','.gemini/settings.json','mcpServers'],
 ['Grok CLI','.grok/config.toml','mcp_servers'],
 ['OpenCode','.config/opencode/opencode.jsonc','mcp.servers'],
 ['Continue','.continue/config.yaml','mcpServers']
];
const expected=['mj_preflight','mj_status','mj_create','mj_fill','mj_submit','mj_open_result','mj_download','mj_variant'].sort();
const candidates=process.argv.slice(2);
const selected=paths.filter(([name])=>!candidates.length || candidates.includes(name));
assert.ok(selected.length,'No matching agent names');
async function entry(rel,field) {
  const file=join(home,rel);
  if(rel.endsWith('.toml')) {
    const code="import json,tomllib,sys; d=tomllib.load(open(sys.argv[1],'rb')).get('mcp_servers',{}).get('mj-browser',{});print(json.dumps({k:d[k] for k in ['enabled','command','args'] if k in d}))";
    return JSON.parse(execFileSync('python3',['-I','-c',code,file],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
  }
  const txt=await readFile(file,'utf8');
  if(rel.endsWith('.yaml')){
    // Specific block installed for Continue. Reject any unexpected YAML syntax.
    const matches=[...txt.matchAll(/^  - name: mj-browser\r?\n    command: ("[^"\r\n]+")\r?\n    args:\r?\n      - ("[^"\r\n]+")\s*$/gm)];
    assert.equal(matches.length,1);return {command:JSON.parse(matches[0][1]),args:[JSON.parse(matches[0][2])]};
  }
  const data=JSON.parse(txt);
  return field.split('.').reduce((o,k)=>o?.[k],data)?.[target];
}
async function check([name,rel,field]) {
  let phase='registration';
  let client;
  try{
    const cfg=await entry(rel,field);
    assert.ok(cfg && cfg.enabled!==false && cfg.disabled!==true);
    const cmd=Array.isArray(cfg.command)?cfg.command:[cfg.command,...(cfg.args??[])];
    assert.deepEqual(cmd,[bin,script]);
    assert.equal(await realpath(script),script);
    if(cfg.tools && Array.isArray(cfg.tools)&&!cfg.tools.includes('*'))assert.deepEqual([...cfg.tools].sort(),expected);
    phase='handshake';
    client=new Client({name:'mj-local-check',version:'1.0.0'});
    await client.connect(new StdioClientTransport({command:bin,args:[script],cwd:home,stderr:'ignore'}));
    phase='schema';
    const result=await client.listTools();
    assert.deepEqual(result.tools.map(t=>t.name).sort(),expected);
    assert.equal(result.tools.find(t=>t.name==='mj_preflight').annotations.openWorldHint,false);
    phase='shared guides';
    assert.match(client.getInstructions(),/mj_preflight/);
    assert.deepEqual((await client.listPrompts()).prompts.map(x=>x.name),['midjourney-browser']);
    const prompt=await client.getPrompt({name:'midjourney-browser'});
    assert.match(prompt.messages[0].content.text,/Reference only/);
    assert.match(prompt.messages[0].content.text,/Midjourney V9/);
    const guides=(await client.listResources()).resources.map(x=>x.uri);
    assert.deepEqual(guides.sort(),['mj-browser://guide/v9','mj-browser://guide/workflow']);
    for(const uri of guides){
      const doc=await client.readResource({uri});
      assert.ok(doc.contents[0].text.length>320 && prompt.messages[0].content.text.includes(doc.contents[0].text));
    }
    phase='local check';
    const response=await client.callTool({name:'mj_preflight',arguments:{prompt:'한지로 접은 흰 종이학 한 마리 --v 9 --hd --ar 9:16',thinking:false}});
    assert.ok(!response.isError);
    const data=JSON.parse(response.content[0].text);
    assert.equal(data.sent,false);assert.equal(data.estimatedGpuMinutes,2);assert.equal(data.images,4);
    console.log('OK',name,'· 8 tools · 1 prompt · 2 guides · preflight · sent=false');
    return true;
  }catch {console.error('CHECK',name,'·',phase);return false;}
  finally {if(client)await client.close().catch(()=>{});}
}
let passed=0;
for (const row of selected)if(await check(row))passed++;
console.log('Registrations validated',passed+'/'+selected.length,'· no browser actions');
if(passed!==selected.length)process.exitCode=1;
