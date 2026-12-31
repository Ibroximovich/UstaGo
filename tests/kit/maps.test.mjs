import test from 'node:test';
import assert from 'node:assert/strict';
import { yandexMaps } from '../../front/src/utils/yandexMaps.ts';

test('Yandex Maps pin uses longitude first, route uses latitude first', () => {
  const {pin,route} = yandexMaps(41.31,69.28);
  assert.equal(pin,'https://yandex.uz/maps/?ll=69.28,41.31&z=17&pt=69.28,41.31,pm2rdm');
  assert.equal(route,'https://yandex.uz/maps/?rtext=~41.31,69.28&rtt=auto');
});
test('Zero and both geographic boundaries are valid', () => {
  for (const [lat,lon] of [[0,0],[90,-180],[-90,180]]) assert(yandexMaps(lat,lon));
});
test('Reject missing, nonnumeric, non-finite and out of range values', () => {
  for (const bad of [null,undefined,'',' ',false,{},[],NaN,Infinity,-Infinity,'41.31']) {
    assert.equal(yandexMaps(bad,69),null);
    assert.equal(yandexMaps(41,bad),null);
  }
  for (const sign of [-1,1]) {
    assert.equal(yandexMaps(sign*90.01,0),null);
    assert.equal(yandexMaps(0,sign*180.01),null);
  }
});
