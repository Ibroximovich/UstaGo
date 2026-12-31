'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const password = 'Test-only!237';
const phone = '+998000002101';
const oldPhone = '+998000002102';
const id = 4000000000123;
const oldId = id + 1;
const uuid = n => '20000000-0000-4000-8000-' + String(n).padStart(12,'0');

// Only called on the new guarded cluster, between migrations 3 and 4.
exports.legacy = (back, sql) => {
  const hash = require(path.join(back, 'node_modules/bcryptjs')).hashSync(password, 8);
  sql(`INSERT INTO users(id,full_name,phone,password_hash,role,updated_at)
       VALUES ('${uuid(1)}','Sinov usta','${oldPhone}','${hash}','MASTER',now());
       INSERT INTO master_profiles(id,user_id,verification_status,districts,updated_at)
       VALUES ('${uuid(2)}','${uuid(1)}','APPROVED',ARRAY['Bandixon'],now());
       INSERT INTO categories(id,name,slug,updated_at) VALUES ('${uuid(3)}','Elektrik','elektrik',now());
       INSERT INTO master_categories(master_profile_id,category_id) VALUES ('${uuid(2)}','${uuid(3)}');
       INSERT INTO orders(id,client_id,category_id,title,description,district,expires_at,updated_at)
       VALUES ('${uuid(4)}','${uuid(1)}','${uuid(3)}','Arxiv','Sinov buyurtmasi','Namuna',now()+interval '1 day',now());
       INSERT INTO users(id,full_name,phone,password_hash,role,updated_at)
       VALUES ('${uuid(5)}','Eski mijoz','+998000002199','${hash}','CLIENT',now());
       INSERT INTO orders(id,client_id,category_id,title,description,district,expires_at,updated_at,status)
       VALUES ('${uuid(6)}','${uuid(5)}','${uuid(3)}','Arxiv','Sinov tarixi','Namuna',now(),now(),'COMPLETED');
       INSERT INTO offers(id,order_id,master_id,proposed_price,estimated_arrival,status)
       VALUES ('${uuid(7)}','${uuid(6)}','${uuid(2)}',12000,'Sinov','ACCEPTED');
       UPDATE orders SET selected_offer_id='${uuid(7)}' WHERE id='${uuid(6)}';
       INSERT INTO reviews(id,order_id,client_id,master_id,rating)
       VALUES ('${uuid(8)}','${uuid(6)}','${uuid(5)}','${uuid(2)}',4);
       UPDATE master_profiles SET rating_count=1, rating_avg=4 WHERE id='${uuid(2)}'`);
};

exports.run = async (ctx, { requests, initData, logger }) => {
  ctx.guard();
  const db = ctx.prisma, req = requests(ctx);
  const { record, finish } = logger();
  const now = Math.floor(Date.now()/1000);
  const init = who => initData(who, now);
  const auth = (who, status=200) => req(null,'POST','/auth/telegram',{initData:init(who)},status);
  const mode = (actor,mode,status=200) => req(actor,'POST','/auth/mode',{mode},status);
  const send = (update_id,who,fields,options={}) => req(null,'POST','/telegram/webhook',{
    update_id,message:{from:{id:who,is_bot:false,first_name:'Sinov'},chat:{type:'private',id:who},date:now,...fields}
  },options.status??200,{'X-Telegram-Bot-Api-Secret-Token':options.secret??process.env.TELEGRAM_WEBHOOK_SECRET});
  const contact = (seq,who,num) => send(seq,who,{contact:{user_id:who,phone_number:num}});
  const lookup = who => db.user.findUnique({where:{telegramId:String(who)}});
  const legacy = () => db.user.findUniqueOrThrow({where:{id:uuid(1)},include:{masterProfile:true,orders:true}});
  const before = await legacy();
  const archive = () => db.order.findUniqueOrThrow({
    where:{id:uuid(6)},include:{selectedOffer:true,review:true}
  });
  const archived = await archive();
  assert.equal(archived.selectedOffer.id,uuid(7));
  assert.equal(archived.review.id,uuid(8));
  assert.equal(archived.review.rating,4);
  assert.equal(archived.clientId,uuid(5));
  assert.equal(Number(before.masterProfile.ratingAvg),4);
  assert.equal(before.masterProfile.ratingCount,1);
  record('B00',before.role==='MASTER' && before.masterProfile.id===uuid(2) &&
    before.masterProfile.verificationStatus==='APPROVED' && before.orders[0].id===uuid(4) &&
    !before.phoneVerifiedAt && !before.preferredMode);
  await send(1,id,{text:'/start'});
  record('B01',ctx.calls.length===1 && ctx.calls[0].text.includes('UstaTop') &&
    ctx.calls[0].reply_markup.keyboard[0][0].request_contact===true && !await lookup(id));
  await contact(2,id,'998 (00) 000-21-01');
  const created = await lookup(id);
  record('B02',created.phone===phone && !!created.phoneVerifiedAt && created.phoneVerificationMethod==='TELEGRAM_CONTACT' &&
    created.role==='CLIENT' && !created.preferredMode && ctx.calls.at(-1).reply_markup.inline_keyboard[0][0].web_app.url===ctx.origin);
  await send(3,oldId,{contact:{user_id:id,phone_number:oldPhone}});
  await send(4,oldId,{contact:{phone_number:oldPhone}});
  await send(5,oldId,{text:oldPhone});
  record('B03',!await lookup(oldId) && await db.telegramLink.count()===0);
  await contact(6,id,phone);
  await contact(7,id,oldPhone);
  record('B04',(await lookup(id)).id===created.id && (await lookup(id)).phone===phone && !await db.telegramLink.count());
  await contact(8,oldId,phone);
  record('B05',!await lookup(oldId) && await db.user.count()===3 && !await db.telegramLink.count());

  const jobBody={categoryId:uuid(3),title:'Chiroq o‘rnatish',description:'Sinov uchun tavsif',regionCode:'1722',districtCode:'1722203'};
  const job=(actor,status=201)=>req(actor,'POST','/orders',jobBody,status);
  const bid=(actor,o,status)=>req(actor,'POST','/orders/'+o.id+'/offers',{ proposedPrice:10000,arrivalMinutes:60,sharePhone:true },status);
  const web=(await req(null,'POST','/auth/login',{phone:oldPhone,password})).d;
  const denied=await job(web,403);
  const actor=(await auth(id)).d;
  const first=(await job(actor)).d.order;
  const deniedOffer=await bid(web,first,403);
  record('B20',denied.code==='PHONE_NOT_VERIFIED' && deniedOffer.code==='PHONE_NOT_VERIFIED' &&
    (await legacy()).orders.length===1 && !await db.offer.count({where:{orderId:first.id}}));

  const link=(who,body,status)=>req(null,'POST','/auth/telegram/link',{initData:init(who),password,consent:true,...body},status);
  await contact(9,oldId,oldPhone);
  const required=await auth(oldId,409);
  await link(oldId,{consent:false},400);
  await link(oldId,{password:'wrong'},401);
  await link(id,{},403);
  assert.equal((await legacy()).telegramId,null);
  const linked=(await link(oldId,{},200)).d;
  const after=await legacy();
  await link(oldId,{},403);
  assert.deepEqual(await archive(),archived);
  record('B27',Number(after.masterProfile.ratingAvg)===4 && after.masterProfile.ratingCount===1 &&
    archived.selectedOffer.masterId===after.masterProfile.id && archived.review.masterId===after.masterProfile.id);
  record('B06',required.code==='TELEGRAM_LINK_REQUIRED' && linked.user.id===web.user.id &&
    after.passwordHash===before.passwordHash && after.telegramId===String(oldId) && !!after.phoneVerifiedAt &&
    after.masterProfile.id===before.masterProfile.id && after.orders[0].id===before.orders[0].id && !await db.telegramLink.count());
  const bad=await req(null,'POST','/auth/telegram',{initData:init(id).replace('qa','modified')},401);
  await req(null,'POST','/auth/telegram',{initData:init(id)+'&auth_date='+now},401);
  record('B07',bad.code==='INVALID_TELEGRAM_DATA');
  await req(null,'POST','/auth/telegram',{initData:initData(id,now+300)},401);
  const stale=await req(null,'POST','/auth/telegram',{initData:initData(id,now-3600)},401);
  record('B08',stale.code==='INVALID_TELEGRAM_DATA');
  const refreshed=(await req(null,'POST','/auth/refresh',{refreshToken:actor.refreshToken})).d;
  record('B09',actor.user.id===created.id && refreshed.refreshToken!==actor.refreshToken &&
    (await req(refreshed,'GET','/auth/me')).d.user.id===created.id && (await auth(oldId)).d.user.id===before.id);
  record('B10',(await mode(web,'CLIENT')).d.user.preferredMode==='CLIENT' &&
    (await mode(actor,'CLIENT')).d.user.preferredMode==='CLIENT' && (await job(web)).d.order.clientId===before.id);
  const modes=await Promise.all([mode(actor,'MASTER'),mode(actor,'MASTER'),mode(actor,'MASTER')]);
  const master=modes[0].d.user.masterProfile;
  record('B11',master.verificationStatus==='DRAFT' && modes.every(x=>x.d.user.preferredMode==='MASTER') &&
    (await req(actor,'GET','/masters/me/profile')).d.profile.id===master.id);
  record('B12',modes.every(x=>x.d.user.masterProfile.id===master.id) &&
    await db.masterProfile.count({where:{userId:created.id}})===1);
  const other=(await job(web)).d.order;
  record('B13',(await job(actor)).d.order.clientId===created.id);
  record('B14',(await bid(actor,other,403)).code==='MASTER_NOT_APPROVED' &&
    (await req(actor,'GET','/orders/feed',undefined,403)).code==='MASTER_NOT_APPROVED');
  const status=s=>db.masterProfile.update({where:{id:master.id},data:{verificationStatus:s}});
  await req(actor,'PATCH','/masters/me/profile',{regionCode:'1722',districtCodes:['1722203']});
  await status('APPROVED');
  await req(actor,'PATCH','/masters/me/availability',{isAvailable:true});
  await db.masterCategory.create({data:{masterProfileId:master.id,categoryId:uuid(3)}});
  const feed = (await req(actor,'GET','/orders/feed')).d.items;
  record('B31',feed.some(o=>o.id===other.id) && !feed.some(o=>o.id===first.id) &&
    feed.every(o=>o.clientId!==created.id));
  const separate = (await job(web)).d.order;
  const dualOffer = (await bid(actor,separate,201)).d.offer;
  record('B32',dualOffer.masterId===master.id && actor.user.role==='CLIENT' &&
    (await req(actor,'GET','/orders/'+separate.id)).d.order.offers[0].id===dualOffer.id);
  const self=await bid(actor,first,403);
  record('B15',self.code==='SELF_OFFER' && await db.offer.count({where:{orderId:first.id}})===0);
  // Deliberately prepare a legacy self-reference to exercise both guards independently.
  const own=await db.offer.create({data:{masterId:master.id,orderId:first.id,proposedPrice:10,estimatedArrival:'Sinov'}});
  const pick=await req(actor,'PATCH','/orders/'+first.id+'/confirm-match',{offerId:own.id,shareContact:true,shareLocation:true,locationLat:41.3,locationLng:69.25},403);
  record('B22',pick.code==='SELF_MATCH' && (await db.order.findUnique({where:{id:first.id}})).status==='OPEN');
  await db.order.update({where:{id:first.id},data:{status:'COMPLETED',selectedOfferId:own.id}});
  await db.offer.update({where:{id:own.id},data:{status:'ACCEPTED'}});
  const selfReview=await req(actor,'POST','/reviews',{orderId:first.id,rating:5},403);
  record('B16',selfReview.code==='SELF_REVIEW' && !await db.review.count({where:{orderId:first.id}}));
  await status('REJECTED');
  await bid(actor,other,403);
  record('B23',(await job(actor)).d.order.clientId===created.id);
  await status('BLOCKED');
  await mode(actor,'MASTER',403);
  await req(actor,'PATCH','/masters/me/profile',{bio:'Test'},403);
  await req(actor,'GET','/orders/feed',undefined,403);
  record('B17',(await bid(actor,other,403)).code==='MASTER_BLOCKED' &&
    (await mode(actor,'CLIENT')).d.user.preferredMode==='CLIENT' && (await job(actor)).d.order.clientId===created.id);
  await db.user.update({where:{id:created.id},data:{isActive:false}});
  await mode(actor,'CLIENT',403);
  await mode(actor,'MASTER',403);
  await auth(id,403);
  await req(null,'POST','/auth/refresh',{refreshToken:refreshed.refreshToken},403);
  record('B18',(await job(actor,403)).code==='ACCOUNT_DISABLED');
  const adminPhone='+998000002103';
  const admin=await db.user.create({data:{phone:adminPhone,role:'ADMIN',passwordHash:before.passwordHash,fullName:'Sinov admin'}});
  const adminSession=(await req(null,'POST','/auth/login',{phone:adminPhone,password})).d;
  await mode(adminSession,'MASTER',403);
  await mode(web,'ADMIN',400);
  await req(null,'POST','/auth/register',{phone:'+998000002104',role:'ADMIN',password,fullName:'Test'},400);
  await req(web,'GET','/admin/stats',undefined,403);
  await contact(10,id+2,adminPhone);
  await auth(id+2,409);
  await link(id+2,{password:'invalid'},401);
  assert.equal((await link(id+2,{},200)).d.user.id,admin.id);
  assert.equal((await auth(id+2)).d.user.role,'ADMIN');
  await link(id+2,{},403);
  record('B19',adminSession.user.role==='ADMIN' && !await db.telegramLink.count() &&
    await db.user.count({where:{role:'ADMIN'}})===1 && !await db.masterProfile.count({where:{userId:admin.id}}));
  const duplicate=()=>contact(11,id+3,'+998000002105');
  const initial=ctx.calls.length;
  await Promise.all([duplicate(),duplicate()]);
  await duplicate();
  record('B21',ctx.calls.length===initial+1 && await db.user.count({where:{telegramId:String(id+3)}})===1);
  const field={contact:{user_id:id+4,phone_number:'+998000002106'}};
  await send(12,id+4,field,{secret:'wrong',status:403});
  await send(13,id+4,{...field,chat:{id:id+4,type:'group'}});
  await send(14,id+4,{...field,chat:{id:id+5,type:'private'}});
  await send(15,id+4,{...field,forward_origin:{type:'user'}});
  await send(16,id+4,{...field,date:now-1200});
  record('B24',!await lookup(id+4) && !await db.telegramUpdate.count({where:{updateId:{gte:12}}}));
  const signup=(await req(null,'POST','/auth/register',{phone:'+998000002107',role:'CLIENT',password,
    fullName:'Test',phoneVerifiedAt:new Date(),telegramId:String(id+5)} ,201)).d;
  await contact(17,id+5,signup.user.phone);
  await db.telegramLink.update({where:{telegramId:String(id+5)},data:{expiresAt:new Date(0)}});
  await link(id+5,{},403);
  record('B25',!await lookup(id+5) && (await job(signup,403)).code==='PHONE_NOT_VERIFIED');
  const newOffer=await bid(web,other,403);
  record('B26',newOffer.code==='SELF_OFFER' && (await legacy()).masterProfile.verificationStatus==='APPROVED');
  const existingClient = await req(null,'POST','/auth/login',{phone:'+998000002199',password});
  await contact(18,id+6,existingClient.d.user.phone);
  const linkedClient = (await link(id+6,{},200)).d;
  const clientJob = (await job(linkedClient)).d.order;
  const oldMasterOffer = (await bid(web,clientJob,201)).d.offer;
  record('B28',linkedClient.user.id===uuid(5) && oldMasterOffer.masterId===uuid(2) &&
    (await archive()).clientId===linkedClient.user.id);
  await contact(19,id+7,oldPhone);
  await link(id+7,{},403);
  record('B29',(await legacy()).telegramId===String(oldId) && !await lookup(id+7));
  const forged = await req(linkedClient,'POST','/auth/mode',{mode:'MASTER',role:'ADMIN'},400);
  await req(linkedClient,'GET','/admin/stats',undefined,403);
  record('B30',forged.code==='VALIDATION_ERROR' && !await db.masterProfile.count({where:{userId:uuid(5)}}));
  await contact(20,id+5,signup.user.phone);
  const race = await Promise.all([link(id+5,{},null),link(id+5,{},null)]);
  record('B33',race.filter(r=>r.s===200).length===1 &&
    race.some(r=>[403,409].includes(r.s) && r.code==='CONTACT_REQUIRED') &&
    (await lookup(id+5)).id===signup.user.id && !await db.telegramLink.count());
  finish();
};
