'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const uid=n=>'99000000-0000-4000-8000-'+String(n).padStart(12,'0');
const regionCode='1722', band='1722203', qum='1722214', den='1722210';
const adminId=99000001, phone='+998000009901';
exports.legacy=sql=>sql(`
  INSERT INTO users (id,full_name,phone,password_hash,role,updated_at) VALUES
    ('${uid(1)}','Sinov Admin','${phone}','fixture','ADMIN',now()),
    ('${uid(2)}','Eski Usta','+998000009902','fixture','MASTER',now()),
    ('${uid(3)}','Eski Ariza','+998000009903','fixture','MASTER',now());
  INSERT INTO master_profiles (id,user_id,verification_status,districts,portfolio_images,updated_at) VALUES
    ('${uid(4)}','${uid(2)}','APPROVED',ARRAY[' BANDIXON ','Qumqo''rg''on tumani'],ARRAY['old.jpg'],now()),
    ('${uid(5)}','${uid(3)}','PENDING',ARRAY['Denov'],ARRAY[]::text[],now());
  INSERT INTO categories(id,name,slug,updated_at) VALUES ('${uid(6)}','Elektrik','elektrik',now());
  INSERT INTO orders(id,client_id,category_id,title,description,district,status,expires_at,updated_at) VALUES
    ('${uid(7)}','${uid(3)}','${uid(6)}','Arxiv','Saqlansin','Bandixon','COMPLETED',now(),now()),
    ('${uid(8)}','${uid(2)}','${uid(6)}','Arxiv','Saqlansin','Denov','CANCELLED',now(),now())`);

exports.beforeFlow=sql=>sql(`
  INSERT INTO orders(id,client_id,category_id,title,description,district,status,expires_at,updated_at,images,finish_requested_at)
    VALUES('${uid(9)}','${uid(3)}','${uid(6)}','Old','Kecha','Bandixon','MATCHED',now(),now(),ARRAY['${uid(10)}'],now());
  INSERT INTO order_photos(id,order_id,data) VALUES('${uid(10)}','${uid(9)}',decode('abcd','hex'));
  INSERT INTO offers(id,order_id,master_id,proposed_price,estimated_arrival,status)
    VALUES('${uid(11)}','${uid(9)}','${uid(4)}',10000,'50','ACCEPTED');
  UPDATE orders SET selected_offer_id='${uid(11)}' WHERE id='${uid(9)}';
  INSERT INTO complaints(id,order_id,reporter_id,reason) VALUES('${uid(12)}','${uid(9)}','${uid(3)}','OTHER');
  INSERT INTO reviews(id,order_id,client_id,master_id,rating) VALUES('${uid(13)}','${uid(7)}','${uid(3)}','${uid(4)}',5);
  INSERT INTO moderation_notices(id,order_id,recipient_id,revision,kind,message,attempts,cancelled_at)
    VALUES('${uid(14)}','${uid(9)}','${uid(3)}',1,'FINISH_REQUEST','',1,now());
`);

exports.run=async(ctx,{requests,initData,logger})=>{
  ctx.guard();
  const {prisma:db,code,calls,telegramMock}=ctx,req=requests(ctx),{record,finish}=logger();
  const {processModerationNotices:tick,processOrderNotices,queuePendingApplications,startModerationWorker}=require(path.join(code,'services/moderationNotice.service'));
  const [old,ambiguous]=await db.masterProfile.findMany({include:{serviceAreas:true},orderBy:{id:'asc'}});
  const history=await db.order.findMany({orderBy:{id:'asc'}});
  record('A01',old.verificationStatus==='APPROVED' && old.regionCode===regionCode && old.serviceAreas.length===2 &&
    old.districts[0]===' BANDIXON ' && old.portfolioImages[0]==='old.jpg' && ambiguous.verificationStatus==='PENDING' &&
    ambiguous.regionCode===null && ambiguous.districts[0]==='Denov' && history[0].districtCode===band &&
    history[0].status==='COMPLETED' && history[1].districtCode===null && history[1].district==='Denov');
  const archived=await db.order.findUniqueOrThrow({where:{id:uid(9)},include:{selectedOffer:true,notices:true,complaints:true,photos:true}});
  const historicalNotice=archived.notices[0];
  record('A19',archived.status==='MATCHED' && archived.finishRequestedAt && !archived.shareLocation && !archived.shareContact &&
    archived.scheduledAt===null && archived.selectedOffer.scheduledAt===null && archived.selectedOffer.estimatedArrival==='50' &&
    archived.complaints[0].status==='OPEN' && Buffer.from(archived.photos[0].data).toString('hex')==='abcd' &&
    historicalNotice.attempts===1 && historicalNotice.cancelledAt && historicalNotice.lastError===null &&
    (await db.review.findUniqueOrThrow({where:{id:uid(13)}})).rating===5,'12 -> 13 preserves historical records');
  const regions=(await req(null,'GET','/regions')).d.regions;
  const rows=regions.flatMap(r=>r.districts);
  record('A02',regions.length===14 && rows.length===296 && new Set(rows.map(d=>d.code)).size===296 &&
    regions.find(r=>r.code==='1726').districts.length===12 &&
    regions.find(r=>r.code===regionCode).districts.some(d=>d.code===band && d.name==='Bandixon tumani') &&
    regions.every(r=>r.districts.every(d=>d.code.startsWith(r.code))));
  const password=randomUUID();
  const passwordHash=await require(path.join(ctx.back,'node_modules/bcryptjs')).hash(password,8);
  await db.user.update({where:{id:uid(1)},data:{passwordHash}});
  const stamp=Math.floor(Date.now()/1000),signed=id=>initData(id,stamp);
  const login=(id,status=200)=>req(null,'POST','/auth/telegram',{initData:signed(id)},status);
  let sequence=0;
  const contact=(who,owner=who)=>req(null,'POST','/telegram/webhook',{update_id:++sequence,message:{
    date:stamp,chat:{id:who,type:'private'},from:{id:who,is_bot:false},
    contact:{user_id:owner,phone_number:'998 (00) 000-99-01'}}},200,
    {'X-Telegram-Bot-Api-Secret-Token':process.env.TELEGRAM_WEBHOOK_SECRET});
  const link=(body,status)=>req(null,'POST','/auth/telegram/link',{initData:signed(adminId),consent:true,password,...body},status);
  await contact(adminId,adminId+1);
  await link({},403);
  await contact(adminId);
  await login(adminId,409);
  await link({password:'wrong'},401);
  await link({consent:false},400);
  await link({initData:signed(adminId+1)},403);
  const queued=await Promise.all([queuePendingApplications(),queuePendingApplications()]);
  const beforeLink=calls.length;
  await tick();
  assert.equal(calls.length,beforeLink);
  const deferred=await db.moderationNotice.findFirstOrThrow({where:{profileId:uid(5),kind:'ADMIN_APPLICATION'}});
  assert.equal(deferred.lastError,'CONFIG_MISSING');
  const linked=(await link({},200)).d;
  await link({},403);
  await contact(adminId+1);
  await login(adminId+1,404);
  const admin=(await login(adminId)).d;
  record('A03',linked.user.id===uid(1) && admin.user.role==='ADMIN' && admin.user.phone===phone &&
    await db.user.count()===3 && !await db.telegramLink.count());
  calls.length=0;
  await tick(new Date(+deferred.nextAttemptAt+500));
  record('A04',queued[0]+queued[1]===1 && calls.length===1 && calls[0].text.includes('Eski Ariza') && !await queuePendingApplications());
  const user=async n=>{
    const telegramId=String(adminId+n);
    await db.user.create({data:{fullName:'Sinov Usta'+n,phone:'+9980000099'+String(n+10),telegramId,
      passwordHash,phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT',role:'CLIENT',preferredMode:'CLIENT'}});
    const session=(await login(Number(telegramId))).d;
    if(n!==9)await req(session,'POST','/auth/mode',{mode:'MASTER'});
    return session;
  };
  const a=await user(2),b=await user(3),c=await user(4),client=await user(9);
  const read=async actor=>(await req(actor,'GET','/masters/me/profile')).d.profile;
  const edit=(actor,payload,status=200)=>req(actor,'PATCH','/masters/me/profile',payload,status);
  const areas=(...districtCodes)=>({regionCode,districtCodes});
  await edit(a,areas('1726294'),400);
  await edit(a,areas(),400);
  await edit(a,areas(band,band),400);
  await edit(a,{regionCode:'1726',districtCodes:['1726294']});
  await edit(a,areas(band,qum));
  const profile=await read(a),id=profile.id;
  record('A05',profile.region.name.includes('Surxondaryo') && profile.serviceAreas.length===2 &&
    profile.serviceAreas.every(d=>[band,qum].includes(d.districtCode)));
  const url='/admin/masters?profileId='+id;
  await req(a,'GET',url,undefined,403);
  await req(client,'GET',url,undefined,403);
  await req(null,'GET',url,undefined,401);
  const upload=async folder=>{
    const form=new FormData();
    form.append('folder',folder);
    form.append('files',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'photo.png');
    return (await req(a,'POST','/uploads',form,201)).d.urls[0];
  };
  const avatarUrl=await upload('avatars'),portfolio=await upload('portfolio');
  const fullName='Rustam Testov';
  await edit(a,{avatarUrl,portfolioImages:[portfolio],fullName,experienceYears:6,bio:'Elektr ishlarini bajaraman.',categoryIds:[uid(6)]});
  calls.length=0;
  const submit=()=>req(a,'POST','/masters/me/submit',{},null);
  const both=await Promise.all([submit(),submit()]);
  const list=(await req(admin,'GET',url)).d.items;
  record('A06',both.some(r=>r.s===200) && both.some(r=>r.s===409) && list.length===1 && list[0].id===id &&
    list[0].user.avatarUrl===avatarUrl && list[0].portfolioImages[0]===portfolio && list[0].region.name.includes('Surxondaryo'));
  const isAdmin=m=>m.chat_id===String(adminId);
  telegramMock.onCall=async(_,body)=>{
    if(isAdmin(body)){telegramMock.onCall=null;throw Error('mock offline');}
  };
  await tick();
  const event=await db.moderationNotice.findFirstOrThrow({where:{profileId:id,kind:'ADMIN_APPLICATION'}});
  record('A07',event.attempts===1 && !event.sentAt && event.lastError==='NETWORK_ERROR' && calls.some(m=>!isAdmin(m)&&m.text.includes('24 soatdan 48')) &&
    (await read(a)).verificationStatus==='PENDING');
  calls.length=0;
  const retry=new Date(+event.nextAttemptAt+500);
  await Promise.all([tick(retry),tick(retry)]);
  await tick(retry);
  const notice=calls[0],deep=new URL(notice.reply_markup.inline_keyboard[0][0].web_app.url);
  ctx.link=deep.search;
  record('A08',calls.length===1 && isAdmin(notice) && deep.searchParams.get('application')===id &&
    ['YANGI USTA ARIZASI',fullName,a.user.phone,'Elektrik','Surxondaryo','Bandixon','Qumqo','6 yil','Tekshiruvda'].every(v=>notice.text.includes(v)));
  const later=h=>new Date(Date.parse(list[0].submittedAt)+h*3600000);
  await tick(later(47));assert.equal(calls.length,1);
  await tick(later(49));await tick(later(50));
  record('A09',calls.length===2 && isAdmin(calls[1]) && calls[1].text.includes('48 soat'));
  const decide=async(status,reason)=>req(admin,'PATCH','/admin/masters/'+id+'/verify',{status,reason,revision:(await read(a)).revision});
  await decide('REJECTED','Suratni yangilang');
  await tick();
  assert(calls.at(-1).text.includes('Suratni yangilang'));
  await edit(a,{avatarUrl:await upload('avatars')});
  // The regular poll is every ten seconds. A committed submission must wake the worker sooner.
  const stop=startModerationWorker();
  try {
    await new Promise(done=>setTimeout(done,150));
    assert.equal((await submit()).s,200);
    for(let i=0;i<100;i++){
      if(await db.moderationNotice.count({where:{profileId:id,sentAt:null,cancelledAt:null}})===0)break;
      await new Promise(done=>setTimeout(done,40));
    }
  } finally { stop(); }
  record('A10',calls.filter(m=>isAdmin(m)&&m.text.includes('QAYTA YUBORILGAN')).length===1 && !await queuePendingApplications());
  await decide('APPROVED');await tick();await tick(later(100));
  record('A11',(await read(a)).verificationStatus==='APPROVED' && calls.at(-1).text.includes('Bo‘shman') &&
    await db.moderationNotice.count({where:{profileId:id,kind:'OVERDUE'}})===1);
  const water=await db.category.create({data:{name:'Santexnik',slug:'santexnik'}});
  const coords={locationLat:38.2,locationLng:67.4};
  for(const actor of [b,c]){
    await edit(actor,{...areas(actor===b?den:band),categoryIds:[actor===b?uid(6):water.id]});
    await db.masterProfile.update({where:{userId:actor.user.id},data:{verificationStatus:'APPROVED'}});
  }
  for(const actor of [a,b,c])await req(actor,'PATCH','/masters/me/availability',{isAvailable:true,...coords});
  const job={regionCode,districtCode:band,categoryId:uid(6),title:'Chiroq o‘rnatish',address:'Maxfiy 55',...coords};
  const order=(extra,status=201)=>req(client,'POST','/orders',{...job,...extra},status);
  await order({districtCode:'1726294'},400);
  await order({regionCode:undefined},400);
  const filter='?regionCode=1722&districtCode='+band;
  await req(null,'GET','/masters?regionCode=1726&districtCode='+band,undefined,400);
  const catalog=(await req(null,'GET','/masters'+filter+'&categorySlug=elektrik&search=Bandixon')).d.items;
  record('A12',catalog.length===1 && catalog[0].id===id && catalog[0].region.name.includes('Surxondaryo'));
  calls.length=0;
  const o=(await order({})).d.order;
  const has=async actor=>(await req(actor,'GET','/orders/feed')).d.items.some(item=>item.id===o.id);
  record('A13',await has(a) && !await has(b) && !await has(c));
  await processOrderNotices();
  record('A14',calls.length===1 && calls[0].chat_id===String(adminId+2) &&
    calls[0].text.includes('Surxondaryo') && calls[0].text.includes('Bandixon') && !calls[0].text.includes(job.address));
  const route='/orders/'+o.id;
  await req(b,'GET',route+'?preview=1',undefined,403);
  const preview=(await req(a,'GET',route+'?preview=1')).d.order;
  record('A15',!preview.address && preview.locationLat==null && !preview.client?.phone &&
    (await req(client,'GET',route)).d.order.address===job.address);
  const bid={arrivalMinutes:30,sharePhone:true,proposedPrice:45000};
  await req(b,'POST',route+'/offers',bid,403);
  await req(a,'POST',route+'/offers',bid,201);
  const direct=targetMasterId=>({requestId:randomUUID(),type:'DIRECT',targetMasterId});
  const outside=await order(direct((await read(b)).id),409);
  const inside=await order({...direct(id),locationLat:undefined,locationLng:undefined});
  record('A16',outside.code==='OUTSIDE_SERVICE_AREA' && inside.d.order.targetMasterId===id);
  const far=(await order({locationLat:40})).d.order;
  record('A17',!(await req(a,'GET','/orders/feed')).d.items.some(row=>row.id===far.id) &&
    !(await db.moderationNotice.count({where:{orderId:far.id}})));
  const adminOrders=(await req(admin,'GET','/admin/orders'+filter)).d.items;
  record('A18',adminOrders.some(row=>row.id===o.id && row.area.region.name.includes('Surxondaryo')) &&
    !(await req(admin,'GET','/admin/orders?regionCode=1722&districtCode='+den)).d.items.length);
  ctx.profileId=id;
  finish();
};

exports.devServer=require('../stage6/notices.cjs').devServer;
exports.mount=(site,ctx,front,{initData})=>{
  ctx.guard();
  const html=fs.readFileSync(path.join(front,'dist/index.html'),'utf8')
    .replace(/<link[^>]*fonts\.g(?:oogleapis|static)\.com[^>]*>/g,'');
  site.get('/__direct',(_req,res)=>res.redirect('/orders/new?targetMasterId='+ctx.profileId));
  site.get('/__application',(_req,res)=>res.redirect('/'+ctx.link));
  site.get(['/','/master/profile','/orders/new'],(req,res,next)=>{
    if(req.path==='/' && !req.query.application)return next();
    const id=adminId+(req.path==='/'?0:req.path==='/master/profile'?2:9);
    const signed=initData(id,Math.floor(Date.now()/1000));
    const sdk='<script>window.Telegram={WebApp:{initData:'+JSON.stringify(signed)+'}};</script>';
    res.set('Cache-Control','no-store').send(html.replace('<head>','<head>'+sdk));
  });
};
exports.checkBrowser=async ctx=>{
  ctx.guard();
  const rows=await ctx.prisma.masterServiceArea.findMany({where:{masterId:ctx.profileId}});
  assert.deepEqual(rows.map(r=>r.districtCode).sort(),[band,den]);
  console.log('UI DB PASS saved districts');
};
