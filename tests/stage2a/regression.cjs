'use strict';
const assert = require('node:assert/strict');
const { setTimeout: pause } = require('node:timers/promises');

const rounds = 20;

// Ensure a request is really blocked in PostgreSQL, not just scheduled in JS.
async function waitForLock(db, pattern) {
  for (let n = 0; n < 160; n++) {
    const [row] = await db.$queryRaw`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'
        AND cardinality(pg_blocking_pids(pid)) > 0 AND query ILIKE ${pattern}`;
    if (row.waiting > 0) return;
    await pause(25);
  }
  throw Error('Did not observe a waiting transaction: ' + pattern);
}

function privateFieldsHidden(order) {
  assert.ok(order?.client);
  assert.equal(Object.hasOwn(order.client, 'phone'), false);
  assert.equal(Object.hasOwn(order, 'locationLat'), false);
  assert.equal(Object.hasOwn(order, 'locationLng'), false);
}

function exactlyOneWinner(row) {
  assert.equal(row.status, 'MATCHED');
  assert.ok(row.selectedOfferId);
  assert.deepEqual(row.offers.filter(f => f.status === 'ACCEPTED').map(f => f.id),
    [row.selectedOfferId]);
}

exports.run = async function run(t) {
  const { db, a, b, m, admin, same, coords, verify, active, toggle, attempt, order,
    detail, state, bid, take, close, withdraw, review, feed, history, race } = t;
  const winner = m[2], other = m[1];
  const profileId = winner.user.masterProfile.id;
  const pass = id => console.log('REGRESSION PASS', id);
  const visible = o => {
    assert.equal(o.client.phone, a.user.phone);
    assert.equal(o.locationLat, coords.locationLat);
    assert.equal(o.locationLng, coords.locationLng);
  };
  const fromHistory = async (actor, o) => {
    const item = (await history(actor)).find(f => f.orderId === o.id);
    assert.ok(item);
    return item.order;
  };
  const offerFor = async (o, actor) => {
    const r = await bid(o, actor);
    assert.equal(r.s, 201);
    return r.d.offer;
  };
  const checkDenied = async (o, f) => {
    const result = await take(o, f.id);
    assert.equal(result.s, 409);
    assert.equal(result.code, 'MASTER_NOT_ELIGIBLE');
    const row = await state(o);
    assert.equal(row.status, 'OPEN');
    assert.equal(row.selectedOfferId, null);
    assert.ok(row.offers.some(x => x.id === f.id));
    assert.ok(row.offers.every(x => x.status === 'PENDING'));
  };
  const inactiveDenied = async o => {
    for (const path of ['/orders/' + o.id, '/offers/my', '/orders/feed']) {
      const result = await attempt(winner, 'GET', path);
      assert.equal(result.s, 403);
      assert.equal(result.code, 'ACCOUNT_DISABLED');
    }
  };

  // Restore the busy fixture left by X04. The auth limiter remains untouched.
  await toggle(3, true);
  const o = await order('2A maxfiy ma’lumotlar', coords);
  visible(await detail(o));
  visible(await detail(o, admin));
  privateFieldsHidden((await feed(winner)).find(x => x.id === o.id));
  const f = await offerFor(o, winner);
  const competitor = await offerFor(o, other);
  privateFieldsHidden(await detail(o, winner));
  privateFieldsHidden(await fromHistory(winner, o));
  pass('R01');

  // Admin API has no transition back to PENDING, so prepare that one state in the fixture.
  await db.masterProfile.update({ where: { id: profileId }, data: { verificationStatus: 'PENDING' } });
  await checkDenied(o, f);
  await verify(2, 'REJECTED', 'Sinov');
  await checkDenied(o, f);
  pass('R02');

  await verify(2, 'APPROVED');
  await active(winner, false);
  await checkDenied(o, f);
  await inactiveDenied(o);
  await active(winner, true);
  pass('R03');

  // A separate admin transaction changes eligibility while confirmMatch is running.
  for (const kind of ['profile', 'account']) {
    let match;
    await db.$transaction(async tx => {
      if (kind === 'profile') {
        await tx.masterProfile.update({ where: { id: profileId }, data: { verificationStatus: 'BLOCKED' } });
      } else {
        await tx.user.update({ where: { id: winner.user.id }, data: { isActive: false } });
      }
      match = take(o, f.id);
      await waitForLock(db, '%FROM master_profiles%FOR SHARE%');
    }, { timeout: 12000 });
    const result = await match;
    assert.equal(result.s, 409);
    assert.equal(result.code, 'MASTER_NOT_ELIGIBLE');
    await checkDenied(o, f);
    if (kind === 'profile') await verify(2, 'APPROVED');
    else await active(winner, true);
  }
  pass('R04');

  assert.equal((await take(o, f.id)).s, 200);
  exactlyOneWinner(await state(o));
  visible(await detail(o, winner));
  assert.equal((await fromHistory(winner, o)).client.phone, a.user.phone);
  privateFieldsHidden(await detail(o, other));
  privateFieldsHidden(await fromHistory(other, o));
  assert.equal((await withdraw(other, competitor.id)).s, 409);
  assert.equal((await withdraw(winner, f.id)).s, 409);
  exactlyOneWinner(await state(o));
  pass('R05');

  for (const status of ['BLOCKED', 'REJECTED']) {
    await verify(2, status, 'Sinov');
    privateFieldsHidden(await detail(o, winner));
    privateFieldsHidden(await fromHistory(winner, o));
    assert.equal((await attempt(winner, 'GET', '/orders/feed')).s, 403);
    visible(await detail(o, admin));
  }
  await verify(2, 'APPROVED');
  await toggle(2, true);
  pass('R06');

  await active(winner, false);
  await inactiveDenied(o);
  await active(winner, true);
  visible(await detail(o, winner));
  pass('R07');

  assert.equal((await close(o, 'COMPLETED')).s, 200);
  privateFieldsHidden(await detail(o, winner));
  privateFieldsHidden(await fromHistory(winner, o));
  visible(await detail(o));
  const cancelled = await order('2A bekor', coords);
  const cf = await offerFor(cancelled, winner);
  assert.equal((await take(cancelled, cf.id)).s, 200);
  assert.equal((await close(cancelled, 'CANCELLED')).s, 200);
  privateFieldsHidden(await detail(cancelled, winner));
  privateFieldsHidden(await fromHistory(winner, cancelled));
  pass('R08');

  // Lock the offer externally to stage the opposite order from I05.
  async function withdrawFirst(o, f) {
    let remove, match;
    await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM offers WHERE id = ${f.id}::uuid FOR UPDATE`;
      remove = withdraw(winner, f.id);
      await waitForLock(db, '%DELETE%FROM%"offers"%');
      match = take(o, f.id);
      // Match only confirmMatch; the pending DELETE also has an orders subquery.
      await waitForLock(db, '%SELECT id, client_id, status, expires_at%FROM orders%FOR UPDATE%');
    }, { timeout: 12000 });
    assert.equal((await remove).s, 200);
    assert.equal((await match).s, 404);
    const row = await state(o);
    assert.equal(row.status, 'OPEN');
    assert.equal(row.selectedOfferId, null);
    assert.equal(row.offers.length, 0);
  }

  const reviewMaster = m[0].user.masterProfile.id;
  let reviewFailures = 0;
  for (let i = 1; i <= rounds; i++) {
    const full = await order('2A limit ' + i);
    const bids = await Promise.all(same.map(u => bid(full, u)));
    assert.equal(bids.filter(r => r.s === 201).length, 5);
    assert.equal(bids.filter(r => r.s === 409 && r.code === 'MAX_OFFERS_REACHED').length, 1);
    const five = await state(full);
    assert.equal(five.offers.length, 5);
    const picks = await Promise.all(five.offers.slice(0, 2).map(x => take(full, x.id)));
    assert.deepEqual(picks.map(r => r.s).sort(), [200, 409]);
    const picked = await state(full);
    exactlyOneWinner(picked);
    assert.equal(picked.offers.filter(x => x.status === 'REJECTED').length, 4);

    const clash = await order('2A tanlov ' + i);
    const target = await offerFor(clash, winner);
    const pair = await race(db, 'withdraw', target.id,
      () => take(clash, target.id), () => withdraw(winner, target.id));
    assert.deepEqual(pair.map(r => r.s), [200, 409]);
    const matched = await state(clash);
    exactlyOneWinner(matched);
    assert.equal(matched.selectedOfferId, target.id);
    assert.equal(matched.offers.length, 1);

    const reverse = await order('2A qaytarish ' + i);
    await withdrawFirst(reverse, await offerFor(reverse, winner));

    // Exercise I06 and I09 together, including a rejected offer after unblocking.
    const location = await order('2A joylashuv ' + i, coords);
    privateFieldsHidden((await feed(winner)).find(x => x.id === location.id));
    const old = await offerFor(location, winner);
    privateFieldsHidden(await detail(location, winner));
    await verify(2, 'BLOCKED', 'Sinov');
    await checkDenied(location, old);
    privateFieldsHidden(await detail(location, winner));
    privateFieldsHidden(await detail(clash, winner));
    privateFieldsHidden(await fromHistory(winner, clash));
    await verify(2, 'APPROVED');
    await toggle(2, true);
    const selected = await offerFor(location, other);
    assert.equal((await take(location, selected.id)).s, 200);
    assert.equal((await state(location)).selectedOfferId, selected.id);
    privateFieldsHidden(await detail(location, winner));
    visible(await detail(location, other));

    // Repeat I10 unchanged in intent, accounting for previous rounds' real reviews.
    const work = [];
    for (const client of [a, b]) {
      const job = await order('2A reyting ' + i, {}, client);
      const quote = await offerFor(job, m[0]);
      assert.equal((await take(job, quote.id, client)).s, 200);
      assert.equal((await close(job, 'COMPLETED', client)).s, 200);
      work.push(job);
    }
    const reviews = await race(db, 'review', reviewMaster,
      () => review(work[0], 1), () => review(work[1], 3, b));
    assert.deepEqual(reviews.map(r => r.s), [201, 201]);
    const real = await db.review.aggregate({
      where: { masterId: reviewMaster }, _avg: { rating: true }, _count: { _all: true }
    });
    const saved = await db.masterProfile.findUniqueOrThrow({ where: { id: reviewMaster } });
    assert.equal(real._count._all, 3 + i * 2);
    const correct = saved.ratingCount === real._count._all &&
      Number(saved.ratingAvg) === Number(real._avg.rating.toFixed(2));
    if (!correct) reviewFailures++;
    console.log('ROUND', i, 'I03 I04 I05 reverse I06 I09 PASS; I10', correct ? 'PASS' : 'FAIL',
      'reviews actual/stored', real._count._all, saved.ratingCount);
  }
  const [integrity] = await db.$queryRaw`
    SELECT count(*)::int AS total, count(*) FILTER (WHERE
      (SELECT count(*) FROM offers f WHERE f.order_id = o.id AND f.status = 'ACCEPTED') <> 1
      OR NOT EXISTS (SELECT 1 FROM offers f WHERE f.id = o.selected_offer_id
        AND f.order_id = o.id AND f.status = 'ACCEPTED')
    )::int AS invalid FROM orders o WHERE o.status = 'MATCHED'`;
  assert.ok(integrity.total >= rounds * 3);
  assert.equal(integrity.invalid, 0);
  console.log('MATCHED', integrity.total, 'invalid', integrity.invalid);
  pass('R09');
  console.log('STAGE2A rounds', rounds, 'I10 failures', reviewFailures);
  if (reviewFailures) process.exitCode = 1;
};
