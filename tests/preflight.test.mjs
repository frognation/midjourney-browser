import test from 'node:test';
import assert from 'node:assert/strict';
import {preflight} from '../preflight.mjs';
import {BrowserStop} from '../errors.mjs';
import {prompt} from './mock.mjs';

for(const [resolution,thinking,minutes,images] of [['hd',false,2,4],['hd',true,3.5,4],['sd',false,1,4],['sd',true,2.5,4],['draft',false,0.5,24],['current',false,null,null],['hd',undefined,null,4],['draft',true,null,24]]) {
  test('estimate '+resolution+' thinking='+thinking,()=>{
    const info=preflight({prompt,resolution,thinking});
    assert.equal(info.estimatedGpuMinutes,minutes);assert.equal(info.images,images);assert.equal(info.sent,false);
  });
}
test('text, supported parameters, overrides and codepoints',()=>{
  const info=preflight({prompt:' '+prompt+' --ar 1:4 --hd --v 9 --s 1000 --c 100 --w 3000 --iw .5 --sw 1000 --seed 4294967295 --sref random --raw --thinking --no logo, text ',resolution:'sd',thinking:false});
  assert.equal(info.estimatedGpuMinutes,3.5);assert.equal(info.body,prompt);assert.equal(info.aspect,'1:4');
  assert.equal(preflight({prompt:'🐥'.repeat(4096)}).body.length,8192);
  assert.equal(preflight({prompt:prompt+' --sd --ar 14:1 --tile x --p'}).resolution,'sd');
  assert.equal(preflight({prompt:prompt+' --edit --hd'}).estimatedGpuMinutes,2.3);
});
for(const [i,text] of ['', '  ', '/imagine hello', 'a\nb', 'a\rb', 'an\u0000', 'a\u2028b', '🙂'.repeat(4097),
  'a --r 2','a --Repeat=3','a --r\u00a02','{blue, red} bird','sun :: moon','cat--v 9','--v 9',
  'a --hd --draft','a --sd --sd','a --fast --relax','a --ar 1:5 --hd','a --ar 15:1','a --ar 0:1','a --ar 2.4:1',
  'a --s 1001','a --w -1','a --seed 1.5','a --seed 4294967296','a --iw 3.01','a --chaos 101','a --sw 1001',
  'a --v 7','a --turbo','a --niji 8','a --quality 2','a --oref xx','a --cref xx','a --tile z','a --edit --tile',
  'a --s 1 --stylize 2','a --public','a --video','a --hd extra','a --unknown','a --profile xyz--r 2'].entries()){
  test('reject malformed, unsupported or multiple job #'+(i+1),()=>assert.throws(()=>preflight({prompt:text}),BrowserStop));
}
