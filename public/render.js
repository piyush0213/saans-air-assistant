const LANGUAGE_CODES = { English: 'en', Hindi: 'hi', Punjabi: 'pa' };

/** Create an element. Text is never parsed as HTML, so AI or place text cannot add scripts. */
function element(tag, { text, className } = {}, ...children) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function labelled(label, text, className) {
  return element('p', { className }, element('strong', { text: `${label}: ` }), text);
}

const formatReading = (value) => (value === null ? 'No data' : `${value} µg/m³`);

export function renderAir(container, place, { aqi, current, cleanestHour, observedAt, source }) {
  const metrics = element('dl', { className: 'metrics' });
  const rows = [['PM2.5 now', current.pm25], ['PM10 now', current.pm10], ['NO₂ now', current.no2], ['Ozone now', current.ozone]];
  for (const [name, value] of rows) {
    metrics.append(element('div', {}, element('dt', { text: name }), element('dd', { text: formatReading(value) })));
  }

  const card = element('div', { className: `reading ${aqi.tone}` },
    element('h3', { text: place }),
    element('strong', { text: `${aqi.category}: estimated AQI ${aqi.value}` }),
    element('p', { text: `Main particle: ${aqi.mainPollutant}. Based on 24-hour PM2.5 and PM10 averages and India's AQI scale. Not an official AQI reading.` }),
    metrics);
  if (cleanestHour) {
    const { time, pm25 } = cleanestHour;
    card.append(element('p', {
      text: `Lowest forecast daytime PM2.5 in the next 24 hours: ${time.slice(11, 16)} on ${time.slice(0, 10)} (${pm25} µg/m³). This is the lowest, but may still be unhealthy.`,
    }));
  }
  card.append(element('p', { className: 'source', text: `${source}. Local time: ${observedAt.replace('T', ' ')}.` }));
  container.replaceChildren(card);
  container.hidden = false;
}

function createCards(title, items, getTag) {
  const list = element('ul', { className: 'cards' });
  for (const item of items) {
    list.append(element('li', { className: 'card' },
      element('p', { className: 'tag', text: getTag(item) }),
      element('h4', { text: item.action }),
      labelled('Why', item.why),
      labelled('Impact', item.impact, 'impact')));
  }
  return [element('h3', { text: title }), list];
}

function createCommuteSummary({ weeklyKm, currentKg, alternatives }) {
  if (weeklyKm === 0) return [];
  const list = element('ul');
  for (const { mode, weeklyKg, savedKg } of alternatives) {
    list.append(element('li', { text: `By ${mode}: ${weeklyKg} kg CO₂e, about ${savedKg} kg less each week` }));
  }
  return [
    element('h3', { text: 'Your commute in numbers' }),
    element('p', { text: `You travel ${weeklyKm} km a week. Estimated emissions: ${currentKg} kg CO₂e.` }),
    ...(alternatives.length ? [list] : []),
    element('p', {
      className: 'source',
      text: 'Calculated by the app, not by AI. Uses rounded example factors for each passenger, not India-specific data. Assumes the same distance, and routes may not be available.',
    }),
  ];
}

export function renderPlan(container, { plan, commuteImpact }, language) {
  const advice = element('div', {},
    element('p', { text: plan.summary }),
    ...createCards('Low-emission routine', plan.routine, (item) => item.time),
    ...createCards('Indoor air tips', plan.indoorHacks, (item) => item.cost),
    ...createCards('Sustainable alternatives', plan.alternatives, (item) => `Instead of: ${item.insteadOf}`),
    element('h3', { text: 'When to get help' }),
    element('p', { className: 'notice', text: plan.whenToSeekHelp }));
  // Screen readers need this to pronounce Hindi and Punjabi correctly.
  advice.lang = LANGUAGE_CODES[language];
  container.replaceChildren(advice, ...createCommuteSummary(commuteImpact));
}

export function renderAnswer(container, { answer, impact }, language) {
  const card = element('div', { className: 'card' },
    element('p', { text: answer }),
    labelled('Impact', impact, 'impact'));
  card.lang = LANGUAGE_CODES[language];
  container.replaceChildren(card);
}
