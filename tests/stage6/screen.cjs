'use strict';
module.exports=async function noticeScreens(){
  const frame=document.querySelector('iframe');
  const win=()=>frame.contentWindow;
  const doc=()=>frame.contentDocument;
  const has=text=>doc()?.body?.innerText.toLowerCase().includes(text.toLowerCase());
  const button=label=>[...doc().querySelectorAll('button')].find(b=>b.textContent.trim()===label);
  const check=(ok,label)=>{if(!ok)throw Error(label);};
  const wait=async(fn,label)=>{
    for(let i=0;i<300;i++){
      if(fn())return;
      await new Promise(done=>setTimeout(done,50));
    }
    throw Error(label+' '+win().location.pathname+' '+doc().body.innerText.slice(0,550));
  };
  const fill=(placeholder,value)=>{
    const input=doc().querySelector('input[placeholder*="'+placeholder+'"]');
    Object.getOwnPropertyDescriptor(win().HTMLInputElement.prototype,'value').set.call(input,value);
    input.dispatchEvent(new (win().Event)('input',{bubbles:true}));
  };
  const consent=name=>{
    const box=doc().querySelector('input[name="'+name+'"]');
    check(box && !box.checked,name);
    box.click();
  };
  try {
    frame.width=360;
    frame.src='/__notice/master';
    await wait(()=>button('Taklif yuborish'),'preview');
    check(win().location.pathname.startsWith('/orders/') && has('Quvur yorilgan'),'order deep link');
    check(!has('+99800066') && !has('41.3'),'private fields');
    fill('150000','150000');
    fill('15, 30','20');
    consent('sharePhone');
    await wait(()=>!button('Taklif yuborish').disabled,'ready');
    button('Taklif yuborish').click();
    await wait(()=>has('Sizning taklifingiz'),'offer');
    frame.src='/__notice/client';
    await wait(()=>button('Shu ustani tanlash'),'summary');
    check(!has('+998000660001'),'master phone');
    button('Shu ustani tanlash').click();
    await wait(()=>button('Ha, tanlayman'),'modal');
    check(button('Ha, tanlayman').disabled,'both consents required');
    await wait(()=>button('🗺 Xaritadan manzilni tanlash'),'map option');
    button('🗺 Xaritadan manzilni tanlash').click();
    await wait(()=>doc().querySelector('[aria-label="Xaritada nuqta tanlash"]'),'picker');
    const map=doc().querySelector('[aria-label="Xaritada nuqta tanlash"]');
    const rect=map.getBoundingClientRect();
    map.dispatchEvent(new (win().MouseEvent)('click',{bubbles:true,clientX:rect.left+rect.width/2+50,clientY:rect.top+rect.height/2}));
    consent('shareContact');
    await wait(()=>doc().querySelector('input[name="shareContact"]').checked,'phone');
    check(button('Ha, tanlayman').disabled,'location required');
    consent('shareLocation');
    await wait(()=>doc().querySelector('input[name="shareContact"]').checked,'consent');
    await wait(()=>!button('Ha, tanlayman').disabled,'enabled');
    button('Ha, tanlayman').click();
    await wait(()=>has('Usta bilan bog‘lanish') && has('+998000660001'),'selected master');
    frame.src='/__notice/master';
    await wait(()=>has('Mijoz bilan bog‘lanish') && has('+998000660000') && has('Mijoz lokatsiyasi') && button('Xaritada ochish') && button('Yo‘nalish olish') && !has('41.3'),'client data');
    for(const width of [360,1440]){
      frame.width=width;
      await wait(()=>win().innerWidth===width,'width');
      const page=doc().documentElement;
      check(page.scrollWidth<=page.clientWidth,'overflow '+width);
    }
    document.querySelector('output').textContent='UI PASS Telegram deep link, preview, bid, consent, match 360 1440';
  }catch(error){
    document.querySelector('output').textContent='UI FAIL '+error.message;
  }finally{
    await fetch('/__screens/finish',{method:'POST'});
  }
};
