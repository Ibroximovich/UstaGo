'use strict';
module.exports=async function workScreens(){
  const frame=document.querySelector('iframe'),win=()=>frame.contentWindow,doc=()=>frame.contentDocument;
  const has=s=>doc()?.body?.innerText.toLowerCase().includes(s.toLowerCase());
  const btn=s=>[...doc().querySelectorAll('button')].find(b=>b.textContent.trim()===s);
  const wait=async(fn,label)=>{
    for(let i=0;i<400;i++){
      if(fn())return;
      await new Promise(done=>setTimeout(done,50));
    }
    throw Error(label+' '+doc().body.innerText.slice(0,650));
  };
  const click=async s=>{await wait(()=>btn(s)&&!btn(s).disabled,s);btn(s).click();};
  const modal=async s=>{await click(s);await click('Tasdiqlash');};
  const layout=async()=>{
    for(const width of [1440,360]){
      frame.width=width;
      await wait(()=>win().innerWidth===width,'resize');
      const page=doc().documentElement;
      if(page.scrollWidth>page.clientWidth+1)throw Error('overflow '+width+' '+win().location.pathname);
      const dialog=doc().querySelector('[role=dialog]');
      if(dialog && dialog.scrollWidth>dialog.clientWidth+1)throw Error('dialog '+width);
    }
  };
  const open=async(index,actor)=>{
    const prior=doc();
    frame.src='/__work/'+index+'/'+actor;
    await wait(()=>doc()!==prior && has('Kran buzilgan') && win().location.pathname.startsWith('/orders/'),'open '+index);
  };
  const fill=value=>{
    const field=doc().querySelector('[role=dialog] textarea');
    Object.getOwnPropertyDescriptor(win().HTMLTextAreaElement.prototype,'value').set.call(field,value);
    field.dispatchEvent(new (win().Event)('input',{bubbles:true}));
  };
  try{
    frame.width=360;
    await open(4,'client');
    if(has('Mijoz tasdig‘i kutilmoqda'))throw Error('premature');
    await fetch('/__remote/request',{method:'POST'});
    win().dispatchEvent(new (win().Event)('focus'));
    await wait(()=>has('Mijoz tasdig‘i kutilmoqda'),'client activation');
    await open(4,'master');
    await wait(()=>has('Mijoz lokatsiyasi'),'contact visible');
    await fetch('/__remote/cancel',{method:'POST'});
    await wait(()=>!has('Mijoz lokatsiyasi') && has('bekor qilingan'),'master polling');
    await open(0,'master');await layout();
    await modal('Ishni yakunladim');
    await wait(()=>has('Mijoz tasdig‘i kutilmoqda'),'waiting');
    await open(0,'client');
    await modal('Ish bajarildi');
    await wait(()=>btn('Keyinroq'),'rating dialog');await layout();
    await click('Keyinroq');await click('Ustani baholash');
    await wait(()=>doc().querySelector('[aria-label="3 yulduz"]'),'stars');
    doc().querySelector('[aria-label="3 yulduz"]').click();
    await click('Baholash');
    await wait(()=>!btn('Ustani baholash'),'rating saved');
    await open(1,'client');
    await modal('Usta kelmadi');
    await wait(()=>btn('Boshqa usta qidirish'),'choices');
    await click('Shikoyat qilish');
    await wait(()=>btn('Yuborish'),'report');await layout();
    const select=doc().querySelector('[role=dialog] select');
    if([...select.options].some(o=>o.value==='CLIENT_ISSUE'))throw Error('role');
    select.value='NO_SHOW';select.dispatchEvent(new (win().Event)('change',{bubbles:true}));
    fill('UI shikoyat');await click('Yuborish');
    await wait(()=>has('Shikoyat ko‘rib chiqilmoqda'),'report saved');
    await modal('Boshqa usta qidirish');
    await wait(()=>has('0 / 5') && has('E’lon faol'),'new search');
    await open(2,'master');await modal('Ishni bajara olmayman');
    await wait(()=>has('Usta ishni bajara olmaydi.'),'unable');
    await open(2,'client');await modal('Buyurtmani bekor qilish');
    await wait(()=>!btn('Buyurtmani bekor qilish') && has('bekor qilingan'),'cancelled');
    await open(3,'client');await modal('Ish hali tugamadi');
    await modal('Ishni davom ettirish');
    await wait(()=>has('Ish davom etmoqda. Yangi yakunlash'),'continue');
    frame.src='/admin';
    await click('Shikoyatlar');
    await wait(()=>has('UI shikoyat'),'admin list');await layout();
    await click('Hal qilish');await wait(()=>btn('Hal qilindi deb belgilash'),'resolve modal');
    fill('UI qaror');await click('Hal qilindi deb belgilash');
    await wait(()=>has('UI qaror') && !btn('Hal qilindi deb belgilash'),'resolved');
    document.querySelector('output').textContent='UI PASS 360 1440 activation, polling, finish, review, report, restart, cancel, object, resolve';
  }catch(e){document.querySelector('output').textContent='UI FAIL '+e.message;}
  finally{await fetch('/__screens/finish',{method:'POST'});}
};
