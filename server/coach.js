/**
 * Turns a check into a question for Gemini. Facts are picked by where the person is on the
 * yatra, and Gemini may use only those. It answers in steps the yatri on screen can act out.
 */

import { FACTS } from './facts.js';
import { askGemini } from './gemini.js';

const LANGUAGES = {
  doi: 'Dogri, as spoken in Jammu, in Devanagari script',
  hi: 'simple spoken Hindi, in Devanagari script',
  en: 'simple English',
};

const TRIPS = {
  planning:
    'They are away from Katra and planning the yatra. Help them get ready before they travel. Do not tell them to stop climbing, because they have not started.',
  katra: 'They are in Katra and about to start the climb. Help them start rested and prepared.',
  climb: 'They are on the mountain and have just stopped. Tell them how to rest right now.',
};

const ACTIONS = {
  sit: 'sits on a bench',
  breathe: 'breathes slowly, with a circle that grows for 5 counts and shrinks for 5 counts',
  drink: 'drinks water',
  lie_down: 'lies down with the legs raised, for someone who feels faint or dizzy',
  walk: 'walks, for practice before the yatra. Never use it on the mountain',
  talk: 'stands and explains, for anything else',
  get_help: 'holds up a phone to call for help',
};

const SHAPE = {
  type: 'object',
  properties: {
    steps: {
      type: 'array',
      minItems: 1,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: Object.keys(ACTIONS) },
          say: { type: 'string' },
        },
        required: ['action', 'say'],
      },
    },
    fact: { type: 'integer', description: 'The number of the fact you used most.' },
  },
  required: ['steps', 'fact'],
};

const HALF_AND_HALF = /[\u0900-\u097F][a-z]|[a-z][\u0900-\u097F]/i; // one word in two scripts is garbled

export async function askCoach({ trip, pulse, breaths, tiredness, language, chat }) {
  const facts = FACTS.filter((fact) => !fact.trip || fact.trip === trip);
  const { steps, fact, model } = await askGemini({
    instructions: writeInstructions(trip, language, facts),
    messages: [
      { role: 'user', text: describe({ pulse, breaths, tiredness }) },
      ...chat.slice(-8).map(({ role, text }) => ({ role: role === 'model' ? 'model' : 'user', text })),
    ],
    shape: SHAPE,
    isUsable: ({ steps, fact }) =>
      steps?.length > 0 &&
      steps.every(({ action, say }) => action in ACTIONS && say && !HALF_AND_HALF.test(say)) &&
      Boolean(facts[fact - 1]),
  });
  const { source, link } = facts[fact - 1];
  return { steps, model, source: { name: source, link } };
}

function describe({ pulse, breaths, tiredness }) {
  return [
    `Pulse: ${Number(pulse)} beats a minute.`,
    breaths && `Breathing: ${Number(breaths)} breaths a minute.`,
    `Tiredness: ${Number(tiredness)} out of 5.`,
    'What should I do now?',
  ]
    .filter(Boolean)
    .join(' ');
}

function writeInstructions(trip, language, facts) {
  if (!TRIPS[trip] || !LANGUAGES[language]) throw new Error('Unknown trip or language.');
  return `You are the voice of Dhadkan, a guide for pilgrims going to the Vaishno Devi shrine in Jammu.
You speak to one person through an animated pilgrim on the screen. A camera has just measured their pulse and breathing.
${TRIPS[trip]}

Answer in 2 or 3 steps, or 1 if that is enough. In each step:
- "action" is what the animated pilgrim does while you speak:
${Object.entries(ACTIONS).map(([name, meaning]) => `    ${name}: ${meaning}`).join('\n')}
- "say" is one short sentence of at most 14 words, said aloud to the person in ${LANGUAGES[language]}. Be warm and respectful, and use everyday words. Do not repeat their numbers.

The more tired they are, the more you talk about rest. If they ask something, answer that first.
Use only the facts below. If the facts do not answer the question, say you do not know and that the medical post can help.
For chest pain, passing out or trouble breathing, the first action is get_help.
Never name an illness or a medicine. Never say they are healthy, fit or safe. Never say it is fine to start or to keep climbing: if they ask, say that you cannot tell and that they should rest and ask the medical post.

Facts:
${facts.map(({ text }, i) => `${i + 1}. ${text}`).join('\n')}`;
}
