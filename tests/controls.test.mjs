import test from 'node:test';
import assert from 'node:assert/strict';
import {Controller,parseChrome,BrowserStop} from '../controls.mjs';
import {MockChrome,results,prompt,job,previous} from './mock.mjs';
const start=(cfg={},opts={})=>{
  const io=new MockChrome(cfg), controller=new Controller(io,opts);
  const run=controller.execute.bind(controller);
  return {io,controller,run,fill:(text=prompt)=>run('mj_fill',{prompt:text}),submit:ticket=>run('mj_submit',{ticket,intent:'generate_once'})};
};
for(const compact of [true,false]) {
  test('field, submit, new jobs and download with '+(compact?'compact':'full')+' browser labels',async()=>{
    const {io,run,fill,submit}=start({compact,alwaysChangeIds:true,images:results(4,previous,'other work')},
      {downloads:async(id,index)=>{assert.equal(id,job);assert.equal(index,2);return {finish:async()=>'/test.png',close(){}};}});
    const status=await run('mj_status');
    assert.equal(status.visibleResultCount,4);
    assert.equal(status.results,undefined);
    assert.deepEqual(status.imageSettings,['Image · 9:16 · HD']);
    const draft=await fill();
    assert.equal(draft.prompt,prompt);
    assert.equal(draft.sent,false);
    assert.doesNotMatch(JSON.stringify(draft),/Test profile/);
    assert.deepEqual(io.events.map(a=>a[0]),['click','write']);
    const sent=await submit(draft.ticket);
    assert.equal(sent.state,'unconfirmed');assert.equal(sent.retry,false);
    await assert.rejects(submit(draft.ticket),BrowserStop);
    assert.equal(io.events.filter(e=>e[0]==='enter').length,1);
    io.progress=94;
    const prog=await run('mj_status');
    assert.deepEqual(prog.visibleProgress,[94]);
    io.progress=0;io.images.unshift(...results(),...results(1,previous,'new unrelated'));
    const s=await run('mj_status',{include_results:true,limit:9});
    assert.equal(s.newResultCount,4);assert.equal(s.results[4].newSinceSubmit,false);
    assert.ok(s.results[2].newSinceSubmit);assert.equal(s.results[2].position,3);
    const detail=await run('mj_open_result',{ref:s.results[2].ref});
    assert.equal(detail.page,'detail');assert.equal(detail.index,2);assert.equal(detail.jobId,job);
    assert.equal(detail.url,'https://www.midjourney.com/jobs/'+job+'?index=2');
    assert.deepEqual(detail.availableVariants,['vary_subtle','vary_strong','upscale_4k']);
    assert.ok(detail.downloadAvailable);
    const saved=await run('mj_download',{detail:detail.detail});
    assert.equal(saved.path,'/test.png');
    await assert.rejects(run('mj_download',{detail:detail.detail}),BrowserStop);
    assert.equal(io.events.filter(e=>e[1]===31).length,1);
  });
}
test('new job with matching caption is evidence, not a retry instruction',async()=>{
  const {fill,submit}=start({immediate:true});
  const sent=await submit((await fill()).ticket);
  assert.equal(sent.state,'matching_results_visible');assert.equal(sent.after.newResultCount,4);assert.equal(sent.retry,false);
});
test('single Return even when Chrome returns an error',async()=>{
  const {io,fill,submit}=start({failEnter:true});
  const token=(await fill()).ticket;
  assert.equal((await submit(token)).retry,false);await assert.rejects(submit(token));
  assert.equal(io.events.filter(e=>e[0]==='enter').length,1);
});
test('reject accidental submit without explicit intent',async()=>{
  const {io,run,fill}=start();
  await assert.rejects(run('mj_submit',{ticket:(await fill()).ticket}),BrowserStop);
  assert.equal(io.events.filter(e=>e[0]==='enter').length,0);
});
test('preserve unrelated text and only replace a known draft by its ticket',async()=>{
  const {io,run,fill,submit}=start({value:'유저의 초안'});
  await assert.rejects(fill(),BrowserStop);assert.equal(io.events.length,0);io.value='';
  const draft=await fill();await assert.rejects(fill('new draft'),BrowserStop);
  const changed=await run('mj_fill',{prompt:'new draft',replace_ticket:draft.ticket});
  assert.equal(changed.sent,false);assert.equal(io.value,'new draft');await assert.rejects(submit(draft.ticket));
});
test('a field that truncates content never gets submitted',async()=>{
  const {io,fill}=start({truncate:true});await assert.rejects(fill(),BrowserStop);assert.equal(io.events.at(-1)[0],'write');
});
test('never trust a changed draft or expired ticket',async()=>{
  let time=0;const {io,fill,submit}=start({},{clock:()=>time});const draft=await fill();time=300000;
  await assert.rejects(submit(draft.ticket),BrowserStop);assert.equal(io.events.length,2);
});
for(const [key,value] of Object.entries({mode:'Image · 1:1 · SD',focused:0,tabTitle:'Another',windowId:'19',active:2,
  noTab:true,hidden:true,duplicate:true,modal:true,locked:true,value:'different',page:'archive'})){
  test('no Return after '+key+' changed',async()=>{
    const {io,fill,submit}=start();const ticket=(await fill()).ticket;
    io[key]=value;await assert.rejects(submit(ticket));await assert.rejects(submit(ticket));
    assert.equal(io.events.some(e=>e[0]==='enter'),false);
  });
}
for(const [i,cfg] of [{address:'midjourney.com.evil.example/imagine'},{address:'http://midjourney.com/imagine'},{address:'https://midjourney.com@elsewhere.example/imagine'},
  {doc:'https://example.org/imagine'},{doc:'https://www.midjourney.com/organize'},{address:'midjourney.com/jobs/'+job+'-bad'},
  {focused:5},{mode:'Video · HD'},{mode:'Unrecognized'},{page:'detail'},{page:'archive'},{modal:true},{hidden:true},{noTab:true},{duplicate:true}].entries()){
  test('refuse unverified site, page, focus or field #'+i,async()=>{
    const {io,fill}=start(cfg);await assert.rejects(fill(),BrowserStop);assert.equal(io.events.length,0);
  });
}
test('safe navigation when the archive prompt is empty',async()=>{
  const {io,run}=start({page:'archive',value:'keep this'});await assert.rejects(run('mj_create'));
  io.value='';assert.equal((await run('mj_create')).page,'create');await run('mj_create');assert.deepEqual(io.events,[['click',13]]);
});
test('blur or page refocus while acquiring the field stops typing',async()=>{
  const {io,fill}=start();io.click=async()=>{io.focused=20;io.value='live change';};
  await assert.rejects(fill(),BrowserStop);assert.equal(io.value,'live change');assert.equal(io.events.length,0);
});
test('unrelated new results, old matching results and stale handles',async()=>{
  const {io,run,fill,submit}=start({compact:false,images:results(4,previous)});
  await submit((await fill()).ticket);io.images.push(...results(4,job,'something else'));
  const s=await run('mj_status',{include_results:true});
  assert.equal(s.newResultCount,0);io.images.reverse();await assert.rejects(run('mj_open_result',{ref:s.results[0].ref}));
  await run('mj_status',{include_results:true});await assert.rejects(run('mj_open_result',{ref:s.results[1].ref}));
});
test('reject mismatched selected job and slot',async()=>{
  const {io,run}=start({compact:false,images:results()});
  const s=await run('mj_status',{include_results:true});io.click=async()=>{io.page='detail';io.index=0;};
  await assert.rejects(run('mj_open_result',{ref:s.results[2].ref}),BrowserStop);
});
test('select last of 24 drafts explicitly',async()=>{
  const {run}=start({images:results(24),compact:false});const s=await run('mj_status',{include_results:true,limit:24});
  const detail=await run('mj_open_result',{ref:s.results[23].ref});assert.equal(detail.index,23);
});
test('detail proof is bound to the job AND its index',async()=>{
  const {io,run}=start({page:'detail'});const {detail}=await run('mj_status');io.index=3;
  await assert.rejects(run('mj_download',{detail}),BrowserStop);assert.equal(io.events.length,0);
});
test('a missing file is not a verified download',async()=>{
  const {io,run}=start({page:'detail'});const {detail}=await run('mj_status');
  const r=await run('mj_download',{detail});assert.equal(r.state,'unconfirmed');assert.equal(r.retry,false);
  await assert.rejects(run('mj_download',{detail}));assert.deepEqual(io.events,[['click',31]]);
});
for(const [action,id] of Object.entries({vary_subtle:32,vary_strong:33,upscale_4k:34})){
  test('variant mock only '+action,async()=>{
    const {io,run}=start({page:'detail'});const {detail}=await run('mj_status');
    const act={action,detail,intent:'modify_once'};
    await assert.rejects(run('mj_variant',{action,detail}),BrowserStop);
    const result=await run('mj_variant',act);assert.equal(result.retry,false);
    await assert.rejects(run('mj_variant',act));assert.deepEqual(io.events,[['click',id]]);
  });
}
test('concurrent actions cannot interleave',async()=>{
  const {io,run}=start();let resume;
  io.read=()=>new Promise(resolve=>{resume=()=>resolve(io.render());});
  const a=run('mj_status');await assert.rejects(run('mj_fill',{prompt}),BrowserStop);resume();await a;assert.equal(io.events.length,0);
});
test('never guess an absent or mismatched address',()=>{
  for(const t of ['', '12 HTML content Create','999 text field (settable) Prompt'])assert.throws(()=>parseChrome(t,'1'),BrowserStop);
});
test('compact links must still satisfy expected job ID and zero-based index',async()=>{
  for (const expected of [{expected_job_id:previous},{expected_index:1}]) {
    const {io,run}=start({compact:true,images:results()});
    const s=await run('mj_status',{include_results:true});
    await assert.rejects(run('mj_open_result',{ref:s.results[2].ref,...expected}),BrowserStop);
    const {detail}=await run('mj_status');
    await assert.rejects(run('mj_download',{detail,...expected}),BrowserStop);
    assert.equal(io.events.length,1);
  }
});
test('known job and slot protect a paid variant and download',async()=>{
  const {io,run}=start({page:'detail'});const s=await run('mj_status');
  await assert.rejects(run('mj_variant',{detail:s.detail,action:'upscale_4k',intent:'modify_once',expected_index:1}),BrowserStop);
  assert.equal(io.events.length,0);
  const fresh=await run('mj_status');
  await run('mj_download',{detail:fresh.detail,expected_index:2,expected_job_id:job});assert.deepEqual(io.events,[['click',31]]);
});
test('if settings shift while writing, stop before issuing a new handle',async()=>{
  const {io,fill}=start();io.write=async(id,value)=>{io.value=value;io.mode='Image · 3:2 · SD';};
  await assert.rejects(fill(),BrowserStop);assert.equal(io.events.filter(e=>e[0]==='enter').length,0);
});
