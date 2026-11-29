/**
 * Particle-only estimate that uses India's CPCB National AQI breakpoints.
 * Each row is [concentration low, concentration high, index low, index high] in µg/m³.
 * The top band has no official upper limit, so values there are capped at 500.
 */
const BREAKPOINTS = {
  pm25: [[0, 30, 0, 50], [30, 60, 50, 100], [60, 90, 100, 200], [90, 120, 200, 300], [120, 250, 300, 400], [250, 380, 400, 500]],
  pm10: [[0, 50, 0, 50], [50, 100, 50, 100], [100, 250, 100, 200], [250, 350, 200, 300], [350, 430, 300, 400], [430, 510, 400, 500]],
};

const CATEGORIES = [
  { max: 50, name: 'Good', tone: 'good' },
  { max: 100, name: 'Satisfactory', tone: 'fair' },
  { max: 200, name: 'Moderate', tone: 'moderate' },
  { max: 300, name: 'Poor', tone: 'poor' },
  { max: 400, name: 'Very poor', tone: 'very-poor' },
  { max: 500, name: 'Severe', tone: 'severe' },
];

/** Convert one 24-hour average concentration to a sub-index. */
export function subIndex(pollutant, concentration) {
  if (!Number.isFinite(concentration) || concentration < 0) return null;
  const row = BREAKPOINTS[pollutant].find(([, high]) => concentration <= high);
  if (!row) return 500;
  const [low, high, indexLow, indexHigh] = row;
  return Math.round(indexLow + ((concentration - low) / (high - low)) * (indexHigh - indexLow));
}

/** The overall estimate is the worse of the two particle sub-indices. */
export function estimateAqi({ pm25, pm10 }) {
  const candidates = [
    { pollutant: 'PM2.5', value: subIndex('pm25', pm25) },
    { pollutant: 'PM10', value: subIndex('pm10', pm10) },
  ].filter(({ value }) => value !== null);
  if (candidates.length === 0) return null;

  const worst = candidates.reduce((a, b) => (b.value > a.value ? b : a));
  const category = CATEGORIES.find(({ max }) => worst.value <= max);
  return { value: worst.value, mainPollutant: worst.pollutant, category: category.name, tone: category.tone };
}
