import { telegramLaunch } from './telegram';

export interface LocationFix {
  locationLat: number;
  locationLng: number;
}

// Call only in response to an explicit tap. No watchers, polling or local storage.
export function requestLocation(): Promise<LocationFix | null> {
  return new Promise(resolve => {
    let done = false;
    const timer = window.setTimeout(() => finish(null), 15000);
    function finish(point: { latitude: number; longitude: number } | null) {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      if (!point || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
          Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) {
        resolve(null);
        return;
      }
      resolve({ locationLat: point.latitude, locationLng: point.longitude });
    }

    try {
      if (telegramLaunch) {
        const manager = window.Telegram?.WebApp?.LocationManager;
        if (!manager) return finish(null);
        const read = () => {
          if (done) return;
          try {
            if (manager.isLocationAvailable) manager.getLocation(finish);
            else finish(null);
          } catch { finish(null); }
        };
        if (manager.isInited) read();
        else manager.init(read);
      } else if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          position => finish(position.coords), () => finish(null),
          { timeout: 12000, maximumAge: 0, enableHighAccuracy: true },
        );
      } else finish(null);
    } catch { finish(null); }
  });
}
