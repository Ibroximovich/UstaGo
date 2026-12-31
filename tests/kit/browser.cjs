'use strict';
// Reuse the Stage 8 HTTP app, real test cluster, signed synthetic accounts and local Chrome/Edge.
// The isolated profile cannot resolve outside hosts. Both external openers are intercepted.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {setTimeout:sleep} = require('node:timers/promises');
const {requests,initData} = require('../stage1/suite.cjs');

async function until(check,label) {
  for(let i=0;i<160;i++) {
    if(await check()) return;
    await sleep(100);
  }
  throw Error('Kit browser timeout: '+label);
}

function layout() {
  const fits = el => el.scrollWidth <= el.clientWidth+1;
  const rect = el => el.getBoundingClientRect();
  const w=innerWidth;
  const header=document.querySelector('header');
  const logo=header.querySelector('img[alt="UstaGo"]');
  const menu=header.querySelector('button[aria-expanded]');
  const nav=header.querySelector('nav');
  const main=document.querySelector('main');
  if(!logo.complete || logo.naturalWidth!==885 || logo.naturalHeight!==256) return 'logo';
  const r=rect(logo), link=rect(logo.closest('a'));
  if(r.width<120 || r.width>140 || Math.abs(r.width/r.height-885/256)>.04 ||
     r.x<link.x || r.right>link.right+1 || r.y<0 || r.bottom>rect(header).bottom) return 'logo box';
  if(r.right >= rect(w>=1024 ? nav : menu).left) return 'menu collision';
  if(![document.documentElement,document.body,header,header.firstElementChild,main,main.firstElementChild]
        .every(fits)) return 'overflow';
  if([...main.querySelectorAll('button,input,section,h1,h2,a')].some(el=>rect(el).right>w+1 || rect(el).left< -1))return 'clipping';
  if(document.title.indexOf('UstaGo')!==0 || /ustatop/i.test(document.body.innerText))return 'old name';
  return 'OK';
}

module.exports = async(ctx,front)=>{
  ctx.guard();
  const dir=path.resolve(__dirname,'../../artifacts/ustago-kit');
  fs.mkdirSync(dir,{recursive:true});
  for(const name of ['logo.svg','mark.svg','favicon.svg','favicon-32.png','avatar-192.png']){
    assert(fs.readFileSync(path.join(front,'dist/brand/ustago-v1',name))
      .equals(fs.readFileSync(path.resolve(__dirname,'../../UstaGo-Kit/brand',name))));
  }
  const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>fs.existsSync(p));
  assert(chrome);
  const profile=path.join(ctx.tmp,'kit-profile');
  const browser=spawn(chrome,['--headless','--no-first-run','--disable-sync','--disable-background-networking',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--remote-debugging-port=0',
    '--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let socket;
  const exited=once(browser,'exit');
  try {
    const info=path.join(profile,'DevToolsActivePort');
    await until(()=>fs.existsSync(info) && fs.readFileSync(info,'utf8').includes('/devtools/browser/'),'browser start');
    const [port,endpoint]=fs.readFileSync(info,'utf8').trim().split(/\r?\n/);
    socket=new WebSocket('ws://127.0.0.1:'+Number(port)+endpoint);
    await once(socket,'open');
    let seq=0,sessionId,external=false;
    const pending=new Map();
    socket.onmessage=event=>{
      const msg=JSON.parse(event.data);
      if(msg.method==='Network.requestWillBeSent' && /^https?:/.test(msg.params.request.url) &&
          !msg.params.request.url.startsWith(ctx.origin+'/') && !msg.params.request.url.startsWith(ctx.api+'/'))external=true;
      if(pending.has(msg.id)) {pending.get(msg.id)(msg); pending.delete(msg.id);}
    };
    const call=(method,params={},session=sessionId)=>new Promise((resolve,reject)=>{
      const id=++seq;
      const timeout=setTimeout(()=>reject(Error('Chrome timeout '+method)),15000);
      pending.set(id,msg=>{
        clearTimeout(timeout);
        if(msg.error || msg.result?.exceptionDetails) reject(Error('Chrome failed '+method));
        else resolve(msg.result);
      });
      socket.send(JSON.stringify({id,method,params,sessionId:session}));
    });
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});
    sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
    await call('Network.enable');
    await call('Page.enable');
    await call('Page.addScriptToEvaluateOnNewDocument',{source:`
      window.openCalls=[];
      window.open=(...args)=>{openCalls.push(['browser',...args]);return null;};
    `});
    const js=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
    const ready=async predicate=>until(()=>js('Boolean('+predicate+')').catch(()=>false),'render '+predicate);
    const go=async (url,predicate)=>{
      await call('Page.navigate',{url:ctx.origin+url});
      await ready("document.readyState==='complete' && document.querySelector('header img')?.naturalWidth && ("+predicate+")");
    };
    const shots=async page=>{
      for(const width of [320,360,390,430,768,1440]) {
        const height=width===1440?960:844;
        await call('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
        await js('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
        const result=await js('('+layout.toString()+')()');
        assert.equal(result,'OK',page+' '+width+' '+result);
        if(width===360 || width===1440){
          const h=await js('Math.max(innerHeight, document.documentElement.scrollHeight)');
          const {data}=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width,height:h,scale:1}});
          fs.writeFileSync(path.join(dir,page+'-'+width+'.png'),Buffer.from(data,'base64'));
        }
        if(width<1024){
          await js("document.querySelector('header button[aria-expanded]').click()");
          await ready("document.querySelector('aside img')?.naturalWidth");
          assert(await js(`(function(){
            const drawer=document.querySelector('aside');
            const ok=drawer.scrollWidth<=drawer.clientWidth &&
              drawer.querySelector('img').getBoundingClientRect().right<drawer.querySelector('button').getBoundingClientRect().left;
            drawer.querySelector('button').click();
            return ok;
          })()`));
          await ready("!document.querySelector('aside')");
        }
      }
      console.log('KIT PASS '+page+' header/menu/layout 320 360 390 430 768 1440');
    };
    await go('/login',"location.pathname==='/login' && document.querySelector('form')");
    await shots('login');
    assert(await js(`(async()=>{
      const icons=[...document.querySelectorAll('link[rel=icon],link[rel=apple-touch-icon]')];
      if(icons.length!==3)return false;
      for(const icon of icons){
        const image=new Image();image.src=icon.href;await image.decode();
        if(!image.naturalWidth)return false;
      }
      const link=document.querySelector('header a');
      link.style.width='80px';
      await new Promise(done=>requestAnimationFrame(done));
      const [full,mark]=link.querySelectorAll('img');
      const ok=!full.offsetWidth && mark.offsetWidth===38 && mark.naturalWidth===256;
      link.style.width='';
      return ok;
    })()`));
    console.log('KIT PASS original assets, favicon, compact mark');

    const id=ctx.ui[1].id;
    const change=data=>ctx.prisma.order.update({where:{id},data});
    const current=await change({description:'Oshxonadagi krandan suv tomyapti.',locationLat:41.31,locationLng:69.28});
    const shown="document.body.innerText.includes('Xaritada ochish')";
    await go('/__work/1/master',shown);
    await shots('order');
    assert(await js(`document.body.innerText.includes('Mijoz lokatsiyasi') &&
      !/41[.]31|69[.]28/.test(document.body.innerText) &&
      ![...document.querySelectorAll('[aria-label],[title],[href]')].some(el=>
        ['aria-label','title','href'].some(k=>/41[.]31|69[.]28|yandex/.test(el.getAttribute(k)))) &&
      openCalls.length===0`));
    assert(!external);
    const click=label=>js("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='"+label+"').click()");
    const pin='https://yandex.uz/maps/?ll=69.28,41.31&z=17&pt=69.28,41.31,pm2rdm';
    const route='https://yandex.uz/maps/?rtext=~41.31,69.28&rtt=auto';
    await js("window.Telegram.WebApp.openLink=url=>openCalls.push(['telegram',url]);true");
    await click('Xaritada ochish');
    await click('Yo‘nalish olish');
    await js('delete window.Telegram.WebApp.openLink');
    await click('Xaritada ochish');
    await click('Yo‘nalish olish');
    const expected=[['telegram',pin],['telegram',route],['browser',pin,'_blank','noopener,noreferrer'],['browser',route,'_blank','noopener,noreferrer']];
    assert(await js("JSON.stringify(openCalls)===JSON.stringify("+JSON.stringify(expected)+")"));
    assert(!external);
    console.log('KIT PASS Telegram and browser openers, one call per click, no external requests');

    const refresh=()=>js("window.dispatchEvent(new Event('focus'))");
    await change({locationLat:91});
    await refresh();
    await ready("document.body.innerText.includes('Aniq lokatsiya mavjud emas')");
    assert(!await js(shown+" || document.body.innerText.includes('Yo‘nalish olish')"));
    const req=requests(ctx);
    const actor=(await req(null,'POST','/auth/telegram',{initData:initData(88001,Math.floor(Date.now()/1000))})).d;
    const masked=async()=>{
      const res=await req(actor,'GET','/orders/'+id+'?preview=1',undefined,null);
      assert.equal(res.s,200);
      const o=res.d.order;
      assert(!('locationLat' in o) && !('locationLng' in o) && !o.client?.phone);
      await refresh();
      await ready("!document.body.innerText.includes('Mijoz lokatsiyasi') && !document.querySelector('a[href^=tel]')");
      await sleep(250);
      assert(!await js(shown));
    };
    const restore=async()=>{
      await change({status:'MATCHED',shareLocation:true,locationLat:41.31,selectedOfferId:current.selectedOfferId});
      await refresh();
      await ready(shown);
    };
    await change({locationLat:41.31,shareLocation:false});
    await masked();
    await restore();
    await change({status:'CANCELLED'});
    await masked();
    await restore();
    const other=await ctx.prisma.masterProfile.findFirstOrThrow({where:{user:{telegramId:'88002'}}});
    const replacement=await ctx.prisma.offer.create({data:{orderId:id,masterId:other.id,status:'ACCEPTED',proposedPrice:150000,estimatedArrival:'15 daqiqa'}});
    await change({selectedOfferId:replacement.id});
    await masked(); // Even a stale ACCEPTED offer is insufficient.
    await restore();
    await ctx.prisma.offer.delete({where:{id:replacement.id}});
    assert(!external);
    console.log('KIT PASS invalid point, consent, cancellation, selection change, API and return checks');

    const moderation=require(path.join(ctx.code,'services/moderationNotice.service'));
    await ctx.prisma.$transaction(tx=>moderation.enqueueNotice(tx,other,'APPROVED'));
    await moderation.processModerationNotices();
    assert(ctx.calls.some(c=>c.chat_id==='88002' && c.text?.includes('UstaGo orqali')));
    await req(null,'POST','/telegram/webhook',{
      update_id:9955001,message:{chat:{id:88001,type:'private'},from:{id:88001,is_bot:false,first_name:'Test'},
        text:'/start',date:Math.floor(Date.now()/1000)}
    },200,{'X-Telegram-Bot-Api-Secret-Token':process.env.TELEGRAM_WEBHOOK_SECRET});
    assert(ctx.calls.some(c=>c.text?.includes('UstaGo platformasiga') &&
      c.reply_markup?.inline_keyboard?.[0][0].text==='UstaGo ilovasini ochish'));
    console.log('KIT PASS approved profile and linked account Telegram branding');
  } finally {
    if(socket?.readyState===1)socket.send(JSON.stringify({id:123456789,method:'Browser.close'}));
    await Promise.race([exited,sleep(3000)]);
    if(browser.exitCode===null)browser.kill();
    socket?.close();
  }
};
