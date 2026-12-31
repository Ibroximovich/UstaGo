'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('../../back/node_modules/sharp');
const masterId='55000000-0000-4000-8000-000000000001';
const origin={locationLat:41.3,locationLng:69.25};
// A meridian arc of known length gives independent test points.
const north=km=>({...origin,locationLat:origin.locationLat+km*180/(6371*Math.PI)});
const proof=id=>({telegramId:String(id),phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT'});

exports.legacy=sql=>sql(`
  INSERT INTO users(id,full_name,role,phone,password_hash,updated_at)
    VALUES ('55000000-0000-4000-8000-000000000002','Sinov Usta','MASTER','+998000550001','unused',now());
  INSERT INTO master_profiles(id,user_id,verification_status,districts,updated_at)
    SELECT '${masterId}',id,'APPROVED',ARRAY['Chilonzor','  Mirzo    Ulugbek  '],now() FROM users`);

exports.run=async(ctx,{requests,logger,initData})=>{
  ctx.guard();
  const db=ctx.prisma, req=requests(ctx), {record,finish}=logger();
  const pass=(id,name)=>record(id,true,name);
  const own=()=>db.masterProfile.findUniqueOrThrow({where:{id:masterId}});
  const old=await own();
  assert.equal(old.locationLat,null);
  assert.equal(old.locationLng,null);
  assert.deepEqual(old.districts,['Chilonzor','  Mirzo    Ulugbek  ']);
  assert.equal(old.verificationStatus,'APPROVED');
  pass('G01','7 -> 8 legacy profile');
  const water=await db.category.create({data:{name:'Santexnik',slug:'santexnik'}});
  const power=await db.category.create({data:{name:'Elektrik',slug:'elektrik'}});
  await db.masterCategory.create({data:{categoryId:water.id,masterProfileId:masterId}});
  await db.user.update({where:{id:old.userId},data:{...proof(55001),preferredMode:'MASTER'}});
  await db.user.create({data:{...proof(55002),preferredMode:'CLIENT',fullName:'Sinov Mijoz',phone:'+998000550002',passwordHash:'unused'}});
  const login=async id=>(await req(null,'POST','/auth/telegram',{initData:initData(id,Math.floor(Date.now()/1000))})).d;
  const master=await login(55001), client=await login(55002);
  const get=async(actor,url)=>(await req(actor,'GET',url)).d;
  const update=(point={},status=200)=>req(master,'PATCH','/masters/me/availability',{isAvailable:true,...point},status);
  const feed=(q='')=>get(master,'/orders/feed'+q);
  const bid=(o,status)=>req(master,'POST','/orders/'+o.id+'/offers',{proposedPrice:12000,arrivalMinutes:60,sharePhone:true},status);
  const image=await sharp({create:{width:10,height:10,channels:3,background:'blue'}}).png().toBuffer();
  const serve=includeThird=>req(master,'PATCH','/masters/me/profile',{regionCode:'1726',
    districtCodes:['1726294','1726269',...(includeThird?['1726266']:[])]});
  assert.equal(old.regionCode,'1726');
  await serve(true);
  const base={title:'Suv oqyapti',categoryId:water.id,regionCode:'1726',districtCode:'1726294'};
  async function job(point={},districtCode='1726294',extra={}) {
    const form=new FormData();
    for(const [k,v] of Object.entries({...base,districtCode,...point,...extra}))form.append(k,String(v));
    form.append('files',new Blob([image],{type:'image/png'}),'test.png');
    return (await req(client,'POST','/orders',form,201)).d.order;
  }
  const photo=(o,status)=>req(master,'GET','/orders/'+o.id+'/images/'+o.images[0],undefined,status);
  function privateFields(obj){
    assert(!/"(?:locationLat|locationLng|location_lat|location_lng|latitude|longitude|phone)":/.test(JSON.stringify(obj)));
  }
  for(const invalid of [{locationLat:1},{locationLng:1},{...origin,locationLng:181},
    {...origin,locationLat:-91},{locationLat:null,locationLng:null},{locationLat:' ',locationLng:''}]){
    await update(invalid,400);
    await req(client,'POST','/orders',{...base,...invalid},400);
  }
  await update({locationLat:0,locationLng:0});
  assert.equal((await own()).locationLat,0);
  const updated=await update(origin);
  assert.equal((await own()).locationLng,origin.locationLng);
  assert(!('locationLat' in updated.d.profile || 'locationLng' in updated.d.profile));
  privateFields(await get(null,'/masters'));
  privateFields(await get(null,'/masters/'+masterId));
  pass('G02','coordinate validation, zero and master privacy');

  const near=await job(north(10)), almost=await job(north(49.9)), edge=await job(north(50));
  const far=await job(north(50.1)), cross=await job(north(3.5),'1726266');
  const local=await job({},'1726269'), remote=await job({},'1726283');
  const wrong=await job(origin,'1726294',{categoryId:power.id,title:'Chiroq o‘rnatish'});
  const east=await job({...origin,locationLng:70.25});
  const list=await feed();
  const find=o=>list.items.find(x=>x.id===o.id);
  for(const [i,[order,km]] of [[near,10],[almost,49.9],[edge,50],[far,null],[cross,3.5]].entries()){
    if (km===null) assert(!find(order));
    else assert.equal(find(order).distanceKm,km);
    await photo(order,km===null?404:200);
    pass('G0'+(i+3),km===null?'50.1 km same district hidden':km+' km visible'+(order===cross?' across districts':''));
  }
  assert(!find(east) && !find(wrong));
  assert.equal(find(local).distanceKm,null);
  assert(!find(remote));
  assert.equal((await feed('?regionCode=1726&districtCode=1726269')).pagination.total,1);
  await photo(remote,404);
  await photo(local,200);
  await bid(remote,403);
  await bid(local,201);
  pass('G08','missing client GPS, normalized district and mismatches');
  privateFields(list);
  assert.equal(list.pagination.total,5);
  const pages=await Promise.all([1,2,3,4].map(page=>feed('?limit=2&page='+page)));
  assert.deepEqual(pages.map(p=>p.items.length),[2,2,1,0]);
  assert(pages.every(p=>p.pagination.total===5 && p.pagination.totalPages===3));
  assert.deepEqual(pages.flatMap(p=>p.items.map(x=>x.id)),list.items.map(x=>x.id));
  pass('G09','filtered totals and stable pagination');
  assert.equal((await bid(far,403)).code,'OUTSIDE_SERVICE_AREA');
  await bid(east,403);
  await bid(wrong,403);
  await photo(wrong,404);
  assert.equal(await db.offer.count({where:{orderId:far.id}}),0);
  const accepted=(await bid(edge,201)).d.offer;
  privateFields(await get(master,'/orders/'+edge.id));
  privateFields(await get(master,'/offers/my'));
  await req(client,'PATCH','/orders/'+edge.id+'/confirm-match',{offerId:accepted.id,shareContact:true,shareLocation:true,locationLat:edge.locationLat,locationLng:edge.locationLng});
  const selected=(await get(master,'/orders/'+edge.id)).order;
  assert.equal(selected.client.phone,client.user.phone);
  assert.equal(selected.locationLat,edge.locationLat);
  pass('G10','bid boundary, phone and precise GPS only after selection');
  await serve(false);
  assert(!(await feed()).items.some(o=>o.id===cross.id));
  await bid(cross,403);
  await update();
  let fallback=await feed();
  assert.equal((await own()).locationLng,null);
  assert(!fallback.items.some(o=>o.id===cross.id || o.id===remote.id));
  assert(fallback.items.some(o=>o.id===far.id) && fallback.items.every(o=>o.distanceKm===null));
  await photo(cross,404);
  await bid(cross,403);
  await photo(far,200);
  await update(origin);
  await serve(true);
  await bid(cross,201);
  await update(north(90));
  await photo(cross,404);
  privateFields(await get(master,'/orders/'+cross.id));
  await photo(edge,200);
  pass('G11','missing master GPS, refresh and matched access');
  await update(origin);
  const profile=data=>db.masterProfile.update({where:{id:masterId},data});
  await profile({verificationStatus:'BLOCKED'});
  await req(master,'GET','/orders/feed',undefined,403);
  await photo(near,404);
  await bid(near,403);
  await profile({verificationStatus:'APPROVED'});
  await db.category.update({where:{id:water.id},data:{isActive:false}});
  assert.equal((await feed()).pagination.total,0);
  await photo(near,404);
  await bid(near,403);
  await db.category.update({where:{id:water.id},data:{isActive:true}});
  await db.user.update({where:{id:old.userId},data:{isActive:false}});
  await req(master,'GET','/orders/feed',undefined,403);
  await photo(near,403);
  await bid(near,403);
  await db.user.update({where:{id:old.userId},data:{isActive:true}});
  await db.order.update({where:{id:near.id},data:{expiresAt:new Date(Date.now()-5000)}});
  await photo(near,404);
  await bid(near,409);
  assert(!(await feed()).items.some(x=>[near.id,edge.id].includes(x.id)));
  await update({isAvailable:false});
  assert.equal((await feed()).pagination.total,0);
  assert.equal((await own()).locationLat,null);
  await photo(almost,404);
  await bid(almost,403);
  pass('G12','category, blocked, inactive, expired, matched and busy');
  finish();
};

// Inject only test coordinates and signed test identities into the disposable site.
exports.mount=(site,ctx,front,{initData})=>{
  ctx.guard();
  const html=fs.readFileSync(path.join(front,'dist/index.html'),'utf8')
    .replace(/<link[^>]*fonts\.g(?:oogleapis|static)\.com[^>]*>/g,'');
  site.get(['/orders/new','/master/dashboard'],(req,res,next)=>{
    if (!req.query.tg) return next();
    const signed=initData(req.path==='/orders/new'?55002:55001,Math.floor(Date.now()/1000));
    const sdk=`<script>window.points=0;window.Telegram={WebApp:{initData:${JSON.stringify(signed)},
      LocationManager:{isInited:false,isLocationAvailable:true,
      init(cb){this.isInited=true;cb()},getLocation(cb){window.points++;cb(window.deny?null:{latitude:41.3,longitude:69.25})}}}};</script>`;
    res.set('Cache-Control','no-store').send(html.replace('<head>','<head>'+sdk));
  });
};

exports.checkBrowser=async ctx=>{
  ctx.guard();
  const master=await ctx.prisma.masterProfile.findUniqueOrThrow({where:{id:masterId}});
  assert(master.isAvailable && master.locationLat===null && master.locationLng===null);
  const order=await ctx.prisma.order.findFirstOrThrow({where:{districtCode:'1726294',title:'Kran buzilgan'}});
  assert.equal(order.locationLat,41.3);
  assert.equal(order.locationLng,69.25);
  assert.equal(ctx.calls.length,0);
  console.log('UI DB PASS GPS and district fallback, no Telegram sends');
};
