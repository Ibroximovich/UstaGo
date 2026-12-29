'use strict';
// Loaded only by the existing disposable Chrome harness.
module.exports = async function adminScreen() {
  const frame = document.querySelector('iframe');
  const doc = () => frame.contentDocument;
  const has = value => doc()?.body?.innerText.includes(value);
  const button = label => [...doc().querySelectorAll('button')].find(b=>b.textContent.trim()===label);
  const wait = async (fn,label) => {
    const end=Date.now()+10000;
    while(!fn()){
      if(Date.now()>end)throw Error(label);
      await new Promise(done=>setTimeout(done,50));
    }
  };
  function type(selector,value){
    const input=doc().querySelector(selector);
    const win=frame.contentWindow;
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(input,value);
    input.dispatchEvent(new win.Event('input',{bubbles:true}));
  }
  async function check(width){
    frame.width=width;
    await wait(()=>frame.contentWindow.innerWidth===width,'width');
    const d=doc().documentElement;
    if(d.scrollWidth>d.clientWidth)throw Error('overflow '+width);
    for(const control of doc().querySelectorAll('button,input,select')){
      const r=control.getBoundingClientRect();
      if(r.width && (r.left < -1 || r.right>d.clientWidth+1 || r.height<44)) throw Error('control '+width+' '+control.tagName+' '+(control.innerText || control.ariaLabel)+' '+[r.left,r.right,r.height,d.clientWidth].join('/'));
    }
  }
  try {
    frame.width=1440;
    frame.src='/login';
    await wait(()=>has('Tizimga kirish'),'login');
    type('input[type=tel]','+998000000010');
    type('input[type=password]','StageOne!452');
    doc().querySelector('button[type=submit]').click();
    await wait(()=>doc().querySelector('a[href="/admin"]'),'authenticated');
    doc().querySelector('button[aria-label="Xabarni yopish"]')?.click();
    await wait(()=>!has('Xush kelibsiz,'),'login notice dismissed');
    doc().querySelector('a[href="/admin"]').click();
    await wait(()=>button('Foydalanuvchilar'),'users tab');
    button('Foydalanuvchilar').click();
    await wait(()=>has('Buyurtmasiz Sinov') && has('0 ta buyurtma') && has('Raqam tasdiqlanmagan') && button('Keyingi'),'users list');
    for(const width of [360,768,1440]) await check(width);
    button('Keyingi').click();
    await wait(()=>has('O‘zingizni bloklay olmaysiz'),'self protection');
    type('input[type=search]','Buyurtmasiz');
    await wait(()=>has('Buyurtmasiz Sinov') && !button('Keyingi'),'search');
    await check(360);
    const selects=doc().querySelectorAll('select');
    selects[1].value='true';
    selects[1].dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));
    await wait(()=>has('Foydalanuvchilar topilmadi'),'profile filter');
    button('Filtrlarni tozalash').click();
    await wait(()=>button('Keyingi'),'reset');
    document.querySelector('output').textContent='UI PASS admin users 360 768 1440 pagination search profile filter reset';
  } catch(error) {
    document.querySelector('output').textContent='UI FAIL '+error.message;
  } finally {
    await fetch('/__screens/finish',{method:'POST'});
  }
};
