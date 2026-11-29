const FIRST_HOUR = 6;
const LAST_HOUR = 21;

/**
 * Find the daytime hour with the lowest forecast PM2.5.
 * "Lowest" is relative: it does not mean that the air is safe.
 */
export function findCleanestHour(hours) {
  return hours
    .filter(({ time, pm25 }) => {
      const hour = Number(time.slice(11, 13));
      return Number.isFinite(pm25) && hour >= FIRST_HOUR && hour <= LAST_HOUR;
    })
    .reduce((best, hour) => (!best || hour.pm25 < best.pm25 ? hour : best), null);
}
