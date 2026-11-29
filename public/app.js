import { createOpenMeteo } from '/shared/open-meteo.js';
import { api } from './api.js';
import { renderAir, renderAnswer, renderPlan } from './render.js';

const $ = (id) => document.getElementById(id);
const RESULT_IDS = ['air', 'profile-panel', 'plan-panel', 'ask-panel'];
const openMeteo = createOpenMeteo();
let selectedPlace = null;
let lastRequest = null;

function setStatus(id, message = '', isError = false) {
  $(id).textContent = message;
  $(id).classList.toggle('error', isError);
}

/** Browsers check minlength only after typing, so the length is checked here too. */
function getFieldError(field) {
  if (!field.willValidate) return '';
  if (!field.checkValidity()) return field.validationMessage;
  return field.minLength > 0 && field.value.length < field.minLength
    ? `Please enter at least ${field.minLength} characters.`
    : '';
}

/** Show the first problem and move keyboard focus to that field. */
function validate(form, statusId) {
  const fields = [...form.elements];
  for (const field of fields) {
    field.removeAttribute('aria-invalid');
    if (field.matches('textarea, #place')) field.value = field.value.trim();
  }
  const invalid = fields.find(getFieldError);
  if (!invalid) return true;
  invalid.setAttribute('aria-invalid', 'true');
  setStatus(statusId, getFieldError(invalid), true);
  invalid.focus();
  return false;
}

/** Block repeat clicks while a request is running, and always show errors. */
async function run(form, statusId, message, task) {
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  form.setAttribute('aria-busy', 'true');
  setStatus(statusId, message);
  try {
    await task();
  } catch (error) {
    setStatus(statusId, error.message, true);
  } finally {
    button.disabled = false;
    form.removeAttribute('aria-busy');
  }
}

function readProfile(form) {
  const data = new FormData(form);
  return {
    household: data.getAll('household'),
    commute: data.get('commute'),
    distanceKm: Number(data.get('distanceKm')),
    daysPerWeek: Number(data.get('daysPerWeek')),
    home: data.get('home'),
    cooking: data.get('cooking'),
    purifier: data.has('purifier'),
    budget: data.get('budget'),
    routine: data.get('routine'),
    language: data.get('language'),
  };
}

/** Send only what the server needs. Coordinates never reach it. */
function pickReadings({ observedAt, current, average24h, cleanestHour }) {
  return { observedAt, current, average24h, cleanestHour };
}

function resetResults() {
  selectedPlace = null;
  lastRequest = null;
  $('place-results').replaceChildren();
  for (const id of RESULT_IDS) $(id).hidden = true;
}

function setChoicesDisabled(disabled) {
  for (const choice of $('place-results').children) choice.disabled = disabled;
}

async function choosePlace(place) {
  setChoicesDisabled(true);
  await run($('place-form'), 'place-status', `Checking the air in ${place.label}…`, async () => {
    const data = await openMeteo.getAir(place);
    selectedPlace = { label: place.label, air: pickReadings(data) };
    renderAir($('air'), place.label, data);
    $('place-results').replaceChildren();
    $('profile-panel').hidden = false;
    setStatus('place-status', `Air estimate ready for ${place.label}.`);
    $('place').focus();
  });
  setChoicesDisabled(false);
}

function createPlaceButton(place) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = place.label;
  button.addEventListener('click', () => choosePlace(place));
  return button;
}

$('place-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  resetResults();
  if (!validate(form, 'place-status')) return;
  run(form, 'place-status', 'Searching…', async () => {
    const places = await openMeteo.searchPlaces($('place').value);
    if (!places.length) throw new Error('No matching place found. Check the spelling or try a nearby city.');
    $('place-results').replaceChildren(...places.map(createPlaceButton));
    setStatus('place-status', 'Choose your place:');
  });
});

$('profile-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!selectedPlace || !validate(form, 'profile-status')) return;
  const place = selectedPlace;
  const request = { place: place.label, air: place.air, profile: readProfile(form) };
  run(form, 'profile-status', 'Gemini is creating your plan. This can take up to 45 seconds…', async () => {
    const result = await api('/api/plan', request);
    // Ignore an old plan if the visitor changed the place while waiting.
    if (selectedPlace !== place) return setStatus('profile-status');
    lastRequest = request;
    renderPlan($('plan'), result, request.profile.language);
    $('answer').replaceChildren();
    setStatus('ask-status');
    $('plan-panel').hidden = false;
    $('ask-panel').hidden = false;
    setStatus('profile-status', 'Your plan is ready.');
    return $('plan-title').focus();
  });
});

$('ask-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!lastRequest || !validate(form, 'ask-status')) return;
  const request = lastRequest;
  run(form, 'ask-status', 'Gemini is thinking…', async () => {
    const result = await api('/api/ask', { ...request, question: $('question').value });
    // Ignore an old answer if a newer plan replaced this one.
    if (lastRequest !== request) return;
    renderAnswer($('answer'), result, request.profile.language);
    setStatus('ask-status', 'Answer ready.');
  });
});
