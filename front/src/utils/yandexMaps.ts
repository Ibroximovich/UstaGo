// The map API and route links use opposite coordinate order.
export function yandexMaps(lat: unknown, lon: unknown) {
  if (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
      typeof lon !== 'number' || !Number.isFinite(lon) || Math.abs(lon) > 180) return null;

  const base = 'https://yandex.uz/maps/?';
  return {
    pin: base + 'll=' + lon + ',' + lat + '&z=17&pt=' + lon + ',' + lat + ',pm2rdm',
    route: base + 'rtext=~' + lat + ',' + lon + '&rtt=auto',
  };
}
