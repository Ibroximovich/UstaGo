'use strict';
module.exports=async function directScreens(){
  const frame=document.querySelector('iframe'), win=()=>frame.contentWindow, doc=()=>frame.contentDocument;
  const has=s=>doc()?.body?.innerText.includes(s);
  const button=s=>[...doc().querySelectorAll('button')].find(b=>b.textContent.trim()===s);
  const wait=async(fn,label)=>{
    for(let i=0;i<300;i++){
      if(fn())return;
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    throw Error(label+' '+doc().body.innerText.slice(0,450));
  };
  const click=async label=>{
    await wait(()=>button(label) && !button(label).disabled,label);
    button(label).click();
  };
  const fill=(selector,value)=>{
    const el=doc().querySelector(selector);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);
    el.dispatchEvent(new (win().Event)('input',{bubbles:true}));
  };
  try{
    frame.width=360;
    frame.src='/__catalog';
    await click('Ustaga murojaat qilish');
    await wait(()=>has('Akmal Karimovga shaxsiy so‘rov') && button('Kran buzilgan'),'category');
    if(button('Elektrik'))throw Error('wrong specialty');
    await click('Kran buzilgan');
    fill('textarea','UI test');
    await wait(()=>doc().querySelector('[name=regionCode]'),'regions');
    const region=doc().querySelector('[name=regionCode]');
    region.value='1726';
    region.dispatchEvent(new (frame.contentWindow.Event)('change',{bubbles:true}));
    await wait(()=>doc().querySelector('input[value="1726294"]'),'districts');
    doc().querySelector('input[value="1726294"]').click();
    await click('Shaxsiy so‘rov yuborish');
    await wait(()=>button('Boshqa ustalarni qidirish') && has('Shaxsiy so‘rov'),'created');
    const id=win().location.pathname.split('/').pop();
    frame.src='/?orderId='+id+'&directAction=WAIT';
    await wait(()=>has('Kutish davom etadi.'),'wait');
    frame.src='/?orderId='+id+'&actor=master';
    await wait(()=>button('Rad etish') && button('Taklif yuborish'),'master');
    fill('input[type="number"]','120000');
    fill('input[placeholder*="15, 30"]','20');
    doc().querySelector('input[name="sharePhone"]').click();
    await click('Taklif yuborish');
    await wait(()=>has('Sizning taklifingiz'),'offer');
    frame.src='/?orderId='+id;
    await wait(()=>button('Qabul qilish'),'client');
    await click('Rad etish');
    await click('Tasdiqlash');
    await wait(()=>has('Mijoz taklifni rad etdi.'),'declined');
    frame.src='/?orderId='+id+'&directAction=BROADCAST';
    await wait(()=>has('Avvalgi shaxsiy taklif bekor bo‘ladi.'),'confirm intent');
    await click('Ortga');
    await click('Boshqa ustalarni qidirish');
    await click('Tasdiqlash');
    await wait(()=>has('0 / 5') && !button('Boshqa ustalarni qidirish'),'converted');
    for(const width of [360,1440]){
      frame.width=width;
      await wait(()=>win().innerWidth===width,'width');
      const page=doc().documentElement;
      if(page.scrollWidth>page.clientWidth)throw Error('overflow '+width);
    }
    document.querySelector('output').textContent='UI PASS catalog, private order, bid, decline, conversion 360 1440';
  }catch(e){document.querySelector('output').textContent='UI FAIL '+e.message;}
  finally{await fetch('/__screens/finish',{method:'POST'});}
};
