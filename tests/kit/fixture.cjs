'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

// The caller proves this is a new, empty loopback cluster. Only export the current model
// as CREATE statements. Never deploy migrations or modify the project's schema.
module.exports = ({back, tmp, schema, cfg, command, tool, sql, dbName, admin, port, host, pw, guard, stage8, stage6, telegramTests}) => {
  guard(cfg);
  assert(stage8 || stage6 || telegramTests);
  const query = statement => sql(dbName,statement);
  assert.equal(query("SELECT count(*) FROM pg_tables WHERE schemaname='public'"),'0');
  const ddl = command(process.execPath,[path.join(back,'node_modules/prisma/build/index.js'),
    'migrate','diff','--from-empty','--to-schema-datamodel',schema,'--script'],back,cfg);
  assert(ddl.includes('CREATE TABLE "orders"') && !/\b(?:DROP|TRUNCATE|DELETE FROM)\b/i.test(ddl));
  const setup = path.join(tmp,'test-model.sql');
  fs.writeFileSync(setup,ddl,{flag:'wx'});
  guard(cfg);
  tool('psql',['-X','-w','-q','-v','ON_ERROR_STOP=1','-h',host,'-p',String(port),'-U',admin,'-d',dbName,'-f',setup],
    {...cfg,PGPASSWORD:pw,PGCONNECT_TIMEOUT:'4',PGSSLMODE:'disable'});
  assert.equal(query("SELECT count(*) FROM pg_tables WHERE tablename='_prisma_migrations'"),'0');
  query(`INSERT INTO regions(code,name) VALUES ('1726','Toshkent shahri'),('1722','Surxondaryo viloyati');
    INSERT INTO districts(code,region_code,name) VALUES ('1726294','1726','Chilonzor tumani'),
      ('1726283','1726','Sirg''ali tumani'),('1722203','1722','Bandixon tumani');`);
  if (stage8) require('../stage7/direct.cjs').legacy(query);
  if (stage6) require('../stage6/notices.cjs').legacy(query);
  if (telegramTests) {
    require('../stage2b/telegram.cjs').legacy(back,query);
    // Reproduce the approved legacy master's availability and Bandixon service area.
    query(`UPDATE master_profiles SET is_available=true, region_code='1722';
      INSERT INTO master_service_areas(master_id,region_code,district_code)
      SELECT id,'1722','1722203' FROM master_profiles;`);
  }
  console.log('Kit: empty test DB, current schema, synthetic fixtures, no migrations');
};
