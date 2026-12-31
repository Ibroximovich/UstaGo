'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const uuid = n => '29000000-0000-4000-8000-' + String(n).padStart(12,'0');
const statuses = ['PENDING','APPROVED','REJECTED','BLOCKED'];
exports.legacy = sql => {
  for (const [i,status] of statuses.entries()) sql(`
    INSERT INTO users(id,phone,full_name,password_hash,updated_at)
    VALUES ('${uuid(i)}','+99800000700${i}','Arxiv Sinov','unused',now());
    INSERT INTO master_profiles(id,user_id,bio,experience_years,verification_status,updated_at)
    VALUES ('${uuid(10+i)}','${uuid(i)}','Saqlansin',8,'${status}',now());`);
};

exports.run = async (ctx,{requests,logger}) => {
  ctx.guard();
  const db=ctx.prisma, req=requests(ctx), {record,finish}=logger();
  const {processModerationNotices:tick}=require(path.join(ctx.code,'services/moderationNotice.service'));
  const old=await db.masterProfile.findMany({orderBy:{id:'asc'}});
  record('V01',old.length===4 && old.every((p,i)=>p.id===uuid(10+i) && p.userId===uuid(i) &&
    p.verificationStatus===(i?statuses[i]:'DRAFT') && p.bio==='Saqlansin' && p.experienceYears===8 && !p.submittedAt));
  const password='Moderation!456';
  async function account(i,role) {
    const phone='+9980000000'+String(i).padStart(2,'0');
    const session=(await req(null,'POST','/auth/register',{role:'CLIENT',fullName:'Sinov Usta',phone,password},201)).d;
    if(role==='ADMIN') {
      await db.user.update({where:{id:session.user.id},data:{role}});
      return (await req(null,'POST','/auth/login',{phone,password})).d;
    }
    return session;
  }
  const admin=await account(1,'ADMIN'), second=await account(2,'ADMIN'), actor=await account(3), client=await account(4);
  await db.user.update({where:{id:admin.user.id},data:{telegramId:process.env.TELEGRAM_ADMIN_CHAT_ID,
    phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT'}});
  const categories=await Promise.all(['elektrik','santexnik'].map(slug=>db.category.create({data:{name:slug,slug}})));
  const m=(await req(actor,'POST','/auth/mode',{mode:'MASTER'})).d.user.masterProfile;
  const edit=async(body,status=200)=>req(actor,'PATCH','/masters/me/profile',body,status);
  const own=async()=> (await req(actor,'GET','/masters/me/profile')).d.profile;
  const apply=(status=200)=>req(actor,'POST','/masters/me/submit',{},status);
  const list=async(status='')=>(await req(admin,'GET','/admin/masters?status='+status)).d.items;
  const decide=async(status,reason,http=200,who=admin,revision)=>req(who,'PATCH','/admin/masters/'+m.id+'/verify',
    {status,reason,revision:revision??(await own()).revision},http);
  const available=()=>req(actor,'PATCH','/masters/me/availability',{isAvailable:true});
  const upload=async folder=>{
    const form=new FormData();
    form.append('folder',folder);
    form.append('files',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'photo.png');
    return (await req(actor,'POST','/uploads',form,201)).d.urls[0];
  };
  const patchUser=(body,http)=>req(actor,'PATCH','/users/me',body,http);
  await edit({bio:'Elektrikman.'});
  record('V02',m.verificationStatus==='DRAFT' && (await own()).bio==='Elektrikman.' &&
    !(await list('PENDING')).length && (await req(admin,'GET','/admin/masters')).d.pagination.total===3);
  record('V03',(await apply(403)).code==='PHONE_NOT_VERIFIED' && (await decide('APPROVED',null,409)).code==='INVALID_TRANSITION');
  for(const [i,u] of [actor,client].entries()) await db.user.update({where:{id:u.user.id},data:{
    telegramId:String(71000+i),phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT'}});
  const complete={bio:'Elektrikman.',fullName:'Test Sinov',regionCode:'1722',districtCodes:['1722203'],experienceYears:0,
    categoryIds:[categories[0].id],avatarUrl:await upload('avatars'),portfolioImages:[]};
  for(const [key,value] of Object.entries({bio:null,fullName:'Ism',experienceYears:null,categoryIds:[],avatarUrl:null})){
    await edit({...complete,[key]:value});
    assert.equal((await apply(400)).code,'PROFILE_INCOMPLETE');
  }
  record('V04',(await own()).verificationStatus==='DRAFT' && !await db.moderationNotice.count());
  await edit({...complete,districtCodes:[]},400);
  await edit(complete);
  const submitted=await Promise.all([apply(null),apply(null)]);
  const first=await own();
  record('V05',first.verificationStatus==='PENDING' && first.submittedAt && first.portfolioImages.length===0 &&
    first.experienceProvided && (await list('PENDING'))[0].user.avatarUrl===complete.avatarUrl);
  record('V06',submitted.filter(x=>x.s===200).length===1 && submitted.some(x=>x.code==='ALREADY_SUBMITTED') &&
    await db.moderationNotice.count()===2 && await db.moderationNotice.count({where:{kind:"ADMIN_APPLICATION"}})===1);
  record('V07',(await edit({bio:'O‘zgarish'},409)).code==='UNDER_REVIEW' &&
    (await patchUser({fullName:'Yangi Ism'},409)).code==='UNDER_REVIEW');
  await tick();
  const submission=ctx.calls.find(c=>c.chat_id!==process.env.TELEGRAM_ADMIN_CHAT_ID);
  record('V08',ctx.calls.length===2 && submission.text.includes('24 soatdan 48') &&
    submission.reply_markup.inline_keyboard[0][0].web_app.url.includes('moderation=client'));
  const diagnostics=async()=>JSON.stringify({calls:ctx.calls.length,rows:await db.moderationNotice.findMany({select:{kind:true,attempts:true,lastError:true,nextAttemptAt:true}})});
  const at=new Date(first.submittedAt).getTime(), hours=n=>new Date(at+n*3600000);
  await tick(hours(47));
  assert.equal(ctx.calls.length,2);
  await Promise.all([tick(hours(49)),tick(hours(49))]);
  await tick(hours(50));
  if(ctx.calls.length!==3) console.log(await diagnostics());
  record('V09',ctx.calls.length===3 && ctx.calls[2].chat_id===process.env.TELEGRAM_ADMIN_CHAT_ID &&
    await db.moderationNotice.count({where:{kind:'OVERDUE'}})===1);
  record('V10',(await own()).verificationStatus==='PENDING' && !await db.moderationDecision.count());
  await db.masterProfile.update({where:{id:m.id},data:{submittedAt:new Date(Date.now()-49*3600000)}});
  record('V11',(await list('OVERDUE')).some(x=>x.id===m.id && x.overdue));
  await decide('REJECTED',' ',400);
  await decide('BLOCKED',null,400);
  record('V12',!await db.moderationDecision.count());
  await decide('REJECTED','Suratni almashtiring');
  await tick();
  const rejected=await own();
  record('V13',!rejected.isAvailable && rejected.moderationReason==='Suratni almashtiring' &&
    ctx.calls.at(-1).text.includes(rejected.moderationReason));
  await edit({avatarUrl:await upload('avatars')});
  await apply();
  await tick();
  const resubmitted=await own();
  record('V14',+new Date(resubmitted.submittedAt)>at && !(await list('OVERDUE')).length &&
    (await list('PENDING'))[0].decisions[0].admin.id===admin.user.id);
  const rev=resubmitted.revision;
  const both=await Promise.all([decide('APPROVED',null,null,admin,rev),decide('APPROVED',null,null,second,rev)]);
  await decide('BLOCKED','Eski oyna',409,admin,rev);
  record('V15',both.filter(r=>r.s===200).length===1 && both.some(r=>r.code==='STALE_DECISION') &&
    await db.moderationDecision.count({where:{profileId:m.id,action:'APPROVED'}})===1);
  ctx.telegramMock.fail=true;
  await tick();
  const retry=await db.moderationNotice.findFirstOrThrow({where:{kind:'APPROVED'}});
  record('V16',(await own()).verificationStatus==='APPROVED' && !(await own()).isAvailable &&
    retry.attempts===1 && retry.lastError==='HTTP_503' && !retry.sentAt);
  ctx.telegramMock.fail=false;
  await tick();
  assert.equal(ctx.calls.length,7,await diagnostics());
  await tick(new Date(Date.now()+65000));
  await tick(new Date(Date.now()+66000));
  record('V17',ctx.calls.length===8 && ctx.calls.at(-1).text.includes('Bo‘shman') &&
    (await db.moderationNotice.findUnique({where:{id:retry.id}})).attempts===2);
  const job=async u=>(await req(u,'POST','/orders',{categoryId:categories[0].id,regionCode:'1722',districtCode:'1722203',title:'Chiroq o‘rnatish',description:'Sinov uchun buyurtma'},201)).d.order;
  const order=await job(client);
  const bid=http=>req(actor,'POST','/orders/'+order.id+'/offers',{proposedPrice:70000,arrivalMinutes:60,sharePhone:true},http);
  record('V18',(await bid(403)).code==='MASTER_UNAVAILABLE');
  await available();
  const photo=await upload('portfolio');
  await edit({portfolioImages:[photo],experienceYears:8,regionCode:'1722',districtCodes:['1722203','1722214'],bio:'Yangi bio'});
  record('V19',(await own()).verificationStatus==='APPROVED' && (await own()).portfolioImages[0]===photo);
  await edit({portfolioImages:[]});
  for(const data of [{avatarUrl:null},{categoryIds:[]},{bio:null},{regionCode:'1722',districtCodes:[]},{experienceYears:null}]) await edit(data,400);
  record('V20',(await own()).verificationStatus==='APPROVED' && !(await own()).portfolioImages.length);
  await decide('BLOCKED','Sabab sinovi');
  await tick();
  const blocked=await own();
  const history=(await list('BLOCKED')).find(p=>p.id===m.id).decisions;
  record('V21',blocked.moderationReason==='Sabab sinovi' && !blocked.isAvailable &&
    history[0].reason===blocked.moderationReason && history[0].previousStatus==='APPROVED' && history[0].newStatus==='BLOCKED' &&
    history[0].adminId===admin.user.id && history[0].createdAt && ctx.calls.at(-1).text.includes('Sabab sinovi'));
  await apply(403);
  await decide('APPROVED',null,409);
  record('V22',(await bid(403)).code==='MASTER_BLOCKED' && (await edit({bio:'Yangi'},403)).code==='MASTER_BLOCKED');
  await req(actor,'POST','/auth/mode',{mode:'CLIENT'});
  record('V23',(await job(actor)).clientId===actor.user.id);
  await decide('UNBLOCKED');
  await tick();
  record('V24',(await own()).verificationStatus==='PENDING' && ctx.calls.at(-1).text.includes('blokdan chiqarildi'));
  await decide('APPROVED');
  for (const [test,change] of [['V25',{fullName:'Boshqa Ism'}],['V26',{avatarUrl:await upload('avatars')}],['V27',{categoryIds:categories.map(c=>c.id)}]]) {
    await available();
    if (test==='V25') await patchUser(change,200);
    else await edit(change);
    const p=await own();
    record(test,p.verificationStatus==='DRAFT' && !p.isAvailable && !p.submittedAt);
    await apply();
    await decide('APPROVED');
  }
  await patchUser({phone:'+998000008888'},400);
  const who=71000;
  const webhook=(n,fields)=>req(null,'POST','/telegram/webhook',{update_id:n,message:{
    date:Math.floor(Date.now()/1000),chat:{id:who,type:'private'},from:{id:who,is_bot:false},...fields}},
    200,{'X-Telegram-Bot-Api-Secret-Token':process.env.TELEGRAM_WEBHOOK_SECRET});
  await webhook(1,{text:'/phone'});
  await webhook(2,{contact:{user_id:who+1,phone_number:'+998000008888'}});
  assert.equal((await own()).user.phone,actor.user.phone);
  await webhook(3,{contact:{user_id:who,phone_number:'+998000008888'}});
  record('V28',(await own()).user.phone==='+998000008888' && !!(await own()).user.phoneVerifiedAt);
  await available();
  const f=(await bid(201)).d.offer;
  await req(client,'PATCH','/orders/'+order.id+'/confirm-match',{offerId:f.id,shareContact:true,shareLocation:true,locationLat:41.3,locationLng:69.25});
  await edit({fullName:'Ism Familiya'},409);
  await edit({portfolioImages:[photo]});
  const row=await db.order.findUniqueOrThrow({where:{id:order.id}});
  record('V29',row.status==='MATCHED' && row.selectedOfferId===f.id && (await own()).verificationStatus==='APPROVED');
  await tick();
  const kinds=await db.moderationNotice.findMany({where:{sentAt:{not:null}}});
  const stale=await db.moderationNotice.findMany({where:{orderId:null,cancelledAt:{not:null}}});
  assert(stale.length===3 && stale.every(n=>n.kind==='ADMIN_APPLICATION' && !n.sentAt));
  record('V30',['ADMIN_APPLICATION','SUBMITTED','RESUBMITTED','APPROVED','REJECTED','BLOCKED','UNBLOCKED','OVERDUE']
    .every(kind=>kinds.some(n=>n.kind===kind)) && !await db.moderationNotice.count({where:{orderId:null,sentAt:null,cancelledAt:null}}));
  await req(client,'PATCH','/orders/'+order.id+'/close',{status:'COMPLETED'});
  await req(client,'POST','/reviews',{orderId:order.id,rating:5,comment:'Yaxshi xizmat'},201);
  const result=await own();
  const listed=(await req(null,'GET','/masters/'+m.id)).d.master;
  record('V31',result.completedCount===1 && listed.completedCount===1 && result.ratingCount===1 &&
    result.ratingAvg===5 && result.reviews[0].comment==='Yaxshi xizmat');
  const count=await db.moderationDecision.count();
  for(let i=0;i<20;i++){
    await edit({fullName:'Usta Sinov '+i});
    await apply();
    const {revision}=await own();
    const pair=await Promise.all([decide('APPROVED',null,null,admin,revision),
      decide('REJECTED','Tekshirish kerak',null,second,revision)]);
    assert.deepEqual(pair.map(r=>r.s).sort(),[200,409]);
    assert.equal(pair.find(r=>r.s===409).code,'STALE_DECISION');
    const current=await own();
    const action=await db.moderationDecision.findFirstOrThrow({where:{profileId:m.id,revision:revision+1}});
    assert.equal(action.newStatus,current.verificationStatus);
    assert.equal(action.previousStatus,'PENDING');
    assert.equal(action.adminId,pair[0].s===200?admin.user.id:second.user.id);
    assert.equal(await db.moderationNotice.count({where:{profileId:m.id,revision:revision+1}}),1);
  }
  record('V32',await db.moderationDecision.count()===count+20,'20 rounds APPROVED vs REJECTED');
  finish();
};
