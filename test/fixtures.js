export const profile = Object.freeze({
  household: ['children', 'asthma'],
  commute: 'car',
  distanceKm: 10,
  daysPerWeek: 5,
  home: 'apartment',
  cooking: 'lpg',
  purifier: false,
  budget: 'low',
  routine: 'School run at 7:30, office until 18:00, then cooking dinner.',
  language: 'English',
});

export const readings = Object.freeze({
  observedAt: '2026-11-29T22:00',
  aqi: { value: 320, category: 'Very poor', mainPollutant: 'PM2.5', tone: 'very-poor' },
  current: { pm25: 150, pm10: 220, no2: 40, ozone: 20 },
  average24h: { pm25: 146, pm10: 210 },
  cleanestHour: { time: '2026-11-30T14:00', pm25: 90 },
  source: 'Test data',
});

const action = { action: 'Do this', why: 'It fits', impact: 'Less exposure' };
const repeat = (count, value) => Array.from({ length: count }, () => value);

export const plan = Object.freeze({
  summary: 'A short plan.',
  routine: repeat(3, { ...action, time: '07:00' }),
  indoorHacks: repeat(3, { ...action, cost: 'Free' }),
  alternatives: repeat(2, { ...action, insteadOf: 'Driving' }),
  whenToSeekHelp: 'Get urgent help for breathing trouble.',
});

export const request = Object.freeze({ place: 'Delhi, India', lat: 28.65, lon: 77.23, profile });

export const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });
