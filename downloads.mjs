import {homedir} from 'node:os';
import {join} from 'node:path';
import {readdir,lstat,open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';

export async function confirmedImage(path) {
  const st=await lstat(path);
  if (!st.isFile() || st.isSymbolicLink() || st.size<24 || st.size>128*1024*1024) return false;
  const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try {
    const active=await file.stat();
    if (!active.isFile() || st.ino!==active.ino || st.size!==active.size) return false;
    const header=Buffer.alloc(24),tail=Buffer.alloc(12);
    await file.read(header,0,24,0);
    await file.read(tail,0,12,st.size-12);
    if(header.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) {
      return header.toString('ascii',12,16)==='IHDR' && header.readUInt32BE(16)>0 && header.readUInt32BE(20)>0 &&
        tail.toString('hex')==='0000000049454e44ae426082';
    }
    if (header.subarray(0,3).equals(Buffer.from([255,216,255]))) return tail.readUInt16BE(10)===0xffd9;
    return header.toString('ascii',0,4)==='RIFF' && header.toString('ascii',8,12)==='WEBP' &&
      header.readUInt32LE(4)+8===st.size;
  } finally {await file.close();}
}

// Inspect only new files that name this job. Never assume the newest download belongs to us.
export async function trackImage(job,{dir=join(homedir(),'Downloads'),timeout=10000,index=null}={}) {
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(job)) return null;
  const candidates=async()=> (await readdir(dir)).filter(n=>{
    const at=n.toLowerCase().indexOf(job.toLowerCase());
    if(at<0 || !/\.(?:png|jpe?g|webp)$/i.test(n)) return false;
    const suffix=n.slice(at+job.length);
    // Chrome names observed V9 originals <job>_2.png. Some exporters include the grid prefix 0_2.
    const explicit=/^[_-](?:0[_-])?(\d+)(?=[. (]|$)/.exec(suffix);
    return index==null || !explicit || Number(explicit[1])===index;
  });
  let baseline;
  try {baseline=new Set(await candidates());} catch {return null;}
  let closed=false;
  return {
    close(){closed=true;},
    async finish(){
      const deadline=Date.now()+timeout;
      while (!closed && Date.now()<deadline) {
        const added=(await candidates()).filter(x=>!baseline.has(x));
        if (added.length>1) return null;
        if (added.length===1) {
          const path=join(dir,added[0]);
          try {
            const stat=await lstat(path);
            if (stat.isSymbolicLink() || !stat.isFile()) return null;
            await delay(200);
            const current=await lstat(path);
            if (closed || (await candidates()).filter(x=>!baseline.has(x)).length!==1) return null;
            if (stat.size===current.size && current.ino===stat.ino && await confirmedImage(path)) return path;
          } catch(error) { if(error?.code!=='ENOENT')return null; }
        }
        await delay(250);
      }
      return null;
    }
  };
}
