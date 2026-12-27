// Explicit read-only integration check. Never types, clicks or submits.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';
const client=new Client({name:'mj-browser-check',version:'1.0.0'});
try {
  await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../server.mjs',import.meta.url))]}));
  console.log((await client.listTools()).tools.map(t=>t.name));
  const result=await client.callTool({name:'mj_status',arguments:{}});
  if (result.isError) { console.error(result.content[0].text);process.exitCode=1; }
  else {
    const {page,blocked,prompt,inputFocused,visibleResultCount,imageSettings,downloadAvailable}=JSON.parse(result.content[0].text);
    console.log({page,blocked,prompt,inputFocused,visibleResultCount,imageSettings,downloadAvailable});
  }
}finally {await client.close();}
