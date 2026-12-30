'use strict';
module.exports=async function locationScreens() {
  const frame=document.querySelector('iframe');
  const win=()=>frame.contentWindow;
  const doc=()=>frame.contentDocument;
  const has=text=>doc()?.body?.innerText.includes(text);
  const button=label=>[...doc().querySelectorAll('button')].find(b=>b.textContent.trim()===label);
  const check=(ok,label)=>{ if(!ok) throw Error(label); };
  const wait=async(fn,label)=>{
    for(let i=0;i<300;i++){
      if(fn())return;
      await new Promise(done=>setTimeout(done,50));
    }
    throw Error(label+' '+win().location.pathname);
  };
  const layout=async label=>{
    for(const width of [360,1440]){
      frame.width=width;
      await wait(()=>win().innerWidth===width,'width');
      const page=doc().documentElement, rect=button(label).getBoundingClientRect();
      check(page.scrollWidth<=page.clientWidth && rect.height>=44 && rect.right<=page.clientWidth+1,label+' '+width);
    }
  };
  try {
    const locate='Lokatsiyamni yuborish', update='Lokatsiyani yangilash';
    frame.width=360;
    frame.src='/orders/new?tg=1';
    await wait(()=>button(locate) && button('Santexnik'),'client');
    check(win().points===0,'no auto request');
    button(locate).click();
    await wait(()=>has('Lokatsiya aniqlandi'),'Telegram GPS');
    check(win().points===1,'single request');
    await layout(locate);
    button('Santexnik').click();
    await wait(()=>button('Kran buzilgan'),'problem');
    button('Kran buzilgan').click();
    await wait(()=>doc().querySelector('[name=regionCode]'),'regions');
    const region=doc().querySelector('[name=regionCode]');
    region.value='1726';
    region.dispatchEvent(new (frame.contentWindow.Event)('change',{bubbles:true}));
    await wait(()=>doc().querySelector('input[value="1726294"]'),'districts');
    doc().querySelector('input[value="1726294"]').click();
    await wait(()=>button('Kran buzilgan').ariaPressed==='true','problem chosen');
    button('E’lonni joylashtirish').click();
    await wait(()=>has('E’loningiz muvaffaqiyatli joylashtirildi!'),'submit');
    frame.src='/orders/new';
    await wait(()=>button(locate) && !win().Telegram,'web form');
    let calls=0;
    Object.defineProperty(win().navigator,'geolocation',{value:{getCurrentPosition(ok,no){
      if(++calls===1)no({code:1});else ok({coords:{latitude:0,longitude:0}});
    }}});
    button(locate).click();
    await wait(()=>has('Tuman orqali davom eting.'),'web denial');
    button(locate).click();
    await wait(()=>has('Lokatsiya aniqlandi') && calls===2,'web success');
    frame.src='/master/dashboard?tg=1';
    await wait(()=>button('Bo‘shman'),'master dashboard');
    button('Bo‘shman').click();
    await wait(()=>button(update) && has('50 km ichidagi') && !button(update).disabled,'offer location');
    check(win().points===0,'no silent tracking');
    button(update).click();
    await wait(()=>has('Lokatsiya yangilandi') && has('Sizdan taxminan 3,5 km') && has('Kran buzilgan'),'master distance');
    await layout(update);
    win().deny=true;
    button(update).click();
    await wait(()=>has('Xizmat tumanlaringiz ishlatiladi.') && !has('Sizdan taxminan') &&
      has('Kran buzilgan') && has('Chilonzor'),'master fallback');
    check(win().points===2,'manual requests');
    document.querySelector('output').textContent='UI PASS Telegram + web location mocks, client, master, distance and denial 360 1440';
  } catch(error) {
    document.querySelector('output').textContent='UI FAIL '+error.message;
  } finally {
    await fetch('/__screens/finish',{method:'POST'});
  }
};
