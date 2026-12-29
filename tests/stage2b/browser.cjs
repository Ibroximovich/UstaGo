// Test server only. No mock paths or credentials are part of the frontend build.
const fs = require('node:fs');
const path = require('node:path');
module.exports = async (site, ctx, front, { requests, initData }) => {
  ctx.guard();
  const req = requests(ctx);
  const now = Math.floor(Date.now()/1000);
  const people = { new: 82001, verify: 82002, link: 82003, blocked: 82004, expired: 82005 };
  const password = 'Test-only!237';
  const share = (id, phone) => req(null, 'POST', '/telegram/webhook', {
    update_id:id, message:{ date:now, from:{id,is_bot:false,first_name:'Sinov'},
      chat:{id,type:'private'}, contact:{user_id:id,phone_number:phone} }
  }, 200, {'X-Telegram-Bot-Api-Secret-Token':process.env.TELEGRAM_WEBHOOK_SECRET});
  // Called after the standard UI fixtures so that the stage 1 count stays meaningful.
  site.get('/__test/:scenario', (req,res) => {
    const name = req.params.scenario;
    if (!Object.hasOwn(people,name)) return res.sendStatus(404);
    const signed = initData(people[name], Math.floor(Date.now()/1000) - (name==='expired'?3600:0));
    const html = fs.readFileSync(path.join(front,'dist/index.html'),'utf8')
      .replace(/<link[^>]*fonts\.g(?:oogleapis|static)\.com[^>]*>/g,'');
    const sdk = '<script>window.Telegram={WebApp:{initData:'+JSON.stringify(signed)+
      ',ready(){window.sdkReady=(window.sdkReady||0)+1},openTelegramLink(url){window.sdkUrl=url}}}</script>';
    res.set('Cache-Control','no-store').send(html.replace('<head>','<head>'+sdk));
  });
  await share(people.new, '+998000008201');
  await share(people.blocked, '+998000008204');
  await ctx.prisma.user.update({where:{telegramId:String(people.blocked)},data:{isActive:false}});
  await req(null, 'POST','/auth/register',{fullName:'Web Sinov',phone:'+998000008203',password,role:'CLIENT'},201);
  await share(people.link, '+998000008203');
};
