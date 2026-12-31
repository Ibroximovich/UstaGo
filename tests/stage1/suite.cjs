'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {setTimeout:pause} = require('node:timers/promises');

// Only synthetic fixtures, never copied from a seed or an existing account.
const password='StageOne!452';
const phone=i=>'+99800000'+String(i).padStart(4,'0');
const place='Chilonzor tumani', other='Uchtepa tumani';
const primaryArea={regionCode:'1726',districtCode:'1726294'};
const otherArea={regionCode:'1726',districtCode:'1726262'};
const text='Sinov uchun oshxonadagi suv quvuri';
const coords={locationLat:41.31234,locationLng:69.21234};
function requests({api}) {
  return async (actor,method,route,body,expected=200,headers={})=>{
    if(actor)headers.Authorization='Bearer '+actor.accessToken;
    const form=body instanceof FormData;
    if(body!==undefined && !form)headers['Content-Type']='application/json';
    const r=await fetch(api+route,{method,body:form?body:JSON.stringify(body),headers,signal:AbortSignal.timeout(15000)});
    const result=r.headers.get('content-type')?.includes('application/json') ? await r.json() : await r.text();
    if(expected!==null && r.status!==expected)
      throw Error(method+' '+route+' expected '+expected+' got '+r.status+' '+(result.error?.code||''));
    return {s:r.status,d:result.data,code:result.error?.code,headers:r.headers};
  };
}
function logger(){
  const results=[];
  const record=(id,ok,detail='')=>{
    assert(!results.some(r=>r.id===id),'duplicate test ID');
    const status=ok?'PASS':'FAIL';
    results.push({id,status,detail});
    console.log(status,id,detail);
  };
  return {record,finish(){
    const fail=results.filter(r=>r.status==='FAIL').length;
    console.log('RESULTS',results.length,'PASS',results.length-fail,'FAIL',fail);
    if(fail)process.exitCode=1;
  }};
}
async function fixtures(ctx,record) {
  const {prisma:db,back}=ctx, req=requests(ctx);
  ctx.guard();
  const bcrypt=require(path.join(back,'node_modules/bcryptjs'));
  await db.user.create({data:{fullName:'Sinov Admin',phone:phone(10),role:'ADMIN',passwordHash:await bcrypt.hash(password,8)}});
  const login=async i=>(await req(null,'POST','/auth/login',{phone:phone(i),password})).d;
  const admin=await login(10);
  record('A01',admin.user.role==='ADMIN');
  const cats=[];
  for(const [name,icon] of [['Santexnik','droplet'],['Elektrik','zap']]){
    cats.push((await req(admin,'POST','/categories',{name,slug:name.toLowerCase(),icon},201)).d.category);
  }
  record('D01',await db.category.count({where:{isActive:true}})===2);
  const users=[];
  for(let i=1;i<=9;i++){
    const role=i<=2?'CLIENT':'MASTER';
    const data={role,phone:phone(i),password,fullName:(i<=2?'Mijoz ':'Usta ')+i};
    users.push((await req(null,'POST','/auth/register',data,201)).d);
  }
  const [a,b,...m]=users;
  const mine=(u)=>db.user.findUniqueOrThrow({where:{id:u.user.id}});
  record('A02',a.user.role==='CLIENT' && b.user.role==='CLIENT' && await db.user.count({where:{role:'CLIENT'}})===2);
  record('A03',m.length===7 && m.every(u=>u.user.role==='MASTER' && u.user.masterProfile?.verificationStatus==='DRAFT'));
  const profiles=await db.masterProfile.findMany();
  await assert.rejects(db.masterProfile.create({data:{userId:m[0].user.id}}),{code:'P2002'});
  record('A04',profiles.length===7 && new Set(profiles.map(p=>p.userId)).size===7 && m.every(u=>profiles.some(p=>p.userId===u.user.id)));
  record('A05',await bcrypt.compare(password,(await mine(a)).passwordHash) && !('passwordHash' in a.user));
  async function verify(i,status,reason) {
    const current=await profile(i);
    if(current.verificationStatus==='BLOCKED' && status!=='UNBLOCKED') await verify(i,'UNBLOCKED');
    if(current.verificationStatus==='REJECTED' && status==='APPROVED') await req(m[i],'POST','/masters/me/submit');
    const {revision}=await profile(i);
    const result=(await req(admin,'PATCH','/admin/masters/'+current.id+'/verify',{status,reason,revision})).d;
    if(status==='APPROVED') {
      assert.equal(result.master.isAvailable,false);
      await toggle(i,true);
    }
    return result;
  }
  const active=async (u,isActive,expected=200)=>req(admin,'PATCH','/admin/users/'+u.user.id+'/status',{isActive},expected);
  const profile=async (i,body)=> (await req(m[i],body?'PATCH':'GET','/masters/me/profile',body)).d.profile;
  const toggle=async (i,isAvailable)=> (await req(m[i],'PATCH','/masters/me/availability',{isAvailable})).d.profile;
  const denied = await req(a,'POST','/orders',{categoryId:cats[0].id,title:'Suv oqyapti',description:text,
    ...primaryArea,preferredTime:'NOW'},null);
  record('P04',denied.s===403 && denied.code==='PHONE_NOT_VERIFIED' && await db.order.count()===0 &&
    !(await mine(a)).phoneVerifiedAt,'U04 before verification '+denied.s);
  // Prepare verified identities only after proving the unverified account cannot order.
  for(const [i,u] of users.entries()) {
    await db.user.update({where:{id:u.user.id},data:{telegramId:String(7001000+i),
      phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT'}});
  }
  for(let i=0;i<m.length;i++){
    const avatar=new FormData();
    avatar.append('folder','avatars');
    avatar.append('files',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'a.png');
    const avatarUrl=(await req(m[i],'POST','/uploads',avatar,201)).d.urls[0];
    const p=await profile(i,{avatarUrl,fullName:m[i].user.fullName+' Sinov',bio:'Sinov mutaxassisi '+i,experienceYears:i+2,
      regionCode:'1726',districtCodes:i===0?['1726294','1726262']:[i%2?'1726262':'1726294'],categoryIds:[cats[i===4?1:0].id]});
    if(i===0)record('M01',p.districts.length===2 && p.categories[0].id===cats[0].id && p.experienceYears===2);
    await req(m[i],'POST','/masters/me/submit');
    if(i<5)await verify(i,'APPROVED');
  }
  await verify(6,'BLOCKED','QA qarori');
  const busy=await toggle(3,false);
  record('M02',!busy.isAvailable && !(await profile(3)).isAvailable && (await profile(0)).isAvailable);
  record('D02',(await profile(0)).verificationStatus==='APPROVED' && (await profile(5)).verificationStatus==='PENDING' && (await profile(6)).verificationStatus==='BLOCKED');
  return {a,b,m,admin,verify,active,profile,toggle,login,cats,req,mine};
}
exports.browser=async ctx=>{
  await fixtures(ctx,(id,ok)=>assert(ok,id));
  assert.equal(await ctx.prisma.user.count(),10);
};
function initData(id,date){
  const args={auth_date:String(date),query_id:'qa',user:JSON.stringify({id,first_name:'Test'})};
  const mac=(k,s)=>crypto.createHmac('sha256',k).update(s).digest();
  const key=mac('WebAppData',process.env.TELEGRAM_BOT_TOKEN);
  args.hash=mac(key,Object.keys(args).sort().map(k=>k+'='+args[k]).join('\n')).toString('hex');
  return new URLSearchParams(args).toString();
}
// Hold one row so both genuine API transactions reach their write, in a known order.
// pg_stat_activity is read on the brand new test cluster only. A missed barrier is a test error.
async function race(db,kind,id,first,second){
  const pending=[];
  const wait=async pattern=>{
    for(let i=0;i<180;i++){
      const [{n}]=await db.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname=current_database() AND wait_event_type='Lock' AND query ILIKE ${pattern}`;
      if(n>=1)return;
      await pause(25);
    }
    throw Error('Lock barrier not reached: '+kind);
  };
  await db.$transaction(async tx=>{
    if(kind==='withdraw')
      await tx.$queryRaw`SELECT id FROM offers WHERE id = ${id}::uuid FOR UPDATE`;
    else
      await tx.$queryRaw`SELECT id FROM master_profiles WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    pending.push(first());
    if(kind==='withdraw'){
      await wait('%UPDATE%"offers"%');
      pending.push(second());
      await wait('%DELETE%FROM%"offers"%');
    }else{
      await wait('%FROM "master_profiles"%FOR NO KEY UPDATE%');
      pending.push(second());
      for(let i=0;i<120;i++){
        const [{n}]=await db.$queryRawUnsafe("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query ILIKE '%FROM \"master_profiles\"%FOR NO KEY UPDATE%'");
        if(n>=2)return;
        await pause(25);
      }
      throw Error('Parallel review barrier not reached');
    }
  },{timeout:12000});
  return Promise.all(pending);
}
exports.run=async ctx=>{
  const {record:t,finish}=logger(), db=ctx.prisma;
  const {a,b,m,admin,verify,active,profile,toggle,login,cats,req,mine}=await fixtures(ctx,t);
  const [water,power]=cats;
  const get=async (u,r)=>(await req(u,'GET',r)).d;
  const attempt=(u,method,r,data)=>req(u,method,r,data,null);
  const rejected=async (u,method,r,data,status=403)=>(await attempt(u,method,r,data)).s===status;
  const session=await login(1);
  t('A06',session.user.id===a.user.id && session.user.phone===phone(1));
  t('A07',await rejected(null,'POST','/auth/register',{role:'CLIENT',fullName:'Takror',phone:phone(1),password},409) && await db.user.count()===10);
  t('A08',await rejected(null,'POST','/auth/login',{phone:phone(1),password:'OtherTest!'},401));
  t('A09',(await get(a,'/auth/me')).user.id===a.user.id && await rejected(null,'GET','/auth/me',undefined,401) &&
    await rejected({accessToken:'bad-test-token'},'GET','/auth/me',undefined,401));
  const fresh=(await req(null,'POST','/auth/refresh',{refreshToken:session.refreshToken})).d;
  t('A10',fresh.refreshToken!==session.refreshToken && (await get(fresh,'/auth/me')).user.id===a.user.id &&
     await rejected(null,'POST','/auth/refresh',{refreshToken:session.refreshToken},401));
  await req(null,'POST','/auth/logout',{refreshToken:fresh.refreshToken});
  t('A11',await rejected(null,'POST','/auth/refresh',{refreshToken:fresh.refreshToken},401));
  const old=await attempt(fresh,'GET','/auth/me');
  t('A12',old.s===401,'after logout access '+old.s);
  t('A13',await rejected(a,'GET','/orders/feed') && await rejected(a,'GET','/admin/stats'));
  t('A14',await rejected(m[0],'GET','/admin/stats') && await rejected(m[0],'GET','/admin/orders') &&
    (await get(m[0],'/orders/my')).pagination.total===0);
  t('A15',await rejected(admin,'GET','/orders/my') && await rejected(admin,'GET','/offers/my'));
  await active(b,false);
  t('A16',!(await mine(b)).isActive && await rejected(b,'GET','/auth/me') && await rejected(null,'POST','/auth/login',{phone:phone(2),password}));
  await active(b,true);
  t('A17',(await mine(b)).isActive && (await get(b,'/auth/me')).user.isActive);
  t('D03',(await active(admin,false,null)).code==='CANNOT_DEACTIVATE_SELF' && (await mine(admin)).isActive);
  t('M03',await rejected(m[5],'GET','/orders/feed') && await rejected(m[6],'GET','/orders/feed') &&
    await rejected(m[5],'PATCH','/masters/me/availability',{isAvailable:true}));
  const stats=async ()=> (await get(admin,'/admin/stats')).stats;
  const st=await stats();
  t('D04',st.usersCount===10 && st.mastersByStatus.APPROVED===5 && st.mastersByStatus.BLOCKED===1 && st.mastersByStatus.PENDING===1,JSON.stringify(st.mastersByStatus));
  const find=async q=>get(admin,'/admin/masters?'+q);
  const found=await find('search=Usta%203'), byPhone=await find('search='+encodeURIComponent(phone(3)));
  t('D05',found.items.length===1 && byPhone.items.length===1 && found.items[0].user.phone===phone(3) && byPhone.items[0].user.id===m[0].user.id);
  t('D06',(await find('status=PENDING')).items[0].user.id===m[5].user.id);
  const page2=await find('limit=3&page=2');
  t('D07',page2.items.length===3 && page2.pagination.totalPages===3 && page2.pagination.total===7);
  const userList=await attempt(admin,'GET','/admin/users');
  t('D08',userList.s===200 && userList.d?.items?.length===10,'GET /admin/users '+userList.s);
  const blocked=(await find('status=BLOCKED')).items[0];
  const reasonSeen=[blocked,await profile(6),await db.masterProfile.findUniqueOrThrow({where:{id:blocked.id}})]
    .map(x=>JSON.stringify(x).includes('QA qarori'));
  t('D09',reasonSeen.every(Boolean),'reason admin/profile/db '+reasonSeen);
  const cat=await get(null,'/categories');
  t('C01',cat.categories.length===2 && cat.categories.every(c=>c.isActive));
  const catalog=q=>get(null,'/masters?'+q);
  const all=await catalog('');
  t('C02',all.items.length===5 && all.items.every(p=>p.verificationStatus==='APPROVED' && !('phone' in p.user)));
  await active(m[2],false);
  t('C03',(await catalog('')).pagination.total===4 && await rejected(null,'GET','/masters/'+m[2].user.masterProfile.id,undefined,404));
  await active(m[2],true);
  t('C04',(await catalog('categorySlug=elektrik')).items[0].user.id===m[4].user.id && (await catalog('categoryId='+water.id)).pagination.total===4);
  t('C05',(await catalog('district='+place)).pagination.total===3);
  t('C06',(await catalog('isAvailable=true')).pagination.total===4 && (await catalog('isAvailable=false')).items[0].user.id===m[3].user.id);
  t('C07',(await catalog('search=usta%203')).items.length===1 && (await catalog('minRating=4')).pagination.total===0);
  const mid=m[0].user.masterProfile.id;
  const pub=async ()=>(await get(null,'/masters/'+mid)).master;
  const p=await pub();
  t('C08',p.experienceYears===2 && p.districts.includes(other) && p.user.fullName==='Usta 3 Sinov');
  await verify(5,'REJECTED','Sinov rad');
  t('D10',(await profile(5)).verificationStatus==='REJECTED');
  await verify(5,'APPROVED');
  await verify(6,'APPROVED');
  t('D11',(await profile(5)).verificationStatus==='APPROVED' && (await profile(6)).verificationStatus==='APPROVED');
  await toggle(3,true);
  await toggle(6,true);
  // The upcoming competing bidders serve the test order districts.
  for (const i of [1,3,4,5]) await profile(i,{regionCode:'1726',districtCodes:['1726294','1726262']});
  const same=[0,1,2,3,5,6].map(i=>m[i]);
  t('M04',(await catalog('categorySlug=santexnik&isAvailable=true')).pagination.total===6);
  const f=new FormData();
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  f.append('folder','portfolio');
  f.append('files',new Blob([bytes],{type:'image/png'}),'sample.png');
  const url=(await req(m[0],'POST','/uploads',f,201)).d.urls[0];
  assert.match(url,/^\/uploads\/portfolio\/[a-f0-9-]+\.png$/);
  await profile(0,{portfolioImages:[url]});
  t('M05',fs.readFileSync(path.join(ctx.tmp,url)).equals(bytes) && (await pub()).portfolioImages[0]===url);
  const order=async (_scenario,extra={},actor=a)=>(await req(actor,'POST','/orders',
    {title:extra.categoryId===power.id?'Chiroq o‘rnatish':'Suv oqyapti',description:text,categoryId:water.id,...primaryArea,preferredTime:'NOW',...extra},201)).d.order;
  const detail=async (o,u=a)=>(await get(u,'/orders/'+o.id)).order;
  const state=o=>db.order.findUniqueOrThrow({where:{id:o.id},include:{offers:true,review:true}});
  const bid=(o,u,price=150000)=>attempt(u,'POST','/orders/'+o.id+'/offers',{proposedPrice:price,arrivalMinutes:25,sharePhone:true,comment:'Sinov taklifi'});
  const take=(o,id,u=a)=>attempt(u,'PATCH','/orders/'+o.id+'/confirm-match',{offerId:id,shareContact:true,shareLocation:true,...coords});
  const close=(o,status,u=a)=>attempt(u,'PATCH','/orders/'+o.id+'/close',{status});
  const withdraw=(u,id)=>attempt(u,'PATCH','/offers/'+id+'/withdraw');
  const review=(o,rating,u=a)=>attempt(u,'POST','/reviews',{orderId:o.id,rating,comment:'Sinov bahosi'});
  const feed=async (u,q='')=> (await get(u,'/orders/feed?limit=50'+q)).items;
  const history=async u=> (await get(u,'/offers/my?limit=50')).items;
  const live=await order('Sinov asosiy',coords);
  const electric=await order('Elektrik sinov',{categoryId:power.id,...otherArea,preferredTime:'NOW'},b);
  const blank=await order('Javobsiz sinov',{...otherArea,preferredTime:'TOMORROW',requestedAt:new Date(Math.floor(Date.now()/60000)*60000+86400000).toISOString()});
  const valid=await state(live);
  t('C09',live.title==='Suv oqyapti' && valid.title===live.title && valid.description===text && valid.district===place && valid.categoryId===water.id && valid.maxOffers===5 && valid.clientId===a.user.id);
  const ttlMatches=(o,h)=>Math.abs((Date.parse(o.expiresAt)-Date.parse(o.createdAt))/3600000-h)<0.01;
  t('C11',(await get(a,'/orders/my')).pagination.total===2 && (await detail(live)).id===live.id);
  t('C12',await rejected(b,'GET','/orders/'+live.id) && (await close(live,'CANCELLED',b)).s===403);
  t('C13',await rejected(a,'POST','/orders',{categoryId:'wrong'},400) && (await bid(live,m[0],0)).s===400 && (await state(live)).offers.length===0);
  t('M06',(await feed(m[0])).length===2 && (await feed(m[4]))[0].id===electric.id && !(await feed(m[0],'&categoryId='+power.id)).length);
  t('M07',(await feed(m[0],'&district='+place)).length===1 && (await feed(m[0],'&categoryId='+water.id)).length===2);
  const early=await attempt(m[0],'GET','/orders/'+live.id);
  t('M08',early.s===403,'before offer '+early.s);
  const won=(await bid(live,m[0])).d.offer;
  const lost=(await bid(live,m[1],160000)).d.offer;
  const incoming=await detail(live);
  t('M09',incoming.offersCount===2 && incoming.offers.some(x=>x.proposedPrice===150000 && x.estimatedArrival==='25 daqiqa') && incoming.offers.some(x=>x.proposedPrice===160000));
  t('M10',(await bid(live,m[0])).code==='OFFER_ALREADY_EXISTS' && (await state(live)).offers.length===2);
  t('M11',(await detail(live,m[0])).offers.length===1 && (await history(m[0]))[0].id===won.id);
  t('M12',!(await detail(live,m[0])).client.phone && !(await history(m[0]))[0].order.client.phone);
  t('D12',(await detail(live,admin)).offers.length===2);
  t('C14',(await take(live,won.id,b)).s===403 && (await take(live,won.id)).s===200 && (await state(live)).selectedOfferId===won.id);
  t('C15',(await bid(live,m[2])).code==='ORDER_NOT_OPEN' && !(await feed(m[0])).some(o=>o.id===live.id));
  const yes=(await history(m[0]))[0],no=(await history(m[1]))[0];
  t('M13',yes.status==='ACCEPTED' && no.id===lost.id && no.status==='REJECTED' && !no.order.client.phone);
  t('M14',yes.order.client.phone===a.user.phone && (await detail(live,m[0])).client.phone===a.user.phone);
  t('D13',(await detail(live,admin)).selectedOffer.masterId===mid);
  t('C16',(await review(live,5)).s===409 && (await close(live,'COMPLETED')).s===200 && (await state(live)).status==='COMPLETED');
  t('C17',(await review(live,6)).s===400 && (await review(live,5)).s===201 && (await state(live)).review.comment==='Sinov bahosi');
  const rated=await pub();
  t('I01',rated.ratingAvg===5 && rated.ratingCount===1 && (await state(live)).review.masterId===mid && (await get(null,'/reviews/master/'+mid)).items[0].rating===5,'COMPLETED reviews=1 avg='+rated.ratingAvg);
  t('C18',(await review(live,4)).code==='REVIEW_ALREADY_EXISTS' && await db.review.count({where:{orderId:live.id}})===1);
  t('C19',(await close(electric,'CANCELLED',b)).s===200 && (await state(electric)).status==='CANCELLED');
  t('C20',(await get(a,'/orders/my?status=COMPLETED')).items[0].id===live.id);

  const full=await order('Beshta ketma-ket',{expiresInHours:6});
  const today=await order('Bugungi vaqt',{preferredTime:'TODAY',requestedAt:new Date(Date.now()+5*3600000).toISOString().slice(0,10)+'T18:59:00.000Z'});
  t('C10',[today,electric,blank,full].every((o,i)=>ttlMatches(o,[12,4,24,6][i])));
  const codes=[];
  for(const u of same)codes.push((await bid(full,u)).s);
  let row=await state(full);
  t('I02',codes.join()==='201,201,201,201,201,409' && row.offers.length===5,'HTTP '+codes+' DB='+row.offers.length);
  const parallel=await order('Oltita parallel');
  const responses=await Promise.all(same.map(u=>bid(parallel,u)));
  row=await state(parallel);
  t('I03',responses.filter(r=>r.s===201).length===5 && responses.filter(r=>r.code==='MAX_OFFERS_REACHED').length===1 && row.offers.length===5,'HTTP '+responses.map(r=>r.s)+' DB='+row.offers.length);
  const choices=await Promise.all(row.offers.slice(0,2).map(o=>take(parallel,o.id)));
  row=await state(parallel);
  t('I04',choices.map(r=>r.s).sort().join()==='200,409' && row.status==='MATCHED' && row.offers.filter(x=>x.status==='ACCEPTED' && row.selectedOfferId===x.id).length===1 && row.offers.filter(x=>x.status==='REJECTED').length===4,'HTTP '+choices.map(r=>r.s)+' '+row.status+' accepted='+row.offers.filter(x=>x.status==='ACCEPTED').length);
  const clash=await order('Parallel tanlash va qaytarish');
  const offer=(await bid(clash,m[0])).d.offer;
  const pair=await race(db,'withdraw',offer.id,()=>take(clash,offer.id),()=>withdraw(m[0],offer.id));
  row=await state(clash);
  t('I05',pair.filter(r=>r.s===200).length===1 && (row.status==='OPEN'?row.offers.length===0:row.selectedOfferId===offer.id && row.offers[0]?.status==='ACCEPTED'),
    'U02 HTTP '+pair.map(r=>r.s)+' '+row.status+' offers='+row.offers.length+' selected='+!!row.selectedOfferId);
  const oldBid=await order('Blokdan oldingi taklif');
  const blockedOffer=(await bid(oldBid,m[2])).d.offer;
  await verify(2,'BLOCKED','Sinov blok');
  const denied=await take(oldBid,blockedOffer.id);
  row=await state(oldBid);
  const phoneVisible=!!(await detail(oldBid,m[2])).client.phone;
  t('I06',[403,409].includes(denied.s) && row.status==='OPEN' && !row.selectedOfferId && !phoneVisible,
    'U03 HTTP '+denied.s+' '+row.status+' profile='+(await profile(2)).verificationStatus+' phone='+phoneVisible);
  await verify(2,'APPROVED');
  await toggle(2,true);
  const late=await order('Muddati tugagan');
  await db.order.update({where:{id:late.id},data:{expiresAt:new Date(Date.now()-5000)}});
  const lateRes=await bid(late,m[0]);
  row=await state(late);
  t('I07',lateRes.s===409 && row.offers.length===0,'HTTP '+lateRes.s+' DB='+row.status+' offers='+row.offers.length);
  t('X01',row.status==='EXPIRED','U08 before scheduler '+row.status);
  // Re-arm the expired fixture so X02 still exercises the scheduler independently.
  await db.order.update({where:{id:late.id},data:{status:'OPEN'}});
  row=await state(late);
  assert.equal(row.status,'OPEN');
  const stop=require(path.join(ctx.code,'utils/orderExpiry')).startOrderExpiryScheduler(100);
  try {
    for(let i=0;i<30 && row.status!=='EXPIRED';i++){await pause(100);row=await state(late);}
    t('X02',row.status==='EXPIRED','after scheduler '+row.status);
  } finally {stop();}
  const prev=(await state(full)).offers.find(o=>o.masterId===mid);
  t('M15',(await withdraw(m[1],prev.id)).s===403 && (await withdraw(m[0],prev.id)).s===200 && (await state(full)).offers.length===4);
  const next=await bid(full,same[5]);
  row=await state(full);
  t('I08',next.s===201 && row.offers.length===5 && row.offers.some(o=>o.id===next.d.offer.id) && !row.offers.some(o=>o.id===prev.id),'new HTTP '+next.s+' DB='+row.offers.length);
  const privateOrder=await order('Maxfiy koordinata',coords);
  const entry=(await feed(m[0])).find(o=>o.id===privateOrder.id);
  await bid(privateOrder,m[0]);
  const second=(await bid(privateOrder,m[1])).d.offer;
  const before=await detail(privateOrder,m[0]);
  await take(privateOrder,second.id);
  const after=await detail(privateOrder,m[0]);
  row=await state(privateOrder);
  const seen=[entry,before,after];
  t('X03',seen.every(o=>!o.client.phone) && row.selectedOfferId===second.id,'unselected phone hidden in three responses');
  const leaks=seen.map(o=>o.locationLat===coords.locationLat && o.locationLng===coords.locationLng);
  t('I09',seen.every(o=>!o.client.phone && o.locationLat==null && o.locationLng==null) && row.selectedOfferId===second.id,
    'U01 exact GPS feed,pending,rejected='+leaks+' selected other='+(row.selectedOfferId===second.id));
  const toRate=[];
  for(const client of [a,b]){
    const o=await order('Parallel baho '+toRate.length,{},client);
    const f=(await bid(o,m[0])).d.offer;
    assert.equal((await take(o,f.id,client)).s,200);
    assert.equal((await close(o,'COMPLETED',client)).s,200);
    toRate.push(o);
  }
  const reviewed=await race(db,'review',mid,()=>review(toRate[0],1),()=>review(toRate[1],3,b));
  const real=await db.review.aggregate({where:{masterId:mid},_avg:{rating:true},_count:{_all:true}});
  const saved=await db.masterProfile.findUniqueOrThrow({where:{id:mid}});
  t('I10',reviewed.every(r=>r.s===201) && real._count._all===3 && Number(saved.ratingAvg)===real._avg.rating && saved.ratingCount===real._count._all,
    'HTTP '+reviewed.map(r=>r.s)+' actual count/avg '+real._count._all+'/'+real._avg.rating+' stored '+saved.ratingCount+'/'+saved.ratingAvg);
  const orders=q=>get(admin,'/admin/orders?limit=50&'+q);
  t('D14',(await orders('categoryId='+power.id)).items[0].id===electric.id);
  t('D15',(await orders('district='+other)).items.length===2);
  t('D16',(await orders('status=EXPIRED')).items[0].id===late.id);
  const unanswered=await orders('unansweredOnly=true&status=OPEN');
  t('D17',unanswered.items.some(o=>o.id===blank.id) && unanswered.items.every(o=>o.offersCount===0));
  const final=await stats();
  for (const [i,status] of ['OPEN','MATCHED','COMPLETED','CANCELLED','EXPIRED'].entries()){
    const count=await db.order.count({where:{status}});
    t('D'+(18+i),count>0 && final.ordersByStatus[status]===count,status+' DB='+count+' API='+final.ordersByStatus[status]);
  }
  const pg=await get(admin,'/admin/orders?limit=2&page=2');
  t('D23',pg.items.length===2 && pg.pagination.total===await db.order.count() && pg.pagination.page===2);
  const busyOrder=await order('Band usta testi');
  await toggle(3,false);
  const busyRes=await bid(busyOrder,m[3]);
  t('X04',busyRes.s===403 && (await state(busyOrder)).offers.length===0,'busy HTTP '+busyRes.s);
  const mismatch=await bid(busyOrder,m[4]);
  t('X05',mismatch.s===403 && !(await state(busyOrder)).offers.some(o=>o.id===mismatch.d?.offer?.id),'different category HTTP '+mismatch.s);
  const c=await req(null,'GET','/categories',undefined,200,{Origin:ctx.origin});
  const x=await req(null,'GET','/categories',undefined,200,{Origin:'https://untrusted.invalid'});
  t('X06',c.headers.get('access-control-allow-origin')===ctx.origin && !x.headers.has('access-control-allow-origin'));
  const tgId=123450001, now=Math.floor(Date.now()/1000);
  const tg=data=>attempt(null,'POST','/auth/telegram',{initData:data});
  const signed=initData(tgId,now);
  t('T01',(await tg('invalid')).s===401 && (await tg(initData(tgId,now-90000))).s===401);
  t('T02',(await tg(signed)).code==='TELEGRAM_USER_NOT_LINKED');
  const linkedId=7001000;
  const auth=await tg(initData(linkedId,now));
  t('T03',auth.s===200 && auth.d.user.id===a.user.id && (await get(auth.d,'/auth/me')).user.telegramId===String(linkedId));
  t('T04',ctx.calls.length===0,'business sendMessage calls='+ctx.calls.length);
  const start=(id,update_id)=>req(null,'POST','/telegram/webhook',{update_id,message:{text:'/start',
    chat:{id,type:'private'},from:{id,is_bot:false},date:now}},200,
    {'X-Telegram-Bot-Api-Secret-Token':process.env.TELEGRAM_WEBHOOK_SECRET});
  await start(tgId,12);
  t('T05',ctx.calls.length===1 && ctx.calls[0].chat_id===tgId && !!ctx.calls[0].text &&
    ctx.calls[0].reply_markup.keyboard[0][0].request_contact===true);
  await start(linkedId,13);
  t('T06',ctx.calls.length===2 && ctx.calls[1].reply_markup.inline_keyboard[0][0].web_app.url===ctx.origin);
  // Use invalid schema inputs to measure throttling without guessing any password.
  let limit;
  for(let i=0;i<32;i++){
    limit=await attempt(null,'POST','/auth/register',{});
    if(limit.s===429)break;
    assert.equal(limit.s,400);
  }
  t('X07',limit.s===429 && limit.code==='TOO_MANY_REQUESTS' && await db.user.count()===10);
  console.log('DB totals users='+await db.user.count()+' orders='+await db.order.count()+' reviews='+await db.review.count());
  finish();
  if (process.argv.includes('--stage2a')) {
    ctx.guard();
    await require('../stage2a/regression.cjs').run({
      db, a, b, m, admin, same, coords, verify, active, toggle, attempt, order, detail, state,
      bid, take, close, withdraw, review, feed, history, race,
    });
  }
};
exports.fixtures=fixtures;
exports.race=race;
exports.requests=requests;
exports.initData=initData;
exports.logger=logger;
