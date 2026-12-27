/**
 * Talks and listens, using what is built into the browser. In Chrome both come from Google.
 * There is no Dogri voice yet, so Hindi stands in for Dogri. The script is the same.
 */

const VOICE_LANGUAGE = { doi: 'hi', hi: 'hi', en: 'en' };
const LISTEN_LANGUAGE = { doi: 'hi-IN', hi: 'hi-IN', en: 'en-IN' };
const REPEAT_GAP = 6000; // ms before the same line may be said again
const START_WAIT = 3000; // ms a voice may take to start

const speech = window.speechSynthesis;
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
let last = { text: '', at: -Infinity };
let turn = 0; // goes up with every line and every stop, so an older line knows to give up
let started = Promise.resolve(); // resolves once the last line can be heard

speech?.getVoices(); // the first call only starts loading the list

/** Says a line. Resolves when it has been said, or after time to read it if there is no voice. */
export async function speak(text, language) {
  if (text === last.text && performance.now() - last.at < REPEAT_GAP) return;
  last = { text, at: performance.now() };

  const mine = ++turn;
  await silence();
  if (mine !== turn) return;

  const readingTime = 1500 + text.length * 60;
  const voice = findVoice(VOICE_LANGUAGE[language]);
  if (!voice) return wait(readingTime);

  const line = new SpeechSynthesisUtterance(text);
  line.voice = voice;
  line.lang = voice.lang;
  const heard = new Promise((resolve) => (line.onstart = resolve));
  const finished = new Promise((resolve) => (line.onend = line.onerror = resolve));
  started = Promise.race([heard, finished, wait(START_WAIT)]);
  speech.speak(line);
  await Promise.race([finished, wait(readingTime * 2)]); // some voices never report that they finished
}

/** Resolves when it is quiet. */
export function stopSpeaking() {
  turn += 1;
  return silence();
}

/** Chrome says a whole line if it is cancelled before it starts, so this waits for the start. */
async function silence() {
  await started;
  speech?.cancel();
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Prefers Google's voice, which needs internet. Offline, uses one stored on the device. */
function findVoice(language) {
  const voices = (speech?.getVoices() ?? []).filter(
    (voice) => voice.lang.startsWith(language) && (navigator.onLine || voice.localService),
  );
  return voices.find((voice) => voice.name.startsWith('Google')) ?? voices[0];
}

export const canListen = Boolean(Recognition);

/** Listens to one sentence and resolves with it. `showWords` gets the words as they are heard. */
export function listen(language, showWords) {
  const recognition = new Recognition();
  recognition.lang = LISTEN_LANGUAGE[language];
  recognition.interimResults = true;
  return new Promise((resolve, reject) => {
    let heard = '';
    recognition.onresult = ({ results }) => {
      heard = Array.from(results, ([best]) => best.transcript).join(' ');
      showWords(heard);
    };
    recognition.onerror = ({ error }) => reject(new Error(error));
    recognition.onend = () => resolve(heard);
    recognition.start();
  });
}
