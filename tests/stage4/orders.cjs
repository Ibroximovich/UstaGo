'use strict';
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const sharp = require('../../back/node_modules/sharp');
const bcrypt = require('../../back/node_modules/bcryptjs');
const water='44000000-0000-4000-8000-000000000001';

exports.legacy = sql => sql(`
  INSERT INTO users(id,full_name,phone,password_hash,updated_at)
  VALUES ('44000000-0000-4000-8000-000000000002','Arxiv','+998000440000','unused',now());
  INSERT INTO categories(id,name,slug,updated_at) VALUES ('${water}','Santexnik','santexnik',now());
  INSERT INTO orders(id,client_id,category_id,title,description,images,district,expires_at,updated_at,status)
  VALUES (gen_random_uuid(),'44000000-0000-4000-8000-000000000002','${water}','Arxiv','old',
    ARRAY['https://example.invalid/old.jpg'],'Arxiv',now(),now(),'COMPLETED')`);

exports.run = async (ctx,{requests,logger}) => {
  ctx.guard();
  const db=ctx.prisma, req=requests(ctx), {record,finish}=logger();
  const pass=(id,label)=>record(id,true,label);
  const old=await db.order.findFirstOrThrow();
  assert.deepEqual(old.images,['https://example.invalid/old.jpg']);
  assert.equal(old.requestId,null);
  pass('Q01','migration 6 -> 7');
  const power=await db.category.create({data:{slug:'elektrik',name:'Elektrik'}});
  await db.category.create({data:{slug:'other',name:'Boshqa'}});
  const cats=(await req(null,'GET','/categories')).d.categories;
  assert.equal(cats.length,3);
  assert.equal(cats.find(c=>c.id===water).problems.length,9);
  assert.equal(cats.find(c=>c.id===power.id).problems.length,8);
  assert.equal(cats.find(c=>c.slug==='other').problems.length,0);
  pass('Q02','active categories and problems');
  const password='StageFour!452',passwordHash=await bcrypt.hash(password,8);
  async function login(i,categoryId,role=categoryId?'MASTER':'CLIENT') {
    const phone='+99800044000'+i;
    await db.user.create({data:{fullName:'Sinov '+i,role,passwordHash,phone,preferredMode:role==='CLIENT'?'CLIENT':null,
      ...(i===7 || role==='ADMIN'?{}:{telegramId:String(440000+i),phoneVerifiedAt:new Date(),phoneVerificationMethod:'TELEGRAM_CONTACT'}),
      ...(categoryId?{preferredMode:'MASTER',masterProfile:{create:{
        verificationStatus:'APPROVED',isAvailable:true,districts:['Chilonzor tumani'],regionCode:'1726',serviceAreas:{create:{districtCode:'1726294'}},categories:{create:{categoryId}},
      }}}:{})}});
    return (await req(null,'POST','/auth/login',{phone,password})).d;
  }
  const a=await login(1), b=await login(2), master=await login(3,water);
  const other=await login(4,power.id), second=await login(5,water), admin=await login(6,null,'ADMIN');
  const unverified=await login(7);
  const base={title:'Suv oqyapti',regionCode:'1726',districtCode:'1726294',categoryId:water};
  const create=(actor,data,status=201)=>req(actor,'POST','/orders',data,status);
  await create(unverified,base,403);
  const empty=(await create(a,{...base,preferredTime:'TODAY',requestedAt:new Date(Date.now()+5*3600000).toISOString().slice(0,10)+'T18:59:00.000Z'})).d.order;
  assert.equal(empty.description,'');
  assert.deepEqual(empty.images,[]);
  assert.equal(empty.status,'OPEN');
  assert.equal(empty.maxOffers,5);
  assert.equal(empty.clientId,a.user.id);
  const ttl=(o,h)=>assert(Math.abs(Date.parse(o.expiresAt)-Date.parse(o.createdAt)-h*3600000)<60000);
  ttl(empty,12);
  pass('Q03','verified owner, no images or description, today TTL');
  const otherProblem={...base,title:'Boshqa muammo'};
  for(const data of [{...base,title:''},{...base,title:'Chiroq o‘rnatish'},
    {...base,title:'Ixtiyoriy nom'},otherProblem,{...otherProblem,description:'  '},
    {...base,description:'a'.repeat(1001)},{...base,districtCode:''}]) await create(a,data,400);
  const detailed=(await create(a,{...otherProblem,description:'a'.repeat(1000),preferredTime:'TOMORROW',requestedAt:new Date(Math.floor(Date.now()/60000)*60000+86400000).toISOString()})).d.order;
  assert.equal(detailed.description.length,1000);
  ttl(detailed,24);
  await db.category.update({where:{id:power.id},data:{isActive:false}});
  await create(a,{...base,title:'Chiroq o‘rnatish',categoryId:power.id},400);
  await db.category.update({where:{id:power.id},data:{isActive:true}});
  pass('Q04','category, required problem, description, district');
  const source=sharp({create:{width:64,height:48,channels:3,background:'green'}});
  const jpg=await source.clone().withExif({IFD0:{Artist:'test-metadata'},
    IFD3:{GPSLatitudeRef:'N',GPSLatitude:'41/1 20/1 0/1'}}).jpeg().toBuffer();
  assert((await sharp(jpg).metadata()).exif.includes('test-metadata'));
  const png=await source.clone().png().toBuffer(), webp=await source.clone().webp().toBuffer();
  const photo=(type='jpeg',bytes=jpg)=>new Blob([bytes],{type:'image/'+type});
  function form(files,fields={}) {
    const body=new FormData();
    for(const [k,v] of Object.entries({...base,...fields}))body.append(k,String(v));
    for(const file of files)body.append('files',file,'photo.jpg');
    return body;
  }
  const one=(await create(a,form([photo()],{preferredTime:'NOW',locationLat:41.12345,
    locationLng:69.23456,description:'Maxsus tavsif'}))).d.order;
  ttl(one,4);
  assert.equal(one.images.length,1);
  const read=async (actor,status,order=one,id=one.images[0])=>{
    const r=await fetch(ctx.api+'/orders/'+order.id+'/images/'+id,{
      headers:actor?{Authorization:'Bearer '+actor.accessToken}:{}});
    assert.equal(r.status,status);
    if(status===200) {
      assert.match(r.headers.get('cache-control'),/no-store/);
      assert.equal(r.headers.get('content-type'),'image/webp');
      const bytes=Buffer.from(await r.arrayBuffer());
      const meta=await sharp(bytes).metadata();
      assert(meta.width===64 && !meta.exif && !meta.xmp && !bytes.includes('test-metadata'));
    }
  };
  await read(a,200);
  pass('Q05','one image, stripped EXIF and GPS');
  const five=(await create(a,form([photo(),photo('png',png),photo('webp',webp),photo(),photo()]))).d.order;
  assert.equal(new Set(five.images).size,5);
  for(const id of five.images)await read(master,200,five,id);
  pass('Q06','five JPG PNG WebP images');
  const n=await db.order.count();
  await create(a,form(Array(6).fill(photo())),400);
  await create(a,form([photo('jpeg',Buffer.alloc(5*1024*1024+1))]),400);
  await create(a,form([photo(),photo('jpeg',Buffer.from('fake'))]),400);
  await create(a,form([photo('jpeg',png)]),400);
  await create(a,form([photo('svg+xml',Buffer.from('<svg/>'))]),400);
  assert.equal(await db.order.count(),n);
  assert.equal(await db.orderPhoto.count(),6);
  pass('Q07','six, oversized, corrupt, spoofed, unsupported and atomic failure');
  for(const ref of [one.images[0],'/uploads/portfolio/image.png','https://example.invalid/x.jpg']) {
    await create(b,{...base,images:[ref]},400);
  }
  await read(null,401);
  await read(b,404);
  await read(other,404);
  await read(master,404,empty);
  await read(admin,200);
  await read(master,200);
  await db.masterProfile.update({where:{userId:master.user.id},data:{isAvailable:false}});
  await read(master,404);
  await db.masterProfile.update({where:{userId:master.user.id},data:{isAvailable:true,verificationStatus:'BLOCKED'}});
  await read(master,404);
  await db.masterProfile.update({where:{userId:master.user.id},data:{verificationStatus:'APPROVED'}});
  pass('Q08','private images, no cross-order links, owner/admin and eligible masters only');
  const feed=(await req(master,'GET','/orders/feed')).d.items.find(o=>o.id===one.id);
  assert.equal(feed.description,'Maxsus tavsif');
  assert.deepEqual(feed.images,one.images);
  assert.equal(feed.offersCount,0);
  assert.equal(feed.category.id,water);
  assert(!('phone' in feed.client || 'locationLat' in feed || 'locationLng' in feed));
  pass('Q09','master preview without phone or GPS');
  const bid=(await req(master,'POST','/orders/'+one.id+'/offers',{proposedPrice:25000,arrivalMinutes:30,sharePhone:true},201)).d.offer;
  await req(a,'PATCH','/orders/'+one.id+'/confirm-match',{offerId:bid.id,shareContact:true,shareLocation:true,locationLat:one.locationLat,locationLng:one.locationLng});
  await read(master,200);
  await read(second,404);
  await db.order.update({where:{id:five.id},data:{expiresAt:new Date(Date.now()-1000)}});
  await read(master,404,five,five.images[0]);
  pass('Q10','matched and expired access');
  const requestId=randomUUID();
  const [x,y]=await Promise.all([1,2].map(()=>create(a,form([photo()],{requestId}))));
  assert.equal(x.d.order.id,y.d.order.id);
  assert.equal(await db.order.count({where:{requestId}}),1);
  assert.equal(await db.orderPhoto.count(),7);
  pass('Q11','parallel submission with photo');
  finish();
};

exports.checkBrowser=async ctx=>{
  ctx.guard();
  const rows=await ctx.prisma.order.findMany({where:{districtCode:'1726294',title:'Kran buzilgan',description:{endsWith:'Tavsif oxiri.'}},include:{photos:true}});
  assert.equal(rows.length,1);
  assert.equal(rows[0].photos.length,1);
  assert.equal(rows[0].title,'Kran buzilgan');
  assert.equal(rows[0].preferredTime,'NOW');
  assert.equal(ctx.calls.length,0);
  console.log('UI DB PASS one order, one photo, no Telegram');
};
