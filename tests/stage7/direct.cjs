'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const sharp=require('../../back/node_modules/sharp');
exports.devServer=require('../stage6/notices.cjs').devServer;
exports.legacy=sql=>sql(`
  INSERT INTO users(id,full_name,role,phone,password_hash,updated_at)
    VALUES(gen_random_uuid(),'Test Admin','ADMIN','+998000770099','unused',now());
  INSERT INTO categories(id,name,slug,updated_at) VALUES(gen_random_uuid(),'Santexnik','santexnik',now());
  INSERT INTO orders(id,client_id,category_id,title,description,district,expires_at,updated_at,status)
    SELECT gen_random_uuid(),u.id,c.id,'Eski buyurtma','old','Yunusobod',now(),now(),'CANCELLED'
    FROM users u CROSS JOIN categories c`);
exports.run=async(ctx,{requests,initData,logger})=>{
  ctx.guard();
  const {prisma:db,code,calls}=ctx,req=requests(ctx),{record,finish}=logger();
  const pass=(i,label)=>record('D'+String(i).padStart(2,'0'),true,label);
  const {processOrderNotices:tick}=require(path.join(code,'services/moderationNotice.service'));
  const water=await db.category.findFirstOrThrow();
  const power=await db.category.create({data:{name:'Elektrik',slug:'elektrik'}});
  async function seed(i,extra={},user={}){
    return db.user.create({data:{fullName:i===1?'Akmal Karimov':'Sinov '+i,role:i?'MASTER':'CLIENT',
      preferredMode:i?'MASTER':'CLIENT',phone:'+99800077'+String(i).padStart(4,'0'),passwordHash:'unused',
      telegramId:String(77000+i),phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT',...user,
      masterProfile:{create:{verificationStatus:'APPROVED',isAvailable:true,districts:['Chilonzor tumani'],regionCode:'1726',serviceAreas:{create:{districtCode:'1726294'}},...extra,
        categories:{create:{categoryId:water.id}}}}},include:{masterProfile:true}});
  }
  const login=async i=>(await req(null,'POST','/auth/telegram',{initData:initData(77000+i,Math.floor(Date.now()/1000))})).d;
  const self=await seed(0),target=await seed(1,{locationLat:41.338,locationLng:69.25});
  ctx.target=target.masterProfile.id;
  if(process.argv.includes('--ui-only'))return;
  const old=await db.order.findFirstOrThrow();
  assert(old.type==='BROADCAST' && !old.targetMasterId && old.description==='old');
  pass(1,'legacy order preserved 9 -> 10');
  await seed(2);
  const busy=await seed(3,{isAvailable:false}),blocked=await seed(4,{verificationStatus:'BLOCKED'});
  const inactive=await seed(5,{}, {isActive:false});
  const client=await login(0),master=await login(1),other=await login(2);
  const password='StageSeven!123',phone='+998000770099';
  await db.user.update({where:{phone},data:{passwordHash:await require(path.join(ctx.back,'node_modules/bcryptjs')).hash(password,8)}});
  const admin=(await req(null,'POST','/auth/login',{phone,password})).d;
  const plain={categoryId:water.id,title:'Kran buzilgan',regionCode:'1726',districtCode:'1726294',description:'MAXFIY',preferredTime:'NOW',locationLat:41.3,locationLng:69.25};
  const input=()=>({...plain,requestId:randomUUID(),type:'DIRECT',targetMasterId:ctx.target});
  const job=async(data=input())=>(await req(client,'POST','/orders',data,201)).d.order;
  const detail=async(who,o,status=200)=>(await req(who,'GET','/orders/'+o.id+'?preview=1',undefined,status)).d?.order;
  const direct=(o,action,who=client,status=200,offerId)=>req(who,'PATCH','/orders/'+o.id+'/direct',{action,offerId},status);
  const bid=(o,who=master,status=201)=>req(who,'POST','/orders/'+o.id+'/offers',{proposedPrice:130000,arrivalMinutes:15,sharePhone:true},status);
  const take=(o,f,status=200)=>req(client,'PATCH','/orders/'+o.id+'/confirm-match',{offerId:f.id,shareContact:true,shareLocation:true,locationLat:41.3,locationLng:69.25},status);
  const row=o=>db.order.findUniqueOrThrow({where:{id:o.id},include:{offers:true}});
  const feed=async who=>(await req(who,'GET','/orders/feed')).d.items;
  const data=input(),form=new FormData();
  for(const [key,val] of Object.entries(data))form.append(key,String(val));
  const img=await sharp({create:{width:8,height:8,channels:3,background:'green'}}).png().toBuffer();
  form.append('files',new Blob([img],{type:'image/png'}),'photo.png');
  const o=await job(form);
  assert(o.type==='DIRECT' && o.maxOffers===1 && o.images.length===1);
  assert.equal((await job(data)).id,o.id);
  await Promise.all([tick(),tick()]);
  assert.equal(calls.length,1);
  const m=calls[0];
  assert(m.chat_id==='77001' && m.text.includes('shaxsiy buyurtma') && m.text.includes('4,2 km'));
  assert(m.reply_markup.inline_keyboard[0][0].web_app.url.includes(o.id));
  assert(!/MAXFIY|41\.3|69\.25|99800077|photo|images/.test(JSON.stringify(m)));
  pass(2,'single private recipient, photos and request id');
  assert((await feed(master)).some(x=>x.id===o.id && x.type==='DIRECT'));
  assert(!(await feed(other)).some(x=>x.id===o.id));
  const preview=await detail(master,o);
  assert(!preview.client && !preview.locationLat && !preview.locationLng);
  await detail(other,o,403);
  const photo='/orders/'+o.id+'/images/'+o.images[0];
  await req(other,'GET',photo,undefined,404);
  for(const actor of [client,master,admin])await req(actor,'GET',photo);
  assert.equal((await detail(admin,o)).type,'DIRECT');
  await bid(o,other,403);await direct(o,'DECLINE',other,403);await direct(o,'BROADCAST',master,403);
  pass(3,'feed, details, photos, admin and ownership');
  for(const [user,status] of [[busy,409],[blocked,409],[inactive,409],[self,403]]){
    await req(client,'POST','/orders',{...input(),targetMasterId:user.masterProfile.id},status);
  }
  for(const patch of [{locationLat:42},{locationLat:undefined,locationLng:undefined,districtCode:'1726283'}]){
    assert.equal((await req(client,'POST','/orders',{...input(),...patch},409)).code,'OUTSIDE_SERVICE_AREA');
  }
  const category=(await req(client,'GET','/categories')).d;
  const electrician=(category.categories??category.items??category).find(c=>c.id===power.id);
  assert.equal((await req(client,'POST','/orders',{...input(),categoryId:power.id,title:electrician.problems[0].title},409)).code,'MASTER_CATEGORY_MISMATCH');
  await req(client,'POST','/orders',{...input(),targetMasterId:undefined},400);
  assert.equal(await db.order.count({where:{type:'DIRECT'}}),1);
  pass(4,'busy, blocked, inactive, self, category, distance and district');
  const pair=await Promise.all([bid(o,master,null),bid(o,master,null)]);
  assert.deepEqual(pair.map(r=>r.s).sort(),[201,409]);
  await tick();
  assert(calls.some(c=>c.chat_id==='77000' && c.text.includes('1/1')));
  const offer=pair.find(r=>r.s===201).d.offer;
  await direct(o,'REJECT',client,200,offer.id);
  await take(o,offer,409);
  await bid(o,master,403);
  assert.equal((await row(o)).offers[0].status,'REJECTED');
  pass(5,'one active offer, client rejection is final');
  await direct(o,'BROADCAST');
  await direct(o,'BROADCAST',client,409);
  const converted=await row(o);
  assert(converted.type==='BROADCAST' && !converted.targetMasterId && converted.previousMasterId===ctx.target &&
    converted.maxOffers===5 && converted.offers[0].status==='REJECTED' && converted.description===plain.description);
  assert.deepEqual(converted.images,o.images);
  await req(other,'GET',photo);
  assert.equal((await detail(other,o)).offersCount,0);
  await tick();
  assert(calls.some(c=>c.chat_id==='77002' && c.text.includes('Yangi buyurtma')));
  assert.equal(await db.order.count({where:{requestId:data.requestId}}),1);
  await bid(o,other);
  pass(6,'conversion preserves id, photos, history and matching');
  const refused=await job();
  await direct(refused,'DECLINE',master);
  await tick();
  assert(calls.some(c=>c.chat_id==='77000' && c.text.includes('Usta so‘rovni rad etdi')));
  await direct(refused,'CANCEL');
  await direct(refused,'BROADCAST',client,409);
  assert.equal((await row(refused)).status,'CANCELLED');
  pass(7,'master decline and cancel');
  const waiting=await job();
  const start=+new Date(waiting.createdAt);
  const reminders=()=>calls.filter(c=>c.text.includes('hozircha javob bermadi'));
  await tick(new Date(start+899999));assert.equal(reminders().length,0);
  await Promise.all([tick(new Date(start+900001)),tick(new Date(start+900001))]);
  await tick(new Date(start+901000));
  assert.equal(reminders().length,1);
  assert.deepEqual(reminders()[0].reply_markup.inline_keyboard.map(([b])=>new URL(b.web_app.url).searchParams.get('directAction')),['BROADCAST','WAIT','CANCEL']);
  await direct(waiting,'BROADCAST');
  assert.equal((await row(waiting)).type,'BROADCAST');
  pass(8,'one reminder after 15 minutes, three deep links');
  const accepted=await job(), f=(await bid(accepted)).d.offer;
  const hidden=await detail(master,accepted);
  assert(!hidden.client.phone && !hidden.locationLat);
  await take(accepted,f);
  await direct(accepted,'BROADCAST',client,409);
  assert.equal((await detail(client,accepted)).selectedMasterPhone,target.phone);
  assert.equal((await detail(master,accepted)).locationLat,plain.locationLat);
  assert.equal((await detail(master,accepted)).client.phone,self.phone);
  pass(9,'accept, consent and stale action');
  for(let i=0;i<4;i++){
    const race=await job(),proposal=(await bid(race)).d.offer;
    const requests=[()=>take(race,proposal,null),()=>direct(race,'BROADCAST',client,null)];
    if(i%2)requests.reverse();
    const responses=await Promise.all(requests.map(fn=>fn()));
    assert.deepEqual(responses.map(r=>r.s).sort(),[200,409]);
    const state=await row(race);
    assert(state.type==='DIRECT' ? state.status==='MATCHED' && state.selectedOfferId===proposal.id :
      state.status==='OPEN' && !state.selectedOfferId && state.offers[0].status==='REJECTED');
  }
  pass(10,'parallel match vs conversion x4');
  const expired=await job();
  await db.order.update({where:{id:expired.id},data:{expiresAt:new Date(0)}});
  await direct(expired,'BROADCAST',client,409);
  assert.equal((await row(expired)).status,'EXPIRED');
  const withdrawn=await job(),w=(await bid(withdrawn)).d.offer;
  await req(master,'PATCH','/offers/'+w.id+'/withdraw');
  assert.equal((await row(withdrawn)).directResult,'WITHDRAWN');
  pass(11,'expired and withdrawn');
  const ordinary=await job(plain);
  assert(ordinary.type==='BROADCAST' && ordinary.maxOffers===5);
  await bid(ordinary);await bid(ordinary,other);
  assert.equal((await detail(client,ordinary)).offersCount,2);
  pass(12,'ordinary broadcast regression');
  for(let i=6;i<=10;i++){
    await seed(i);
    await bid(o,await login(i),i===10?409:201);
  }
  const full=await row(o);
  assert.equal(full.offers.filter(f=>f.status==='PENDING').length,5);
  assert.equal(full.offers.filter(f=>f.status==='REJECTED').length,1);
  assert.equal((await detail(client,o)).offersCount,5);
  for(const [actor,route] of [[admin,'/admin/orders'],[client,'/orders/my']]){
    const list=(await req(actor,'GET',route+'?limit=50')).d.items;
    assert(list.some(x=>x.type==='DIRECT' && x.id===accepted.id));
    assert(list.some(x=>x.type==='BROADCAST' && x.id===o.id && x.offersCount===5));
  }
  pass(13,'five new places after conversion, client and admin history');
  finish();
};

exports.mount=(site,ctx,front,{initData})=>{
  ctx.guard();
  const html=fs.readFileSync(path.join(front,'dist/index.html'),'utf8')
    .replace(/<link[^>]*fonts\.g(?:oogleapis|static)\.com[^>]*>/g,'');
  site.get('/__catalog',(_req,res)=>res.redirect('/masters/'+ctx.target));
  site.get(['/masters/'+ctx.target,'/'],(req,res,next)=>{
    if(req.path==='/' && !req.query.orderId)return next();
    const signed=initData(req.query.actor==='master'?77001:77000,Math.floor(Date.now()/1000));
    const sdk='<script>window.Telegram={WebApp:{initData:'+JSON.stringify(signed)+'}};</script>';
    res.set('Cache-Control','no-store').send(html.replace('<head>','<head>'+sdk));
  });
};
exports.checkBrowser=async ctx=>{
  ctx.guard();
  const o=await ctx.prisma.order.findFirstOrThrow({where:{description:'UI test'},include:{offers:true}});
  assert(o.type==='BROADCAST' && o.previousMasterId===ctx.target && o.directResult==='CLIENT_DECLINED');
  assert(o.offers.length===1 && o.offers[0].status==='REJECTED');
  console.log('UI DB PASS single order and rejected offer preserved');
};
