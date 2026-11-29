/**
 * Illustrative kg CO2e per passenger-km: rounded assumptions used only for comparison.
 * They are not India-specific, so the interface always calls the result an estimate.
 */
export const EMISSION_FACTORS = Object.freeze({
  car: 0.17, motorbike: 0.11, bus: 0.1, metro: 0.03, cycle: 0, walk: 0, none: 0,
});

const roundToTenth = (value) => Math.round(value * 10) / 10;

/** Compare the current weekly commute with lower-emission ways to travel the same distance. */
export function compareCommute({ commute, distanceKm, daysPerWeek }) {
  const weeklyKm = commute === 'none' ? 0 : distanceKm * 2 * daysPerWeek;
  const currentKg = roundToTenth(weeklyKm * EMISSION_FACTORS[commute]);
  const alternatives = weeklyKm === 0 ? [] : ['bus', 'metro']
    .filter((mode) => EMISSION_FACTORS[mode] < EMISSION_FACTORS[commute])
    .map((mode) => {
      const weeklyKg = roundToTenth(weeklyKm * EMISSION_FACTORS[mode]);
      return { mode, weeklyKg, savedKg: roundToTenth(currentKg - weeklyKg) };
    });
  return { weeklyKm: roundToTenth(weeklyKm), currentKg, alternatives };
}
