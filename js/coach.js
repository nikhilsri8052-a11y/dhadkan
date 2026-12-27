/**
 * The yatri on the screen, who shows and says what to do.
 * Gemini sends steps of { action, say }: the action moves the yatri, and the words are spoken.
 * If help is urgent, or Gemini cannot answer, the saved steps in text.js are used instead.
 */

import { TEXT } from './text.js';
import { speak, stopSpeaking } from './voice.js';

const LONGEST_WAIT = 15000; // ms

// Chest pain, trouble breathing or passing out, in English, Hindi and Dogri. These never wait for Gemini.
const URGENT =
  /chest|heart attack|(can.?t|cannot|not|trouble|hard to) breath|unconscious|pass(ed)? out|collaps|सीन[ेा]|छाती|बेहोश|दम घुट|दिल का दौरा|(स[ाँं]+स|साह्?) (नहीं|नेईं|लेने|लैने|की तकलीफ|दी तकलीफ)/i;

const INTRO = [
  ['walk', 4],
  ['sit', 3],
  ['breathe', 10],
  ['drink', 4],
];

const $ = (id) => document.getElementById(id);
let runNumber = 0; // tells old advice to stop when new advice starts

/** On the first screen the yatri climbs, rests, breathes and drinks, over and over. */
export async function playIntro() {
  const run = ++runNumber;
  for (let i = 0; run === runNumber; i = (i + 1) % INTRO.length) {
    const [action, seconds] = INTRO[i];
    $('scene').dataset.action = action;
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  }
}

/** Gets advice for this person and acts it out, once `opening` (what is being said now) is over. */
export async function advise(person, language, opening) {
  const run = ++runNumber;
  const words = TEXT[language];
  $('scene').classList.add('thinking');
  $('speech').textContent = words.thinking;
  showSource('');

  const isUrgent = URGENT.test(person.said);
  const advice = isUrgent ? null : await askGemini(person, language);
  await opening;
  if (run !== runNumber) return;

  const steps = advice?.steps ?? words.saved[isUrgent ? 'urgent' : person.trip];
  person.chat.push({ role: 'model', text: steps.map(({ say }) => say).join(' ') });
  $('scene').classList.remove('thinking');
  if (advice) showSource(words.source.replace('{n}', advice.source.name), advice.source.link);
  else showSource(words.savedSource);

  for (const { action, say } of steps) {
    $('scene').dataset.action = action;
    $('speech').textContent = say;
    await speak(say, language);
    if (run !== runNumber) return;
  }
}

/** Resolves when the voice is quiet. */
export function stopAdvice() {
  runNumber++;
  $('scene').classList.remove('thinking');
  return stopSpeaking();
}

/** Resolves with null when there is no internet, no server or no good answer. */
async function askGemini({ trip, pulse, breaths, tiredness, chat }, language) {
  try {
    const response = await fetch('api/coach', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ trip, pulse, breaths, tiredness, chat, language }),
      signal: AbortSignal.timeout(LONGEST_WAIT),
    });
    if (!response.ok) throw new Error(`The server answered ${response.status}.`);
    return await response.json();
  } catch (error) {
    console.warn('No answer from Gemini.', error.message);
    return null;
  }
}

function showSource(text, link) {
  $('source').textContent = text;
  if (link) $('source').href = link;
  else $('source').removeAttribute('href');
}
