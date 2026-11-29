import { z } from 'zod';

const coordinates = {
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
};

export const placeQuerySchema = z.object({ q: z.string().trim().min(2).max(80) });
export const airQuerySchema = z.object(coordinates);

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

const requestFields = {
  place: z.string().trim().min(2).max(120),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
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
