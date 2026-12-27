// Synthetic AX trees. No browser instance, login or network connection.
export const job='c3c00e0e-16fb-4ac9-b101-bb00010ed4ea';
export const previous='c3c00e0e-16fb-4ac9-b101-bb00010ed4eb';
export const prompt='하얀 종이학 세로 구도, cobalt blue background 🕊️';
export function results(n=4,id=job,caption=prompt) {
  return Array.from({length:n},(_,index)=>({id,index,caption}));
}
export class MockChrome {
  constructor(data={}) {
    Object.assign(this,{windowId:'42',page:'create',active:1,focused:0,compact:true,modal:false,doc:null,
      offset:0,alwaysChangeIds:false,value:'',images:[],mode:'Image · 9:16 · HD',events:[],job,index:2,progress:0,
      detailText:prompt,address:null,tabTitle:null,noTab:false,hidden:false,duplicate:false},data);
  }
  get url(){
    return this.address??'midjourney.com/'+({create:'imagine',archive:'organize',detail:'jobs/'+this.job+'?index='+this.index})[this.page];
  }
  render(){
    const o=this.offset;
    const rows=['0 standard window',
      '  5 text field (settable) Address and search bar, Value: '+this.url+', Placeholder: Ask Google or type a URL',
      '  12 HTML content Create'+(this.doc?', URL: '+this.doc:''),
      '    13 link Create'+(!this.compact?', Value: https://www.midjourney.com/imagine':''),
      '    14 button My account',
      '    15 link Organize','      16 unlabeled image'];
    if(this.modal)rows.push('    17 dialog Confirm action');
    if(!this.hidden) {
      rows.push('    '+(20+o)+' text entry area (settable) Prompt'+(this.value?(this.compact?' ':', Value: ')+this.value:''),
        '      '+(21+o)+' text '+this.value,
        '    22 pop up button '+this.mode,'    23 pop up button Attachments','    24 pop up button Styles',
        '    25 pop up button Personalization · Test profile','    26 pop up button Settings');
      if(this.duplicate)rows.push('    27 text field (settable) Prompt');
    }
    if (this.page==='detail'){
      rows.push('    30 text '+this.detailText,'    31 button Download image','    32 button Vary subtle',
        '    33 button Vary strong','    34 button Upscale (4K)','    35 text entry area (settable) Describe changes to make…');
    }else{
      if(this.progress)rows.push('    36 text '+this.progress+'% Complete');
      for(const [i,r] of this.images.entries()) {
        rows.push('    '+(100+o+2*i)+' link '+r.caption+(this.compact?'':', Value: https://www.midjourney.com/jobs/'+r.id+'?index='+r.index),
          '      '+(101+o+2*i)+' unlabeled image');
      }
    }
    if(this.active>1)rows.push('  901 tab (settable) Other, Value: 0');
    if(!this.noTab)rows.push('  902 tab (selected, settable'+(this.compact?'':', boolean')+') '+(this.tabTitle??this.page)+', Value: '+(this.compact?'1':'on'));
    rows.push('The focused UI element is '+(this.focused===20?20+o:this.focused)+' text entry area (settable) Prompt');
    return {tree:rows.join('\n'),windowId:this.windowId};
  }
  async read() {
    if(this.locked)throw Error('screen_locked');
    if(this.alwaysChangeIds)this.offset+=1000;
    return this.render();
  }
  async write(id,text) {
    this.events.push(['write',id,text]);this.value=this.truncate?text.slice(0,8):text;
  }
  async click(id) {
    this.events.push(['click',id]);
    if(id===20+this.offset)this.focused=20;
    else if(id===13)this.page='create';
    else if(id>=100+this.offset) {
      const image=this.images[(id-100-this.offset)/2];
      this.page='detail';this.job=image.id;this.index=image.index;this.detailText=image.caption;
    }
  }
  async enter() {
    this.events.push(['enter']);
    if(this.failEnter)throw Error('no reply');
    if(this.immediate)this.images=results(4,job,this.value);
    this.value='';this.focused=0;
  }
}
