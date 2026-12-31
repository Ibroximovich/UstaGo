// Run with Node 22 from any directory. No application .env files are copied.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const scratch = fs.realpathSync(process.env.STAGE1_TEMP || (fs.existsSync('D:/')?'D:/':os.tmpdir()));
// Windows may retain the test working directory until native modules unload.
// Run the restart suite in a child so cleanup happens after all DB handles are released.
if (process.platform==='win32' && process.argv.includes('--stage8') && !process.send) {
  const child=require('node:child_process').fork(__filename,process.argv.slice(2),{windowsHide:true});
  let finished;
  child.on('message',message=>{if(message?.stopped)finished=message.stopped;});
  child.once('exit',code=>{
    process.exitCode=code??1;
    if(!finished){process.exitCode=1;return;}
    const dir=fs.realpathSync(finished);
    assert(dir===finished && path.dirname(dir)===scratch && /^ustatop-stage1-[a-z0-9]{6}$/i.test(path.basename(dir)));
    assert(!fs.existsSync(path.join(dir,'pgdata','postmaster.pid')));
    fs.rmSync(dir,{recursive:true,maxRetries:12,retryDelay:250});
    console.log('Temporary directory removed');
  });
  return;
}
const tmp = fs.mkdtempSync(path.join(scratch, 'ustatop-stage1-'));
assert(path.dirname(tmp)===scratch && /^ustatop-stage1-[a-z0-9]{6}$/i.test(path.basename(tmp)));
const pg = process.env.STAGE1_PG_BIN || 'C:/Program Files/PostgreSQL/18/bin';
const data = path.join(tmp, 'pgdata');
const admin = 'qa_' + crypto.randomBytes(8).toString('hex');
const secret = () => crypto.randomBytes(24).toString('hex');
const pw = secret();
const host = '127.0.0.1', dbName = 'ustatop_test';
const ui = process.argv.includes('--ui');
const areas = process.argv.includes('--areas');
const stage8 = process.argv.includes('--stage8');
const kit = process.argv.includes('--kit');
const stage7 = process.argv.includes('--stage7');
const stage6 = process.argv.includes('--stage6');
const apiOnly = process.argv.includes('--api-only');
const uiOnly = (stage6 || stage7 || stage8 || areas) && process.argv.includes('--ui-only');
assert(!(uiOnly && apiOnly));
const sourceOnly = apiOnly || uiOnly;
const stage5 = process.argv.includes('--stage5');
const stage4 = process.argv.includes('--stage4');
const stage3 = process.argv.includes('--stage3');
const moderation = process.argv.includes('--stage2b2');
const telegramTests = process.argv.includes('--stage2b');
const screens = process.argv.includes('--screens');
assert(!screens || (ui && process.argv.includes('--mock-sdk')));
assert([telegramTests, ui, moderation, stage3, stage4, stage5, stage6, stage7, stage8, areas].filter(Boolean).length<=1);
const checkOnly = process.argv.includes('--guard-only');
let started = false, port, exactUrl, prisma, server, web;
const base = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
  /^(Path|SystemRoot|ComSpec|WINDIR|TEMP|TMP|USERPROFILE|APPDATA|LOCALAPPDATA|ProgramFiles|PATHEXT|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|HOMEDRIVE|HOMEPATH)$/i.test(k)));
const cfg = { ...base, TEMP:tmp, TMP:tmp, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1' };
function command(exe, args, cwd = tmp, env = cfg) {
  try {
    // On Windows a child postgres can inherit pg_ctl's pipes and keep them open.
    const detachedOutput = path.basename(exe)==='pg_ctl.exe' && args.includes('start');
    return (execFileSync(exe, args, { cwd, env, windowsHide: true, encoding: 'utf8',
      stdio: detachedOutput?'ignore':['ignore','pipe','pipe'], timeout: 120000 }) || '').trim();
  } catch (e) {
    const msg = [e.stderr,e.stdout,e.code].join(' ').replaceAll(pw,'[test]')
      .replace(/postgres(ql)?:\/\/\S+/gi,'[url]').slice(-1300);
    throw Error(path.basename(exe) + ' ' + msg);
  }
}
const tool = (name, args, env) => command(path.join(pg,name+'.exe'),args,tmp,env);
async function freePort() {
  const s = net.createServer();
  await new Promise((resolve,reject)=>s.once('error',reject).listen(0,host,resolve));
  const n = s.address().port;
  await new Promise(resolve=>s.close(resolve));
  assert(n > 1024 && n !== 5432);
  return n;
}
function sql(db, query) {
  assert([dbName,'postgres'].includes(db));
  return tool('psql',['-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h',host,'-p',String(port),
    '-U',admin,'-d',db,'-c',query],{...cfg,PGPASSWORD:pw,PGCONNECT_TIMEOUT:'4',PGSSLMODE:'disable'});
}
const canonical = p => fs.realpathSync.native(p).replaceAll('\\','/').toLowerCase();
function serverIdentity(db) {
  const pid = fs.readFileSync(path.join(data,'postmaster.pid'),'utf8').split(/\r?\n/);
  assert(canonical(pid[1]) === canonical(data) && +pid[3] === port && pid[5] === host);
  const info = sql(db,"SELECT current_database(),current_user,host(inet_server_addr()),inet_server_port(),current_setting('data_directory'),current_setting('listen_addresses')");
  const [name,user,ip,p,dir,listen] = info.split('|');
  assert(name===db && user===admin && ip===host && +p===port && listen===host);
  assert(canonical(dir)===canonical(data) && canonical(data).startsWith(canonical(tmp)+'/'));
}
function guard(env) {
  assert(env.NODE_ENV==='test' && env.DATABASE_URL===exactUrl && started,'Test muhiti mos emas');
  const u = new URL(env.DATABASE_URL);
  assert(u.protocol==='postgresql:' && u.hostname===host && u.port===String(port) &&
    u.pathname==='/'+dbName && u.username===admin && u.password===pw &&
    u.search==='' && u.hash==='', 'Test URL mos emas');
  serverIdentity(dbName);
}
function copyAndBuild(app, apiUrl) {
  const dir=path.join(tmp,app);
  fs.mkdirSync(dir);
  const files = app==='front' ? ['src','public','index.html','postcss.config.js','tailwind.config.js',
    'tsconfig.app.json','tsconfig.node.json','vite.config.ts'] : ['src','prisma'];
  for (const f of [...files,'tsconfig.json','package.json','node_modules']) {
    fs.cpSync(path.join(root,app,f),path.join(dir,f),{recursive:true,
      filter:source=>!/^\.env($|\.)/.test(path.basename(source)) && !source.endsWith('.tsbuildinfo')});
  }
  const run = (script,...args)=>command(process.execPath,[path.join(dir,'node_modules',script),...args],
    dir,{...cfg,VITE_API_URL:apiUrl,NODE_ENV:'production',
      ...(screens ? {VITE_TELEGRAM_BOT_USERNAME:'StageTestBot'} : {})});
  if(app==='back' && !fs.readFileSync(path.join(dir,'prisma/schema.prisma'))
      .equals(fs.readFileSync(path.join(dir,'node_modules/.prisma/client/schema.prisma')))) {
    guard(cfg);
    command(process.execPath,[path.join(dir,'node_modules/prisma/build/index.js'),'generate','--schema',
      path.join(dir,'prisma/schema.prisma')],dir,cfg);
  }
  if (sourceOnly) return dir;
  run('typescript/bin/tsc',...(app==='front'?['-b']:[]),'--noEmit');
  console.log(app,'typecheck OK');
  run('typescript/bin/tsc',...(app==='front'?['-b']:[]));
  if (app==='front') run('vite/bin/vite.js','build');
  console.log(app,'build OK');
  return dir;
}
async function main() {
  process.chdir(tmp);
  const apiPort = await freePort(), uiPort=await freePort();
  port=await freePort();
  assert(new Set([port,apiPort,uiPort]).size===3);
  const origin='http://'+host+':'+uiPort, api='http://'+host+':'+apiPort+'/api';
  console.log('Stage1',path.basename(tmp),tool('postgres',['--version']));
  const key=path.join(tmp,'init.key');
  fs.writeFileSync(key,pw+'\n',{flag:'wx',mode:0o600});
  try {
    tool('initdb',['-D',data,'-U',admin,'--pwfile='+key,'--auth=scram-sha-256','--encoding=UTF8','--locale=C']);
  } finally { fs.unlinkSync(key); }
  tool('pg_ctl',['-D',data,'-l',path.join(tmp,'postgres.log'),'-o','-h '+host+' -p '+port,'-w','start']);
  started=true;
  serverIdentity('postgres');
  assert.equal(sql('postgres',"SELECT count(*) FROM pg_database WHERE NOT datistemplate"),'1');
  sql('postgres','CREATE DATABASE ustatop_test');
  exactUrl='postgresql://'+admin+':'+pw+'@'+host+':'+port+'/'+dbName;
  Object.assign(cfg,{NODE_ENV:'test',DATABASE_URL:exactUrl,JWT_SECRET:secret(),JWT_EXPIRES_IN:'15m',
    TELEGRAM_ADMIN_CHAT_ID:(areas || moderation || stage8)?'99000001':'-99000001',TELEGRAM_BOT_TOKEN:secret(),TELEGRAM_WEBHOOK_SECRET:secret(),WEBAPP_URL:origin,CORS_ORIGIN:origin,API_PREFIX:'/api',
    PORT:String(apiPort),UPLOAD_DIR:path.join(tmp,'uploads'),BCRYPT_SALT_ROUNDS:'8',
    JWT_REFRESH_EXPIRES_DAYS:'1',MAX_FILE_SIZE_MB:'5'});
  guard(cfg);
  for (const bad of [{NODE_ENV:'production'}, {DATABASE_URL:exactUrl.replace(host,'localhost')},
    {DATABASE_URL:exactUrl.replace(dbName,'ustatop_dev')},{DATABASE_URL:exactUrl.replace(':'+port+'/',':5432/')},
    {DATABASE_URL:exactUrl+'?schema=other'}]) assert.throws(()=>guard({...cfg,...bad}));
  assert.equal(sql(dbName,"SELECT count(*) FROM pg_tables WHERE schemaname='public'"),'0');
  console.log('GUARD OK: loopback, random port, new data_directory, unique user, empty ustatop_test; rejected 5 invalid settings');
  if(checkOnly)return;
  const back=copyAndBuild('back',api);
  const front=apiOnly?null:copyAndBuild('front',api);
  const schema = path.join(back,'prisma/schema.prisma');
  assert(fs.readFileSync(schema).equals(fs.readFileSync(path.join(back,'node_modules/.prisma/client/schema.prisma'))));
  const cli=(...args)=>command(process.execPath,[path.join(back,'node_modules/prisma/build/index.js'),...args,'--schema',schema],back,cfg);
  guard(cfg);
  if (!sourceOnly) {
    cli('validate');
    console.log('Prisma validate OK');
  }
  if (kit) {
    require('../kit/fixture.cjs')({back,tmp,schema,cfg,command,tool,sql,dbName,admin,port,host,pw,guard,stage8,stage6,telegramTests});
  } else {
  const thirteenth=path.join(back,'prisma/migrations/20270101000000_order_flow');
  const pendingFlow=path.join(tmp,'thirteenth');
  if (telegramTests || moderation || stage3 || stage4 || stage5 || stage6 || stage7 || stage8 || areas) fs.renameSync(thirteenth,pendingFlow);
  const twelfth=path.join(back,'prisma/migrations/20261231000000_service_areas');
  const pendingAreas=path.join(tmp,'twelfth');
  if (telegramTests || moderation || stage3 || stage4 || stage5 || stage6 || stage7 || stage8 || areas) fs.renameSync(twelfth,pendingAreas);
  const eleventh=path.join(back,'prisma/migrations/20261230010000_work_completion');
  const pendingWork=path.join(tmp,'eleventh');
  if (telegramTests || moderation || stage3 || stage4 || stage5 || stage6 || stage7 || stage8) fs.renameSync(eleventh,pendingWork);
  const tenth=path.join(back,'prisma/migrations/20261230000000_direct_orders');
  const pendingDirect=path.join(tmp,'tenth');
  if (telegramTests || moderation || stage3 || stage4 || stage5 || stage6 || stage7) fs.renameSync(tenth,pendingDirect);
  const ninth=path.join(back,'prisma/migrations/20261229040000_order_notices');
  const pendingNotices=path.join(tmp,'ninth');
  if (telegramTests || moderation || stage3 || stage4 || stage5 || stage6) fs.renameSync(ninth,pendingNotices);
  const eighth=path.join(back,'prisma/migrations/20261229030000_master_location');
  const pendingLocation=path.join(tmp,'eighth');
  if (telegramTests || moderation || stage3 || stage4 || stage5) fs.renameSync(eighth,pendingLocation);
  const seventh=path.join(back,'prisma/migrations/20261229020000_order_photos');
  const pendingPhotos=path.join(tmp,'seventh');
  if (telegramTests || moderation || stage3 || stage4) fs.renameSync(seventh,pendingPhotos);
  const sixth=path.join(back,'prisma/migrations/20261229010000_refresh_sessions');
  const deferredSession=path.join(tmp,'sixth');
  if (telegramTests || moderation || stage3) fs.renameSync(sixth,deferredSession);
  const fifth=path.join(back,'prisma/migrations/20261229000000_master_moderation');
  const pending=path.join(tmp,'fifth');
  if (telegramTests || moderation) fs.renameSync(fifth,pending);
  if (telegramTests) {
    // Stage the upgrade with existing synthetic rows, using only the disposable copy.
    const upgrade=path.join(back,'prisma/migrations/20261228000000_telegram_identity');
    const deferred=path.join(tmp,'upgrade');
    fs.renameSync(upgrade,deferred);
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'3');
    guard(cfg);
    require('../stage2b/telegram.cjs').legacy(back, query=>sql(dbName,query));
    fs.renameSync(deferred,upgrade);
  }
  if (moderation) {
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'4');
    guard(cfg);
    require('../stage2b/moderation.cjs').legacy(query=>sql(dbName,query));
  }
  if (telegramTests || moderation) fs.renameSync(pending,fifth);
  if (stage3) {
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'5');
    guard(cfg);
    require('../stage3/targeted.cjs').legacy(query=>sql(dbName,query));
  }
  if (telegramTests || moderation || stage3) fs.renameSync(deferredSession,sixth);
  guard(cfg);
  if (stage4) {
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'6');
    require('../stage4/orders.cjs').legacy(query=>sql(dbName,query));
  }
  if (fs.existsSync(pendingPhotos)) fs.renameSync(pendingPhotos,seventh);
  if (stage5) {
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'7');
    require('../stage5/location.cjs').legacy(query=>sql(dbName,query));
  }
  if (fs.existsSync(pendingLocation)) fs.renameSync(pendingLocation,eighth);
  if (stage6) {
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'8');
    require('../stage6/notices.cjs').legacy(query=>sql(dbName,query));
  }
  if (fs.existsSync(pendingNotices)) fs.renameSync(pendingNotices,ninth);
  if (stage7) {
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'9');
    require('../stage7/direct.cjs').legacy(query=>sql(dbName,query));
  }
  if (fs.existsSync(pendingDirect)) fs.renameSync(pendingDirect,tenth);
  if (stage8) {
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'10');
    require('../stage7/direct.cjs').legacy(query=>sql(dbName,query));
  }
  if (fs.existsSync(pendingWork)) fs.renameSync(pendingWork,eleventh);
  if (areas) {
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'11');
    require('../areas/areas.cjs').legacy(query=>sql(dbName,query));
  }
  if (fs.existsSync(pendingAreas)) fs.renameSync(pendingAreas,twelfth);
  if (areas) {
    guard(cfg);
    cli('migrate','deploy');
    assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'12');
    require('../areas/areas.cjs').beforeFlow(query=>sql(dbName,query));
  }
  if (fs.existsSync(pendingFlow)) fs.renameSync(pendingFlow,thirteenth);
  guard(cfg);
  cli('migrate','deploy');
  assert.equal(sql(dbName,'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),'13');
  console.log('13 migrations OK');
  }
  for(const k of Object.keys(process.env)) if(/^(PG|PRISMA|DATABASE|TELEGRAM|JWT|SEED_|VITE_|DIRECT_URL|SHADOW_DATABASE)/i.test(k)) delete process.env[k];
  Object.assign(process.env,cfg);
  // Windows locks loaded native modules until Node exits. Read the identical
  // installed engine so that the entire disposable copy can be removed.
  const nativeEngine='node_modules/.prisma/client/query_engine-windows.dll.node';
  const installed=path.join(root,'back',nativeEngine);
  assert(fs.readFileSync(installed).equals(fs.readFileSync(path.join(back,nativeEngine))));
  process.env.PRISMA_QUERY_ENGINE_LIBRARY=installed;
  // Keep sharp's native DLLs out of the temporary directory on Windows, too.
  const sharp=require.resolve(path.join(root,'back/node_modules/sharp'));
  require(sharp);
  require.cache[require.resolve(path.join(back,'node_modules/sharp'))]=require.cache[sharp];
  guard(process.env);
  const calls=[];
  const telegramMock={fail:false};
  const httpFetch=global.fetch;
  global.fetch=async (url,init)=>{
    const telegram='https://api.telegram.org/bot'+cfg.TELEGRAM_BOT_TOKEN+'/';
    if ((stage6 || stage7 || stage8 || areas) && String(url).startsWith(telegram)) {
      return require('../stage6/notices.cjs').mock(telegramMock,calls,String(url).slice(telegram.length),JSON.parse(init.body));
    }
    if (String(url)===telegram+'sendMessage'){
      calls.push(JSON.parse(init.body));
      if (telegramMock.fail) return Response.json({ok:false},{status:503});
      return Response.json({ok:true});
    }
    if (!String(url).startsWith(api+'/')) throw Error('External fetch blocked');
    return httpFetch(url,init);
  };
  if (sourceOnly) require(path.join(back,'node_modules/ts-node')).register({
    project:path.join(back,'tsconfig.json'),transpileOnly:true,
  });
  const code=path.join(back,sourceOnly?'src':'dist');
  const app = require(path.join(code,'app')).createApp();
  prisma = require(path.join(code,'config/prisma')).prisma;
  const [id] = await prisma.$queryRawUnsafe("SELECT current_database() AS db, current_user AS role, current_setting('data_directory') AS dir, inet_server_port() AS port");
  assert(id.db===dbName && id.role===admin && canonical(id.dir)===canonical(data) && id.port===port);
  assert.equal(await prisma.user.count(),areas?3:telegramTests?2:moderation?4:(stage3 || stage4 || stage5 || stage6 || stage7 || stage8 || areas)?1:0);
  guard(process.env);
  console.log('Prisma identity OK; Telegram mock active');
  const listen=(app,n)=>new Promise((ok,fail)=>{const s=app.listen(n,host,()=>ok(s));s.once('error',fail);});
  server=await listen(app,apiPort);
  const ctx={api,origin,calls,telegramMock,back,code,prisma,tmp,guard:()=>guard(process.env)};
  if (stage3 || stage4 || stage5 || stage6 || stage7 || stage8 || areas) {
    const suite=areas?require('../areas/areas.cjs'):stage8?require('../stage8/work.cjs'):stage7?require('../stage7/direct.cjs'):stage6?require('../stage6/notices.cjs'):stage5?require('../stage5/location.cjs'):stage4?require('../stage4/orders.cjs'):require('../stage3/targeted.cjs');
    await suite.run(ctx,require('./suite.cjs'));
    guard(process.env);
    if (apiOnly) return;
    const express=require(path.join(back,'node_modules/express'));
    const site=express();
    // A browser-only rerun serves the isolated sources without a second build.
    const vite=uiOnly ? await suite.devServer(ctx,front) : null;
    if (stage5 || stage6 || stage7 || stage8 || areas) suite.mount(site,ctx,front,require('./suite.cjs'));
    const scenario=areas?require('../areas/screen.cjs'):stage8?require('../stage8/screen.cjs'):stage7?require('../stage7/screen.cjs'):stage6?require('../stage6/screen.cjs'):stage5?require('../stage5/screen.cjs'):stage4?require('../stage4/mobile.cjs'):require('../stage3/admin.cjs');
    const check=require('../stage2b/screens.cjs')(site,ctx,front,scenario);
    site.use(vite ? vite.middlewares : express.static(path.join(front,'dist')));
    try {
      web=await listen(site,uiPort);
      if (kit && stage8 && !uiOnly) await require('../kit/browser.cjs')(ctx,front);
      await check();
    } finally { await vite?.close(); }
    if (stage4 || stage5 || stage6 || stage7 || stage8 || areas) await suite.checkBrowser(ctx);
  } else if (moderation) {
    await require('../stage2b/moderation.cjs').run(ctx,require('./suite.cjs'));
  } else if (telegramTests) {
    await require('../stage2b/telegram.cjs').run(ctx,require('./suite.cjs'));
  } else if (ui) {
    const express=require(path.join(back,'node_modules/express'));
    const site=express();
    await require('./suite.cjs').browser(ctx);
    if(process.argv.includes('--mock-sdk')) {
      await require('../stage2b/browser.cjs')(site,ctx,front,require('./suite.cjs'));
    }
    const checkScreens = screens && require('../stage2b/screens.cjs')(site,ctx,front);
    site.use(express.static(path.join(front,'dist')));
    site.get('*',(_req,res)=>res.sendFile(path.join(front,'dist/index.html')));
    web=await listen(site,uiPort);
    if (checkScreens) {
      await checkScreens();
      guard(process.env);
      return;
    }
    console.log('UI READY',origin,'(q + Enter to stop, s + Enter to check DB)');
    const rl=require('node:readline').createInterface({input:process.stdin});
    const timeout=setTimeout(()=>rl.close(),30*60*1000);
    try {
      for await(const line of rl){
        if(line.trim()==='q')break;
        if(line.trim()==='s') {
          guard(process.env);
          console.log('UI DB',JSON.stringify(await prisma.order.findMany({select:{title:true,status:true,
            offers:{select:{status:true}},review:{select:{rating:true,master:{select:{ratingCount:true,ratingAvg:true}}}}}})));
        }
      }
    } finally {clearTimeout(timeout);rl.close();}
  } else await require('./suite.cjs').run(ctx);
  guard(process.env);
}
main().catch(e=>{console.error('STOP',String(e.stack).replaceAll(pw,'[test]').replace(/postgres(ql)?:\/\/\S+/gi,'[url]').slice(-1600));process.exitCode=1;})
.finally(async()=>{
  for (const s of [web,server]) if(s){s.close();s.closeAllConnections();}
  try {
    if(prisma)await prisma.$disconnect();
  }
  finally {
    if(started && fs.existsSync(path.join(data,'postmaster.pid'))) {
      tool('pg_ctl',['-D',data,'-m','fast','-w','stop']);
      console.log('Temporary PostgreSQL stopped');
    }
    process.chdir(root);
    if (!fs.existsSync(path.join(data,'postmaster.pid')) && fs.realpathSync(tmp)===tmp &&
        path.dirname(tmp)===scratch && /^ustatop-stage1-[a-z0-9]{6}$/i.test(path.basename(tmp))) {
      if(process.platform==='win32' && stage8 && process.send) {
        process.send({stopped:tmp});
        return;
      }
      fs.rmSync(tmp,{recursive:true,maxRetries:12,retryDelay:250});
      console.log('Temporary directory removed');
    }
  }
});
