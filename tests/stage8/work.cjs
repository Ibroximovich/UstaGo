'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const sharp=require('../../back/node_modules/sharp');
exports.devServer=require('../stage6/notices.cjs').devServer;
exports.run=async(ctx,{requests,initData,logger})=>{
  ctx.guard();
  const {prisma:db,code,calls}=ctx,req=requests(ctx),{record,finish}=logger();
  const pass=(i,label)=>record('W'+String(i).padStart(2,'0'),true,label);
  const {processOrderNotices:tick}=require(path.join(code,'services/moderationNotice.service'));
  const {processWorkDeadlines:deadlines}=require(path.join(code,'services/work.service'));
  const category=await db.category.findFirstOrThrow();
  const old=await db.order.findFirstOrThrow();
  assert(old.description==='old' && old.type==='BROADCAST' && !old.completedAt);
  const password='StageEight!903',phone='+998000770099';
  await db.user.update({where:{phone},data:{telegramId:'99000001',phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT',passwordHash:await require(path.join(ctx.back,'node_modules/bcryptjs')).hash(password,8)}});
  const admin=ctx.admin=(await req(null,'POST','/auth/login',{phone,password})).d;
  const actors=[],profiles=[];
  for(let i=0;i<=6;i++){
    const role=i?'MASTER':'CLIENT';
    const user=await db.user.create({data:{fullName:i?'Usta '+i:'Mijoz Sinov',role,preferredMode:role,
      phone:'+99800088'+String(i).padStart(4,'0'),passwordHash:'unused',telegramId:String(88000+i),
      phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT',
      ...(i && {masterProfile:{create:{verificationStatus:'APPROVED',isAvailable:true,districts:['Chilonzor tumani'],regionCode:'1726',serviceAreas:{create:{districtCode:'1726294'}},
        categories:{create:{categoryId:category.id}}}}})},include:{masterProfile:true}});
    profiles.push(user.masterProfile?.id);
    actors.push((await req(null,'POST','/auth/telegram',{initData:initData(88000+i,Math.floor(Date.now()/1000))})).d);
  }
  const [client,master,other]=actors;
  const base={categoryId:category.id,title:'Kran buzilgan',regionCode:'1726',districtCode:'1726294',description:'MAXFIY',
    preferredTime:'NOW',locationLat:41.3,locationLng:69.25};
  const bid=async(o,i=1,status=201,sharePhone=true)=>(await req(actors[i],'POST','/orders/'+o.id+'/offers',
    {proposedPrice:150000,arrivalMinutes:15,sharePhone},status)).d?.offer;
  const take=(o,f,shareContact=true)=>req(client,'PATCH','/orders/'+o.id+'/confirm-match',{offerId:f.id,shareContact,shareLocation:true,locationLat:41.3,locationLng:69.25});
  const job=async(direct=false,photo=false)=>{
    let data={...base,requestId:randomUUID(),...(direct && {type:'DIRECT',targetMasterId:profiles[1]})};
    if(photo){
      const form=new FormData();
      for(const [key,val] of Object.entries(data))form.append(key,String(val));
      const img=await sharp({create:{width:10,height:10,channels:3,background:'yellow'}}).png().toBuffer();
      form.append('files',new Blob([img],{type:'image/png'}),'photo.png');
      data=form;
    }
    const o=(await req(client,'POST','/orders',data,201)).d.order;
    if(!direct && photo)await bid(o,2);
    await take(o,await bid(o));
    return o;
  };
  const ui=async()=>{
    ctx.ui=[await job(true),await job(),await job(),await job(true),await job()];
    ctx.remote=async action=>{
      ctx.guard();
      const route='/orders/'+ctx.ui[4].id;
      if(action==='request')await req(master,'PATCH',route+'/work',{action:'REQUEST'});
      else if(action==='cancel')await req(client,'PATCH',route+'/close',{status:'CANCELLED'});
      else throw Error('unknown test action');
    };
  };
  if(process.argv.includes('--ui-only'))return ui();
  const act=(o,action,who=client,status=200)=>req(who,'PATCH','/orders/'+o.id+'/work',{action},status);
  const close=(o,status='COMPLETED',expect=200,afterObjection=false)=>req(client,'PATCH','/orders/'+o.id+'/close',{status,afterObjection},expect);
  const detail=async(o,who=client,status=200)=>(await req(who,'GET','/orders/'+o.id+'?preview=1',undefined,status)).d?.order;
  const row=o=>db.order.findUniqueOrThrow({where:{id:o.id},include:{review:true,offers:true,notices:true}});
  const review=(o,who,rating,status)=>req(who,'POST','/reviews',{orderId:o.id,rating},status);
  const complain=(o,who,reason,status=201)=>req(who,'POST','/orders/'+o.id+'/complaints',{reason,comment:'Sinov izohi'},status);
  const resolve=(id,status=200,who=admin,adminNote='Tekshirildi')=>req(who,'PATCH','/admin/complaints/'+id+'/resolve',{adminNote},status);
  const hour=3600000,at=(date,h)=>new Date(+date+h*hour);
  const o=await job(true);
  await act(o,'REQUEST',other,403);await act(o,'REQUEST',client,403);
  await act(o,'OBJECT',master,403);
  await Promise.all([act(o,'REQUEST',master),act(o,'REQUEST',master)]);
  const first=await row(o),start=first.finishRequestedAt;
  assert(start && first.status==='MATCHED');
  await act(o,'REQUEST',master);
  assert.equal(+(await row(o)).finishRequestedAt,+start);
  await tick();await tick();
  const requested=calls.filter(c=>c.text.includes('USTA ISHNI YAKUNLAGANINI'));
  assert.equal(requested.length,1);
  assert(requested[0].chat_id==='88000' && requested[0].reply_markup.inline_keyboard.some(([b])=>b.web_app?.url.includes(o.id)));
  pass(1,'migration, assignment, immutable request time and single notification');
  await deadlines(at(start,23.99));
  assert(!(await row(o)).notices.some(n=>n.kind==='FINISH_REMINDER'));
  await Promise.all([deadlines(at(start,24)),deadlines(at(start,24))]);
  await tick();await deadlines(at(start,47.99));await tick();
  assert.equal(calls.filter(c=>c.text.startsWith('Eslatma.')).length,1);
  assert.equal((await row(o)).status,'MATCHED');
  await Promise.all([deadlines(at(start,48)),deadlines(at(start,48))]);await tick();
  const auto=await row(o);
  assert(auto.status==='MATCHED' && !auto.completionMode && !auto.review && !auto.completedAt && auto.attention==='WAITING');
  assert.equal(auto.notices.filter(n=>n.kind==='ADMIN_ATTENTION' && n.sentAt).length,1);
  await review(o,client,5,409);
  await close(o);
  pass(2,'24h reminder, concurrent 48h escalation, only client completes');
  await review(o,other,5,403);await review(o,client,6,400);await review(o,client,4,201);await review(o,client,2,409);
  const profile=await db.masterProfile.findUniqueOrThrow({where:{id:profiles[1]}});
  assert(profile.ratingCount===1 && +profile.ratingAvg===4 && (await detail(o)).review.id);
  pass(3,'late client review, rating, ownership and duplicate');
  const manual=await job();
  await close(manual);await tick();
  const confirmed=await row(manual);
  assert(confirmed.completedAt && !confirmed.finishRequestedAt && confirmed.completionMode==='CLIENT');
  assert(calls.some(c=>c.chat_id==='88001' && c.text.includes('Mijoz ish bajarilganini tasdiqladi')));
  await act(manual,'REQUEST',master,409);
  pass(4,'client completion without request');
  const objected=await job();
  await act(objected,'REQUEST',master);
  await act(objected,'OBJECT');await act(objected,'REQUEST',master,409);
  await deadlines(at(new Date(),60));
  const held=await row(objected);
  assert(held.objectedAt && held.status==='MATCHED' && held.notices.find(n=>n.kind==='FINISH_REQUEST').cancelledAt);
  await act(objected,'CONTINUE');await act(objected,'REQUEST',master);
  assert.equal((await row(objected)).notices.filter(n=>n.kind==='FINISH_REQUEST').length,2);
  await deadlines(at(new Date(),72));
  assert((await row(objected)).continuedAt && (await row(objected)).status==='MATCHED');
  await close(objected,'COMPLETED',409,true);await close(objected,'COMPLETED');
  pass(5,'objection cleared after continue, fresh request, later explicit client confirmation');
  const disputed=await job();
  await act(disputed,'REQUEST',master);
  await complain(disputed,other,'CONDUCT',403);await complain(disputed,client,'CLIENT_ISSUE',403);
  await complain(disputed,master,'NO_SHOW',403);
  const issue=(await complain(disputed,client,'QUALITY')).d;
  await complain(disputed,client,'OTHER',409);
  const issue2=(await complain(disputed,master,'CLIENT_ISSUE')).d;
  await deadlines(at(new Date(),55));
  assert.equal((await row(disputed)).status,'MATCHED');
  await req(client,'GET','/admin/complaints',undefined,403);
  const list=async()=>(await req(admin,'GET','/admin/complaints')).d.items;
  assert((await list()).some(x=>x.id===issue.id && x.fromClient && x.master==='Usta 1' && x.comment==='Sinov izohi'));
  await resolve(issue.id,403,client);await resolve(issue.id,400,admin,' ');
  await resolve(issue.id);await resolve(issue.id,409);
  await deadlines(at(new Date(),55));assert.equal((await row(disputed)).status,'MATCHED');
  await resolve(issue2.id);await deadlines(at(new Date(),55));
  assert.equal((await row(disputed)).status,'MATCHED');
  assert((await list()).every(c=>c.status==='RESOLVED' && c.adminNote==='Tekshirildi'));
  assert.equal((await db.masterProfile.findUniqueOrThrow({where:{id:profiles[1]}})).verificationStatus,'APPROVED');
  pass(6,'complaint roles, admin authorization and automatic hold until all resolved');
  const stopped=await job(false,true);
  await act(stopped,'REQUEST',master);
  const photo=(order,actor,status=200)=>req(actor,'GET','/orders/'+order.id+'/images/'+order.images[0],undefined,status);
  await photo(stopped,master);
  await act(stopped,'UNABLE',master);
  await tick();await tick();
  assert(calls.some(c=>c.chat_id==='88000' && c.text.includes('bajara olmasligini')));
  const denied=async()=>{
    const hidden=await detail(stopped,master);
    assert(!hidden.client.phone && !hidden.locationLat && !hidden.locationLng && !(await detail(stopped)).selectedMasterPhone);
    const history=(await req(master,'GET','/offers/my?limit=50')).d.items.find(x=>x.orderId===stopped.id);
    assert(!history.order.client.phone);
    await photo(stopped,master,404);
  };
  await denied();
  assert.equal(await db.order.count({where:{restartedFromId:stopped.id}}),0);
  await act(stopped,'RESTART',master,403);
  pass(7,'master unable, client notified, no search or contact access');
  const marker=calls.length;
  const repeats=await Promise.all([act(stopped,'RESTART',client,null),act(stopped,'RESTART',client,null)]);
  assert.deepEqual(repeats.map(r=>r.s).sort(),[200,409]);
  const next=await row(repeats.find(r=>r.s===200).d);
  await denied();await detail(next,master,403);await photo(next,master,404);await bid(next,1,403);
  await photo(next,other);
  const prior=await row(stopped);
  assert(prior.status==='CANCELLED' && prior.selectedOfferId && prior.offers.length===2 && next.restartedFromId===prior.id);
  assert(next.type==='BROADCAST' && next.status==='OPEN' && next.maxOffers===5 && !next.shareContact &&
    !next.selectedOfferId && !next.finishRequestedAt && next.expiresAt>prior.expiresAt);
  for(const key of Object.keys(base))assert.equal(next[key],prior[key]);
  const bytes=async order=>(await db.orderPhoto.findFirstOrThrow({where:{orderId:order.id}})).data;
  assert.deepEqual(await bytes(next),await bytes(stopped));
  await tick();await tick();
  const deliveries=calls.slice(marker).filter(c=>c.text.startsWith('🔔') && c.reply_markup.inline_keyboard[0][0].web_app.url.includes(next.id));
  assert.deepEqual(deliveries.map(c=>c.chat_id).sort(),['88002','88003','88004','88005','88006']);
  pass(8,'parallel restart, new audience and protected photo copy');
  const five=await Promise.all([2,3,4,5,6].map(i=>bid(next,i,201,true)));
  await take(next,five[0],true);
  await db.order.update({where:{id:next.id},data:{shareContact:false,shareLocation:false}});
  await db.offer.update({where:{id:five[0].id},data:{sharePhone:false}});
  assert(!(await detail(next,other)).client.phone && !(await detail(next,other)).locationLat && !(await detail(next)).selectedMasterPhone);
  await deadlines(at(new Date(),60));
  assert.equal((await row(next)).status,'MATCHED');
  pass(9,'five new bids including former unsuccessful bidder, fresh consent and deadlines');
  const missing=await job(true);
  await act(missing,'NO_SHOW');await act(missing,'REQUEST',master,409);
  await complain(missing,client,'NO_SHOW');
  const choice=await Promise.all([act(missing,'RESTART',client,null),close(missing,'CANCELLED',null)]);
  assert.deepEqual(choice.map(r=>r.s).sort(),[200,409]);
  assert.equal((await row(missing)).status,'CANCELLED');
  assert.equal(await db.order.count({where:{restartedFromId:missing.id}}),Number(choice[0].s===200));
  pass(10,'no-show, report and competing cancel/restart');
  const race=await job();
  await act(race,'REQUEST',master);
  const results=await Promise.all([act(race,'OBJECT',client,null),close(race,'COMPLETED',null)]);
  assert.deepEqual(results.map(r=>r.s).sort(),[200,409]);
  const decision=await row(race);
  assert(decision.objectedAt ? decision.status==='MATCHED' : decision.status==='COMPLETED');
  assert(calls.every(c=>!/(MAXFIY|99800088|41\.3|69\.25|Sinov izohi)/.test(c.text)));
  pass(11,'objection vs completion and bot privacy');
  await require('./flow.cjs')(ctx,{client,master,other,admin,req,base,bid,job,row,detail,act,close,complain,resolve,deadlines,tick,record});
  finish();
  if(!process.argv.includes('--api-only'))await ui();
};

exports.mount=(site,ctx,front,{initData})=>{
  ctx.guard();
  const html=fs.readFileSync(path.join(front,'dist/index.html'),'utf8')
    .replace(/<link[^>]*fonts\.g(?:oogleapis|static)\.com[^>]*>/g,'');
  site.post('/__remote/:action',async(req,res)=>{
    try{await ctx.remote(req.params.action);res.sendStatus(200);}catch{res.sendStatus(500);}
  });
  site.get('/__work/:index/:actor',(req,res)=>{
    res.redirect('/?orderId='+ctx.ui[+req.params.index].id+'&actor='+req.params.actor);
  });
  site.get(['/', '/admin'],(req,res,next)=>{
    if(req.path==='/' && !req.query.orderId)return next();
    const signed=initData(req.query.actor==='master'?88001:88000,Math.floor(Date.now()/1000));
    const sdk=req.path==='/admin'
      ? '<script>localStorage.setItem("ustatop_access_token",'+JSON.stringify(ctx.admin.accessToken)+');</script>'
      : '<script>window.Telegram={WebApp:{initData:'+JSON.stringify(signed)+'}};</script>';
    res.set('Cache-Control','no-store').send(html.replace('<head>','<head>'+sdk));
  });
};
exports.checkBrowser=async ctx=>{
  ctx.guard();
  const [done,report,unable,objected]=await Promise.all(ctx.ui.map(o=>ctx.prisma.order.findUniqueOrThrow({
    where:{id:o.id},include:{review:true,complaints:true,restartedAs:true}})));
  assert(done.completionMode==='CLIENT' && done.finishRequestedAt && done.review.rating===3);
  assert(report.complaints[0].status==='RESOLVED' && report.complaints[0].adminNote==='UI qaror' && report.restartedAs.type==='BROADCAST');
  assert(unable.workStop==='UNABLE' && unable.status==='CANCELLED');
  assert(!objected.objectedAt && objected.continuedAt && objected.status==='MATCHED');
  console.log('UI DB PASS request, rating, complaint resolution, restart, unable, objection');
};
