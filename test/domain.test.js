import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { estimateAqi, subIndex } from '../src/domain/aqi.js';
import { compareCommute } from '../src/domain/impact.js';
import { findCleanestHour } from '../src/domain/outdoor-window.js';

describe('AQI estimate', () => {
  const boundaries = [[0, 0], [30, 50], [60, 100], [90, 200], [120, 300], [250, 400], [900, 500]];
  for (const [concentration, expected] of boundaries) {
    it(`maps ${concentration} µg/m³ of PM2.5 to ${expected}`, () => {
      assert.equal(subIndex('pm25', concentration), expected);
    });
  }

  it('interpolates inside a band', () => assert.equal(subIndex('pm10', 175), 150));

  it('rejects missing and negative readings', () => {
    assert.equal(subIndex('pm25', null), null);
    assert.equal(subIndex('pm25', -1), null);
    assert.equal(estimateAqi({ pm25: null, pm10: undefined }), null);
  });

  it('uses the worse pollutant', () => {
    assert.deepEqual(estimateAqi({ pm25: 20, pm10: 300 }), {
      value: 250, mainPollutant: 'PM10', category: 'Poor', tone: 'poor',
    });
  });

  it('still works when one pollutant is missing', () => {
    assert.equal(estimateAqi({ pm25: 45, pm10: null }).category, 'Satisfactory');
  });
});

describe('cleanest hour', () => {
  it('ignores night hours and missing values', () => {
    const hours = [
      { time: '2026-11-30T03:00', pm25: 5 },
      { time: '2026-11-30T08:00', pm25: null },
      { time: '2026-11-30T14:00', pm25: 60 },
      { time: '2026-11-30T16:00', pm25: 80 },
    ];
    assert.equal(findCleanestHour(hours).time, '2026-11-30T14:00');
  });

  it('returns null without usable data', () => assert.equal(findCleanestHour([]), null));
});

describe('commute comparison', () => {
  it('counts both directions and compares lower-emission travel', () => {
    assert.deepEqual(compareCommute({ commute: 'car', distanceKm: 10, daysPerWeek: 5 }), {
      weeklyKm: 100,
      currentKg: 17,
      alternatives: [
        { mode: 'bus', weeklyKg: 10, savedKg: 7 },
        { mode: 'metro', weeklyKg: 3, savedKg: 14 },
      ],
    });
  });

  it('never suggests a higher-emission option', () => {
    assert.deepEqual(compareCommute({ commute: 'walk', distanceKm: 2, daysPerWeek: 5 }).alternatives, []);
  });

  it('returns no travel for people who do not commute', () => {
    assert.deepEqual(compareCommute({ commute: 'none', distanceKm: 5, daysPerWeek: 5 }), {
      weeklyKm: 0, currentKg: 0, alternatives: [],
    });
  });
});
