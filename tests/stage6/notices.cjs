'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const sharp=require('../../back/node_modules/sharp');
const coords={locationLat:41.3,locationLng:69.25};
const shift=km=>({...coords,locationLat:coords.locationLat+km*180/(6371*Math.PI)});
const profileId='66000000-0000-4000-8000-000000000001';
const tg=i=>String(66000+i);

exports.legacy=sql=>sql(`
  INSERT INTO users(id,full_name,role,phone,password_hash,updated_at,telegram_id)
    VALUES (gen_random_uuid(),'Eski Usta','MASTER','+998000666666','unused',now(),'66999');
  INSERT INTO master_profiles(id,user_id,verification_status,updated_at)
    SELECT '${profileId}',id,'APPROVED',now() FROM users;
  INSERT INTO moderation_notices(id,profile_id,revision,kind,message,next_attempt_at)
    VALUES(gen_random_uuid(),'${profileId}',0,'APPROVED','Eski moderatsiya xabari',now() AT TIME ZONE 'UTC')`);

exports.mock=async(mock,calls,method,body)=>{
  calls.push({method,...body});
  if(!['sendMessage','editMessageText'].includes(method))throw Error('Unexpected Telegram operation');
  if(mock.onCall)await mock.onCall(method,body);
  if(mock.failure){
    const error=mock.failure;
    mock.failure=null;
    return Response.json({ok:false,...error},{status:error.error_code});
  }
  const message_id=body.message_id ?? calls.length+100;
  return Response.json({ok:true,result:{message_id}});
};

exports.run=async(ctx,{requests,initData,logger})=>{
  ctx.guard();
  const {prisma:db,code,calls,telegramMock:mock}=ctx;
  const req=requests(ctx), {record,finish}=logger();
  const pass=(i,label)=>record('N'+String(i).padStart(2,'0'),true,label);
  const {processOrderNotices:tick,processModerationNotices:moderate}=require(path.join(code,'services/moderationNotice.service'));
  const {expireOverdueOrders}=require(path.join(code,'utils/orderExpiry'));
  const water=await db.category.create({data:{slug:'santexnik',name:'Santexnik'}});
  const power=await db.category.create({data:{slug:'elektrik',name:'Elektrik'}});
  const auth=async i=>(await req(null,'POST','/auth/telegram',{
    initData:initData(+tg(i),Math.floor(Date.now()/1000))})).d;

  async function seed(i,extra={},account={},categoryId=water.id){
    return db.user.create({data:{fullName:i===1?'Akmal Karimov':'Sinov '+i,role:i?'MASTER':'CLIENT',
      preferredMode:i?'MASTER':'CLIENT',phone:'+99800066'+String(i).padStart(4,'0'),passwordHash:'unused',
      telegramId:tg(i),phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT',...account,
      masterProfile:{create:{verificationStatus:'APPROVED',isAvailable:true,ratingAvg:4.8,districts:['Chilonzor tumani'],regionCode:'1726',serviceAreas:{create:{districtCode:'1726294'}},
        ...extra,categories:{create:{categoryId}}}}}});
  }
  await seed(0);
  await seed(1,shift(3.5));
  const client=await auth(0), winner=await auth(1);
  const base={categoryId:water.id,title:'Quvur yorilgan',description:'MAXFIY TAVSIF',
    regionCode:'1726',districtCode:'1726294',preferredTime:'NOW',...coords};
  const job=async(data=base)=>(await req(client,'POST','/orders',data,201)).d.order;
  const newLink=o=>{
    const call=calls.find(c=>c.chat_id===tg(1) && c.text.startsWith('🔔') && c.reply_markup.inline_keyboard[0][0].web_app.url.includes(o.id));
    const link=new URL(call.reply_markup.inline_keyboard[0][0].web_app.url);
    assert.equal(link.origin,ctx.origin);
    assert.equal(link.searchParams.get('orderId'),o.id);
    return link.href;
  };
  async function browserOrder(){
    const order=await job();
    await tick();await tick(); // The 34 test recipients span two batches.
    ctx.link=newLink(order);
    ctx.uiOrder=order.id;
  }
  if(process.argv.includes('--ui-only'))return browserOrder();
  await Promise.all([moderate(),moderate()]);
  assert.equal(calls.length,1);
  assert.equal(calls[0].text,'Eski moderatsiya xabari');
  assert.equal(calls[0].chat_id,'66999');
  assert((await db.moderationNotice.findFirstOrThrow({where:{profileId}})).sentAt);
  pass(1,'migration 8 -> 9, moderation and concurrent claims');

  for(let i=2;i<=13;i++)await seed(i);
  await seed(14,{isAvailable:false});
  await seed(15,{verificationStatus:'PENDING'});
  await seed(16,{verificationStatus:'BLOCKED'});
  await seed(17,shift(50.1));
  await seed(18,{districts:['Sirg‘ali tumani'],serviceAreas:{create:{districtCode:'1726283'}}});
  await seed(19,{}, {},power.id);
  await seed(20,{}, {isActive:false});
  await seed(21,{}, {telegramId:null,phoneVerifiedAt:null,phoneVerificationMethod:null});
  const masters=[null,winner];
  for(let i=2;i<=6;i++)masters.push(await auth(i));
  const outside=await auth(17);
  const form=new FormData();
  const requestId=randomUUID();
  for(const [key,val] of Object.entries({...base,requestId}))form.append(key,String(val));
  const bytes=await sharp({create:{width:8,height:8,channels:3,background:'green'}}).png().toBuffer();
  for(let i=0;i<2;i++)form.append('files',new Blob([bytes],{type:'image/png'}),'photo.png');
  const order=await job(form);
  assert.equal((await job({...base,requestId})).id,order.id);
  assert.equal(await db.moderationNotice.count({where:{orderId:order.id}}),13);
  assert.equal(calls.length,1);
  await db.masterProfile.updateMany({where:{user:{telegramId:tg(13)}},data:{isAvailable:false}});
  await Promise.all([tick(),tick()]);
  const delivery=calls.slice(1);
  assert.equal(delivery.length,12);
  assert.deepEqual(delivery.map(c=>c.chat_id).sort(),Array.from({length:12},(_,i)=>tg(i+1)));
  pass(2,'all matches including >10, ineligible/self excluded, status rechecked');
  const privateData=obj=>assert(!/MAXFIY|99800066|41\.3|69\.25|locationLat|locationLng|photo.png|parse_mode|image\/|\/images\//.test(JSON.stringify(obj)));
  privateData(delivery);
  assert(delivery.every(c=>c.method==='sendMessage' && c.text.includes('2 ta rasm') && c.text.includes('Hozir kerak')));
  assert(delivery.find(c=>c.chat_id===tg(1)).text.includes('3,5 km'));
  assert(!delivery.find(c=>c.chat_id===tg(2)).text.includes('km'));
  newLink(order);
  const detail=async(u,o,status=200)=>(await req(u,'GET','/orders/'+o.id+'?preview=1',undefined,status)).d?.order;
  const preview=await detail(winner,order);
  assert.equal(preview.images.length,2);
  assert.equal(preview.description,base.description);
  assert(!preview.client && !preview.locationLat && !preview.locationLng && !preview.offers.length);
  await detail(outside,order,403);
  await req(winner,'GET','/orders/'+order.id+'/images/'+order.images[0]);
  await req(outside,'GET','/orders/'+order.id+'/images/'+order.images[0],undefined,404);
  pass(3,'private preview, photo permissions, no bot photos or private fields');
  const bid=async(o,i,price,sharePhone=true)=>(await req(masters[i],'POST','/orders/'+o.id+'/offers',{
    proposedPrice:price,arrivalMinutes:20,comment:'MAXFIY TAVSIF',sharePhone},201)).d.offer;
  const withdraw=(i,f)=>req(masters[i],'PATCH','/offers/'+f.id+'/withdraw');
  const match=(o,f,shareContact=false)=>req(client,'PATCH','/orders/'+o.id+'/confirm-match',{offerId:f.id,shareContact,shareLocation:true,...coords});
  const close=o=>req(client,'PATCH','/orders/'+o.id+'/close',{status:'CANCELLED'});
  const summary=o=>db.moderationNotice.findFirstOrThrow({where:{orderId:o.id,kind:'OFFERS'}});
  const first=await bid(order,1,150000,true);
  await Promise.all([tick(),tick()]);
  const saved=await summary(order);
  assert(saved.messageId && saved.chatId===tg(0) && calls.at(-1).text.includes('150 000') && calls.at(-1).text.includes('1/5'));
  const bids=await Promise.all([120000,180000,200000].map((v,i)=>bid(order,i+2,v)));
  await Promise.all([tick(),tick()]);
  assert.equal(calls.filter(c=>c.chat_id===tg(0) && c.method==='sendMessage').length,1);
  const checkEdit=(count,range)=>{
    const last=calls.at(-1);
    assert.equal(last.method,'editMessageText');
    assert.equal(last.message_id,saved.messageId);
    assert(last.text.includes(count+'/5') && last.text.includes(range));
  };
  checkEdit(4,'120 000 – 200 000');
  await withdraw(2,bids[0]);await tick();
  checkEdit(3,'150 000 – 200 000');
  const before=calls.length;
  await tick();
  assert.equal(calls.length,before);
  pass(4,'parallel offers, one summary, range, withdrawal, idempotency');
  const pending=await detail(winner,order);
  assert(!pending.client.phone && !pending.locationLat && pending.offers.length===1);
  await match(order,first,true);
  await tick();
  const matched=calls.slice(before);
  assert.equal(matched.filter(c=>c.text.includes('🔒') && c.reply_markup.inline_keyboard.length===0).length,13);
  assert(matched.some(c=>c.chat_id===tg(1) && c.text.includes('qabul qilindi') && c.text.includes('150 000')));
  assert(matched.some(c=>c.chat_id===tg(0) && c.text.includes('Akmal Karimov') && c.text.includes('4.8') && c.text.includes('soat ')));
  privateData(matched);
  assert.equal((await detail(client,order)).selectedMasterPhone,winner.user.phone);
  const selected=await detail(winner,order);
  assert.equal(selected.client.phone,client.user.phone);
  assert.equal(selected.locationLat,coords.locationLat);
  const rejected=await detail(masters[3],order);
  assert(!rejected.client.phone && !rejected.locationLat);
  await detail(masters[6],order,403);
  pass(5,'match notifications, button removal, bilateral consent and rejected master');

  const no=await job();
  const oldOffer=await bid(no,1,150000);
  await match(no,oldOffer,true);
  await db.order.update({where:{id:no.id},data:{shareContact:false,shareLocation:false}});
  await db.offer.update({where:{id:oldOffer.id},data:{sharePhone:false}});
  const hidden=await detail(winner,no);
  assert(!hidden.client.phone && !('locationLat' in hidden) && !('locationLng' in hidden));
  assert(!(await detail(client,no)).selectedMasterPhone);
  const history=(await req(winner,'GET','/offers/my')).d.items.find(x=>x.order.id===no.id);
  assert(!history.order.client.phone);
  const at=calls.length;
  await tick();
  assert(!calls.slice(at).some(x=>x.text.includes('🔔')));
  pass(6,'no consent, no stale announcements after matching');
  const full=await job();
  const five=await Promise.all([1,2,3,4,5].map(i=>bid(full,i,i*10000)));
  const start=calls.length;
  await tick();
  assert.equal(calls.length-start,1);
  assert(calls.at(-1).text.includes('5/5'));
  assert.equal((await detail(client,full)).status,'OPEN');
  await withdraw(5,five[4]);
  await tick();
  assert(calls.slice(start).some(c=>c.text.includes('🔔') && !c.text.includes('rasm')));
  await close(full);
  const closing=calls.length;
  await tick();
  assert.equal(calls.slice(closing).filter(c=>c.text.includes('bekor qildi')).length,4);
  assert(calls.slice(closing).filter(c=>!c.text.includes('bekor qildi')).every(c=>c.method==='editMessageText' && !c.reply_markup.inline_keyboard.length));
  pass(7,'pause at five, resume and cancel');
  const expired=await job();
  await tick();
  await db.order.update({where:{id:expired.id},data:{expiresAt:new Date(Date.now()-1000)}});
  const expiryStart=calls.length;
  await Promise.all([expireOverdueOrders(db,expired.id),expireOverdueOrders(db,expired.id)]);
  await tick();await tick();
  const ended=calls.slice(expiryStart);
  assert.equal(ended.filter(c=>c.chat_id===tg(0) && c.text.includes('muddati tugadi')).length,1);
  assert.equal(ended.filter(c=>c.text.includes('🔒')).length,12);
  pass(8,'expiry and duplicate handling');

  await db.masterProfile.updateMany({where:{user:{telegramId:{not:tg(1)}}},data:{isAvailable:false}});
  const single=await job();
  mock.failure={error_code:429,parameters:{retry_after:9}};
  await tick();
  const retry=async(kind,code)=>{
    const row=await db.moderationNotice.findFirstOrThrow({where:{orderId:single.id,kind}});
    assert.equal(row.lastError,code);
    assert(!row.sentAt && row.nextAttemptAt.getTime()>Date.now()+7000);
    const n=calls.length;
    await tick();assert.equal(calls.length,n);
    await db.moderationNotice.update({where:{id:row.id},data:{nextAttemptAt:new Date(0)}});
    await tick();
    assert((await db.moderationNotice.findUniqueOrThrow({where:{id:row.id}})).sentAt);
  };
  await retry('NEW_ORDER','HTTP_429');
  const offer=await bid(single,1,70000);
  mock.failure={error_code:503};
  await tick();
  assert.equal(await db.offer.count({where:{id:offer.id}}),1);
  await retry('OFFERS','HTTP_503');
  pass(9,'429 retry_after and temporary failure without rollback');
  const prior=(await summary(single)).messageId;
  await withdraw(1,offer);
  mock.failure={error_code:400,description:'Bad Request: message to edit not found'};
  await tick();
  assert.equal((await summary(single)).messageId,null);
  await bid(single,1,75000);
  await tick();
  const replacement=await summary(single);
  assert(replacement.messageId && replacement.messageId!==prior);
  await close(single);await tick();
  pass(10,'deleted summary replaced');
  const race=await job();
  await tick();
  const raced=await bid(race,1,95000);
  mock.onCall=async(_method,body)=>{
    if(body.chat_id===tg(0)){
      mock.onCall=null;
      await withdraw(1,raced);
      await tick();
    }
  };
  const marker=calls.length;
  await tick();await tick();
  assert.equal(calls.length-marker,2);
  assert.equal(calls.at(-1).method,'editMessageText');
  assert(calls.at(-1).text.includes('0/5') && !calls.at(-1).text.includes('95 000'));
  await close(race);await tick();
  pass(11,'withdrawal during send, live revision preserved');
  const inFlight=await job();
  const from=calls.length;
  mock.onCall=async()=>{
    mock.onCall=null;
    await close(inFlight);
  };
  await tick();await tick();await tick();
  assert.equal(calls.length-from,2);
  assert(calls.at(-1).text.includes('🔒') && !calls.at(-1).reply_markup.inline_keyboard.length);
  pass(12,'close during initial delivery, edit follows late message id');

  for(let i=22;i<55;i++)await seed(i,shift(7));
  const large=await job();
  // Exercise sanitization of retained legacy text; new clients can only submit codes.
  await db.order.update({where:{id:large.id},data:{district:'Chilonzor <b> +998000660000 41.3,69.25 https://example.org'}});
  await bid(large,1,32000);
  const startBatch=calls.length;
  await tick();
  assert.equal(calls[startBatch].chat_id,tg(0));
  await tick();await tick();
  const broadcast=calls.slice(startBatch+1);
  assert.equal(broadcast.length,33);
  assert.equal(new Set(broadcast.map(c=>c.chat_id)).size,33);
  assert(!broadcast.some(c=>c.chat_id===tg(1) || /example.org|<b>/.test(c.text)));
  privateData(broadcast);
  await close(large);await tick();await tick();
  pass(13,'two batches, client priority, no repeat to bidder, untrusted text');
  assert(calls.every(c=>['sendMessage','editMessageText'].includes(c.method)));
  finish();
  if(!process.argv.includes('--api-only'))await browserOrder();
};

exports.devServer=async(ctx,front)=>{
  ctx.guard();
  // esbuild inherits the working directory and can lock the disposable tree on Windows.
  process.chdir(path.resolve(__dirname,'../..'));
  const config=(await import('../../front/tailwind.config.js')).default;
  const content=config.content.map(pattern=>path.join(front,pattern).replaceAll('\\','/'));
  const {createServer}=await import('../../front/node_modules/vite/dist/node/index.js');
  fs.mkdirSync(path.join(front,'dist'),{recursive:true});
  fs.copyFileSync(path.join(front,'index.html'),path.join(front,'dist/index.html'));
  return createServer({root:front,configFile:false,envFile:false,appType:'custom',
    css:{postcss:{plugins:[require('../../front/node_modules/tailwindcss')({...config,content}),
      require('../../front/node_modules/autoprefixer')()]}},
    server:{middlewareMode:true,hmr:false,watch:null},esbuild:{jsx:'automatic'},
    resolve:{alias:{'@':path.join(front,'src').replaceAll('\\','/')}},
    define:{'import.meta.env.VITE_API_URL':JSON.stringify(ctx.api)}});
};

exports.mount=(site,ctx,front,{initData})=>{
  ctx.guard();
  const html=fs.readFileSync(path.join(front,'dist/index.html'),'utf8')
    .replace(/<link[^>]*fonts\.g(?:oogleapis|static)\.com[^>]*>/g,'');
  let actor;
  site.get('/__notice/:person',(req,res)=>{
    actor=req.params.person==='master'?66001:66000;
    res.redirect(ctx.link);
  });
  site.get('/',(req,res,next)=>{
    if(req.query.orderId!==ctx.uiOrder || !actor)return next();
    const signed=initData(actor,Math.floor(Date.now()/1000));
    const sdk='<script>window.Telegram={WebApp:{initData:'+JSON.stringify(signed)+'}};</script>';
    res.set('Content-Security-Policy',"img-src 'self' data: blob:").set('Cache-Control','no-store').send(html.replace('<head>','<head>'+sdk));
  });
};

exports.checkBrowser=async ctx=>{
  ctx.guard();
  const order=await ctx.prisma.order.findUniqueOrThrow({where:{id:ctx.uiOrder},include:{selectedOffer:true}});
  assert(order.status==='MATCHED' && order.shareContact && order.shareLocation && order.selectedOffer.sharePhone && order.locationLng>69.2505 && order.locationLng<69.252);
  console.log('UI DB PASS match and both consents persisted');
};
