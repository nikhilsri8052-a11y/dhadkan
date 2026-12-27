/** Asks Gemini. If a model is busy, slow or out of quota, the next one joins in. */

import { setTimeout as pause } from 'node:timers/promises';

const API = 'https://generativelanguage.googleapis.com/v1beta/models';
const HEAD_START = 2500; // ms a model gets before the next one is asked as well
const LONGEST_WAIT = 14000; // ms

// Each model has its own free daily limit. The first three answered in 1 to 4 seconds when tested,
// and the first writes the best Dogri. The newest were too busy to answer, so they are backups.
const MODELS = [
  { name: 'gemini-3-flash-preview', thinking: 'minimal' },
  { name: 'gemini-3.1-flash-lite', thinking: 'minimal' },
  { name: 'gemini-3.5-flash-lite', thinking: 'low' },
  { name: 'gemini-3.8-flash', thinking: 'low' },
  { name: 'gemini-4-hydrogen', thinking: 'low' },
  { name: 'gemini-helium', thinking: 'minimal' },
  { name: 'gemini-3.7-flash', thinking: 'low' },
  { name: 'gemini-3.6-flash', thinking: 'minimal' },
  { name: 'gemini-3.5-flash', thinking: 'minimal' },
];
const TEMPERATURE = 0.2; // higher values sometimes gave garbled Hindi

/**
 * Returns the first usable answer, as an object in the given `shape` (a JSON schema),
 * with the name of the model that gave it.
 */
export async function askGemini({ instructions, messages, shape, isUsable }) {
  const finished = new AbortController();
  const signal = AbortSignal.any([finished.signal, AbortSignal.timeout(LONGEST_WAIT)]);
  const body = { instructions, messages, shape };
  const answers = [];
  try {
    for (const model of MODELS) {
      const answer = askModel(model, body, signal).then((reply) => {
        if (!isUsable(reply)) throw new Error('the answer was not usable');
        return reply;
      });
      answer.catch((error) => finished.signal.aborted || console.warn(`${model.name}: ${error.message}`));
      answers.push(answer);
      const first = await Promise.race([
        Promise.any(answers).catch(() => null),
        answer.catch(() => null), // it failed, so ask the next one at once
        pause(HEAD_START),
      ]);
      if (first) return first;
    }
    return await Promise.any(answers);
  } finally {
    finished.abort();
  }
}

async function askModel({ name, thinking }, { instructions, messages, shape }, signal) {
  const response = await fetch(`${API}/${name}:generateContent`, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instructions }] },
      contents: messages.map(({ role, text }) => ({ role, parts: [{ text }] })),
      generationConfig: {
        temperature: TEMPERATURE,
        responseMimeType: 'application/json',
        responseJsonSchema: shape,
        thinkingConfig: { thinkingLevel: thinking },
      },
    }),
  });
  const reply = await response.json();
  if (!response.ok) throw new Error(`${response.status} ${reply.error?.status}`);
  const text = reply.candidates[0].content.parts
    .filter((part) => !part.thought)
    .map((part) => part.text)
    .join('');
  return { ...JSON.parse(text), model: name };
}
