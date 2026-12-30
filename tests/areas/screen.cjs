'use strict';
module.exports=async function areasScreens(){
  const frame=document.querySelector('iframe'),win=()=>frame.contentWindow,doc=()=>frame.contentDocument;
  const find=s=>doc()?.querySelector(s),has=t=>doc()?.body?.innerText.includes(t);
  const button=t=>[...doc().querySelectorAll('button')].find(b=>b.textContent.trim()===t && !b.disabled);
  const district=code=>find('input[name=districtCode][value="'+code+'"]');
  const wait=async(test,label)=>{
    for(let n=0;n<260;n++){
      if(test())return;
      await new Promise(done=>setTimeout(done,60));
    }
    throw Error(label+' '+win().location.pathname);
  };
  const open=async route=>{
    const prev=doc();
    frame.src=route;
    await wait(()=>doc()!==prev && doc()?.body,'navigation');
  };
  const layout=async()=>{
    for(const width of [1440,360]){
      frame.width=width;
      await wait(()=>win().innerWidth===width,'resize');
      const root=doc().documentElement;
      if(root.scrollWidth>root.clientWidth+1)throw Error('overflow '+width);
    }
  };
  const choose=async code=>{
    await wait(()=>find('[name=regionCode]'),'region');
    const select=find('[name=regionCode]');
    select.value=code;
    select.dispatchEvent(new (win().Event)('change',{bubbles:true}));
    await wait(()=>district(code==='1722'?'1722203':'1726294'),'district');
  };
  const click=async label=>{await wait(()=>button(label),label);button(label).click();};
  const input=(field,text)=>{
    Object.getOwnPropertyDescriptor(win().HTMLInputElement.prototype,'value').set.call(field,text);
    field.dispatchEvent(new (win().Event)('input',{bubbles:true}));
  };
  try{
    frame.width=360;
    await open('/__application');
    await wait(()=>win().location.pathname==='/admin' && has('Rustam Testov') && has('Barcha arizalar'),'deep link');
    if(has('Eski Ariza') || !has('Surxondaryo') || !find('img[alt="Profil rasmi"]'))throw Error('wrong card');
    await layout();
    await open('/master/profile');
    await wait(()=>district('1722203')?.checked && district('1722214')?.checked,'saved codes');
    await choose('1726');
    if(district('1722203') || find('[name=districtCode]:checked'))throw Error('region reset');
    await choose('1722');
    district('1722203').click();
    const search=find('input[placeholder*="qidiring"]');
    input(search,'DENOV');
    await wait(()=>!district('1722203') && district('1722210'),'search');
    district('1722210').click();
    await layout();
    await click('O‘zgarishlarni saqlash');
    await wait(()=>has('muvaffaqiyatli saqlandi'),'save');
    await open('/master/profile');
    await wait(()=>district('1722203')?.checked && district('1722210')?.checked,'reload');
    await open('/__direct');
    await wait(()=>district('1722203') && district('1722210'),'direct areas');
    if(district('1722214') || find('[name=regionCode]').options.length!==2)throw Error('direct scope');
    await open('/orders/new');
    await click('Elektrik');
    await click('Chiroq o‘rnatish');
    await choose('1722');
    district('1722210').click();
    district('1722203').click();
    if(doc().querySelectorAll('[name=districtCode]:checked').length!==1)throw Error('single district');
    input(find('input[placeholder*="mo‘ljal"]'),'Sinov manzili 1');
    await layout();
    await click('E’lonni joylashtirish');
    await wait(()=>has('Sinov manzili 1') && has('Bandixon tumani'),'created');
    document.querySelector('output').textContent='UI PASS 360 1440 admin, areas, search, save, reload, order';
  }catch(e){document.querySelector('output').textContent='UI FAIL '+e.message;}
  finally{await fetch('/__screens/finish',{method:'POST'});}
};
