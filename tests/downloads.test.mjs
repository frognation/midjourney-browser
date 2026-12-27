import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {trackImage,confirmedImage} from '../downloads.mjs';
import {job,previous} from './mock.mjs';
const tiny=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=','base64');
async function files(t) {
  const dir=await mkdtemp(join(tmpdir(),'mj test '));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const write=async(name,data=tiny)=>{const path=join(dir,name);await writeFile(path,data);return path;};
  const watch=()=>trackImage(job,{dir,timeout:550,index:2});
  return {write,dir,watch};
}
test('only a new, stable, matching original succeeds',async t=>{
  const {write,watch}=await files(t);
  await write('old-'+job+'.png');const monitor=await watch();
  await write(previous+'.png');await write('old-'+job+'.png.crdownload');
  await write('x_'+job+'_0_1.png');
  const expected=await write('x_'+job+'_0_2 (1).png');
  assert.equal(await monitor.finish(),expected);monitor.close();
});
test('match the actual V9 job_index filename with Chrome copy suffix',async t=>{
  const {write,watch}=await files(t);const monitor=await watch();
  await write('sample_'+job+'_1.png');
  await write('sample_'+job+'_3 (2).png');
  const chosen=await write('sample_'+job+'_2 (1).png');
  assert.equal(await monitor.finish(),chosen);
});
test('ignore older images, new unrelated assets, temporary downloads and symlinks',async t=>{
  const {write,watch,dir}=await files(t);const other=await write(job+'.png');
  const monitor=await watch();await write(previous+'.png');await write(job+'.crdownload');
  await symlink(other,join(dir,'link-'+job+'.png'));assert.equal(await monitor.finish(),null);
});
test('do not guess when two candidates arrive together',async t=>{
  const {write,watch}=await files(t);const monitor=await watch();
  await write(job+'.png');await write('two-'+job+'.png');
  assert.equal(await monitor.finish(),null);
});
test('reject HTML, truncated PNG, missing directory and invalid job IDs',async t=>{
  const {write,dir,watch}=await files(t);const monitor=await watch();
  const p=await write(job+'.png','<html>404 file not found</html>');assert.equal(await confirmedImage(p),false);
  await write(job+'.png',tiny.subarray(0,35));assert.equal(await confirmedImage(p),false);
  assert.equal(await monitor.finish(),null);
  assert.equal(await trackImage('invalid',{dir}),null);assert.equal(await trackImage(job,{dir:join(dir,'absent')}),null);
});
test('closed watchers cannot acknowledge a late file',async t=>{
  const {write,watch}=await files(t);const monitor=await watch();monitor.close();await write(job+'.png');assert.equal(await monitor.finish(),null);
});
