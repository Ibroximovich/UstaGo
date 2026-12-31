'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const legacyId = '31000000-0000-4000-8000-000000000001';
const oldToken = crypto.randomBytes(48).toString('base64url');

exports.legacy = sql => {
  const hash=crypto.createHash('sha256').update(oldToken).digest('hex');
  sql(`INSERT INTO users(id,phone,full_name,password_hash,updated_at)
       VALUES ('${legacyId}','+998000009991','Eski Sinov','unused',now());
       INSERT INTO refresh_tokens(id,user_id,token_hash,expires_at)
       VALUES (gen_random_uuid(),'${legacyId}','${hash}',now()+interval '1 day'),
              (gen_random_uuid(),'${legacyId}','revoked-test',now()+interval '1 day');
       UPDATE refresh_tokens SET revoked_at=now() WHERE token_hash='revoked-test'`);
};

// Test with a fresh backend process using the same disposable cluster and JWT settings.
function freshProcess(ctx, loggedOut, active) {
  ctx.guard();
  const check = `
    const assert = require('node:assert/strict');
    assert(process.env.NODE_ENV==='test' && new URL(process.env.DATABASE_URL).hostname==='127.0.0.1');
    const tokens=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    const src=require('node:fs').existsSync('./dist/app.js')?'./dist':'./src';
    if(src==='./src')require('ts-node/register/transpile-only');
    const app=require(src+'/app').createApp();
    const db=require(src+'/config/prisma').prisma;
    const server=app.listen(0,'127.0.0.1',async()=>{
      try {
        for(const [i,token] of tokens.entries()){
          const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/auth/me',
            {headers:{Authorization:'Bearer '+token}});
          assert.equal(r.status,i===0?401:200);
        }
      } finally { server.close(); server.closeAllConnections(); await db.$disconnect(); }
    });`;
  execFileSync(process.execPath,['-e',check],{cwd:ctx.back,windowsHide:true,timeout:20000,
    input:JSON.stringify([loggedOut.accessToken,active.accessToken]),stdio:['pipe','ignore','pipe']});
}

exports.run = async (ctx,{fixtures,requests,initData,race,logger}) => {
  ctx.guard();
  const {record,finish}=logger(), db=ctx.prisma, req=requests(ctx);
  const refresh=(refreshToken,status=200)=>req(null,'POST','/auth/refresh',{refreshToken},status);
  const oldRows=await db.refreshToken.findMany({where:{userId:legacyId}});
  assert.equal(oldRows.length,2);
  assert(oldRows.every(row=>row.id===row.sessionId));
  assert.equal(oldRows.filter(row=>row.revokedAt).length,1);
  const migrated=(await refresh(oldToken)).d;
  assert.equal(migrated.user.id,legacyId);
  await refresh(oldToken,401);
  await db.user.delete({where:{id:legacyId}});
  record('S01',true,'5 -> 6 migration, refresh rotation');
  const {a,b,m,admin,login,cats,toggle,active}=await fixtures(ctx,(id,ok)=>assert(ok,id));
  const get=async(u,route)=>(await req(u,'GET',route)).d;
  const session=await login(1);
  const rotated=(await refresh(session.refreshToken)).d;
  await req(null,'POST','/auth/logout',{refreshToken:rotated.refreshToken});
  await refresh(rotated.refreshToken,401);
  await req(session,'GET','/auth/me',undefined,401);
  await req(rotated,'GET','/orders/my',undefined,401);
  record('A12',(await req(rotated,'GET','/auth/me',undefined,401)).s===401);
  const users=async(q='')=>get(admin,'/admin/users'+q);
  const all=await users();
  record('D08',all.items.length===10 && all.pagination.total===10 && all.items.every(u=>u.ordersCount===0));
  const water=cats[0].id, power=cats[1].id, mid=m[0].user.masterProfile.id;
  const job=async (u=a,categoryId=water)=>(await req(u,'POST','/orders',{title:categoryId===power?'Chiroq o‘rnatish':'Suv oqyapti',
    description:'Tekshiruv uchun yetarli tavsif',regionCode:'1726',districtCode:'1726294',categoryId},201)).d.order;
  const bid=(o,u=m[0],status=201)=>req(u,'POST','/orders/'+o.id+'/offers',{proposedPrice:10000,arrivalMinutes:60,sharePhone:true},status);
  const match=(o,f,status=200)=>req(a,'PATCH','/orders/'+o.id+'/confirm-match',{offerId:f.id,shareContact:true,shareLocation:true,locationLat:41.3,locationLng:69.25},status);
  const close=(o,status,http=200)=>req(a,'PATCH','/orders/'+o.id+'/close',{status},http);
  const age=o=>db.order.update({where:{id:o.id},data:{expiresAt:new Date(Date.now()-1000)}});
  const state=o=>db.order.findUniqueOrThrow({where:{id:o.id},include:{offers:true}});
  const late=await job();
  await age(late);
  await bid(late,m[0],409);
  record('X01',(await state(late)).status==='EXPIRED' && !(await state(late)).offers.length);
  const available=await job();
  record('X05',(await bid(available,m[4],403)).code==='MASTER_CATEGORY_MISMATCH' && !(await state(available)).offers.length);
  const pairOrder=async()=>{
    const o=await job();
    await match(o,(await bid(o)).d.offer);
    return o;
  };
  const complete=async()=>{
    const o=await pairOrder();
    await close(o,'COMPLETED');
    return o;
  };
  const rate=(o,rating,u=a)=>req(u,'POST','/reviews',{orderId:o.id,rating},null);
  async function verifyRating(){
    const [{total,avg}]=await db.$queryRaw`SELECT COUNT(*)::int AS total, ROUND(AVG(rating),2)::float8 AS avg FROM reviews WHERE master_id=${mid}::uuid`;
    const p=await db.masterProfile.findUniqueOrThrow({where:{id:mid}});
    assert.equal(p.ratingCount,total);
    assert.equal(Number(p.ratingAvg),avg);
    return total;
  }
  const first=await complete(), second=await complete();
  const pair=await race(db,'review',mid,()=>rate(first,1),()=>rate(second,5));
  record('I10',pair.every(r=>r.s===201) && await verifyRating()===2);
  freshProcess(ctx,rotated,a);
  record('S02',(await get(a,'/auth/me')).user.id===a.user.id,'new process, independent session');
  const concurrent=await login(2);
  const results=await Promise.all([refresh(concurrent.refreshToken,null),refresh(concurrent.refreshToken,null)]);
  assert.deepEqual(results.map(r=>r.s).sort(),[200,401]);
  const winner=results.find(r=>r.s===200).d;
  await req(winner,'POST','/auth/logout',{});
  await refresh(winner.refreshToken,401);
  record('S03',(await req(concurrent,'GET','/auth/me',undefined,401)).s===401,'parallel refresh');
  const concurrentLogout=await login(2);
  const [rotation]=await Promise.all([refresh(concurrentLogout.refreshToken,null),
    req(null,'POST','/auth/logout',{refreshToken:concurrentLogout.refreshToken})]);
  assert([200,401].includes(rotation.s));
  if(rotation.s===200) {
    await req(rotation.d,'GET','/auth/me',undefined,401);
    await refresh(rotation.d.refreshToken,401);
  }
  await req(concurrentLogout,'GET','/auth/me',undefined,401);
  record('S04',(await get(b,'/auth/me')).user.id===b.user.id,'logout vs refresh');
  const tg=(await req(null,'POST','/auth/telegram',{initData:initData(7001000,Math.floor(Date.now()/1000))})).d;
  assert.equal((await get(tg,'/auth/me')).user.id,a.user.id);
  await req(tg,'POST','/auth/logout',{refreshToken:tg.refreshToken});
  await req(tg,'GET','/auth/me',undefined,401);
  record('S05',(await get(a,'/auth/me')).user.id===a.user.id,'Telegram and web');
  await req(null,'GET','/admin/users',undefined,401);
  for(const u of [a,m[0]]) await req(u,'GET','/admin/users',undefined,403);
  await req(admin,'PATCH','/admin/users/'+admin.user.id+'/status',{isActive:false},400);
  const safe=['id','fullName','phone','role','isActive','phoneVerified','ordersCount','masterProfile','createdAt'].sort();
  for(const u of all.items){
    assert.deepEqual(Object.keys(u).sort(),safe);
    if(u.masterProfile)assert.deepEqual(Object.keys(u.masterProfile),['verificationStatus']);
  }
  record('S06',all.items.filter(u=>u.phoneVerified).length===9,'admin permissions and response');
  await req(b,'POST','/auth/mode',{mode:'MASTER'});
  const dual=await users('?role=CLIENT&hasMasterProfile=true');
  assert.equal(dual.pagination.total,1);
  assert.equal(dual.items[0].masterProfile.verificationStatus,'DRAFT');
  assert.equal((await users('?role=MASTER')).pagination.total,7);
  assert.equal((await users('?hasMasterProfile=false')).pagination.total,2);
  await active(b,false);
  const inactive=await users('?isActive=false');
  assert.equal(inactive.items[0].id,b.user.id);
  assert.equal((await users('?isActive=true')).pagination.total,9);
  await active(b,true);
  record('S07',dual.items[0].id===b.user.id && inactive.pagination.total===1,'dual role, active filters');
  assert.equal((await users('?search='+encodeURIComponent(a.user.phone))).items[0].ordersCount,4);
  assert.equal((await users('?search=usTA')).pagination.total,7);
  const pages=await Promise.all([1,2].map(page=>users('?limit=5&page='+page)));
  await req(admin,'GET','/admin/users?limit=0',undefined,400);
  record('S08',new Set(pages.flatMap(p=>p.items.map(u=>u.id))).size===10 && pages[0].pagination.totalPages===2);
  const tooLate=await job(), offer=(await bid(tooLate)).d.offer;
  await age(tooLate);
  await match(tooLate,offer,409);
  const cancelLate=await age(await job());
  await close(cancelLate,'CANCELLED',409);
  record('S09',(await state(tooLate)).status==='EXPIRED' && (await state(cancelLate)).status==='EXPIRED');
  const mine=await age(await job());
  assert((await get(a,'/orders/my?status=EXPIRED')).items.some(o=>o.id===mine.id));
  const monitored=await age(await job());
  assert((await get(admin,'/admin/orders?status=EXPIRED')).items.some(o=>o.id===monitored.id));
  const matched=await pairOrder(), cancelled=await job();
  await close(cancelled,'CANCELLED');
  await Promise.all([matched,cancelled,first].map(age));
  const statsOrder=await age(await job());
  const stats=(await get(admin,'/admin/stats')).stats;
  assert.equal(stats.ordersByStatus.EXPIRED,await db.order.count({where:{status:'EXPIRED'}}));
  assert.equal((await state(statsOrder)).status,'EXPIRED');
  assert.deepEqual(await Promise.all([matched,cancelled,first].map(async o=>(await state(o)).status)),['MATCHED','CANCELLED','COMPLETED']);
  record('S10',true,'client, admin, stats, protected statuses');
  const feed=async()=> (await get(m[0],'/orders/feed?limit=50')).items;
  const hidden=await age(await job()), other=await job(a,power);
  assert(!(await feed()).some(o=>[hidden.id,other.id].includes(o.id)));
  await db.masterCategory.create({data:{masterProfileId:mid,categoryId:power}});
  const visible=await feed();
  assert([other,available].every(o=>visible.some(item=>item.id===o.id)));
  await db.category.update({where:{id:power},data:{isActive:false}});
  await bid(other,m[0],403);
  assert(!(await feed()).some(o=>o.id===other.id));
  await db.category.update({where:{id:power},data:{isActive:true}});
  await bid(other);
  await toggle(0,false);
  assert.equal((await feed()).length,0);
  await bid(available,m[0],403);
  await toggle(0,true);
  record('S11',(await state(hidden)).status==='EXPIRED','multiple specialties, disabled category, busy');
  const dup=await complete();
  assert.equal((await rate(dup,5,b)).s,403);
  const ratings=await Promise.all([rate(dup,2),rate(dup,3)]);
  assert.deepEqual(ratings.map(r=>r.s).sort(),[201,409]);
  record('S12',await verifyRating()===3,'same order');
  for(let i=1;i<20;i++){
    const [x,y]=await Promise.all([complete(),complete()]);
    const both=await race(db,'review',mid,()=>rate(x,i%5+1),()=>rate(y,(i+2)%5+1));
    assert(both.every(r=>r.s===201));
    assert.equal(await verifyRating(),3+i*2);
  }
  record('S13',await verifyRating()===41,'20 parallel pairs plus one same-order race');
  await db.user.create({data:{fullName:'Buyurtmasiz Sinov',phone:'+998000009999',passwordHash:'unused'}});
  finish();
};
