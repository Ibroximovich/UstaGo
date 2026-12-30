'use strict';
// Executed in the existing isolated Chrome profile against the real test API.
module.exports = async function orderScreens() {
  const frame=document.querySelector('iframe');
  const doc=()=>frame.contentDocument;
  const win=()=>frame.contentWindow;
  const find=selector=>doc()?.querySelector(selector);
  const has=text=>doc()?.body?.innerText.includes(text);
  const button=title=>Array.from(doc().querySelectorAll('button')).find(b=>b.textContent.trim()===title);
  const assert=(condition,label)=>{if(!condition)throw Error(label);};
  const pause=ms=>new Promise(done=>setTimeout(done,ms));
  async function wait(fn,label){
    for(let i=0;i<450;i++){
      if(fn())return;
      await pause(50);
    }
    throw Error(label+' '+win().location.pathname+' '+(win()._err||'')+' '+doc().readyState+' '+doc().body?.innerText.slice(0,45));
  }
  function type(selector,value) {
    const el=find(selector);
    const proto=el.tagName==='INPUT'?win().HTMLInputElement.prototype:win().HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);
    el.dispatchEvent(new (win().Event)('input',{bubbles:true}));
  }
  async function login(n) {
    frame.src='/login';
    await wait(()=>find('input[type=password]'),'login');
    type('input[type=tel]','+99800044000'+n);
    type('input[type=password]','StageFour!452');
    find('button[type=submit]').click();
    await wait(()=>has('Xush kelibsiz,'),'session');
  }
  async function layout(name){
    for(const width of [360,768,1440]){
      frame.width=width;
      await wait(()=>win().innerWidth===width,'width');
      const page=doc().documentElement;
      assert(page.scrollWidth<=page.clientWidth,name+' overflow '+width);
      for(const control of doc().querySelectorAll('main button, main input:not([type=file]),main textarea,main select,[role=dialog] button')){
        const r=control.getBoundingClientRect();
        if(r.width)assert(r.left>=-1 && r.right<=page.clientWidth+1 && r.height>=44,
          name+' '+width+' '+control.tagName+' '+control.innerText.slice(0,25)+' '+[r.left,r.right,r.height].join('/'));
      }
    }
    frame.width=360;
  }
  function select(files,camera=false) {
    const picker=find(camera?'input[capture]':'input[multiple]');
    const data=new (win().DataTransfer)();
    files.forEach(file=>data.items.add(file));
    picker.files=data.files;
    picker.dispatchEvent(new (win().Event)('change',{bubbles:true}));
  }
  async function view(name, image){
    image.scrollIntoView({block:'center'});
    await wait(()=>image.naturalWidth>0,name+' preview');
    image.closest('button').click();
    await wait(()=>find('[role=dialog] img')?.naturalWidth>0,name+' zoom');
    await layout(name+' zoom');
    find('[role=dialog] button[aria-label=Yopish]').click();
    await wait(()=>!find('[role=dialog]'),name+' close');
  }
  try {
    frame.width=360;
    await login(1);
    frame.src='/orders/new?categoryId=44000000-0000-4000-8000-000000000001';
    await wait(()=>button('Suv oqyapti'),'prefill');
    assert(button('Santexnik').ariaPressed==='true' && !button('Boshqa'),'active choices');
    assert(find('input[capture=environment]') && find('input[multiple]') && has('0/5'),'picker');
    button('Suv oqyapti').click();
    button('Elektrik').click();
    await wait(()=>button('Rozetka buzilgan') && !button('Suv oqyapti'),'category change');
    button('Santexnik').click();
    await wait(()=>button('Suv oqyapti')?.ariaPressed==='false','clear problem');
    await wait(()=>doc().querySelector('[name=regionCode]'),'regions');
    const region=doc().querySelector('[name=regionCode]');
    region.value='1726';
    region.dispatchEvent(new (frame.contentWindow.Event)('change',{bubbles:true}));
    await wait(()=>doc().querySelector('input[value="1726294"]'),'districts');
    doc().querySelector('input[value="1726294"]').click();
    button('Boshqa muammo').click();
    await pause(50);
    button('E’lonni joylashtirish').click();
    await wait(()=>has('Muammoni qisqacha yozing.'),'required description');
    button('Kran buzilgan').click();
    button('Hozir').click();
    type('textarea','Oshxonada kran buzilgan. '.repeat(9)+'Tavsif oxiri.');
    const canvas=document.createElement('canvas');
    canvas.width=24;
    canvas.height=24;
    canvas.getContext('2d').fillRect(0,0,24,24);
    const bytes=await new Promise(done=>canvas.toBlob(done,'image/png'));
    const file=new File([bytes],'photo.png',{type:'image/png'});
    select([new File(['fake'],'fake.png',{type:'image/png'})]);
    await wait(()=>has('formatidagi rasmni tanlang'),'wrong format');
    select([new File([new Uint8Array(5*1024*1024+1)],'big.png',{type:'image/png'})]);
    await wait(()=>has('oshmasligi kerak'),'oversize');
    select(Array(6).fill(file));
    await wait(()=>has('Ko‘pi bilan 5 ta'),'six');
    select(Array(5).fill(file));
    await wait(()=>has('5/5') && button('Galereya').disabled,'gallery');
    await layout('form');
    for(let i=4;i>=0;i--){
      find('button[aria-label*="photo.png"]').click();
      await wait(()=>has(i+'/5'),'remove '+i);
    }
    select([file],true);
    await wait(()=>has('1/5'),'camera input');
    // Force a real validation response to check form retention and retry.
    type('input[maxlength="240"]','X'.repeat(241));
    await pause(50);
    button('E’lonni joylashtirish').click();
    await wait(()=>button('Qayta urinish'),'failed submission');
    assert(has('1/5') && find('textarea').value.endsWith('Tavsif oxiri.'),'form retained');
    type('input[maxlength="240"]','');
    const submit=button('Qayta urinish');
    submit.click();
    submit.click();
    await wait(()=>has('E’loningiz muvaffaqiyatli joylashtirildi!'),'success');
    await wait(()=>find('main button[aria-label*="kattalashtirish"]'),'detail tile');
    find('main button[aria-label*="kattalashtirish"]').scrollIntoView({block:'center'});
    await wait(()=>find('main img[alt="E’lon rasmi 1"]'),'order detail');
    await layout('detail');
    await view('detail',find('main img[alt="E’lon rasmi 1"]'));
    // Change test identity in this throwaway browser session.
    localStorage.removeItem('ustatop_access_token');
    localStorage.removeItem('ustatop_refresh_token');
    await login(3);
    frame.src='/master/dashboard';
    await wait(()=>has('Tavsif oxiri.') && button('Taklif berish'),'feed');
    const description=[...doc().querySelectorAll('main p')].find(p=>p.innerText.includes('Tavsif oxiri.'));
    assert(description.scrollHeight<=description.clientHeight+1 && !has('+998000440001'),'full private feed');
    await layout('feed');
    const card=description.parentElement.parentElement;
    const photo=card.querySelector('button[aria-label*="kattalashtirish"]');
    photo.scrollIntoView({block:'center'});
    await wait(()=>photo.querySelector('img'),'feed image');
    await view('feed',photo.querySelector('img'));
    document.querySelector('output').textContent='UI PASS create, validation, gallery, camera input, retry, detail, feed, zoom 360 768 1440';
  } catch(error) {
    document.querySelector('output').textContent='UI FAIL '+error.message+' '+error.stack?.split('\n')[1];
  } finally {
    await fetch('/__screens/finish',{method:'POST'});
  }
};
