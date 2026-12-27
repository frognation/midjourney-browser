import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {costs} from '../preflight.mjs';
const html=await readFile(new URL('../guide/index.html',import.meta.url),'utf8');
test('local manual has unique destinations, uses no external active resources',()=>{
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const m of html.matchAll(/(?:href="#|aria-controls=")([^"]+)"/g))assert.ok(ids.includes(m[1]),m[1]);
  for(const m of html.matchAll(/href="([^"]+)"/g))assert.match(m[1],/^(?:#|https:\/\/(?:docs\.midjourney\.com|www\.midjourney\.com|developers\.openai\.com)\/)/);
  assert.doesNotMatch(html,/<(?:iframe|form)|<script[^>]+src=|fetch\s*\(|XMLHttpRequest|\/Users\//);
  assert.match(html,/connect-src 'none'/);
});
function init() {
  const buttons=[],elements={};
  for(const match of html.matchAll(/ id="([^"]+)"/g)){
    elements[match[1]]={addEventListener(type,cb){this[type]=cb;}};
  }
  for(const m of html.matchAll(/aria-controls="([^"]+)"/g)) {
    buttons.push({id:m[1],getAttribute(){return this.id;},setAttribute(k,v){this[k]=v;},addEventListener(type,cb){this[type]=cb;}});
  }
  elements.mode.value='hd';elements.extra.value='save';elements.extra.options=[{},{},{}];
  const document={querySelectorAll:()=>buttons,getElementById:id=>elements[id]};
  const code=html.match(/<script>([\s\S]+?)<\/script>/)[1];
  vm.runInNewContext(code,{document},{timeout:500});
  return {buttons,elements};
}
test('all five learning menus have a single active description',()=>{
  const {buttons,elements}=init();
  assert.equal(buttons.length,5);
  for (const b of buttons) {
    b.click();
    assert.deepEqual(buttons.filter(x=>x['aria-pressed']==='true').map(x=>x.id),[b.id]);
    assert.deepEqual(buttons.filter(x=>!elements[x.id].hidden).map(x=>x.id),[b.id]);
  }
});
test('all 15 calculator combinations including Draft 4K exclusion',()=>{
  const {elements:e}=init();
  assert.equal(e.minutes.textContent,'약 2 GPU분');
  for(const mode of ['sd','sdT','hd','hdT','draft'])for(const [extra,fee] of Object.entries({save:0,vary:1,up:2.5})) {
    e.mode.value=mode;e.extra.value=extra;e.mode.change();
    const base=costs[mode.replace('T','')][Number(mode.endsWith('T'))];
    const blocked=mode==='draft'&&extra==='up';
    assert.equal(e.extra.options[2].disabled,mode==='draft');
    assert.equal(e.extra.value,blocked?'save':extra);
    assert.equal(e.minutes.textContent,'약 '+(base+(blocked?0:fee))+' GPU분');
  }
  e.mode.value='hd';e.extra.value='up';e.extra.change();
  assert.equal(e.minutes.textContent,'약 4.5 GPU분');
});
