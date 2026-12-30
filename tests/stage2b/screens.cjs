'use strict';
// Runs only against the disposable UI and its signed Telegram fixtures.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

async function checkApp() {
  const frame = document.querySelector('iframe');
  const doc = () => frame.contentDocument;
  const wait = async (predicate, name) => {
    const end = Date.now() + 10000;
    while (!predicate()) {
      if (Date.now() > end) throw Error(name);
      await new Promise(done => setTimeout(done, 40));
    }
  };
  const has = text => doc()?.body?.innerText.includes(text);
  const button = text => [...doc().querySelectorAll('button')].find(b => b.innerText.includes(text));
  const passed = [];
  const fill = (selector,value) => {
    const input = doc().querySelector(selector);
    const win = frame.contentWindow;
    const proto = input.tagName==='TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(input,value);
    input.dispatchEvent(new win.Event('input',{bubbles:true}));
  };
  async function layout(name) {
    for (const width of [360, 390, 768, 1024, 1440]) {
      frame.width = width;
      await wait(() => frame.contentWindow.innerWidth === width, name + ' width');
      const page = doc().documentElement;
      const controls = doc().querySelectorAll('button');
      for (const b of controls) {
        const rect = b.getBoundingClientRect();
        if (!rect.width) continue;
        if (rect.left < -1 || rect.right > page.clientWidth + 1 ||
            (rect.height < 44 && /Telegram|[Tt]asdiqlash|urinish|rejimi|Ustaman|Mijozman|bog‘lash|tekshirish|Rad etish|Bloklash|Bo‘shman|Qoralama/.test(b.innerText))) {
          throw Error(name + ' button ' + width + ' ' + b.innerText.slice(0, 30) + ' ' +
            [rect.left,rect.right,rect.height,page.clientWidth].join('/'));
        }
      }
      if (page.scrollWidth > page.clientWidth) throw Error(name + ' overflow ' + width);
    }
    passed.push(name);
  }
  async function load(url, text, name) {
    frame.width = 360;
    frame.src = url;
    await wait(() => has(text), name);
    await layout(name);
  }
  try {
    await load('/login','Telegram orqali kirish','web-login');
    await load('/register','Siz qanday foydalanmoqchisiz','web-register');
    await load('/__test/verify','Telefon raqamini tasdiqlash','verify');
    button('Telefon raqamini tasdiqlash').click();
    if (!frame.contentWindow.sdkReady || frame.contentWindow.sdkUrl !== 'https://t.me/StageTestBot?start=verify') {
      throw Error('mock SDK contact link');
    }
    await load('/__test/expired','Telegram orqali kirib bo‘lmadi','expired');
    button('Qayta urinish').click();
    await wait(() => frame.contentWindow.sdkReady >= 2 && has('Telegram orqali kirib bo‘lmadi'), 'retry');
    await load('/__test/blocked','Hisobga kirish cheklangan','blocked');
    await load('/__test/new','Mijozman','choice');
    frame.width = 360;
    button('Mijozman').click();
    await wait(() => has('Usta chaqirish'), 'client');
    await layout('client');
    button('Usta rejimi').click();
    await wait(() => has('Usta profilingizni to‘ldiring'), 'master');
    await layout('master');
    if(!button('Tasdiqlashga yuborish').disabled || !has('ixtiyoriy')) throw Error('empty draft');
    fill('input[maxlength="120"]','Abror Sinov');
    fill('textarea','Tajribali elektrikman.');
    fill('input[type=number]','5');
    await wait(()=>doc().querySelector('[name=regionCode]'),'regions');
    const region=doc().querySelector('[name=regionCode]');
    region.value='1726';
    region.dispatchEvent(new (frame.contentWindow.Event)('change',{bubbles:true}));
    await wait(()=>doc().querySelector('input[value="1726294"]'),'districts');
    doc().querySelector('input[value="1726294"]').click();
    button('Elektrik').click();
    const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
    const selection = () => {
      const dt = new frame.contentWindow.DataTransfer();
      dt.items.add(new frame.contentWindow.File([bytes],'avatar.png',{type:'image/png'}));
      return dt.files;
    };
    const photo=doc().querySelector('input[type=file]');
    photo.files=selection();
    photo.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));
    await wait(()=>!button('Tasdiqlashga yuborish').disabled,'completed form');
    const gallery = doc().querySelector('input[type=file][multiple]');
    gallery.files =selection();
    gallery.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));
    await wait(()=>button('Almashtirish'),'portfolio preview');
    const replace = doc().querySelector('input[aria-label="Yangi rasm tanlash"]');
    replace.files=selection();
    replace.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));
    await wait(()=>!doc().contains(replace),'portfolio replaced');
    await layout('portfolio');
    doc().querySelector('button[aria-label*="avatar.png"]').click();
    await wait(()=>!button('Almashtirish'),'portfolio removed');
    await layout('full-profile');
    button('Qoralamani saqlash').click();
    await wait(()=>has('Profilingiz muvaffaqiyatli saqlandi'),'draft saved');
    button('Tasdiqlashga yuborish').click();
    await wait(()=>has('Arizangiz muvaffaqiyatli yuborildi'),'pending');
    await layout('pending');
    button('Mijoz rejimiga o‘tish').click();
    await wait(() => has('Usta chaqirish'), 'return');
    await layout('return');
    await load('/__test/link','Akkauntni bog‘lash','link');
    const input = doc().querySelector('input[type=password]');
    const win = frame.contentWindow;
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(input,'Test-only!237');
    input.dispatchEvent(new win.Event('input',{bubbles:true}));
    if (!button('Hisobni bog‘lash').disabled) throw Error('consent required');
    doc().querySelector('input[type=checkbox]').click();
    await wait(() => !button('Hisobni bog‘lash').disabled, 'consent');
    button('Hisobni bog‘lash').click();
    await wait(() => has('Usta chaqirish'), 'linked');
    await layout('linked');
    await load('/login','Tizimga kirish','admin-login');
    fill('input[type=tel]','+998000000010');
    fill('input[type=password]','StageOne!452');
    doc().querySelector('button[type=submit]').click();
    await wait(()=>has('Usta chaqirish') && doc().querySelector('a[href="/admin"]'),'admin web');
    doc().querySelector('a[href="/admin"]').click();
    await wait(()=>has('Abror Sinov') && has('Qarorlar tarixi'),'queue');
    await layout('queue');
    const target = [...doc().querySelectorAll('h3')].find(h=>h.innerText==='Abror Sinov').parentElement.parentElement.parentElement;
    [...target.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tasdiqlash').click();
    await wait(()=>has('Usta holatini o‘zgartirish'),'modal');
    await layout('decision-dialog');
    const dialog=doc().querySelector('[role=dialog]');
    if (!dialog) throw Error("admin modal");
    [...dialog.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tasdiqlash').click();
    await wait(()=>has('Qaror saqlandi'),'decision');
    await load('/__test/new?moderation=dashboard','Hozir band','approved');
    await wait(()=>has('Tabriklaymiz') && button('Bo‘shman'), 'approved dashboard');
    button('Bo‘shman').click();
    await wait(()=>has('Hozir bo‘sh'),'available');
    await layout('available');
    document.querySelector('output').textContent = 'UI PASS ' + passed.join(' ');
  } catch (e) {
    document.querySelector('output').textContent = 'UI FAIL ' + passed.join(' ') + ' -> ' + e.message + ' ' + e.stack?.split('\n')[1];
  } finally {
    await fetch('/__screens/finish', { method: 'POST' });
  }
}

module.exports = (site, ctx, front, scenario = checkApp) => {
  // Avoid fetching external web fonts from this test profile.
  const html = fs.readFileSync(path.join(front,'dist/index.html'),'utf8')
    .replace(/<link[^>]*fonts\.g(?:oogleapis|static)\.com[^>]*>/g,'');
  site.get(['/login','/register','/orders/new','/master/dashboard'], (_req,res) => res.send(html));
  let release;
  const done = new Promise(resolve => { release = resolve; });
  site.get('/__screens', (_req,res) => res.send(
    '<!doctype html><body><output></output><iframe height="900"></iframe>' +
    '<script>(' + scenario.toString() + ')()</script><script src="/__screens/wait.js"></script>'));
  site.get('/__screens/wait.js', async (_req,res) => { await done; res.type('js').send('void 0;'); });
  site.post('/__screens/finish', (_req,res) => { res.sendStatus(200); release(); });
  return async () => {
    ctx.guard();
    const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file => fs.existsSync(file));
    assert(chrome, 'Chrome yoki Edge topilmadi');
    const { stdout } = await promisify(execFile)(chrome, [
      '--headless','--dump-dom','--no-first-run','--disable-background-networking','--disable-sync',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--user-data-dir=' + path.join(ctx.tmp,'ui-test-profile'),ctx.origin + '/__screens'
    ], { windowsHide:true, timeout:90000 });
    const summary = stdout.match(/<output>([^<]*)<\/output>/)?.[1];
    console.log(summary);
    assert(summary?.startsWith('UI PASS '));
    if (scenario !== checkApp) return;
    const connected = await ctx.prisma.user.findUniqueOrThrow({where:{telegramId:'82003'}});
    const account = await ctx.prisma.user.findUniqueOrThrow({where:{telegramId:'82001'},include:{masterProfile:true}});
    assert(connected.phoneVerifiedAt && connected.fullName==='Web Sinov');
    assert(account.preferredMode==='MASTER' && account.masterProfile.verificationStatus==='APPROVED' &&
      account.masterProfile.isAvailable && !account.masterProfile.portfolioImages.length && account.masterProfile.submittedAt);
    console.log('UI DB PASS 360 390 768 1024 1440');
  };
};
