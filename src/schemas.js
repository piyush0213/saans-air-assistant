import { z } from 'zod';

export const profileSchema = z.strictObject({
  household: z.array(z.enum(['children', 'older-adults', 'pregnancy', 'asthma', 'heart-condition'])).max(5),
  commute: z.enum(['car', 'motorbike', 'bus', 'metro', 'cycle', 'walk', 'none']),
  distanceKm: z.number().min(0).max(200),
  daysPerWeek: z.number().int().min(0).max(7),
  home: z.enum(['apartment', 'house', 'shared-room']),
  cooking: z.enum(['lpg', 'electric', 'solid-fuel']),
  purifier: z.boolean(),
  budget: z.enum(['free', 'low', 'flexible']),
  routine: z.string().trim().min(10, 'Describe your day in at least 10 characters.').max(600),
  language: z.enum(['English', 'Hindi', 'Punjabi']),
});

const concentration = z.number().min(0).max(5000);
const optionalConcentration = concentration.nullable();
const localTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

/** Readings come from the visitor's browser, so only plausible numbers and times are accepted. */
export const airSchema = z.strictObject({
  observedAt: localTime,
  current: z.strictObject({
    pm25: optionalConcentration,
    pm10: optionalConcentration,
    no2: optionalConcentration,
    ozone: optionalConcentration,
  }),
  average24h: z.strictObject({ pm25: optionalConcentration, pm10: optionalConcentration })
    .refine(({ pm25, pm10 }) => pm25 !== null || pm10 !== null, 'A PM2.5 or PM10 average is required.'),
  cleanestHour: z.strictObject({ time: localTime, pm25: concentration }).nullable(),
});

const requestFields = {
  place: z.string().trim().min(2).max(120),
  air: airSchema,
  profile: profileSchema,
};

export const planRequestSchema = z.strictObject(requestFields);
export const askRequestSchema = z.strictObject({
  ...requestFields,
  question: z.string().trim().min(3, 'Ask a question of at least 3 characters.').max(400),
});

const text = z.string().min(1).max(1200);
const action = z.object({ action: text, why: text, impact: text });

/** Gemini's output is untrusted too: it must match this shape before it is shown. */
export const planSchema = z.object({
  summary: text,
  routine: z.array(action.extend({ time: text })).min(3).max(6),
  indoorHacks: z.array(action.extend({ cost: text })).min(3).max(5),
  alternatives: z.array(action.extend({ insteadOf: text })).min(2).max(4),
  whenToSeekHelp: text,
});
export const answerSchema = z.object({ answer: z.string().min(1).max(3000), impact: text });
