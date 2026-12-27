'use strict';

const {join}=require('node:path');
const manifest=require('./pi-tools.json');
const allowed=new Set(['mj_preflight','mj_status','mj_create','mj_fill','mj_submit','mj_open_result','mj_download','mj_variant']);

// Pi 0.74–0.80 has no native MCP client. Use the existing local server and
// keep its process (and expiring handles) strictly within one Pi session.
async function connect() {
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js');
  const client=new Client({name:'mj-browser-pi',version:'1.2.0'});
  try {
    const transport=new StdioClientTransport({
      command:'/usr/local/bin/node',args:[join(__dirname,'server.mjs')],cwd:__dirname,stderr:'ignore'
    });
    await client.connect(transport);
    return client;
  } catch {
    await client.close().catch(()=>{});
    throw new Error('Pi에서 mj-browser에 연결하지 못했어. 로컬 설치를 확인해 줘.');
  }
}
function register(pi) {
  if(manifest.length!==allowed.size || new Set(manifest.map(t=>t.name)).size!==allowed.size ||
      manifest.some(t=>!allowed.has(t.name)))throw new Error('Invalid mj-browser manifest');
  let pending;
  async function close() {
    const current=pending;
    pending=undefined;
    if(current)await current.then(client=>client.close()).catch(()=>{});
  }
  pi.on('session_shutdown',close);
  for(const tool of manifest) {
    const name=tool.name;
    pi.registerTool({
      ...structuredClone(tool),
      async execute(_id,params,signal) {
        signal?.throwIfAborted();
        const current=pending??=connect();
        let response;
        try {
          const client=await current;
          signal?.throwIfAborted();
          if(pending!==current)throw new Error('Session ended');
          response=await client.callTool({name,arguments:params},undefined,{signal,timeout:180000});
        } catch {
          if(pending===current)await close();
          throw new Error('미드저니 응답이 중단됐어. 전송이나 변형을 반복하지 말고 기존 작업부터 확인해 줘.');
        }
        const text=response.content?.find(x=>x.type==='text')?.text;
        if(response.isError||!text)throw new Error(text||'미드저니 응답을 확인할 수 없어. 같은 작업을 반복하지 마.');
        return {content:[{type:'text',text}],details:{server:'mj-browser',tool:name}};
      }
    });
  }
}
module.exports=register;
