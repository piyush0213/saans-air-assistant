import { estimateAqi } from './aqi.js';
import { findCleanestHour } from './outdoor-window.js';
import { TtlCache } from './cache.js';
import { AppError } from './errors.js';
import { fetchJson } from './http.js';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const HOURS_PER_DAY = 24;

const average = (values) => {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
};
const roundToTenth = (value) => (Number.isFinite(value) ? Math.round(value * 10) / 10 : null);

/** Retry once after a lost connection or timeout, but never when the service asks us to slow down. */
async function fetchWithRetry(url, options) {
  try {
    return await fetchJson(url, options);
  } catch (error) {
    if (error.code !== 'UPSTREAM_UNAVAILABLE') throw error;
    return fetchJson(url, options);
  }
}

/** Turn the provider's hourly arrays into the small object that the app needs. */
export function summariseAir({ current, hourly }) {
  if (!current?.time || ![hourly?.time, hourly?.pm2_5, hourly?.pm10].every(Array.isArray)) {
    throw new AppError(502, 'AIR_DATA_INVALID', 'Air-quality data is incomplete for this place.');
  }
  const nowIndex = hourly.time.indexOf(`${current.time.slice(0, 13)}:00`);
  if (nowIndex < 0) {
    throw new AppError(502, 'AIR_DATA_INVALID', 'Air-quality data is out of date for this place.');
  }

  const start = Math.max(0, nowIndex - HOURS_PER_DAY + 1);
  const pm25Average = average(hourly.pm2_5.slice(start, nowIndex + 1));
  const pm10Average = average(hourly.pm10.slice(start, nowIndex + 1));
  const aqi = estimateAqi({ pm25: pm25Average, pm10: pm10Average });
  if (!aqi) throw new AppError(502, 'AIR_DATA_MISSING', 'No particle data is available for this place.');

  const forecastStart = nowIndex + 1;
  const forecast = hourly.time
    .slice(forecastStart, forecastStart + HOURS_PER_DAY)
    .map((time, offset) => ({ time, pm25: hourly.pm2_5[forecastStart + offset] }));

  return {
    observedAt: current.time,
    aqi,
    current: {
      pm25: roundToTenth(current.pm2_5),
      pm10: roundToTenth(current.pm10),
      no2: roundToTenth(current.nitrogen_dioxide),
      ozone: roundToTenth(current.ozone),
    },
    average24h: { pm25: roundToTenth(pm25Average), pm10: roundToTenth(pm10Average) },
    cleanestHour: findCleanestHour(forecast),
    source: 'Open-Meteo (CAMS model estimate)',
  };
}

/**
 * Create the place and air-data service, with caches that limit repeat requests.
 * It runs in the visitor's browser: hosts that share one address between many apps
 * can quickly reach Open-Meteo's request limit.
 */
export function createOpenMeteo({ fetchImpl = fetch } = {}) {
  const places = new TtlCache({ ttlMs: 24 * 60 * 60 * 1000 });
  const air = new TtlCache({ ttlMs: 15 * 60 * 1000 });

  return {
    searchPlaces(query) {
      return places.getOrLoad(query.toLowerCase(), async () => {
        const params = new URLSearchParams({ name: query, count: '5', language: 'en', format: 'json' });
        const data = await fetchWithRetry(`${GEOCODING_URL}?${params}`, { fetchImpl, service: 'Place search' });
        return (data.results ?? []).map(({ name, admin1, country, latitude, longitude }) => ({
          label: [name, admin1, country].filter(Boolean).join(', '),
          lat: latitude,
          lon: longitude,
        }));
      });
    },

    getAir({ lat, lon }) {
      // About 1 km precision is enough for the model grid and avoids sending an exact position.
      const [latitude, longitude] = [lat.toFixed(2), lon.toFixed(2)];
      return air.getOrLoad(`${latitude},${longitude}`, async () => {
        const params = new URLSearchParams({
          latitude,
          longitude,
          current: 'pm2_5,pm10,nitrogen_dioxide,ozone',
          hourly: 'pm2_5,pm10',
          past_days: '1',
          forecast_days: '2',
          timezone: 'auto',
        });
        return summariseAir(await fetchWithRetry(`${AIR_URL}?${params}`, { fetchImpl, service: 'Air-quality data' }));
      });
    },
  };
}
