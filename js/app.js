/** Connects the page to the check, the result and the coach. */

import { closeCamera, openCamera, turnOnFlash } from './camera.js';
import { CHECK_SECONDS, Check, LONGEST_CHECK } from './check.js';
import { advise, playIntro, stopAdvice } from './coach.js';
import { loadFaceFinder } from './face-finder.js';
import { findPlace } from './maps.js';
import { guessTiredness, whatsappLink, writeNote } from './result.js';
import { TEXT } from './text.js';
import { canListen, listen, speak } from './voice.js';

const LIVE_UPDATE_GAP = 700; // ms
const SETTLE_SECONDS = 8; // no live numbers before this
const FACE_FINDER_WAIT = 5000; // ms
const REPEAT_GAP = 6000; // ms before the same message is said again

const $ = (id) => document.getElementById(id);
const video = $('video');

let language = localStorage.getItem('language') ?? 'hi';
let mode = 'face';
let message = { key: 'ready' };
let lastSaid = { key: '', at: -Infinity };
let trip = null; // 'planning', 'katra' or 'climb', once we know where the person is
let tripIsChosen = false; // true after they pick it themselves
let place = null; // where they are
let hospitalChat = false; // true when the server can open WhatsApp to the hospital
let check = null; // the check in progress
let result = null; // the last finished check
let runNumber = 0; // tells a stopped start() that it is out of date
let liveTimer = null;

// Without the face finder the oval stays in the middle, and everything still works.
const faceFinder = loadFaceFinder().catch((error) => console.warn('No face finder.', error));

// Add ?debug to the address to see how good the camera signal is.
const debug = location.search === '?debug' ? await import('./debug.js') : null;

// ---- language and messages ----

const words = (key, n) => TEXT[language][key].replace('{n}', n);

function setLanguage(chosen) {
  language = chosen;
  localStorage.setItem('language', chosen);
  document.documentElement.lang = chosen;
  for (const element of document.querySelectorAll('[data-text]')) {
    element.textContent = words(element.dataset.text);
  }
  $('question').placeholder = words('askHint');
  $('mic').ariaLabel = words('talk');
  markPressed('[data-language]', (button) => button.dataset.language === language);
  showMessage(message.key, message.n);
  showResult();
  if (result) getAdvice();
}

function showMessage(key, n) {
  message = { key, n };
  if ($('message').textContent !== words(key, n)) $('message').textContent = words(key, n);
}

/** Shows a message and says it aloud. */
function tell(key) {
  if (message.key === key) return;
  showMessage(key);
  if (lastSaid.key === key && performance.now() - lastSaid.at < REPEAT_GAP) return;
  lastSaid = { key, at: performance.now() };
  speak(words(key), language);
}

/** Changes the words on an element, and keeps them right when the language changes. */
function label(element, key) {
  element.dataset.text = key;
  element.textContent = words(key);
}

function markPressed(selector, isPressed) {
  for (const button of document.querySelectorAll(selector)) {
    button.setAttribute('aria-pressed', isPressed(button));
  }
}

// ---- where the person is ----

/** Frames the page for someone planning at home, about to start in Katra, or on the climb. */
function setTrip(chosen) {
  if (chosen === trip) return;
  trip = chosen;
  label($('lead'), `${trip}Lead`);
  label($('sign'), trip === 'planning' ? 'katra' : 'bhawan');
  markPressed('[data-trip]', (button) => button.dataset.trip === trip);
  if (result) getAdvice();
}

async function updatePlace() {
  label($('place'), 'findingPlace');
  try {
    place = await findPlace();
    if (!tripIsChosen) setTrip(place.trip);
  } catch (error) {
    console.warn('No location.', error.message);
  }
  label($('place'), place ? 'placeAdded' : 'noPlace');
  showResult();
}

// ---- running a check ----

/** Shows one of the three screens: 'home', 'check' or 'result'. */
function showScreen(name) {
  $('stage').dataset.screen = name;
}

function goHome() {
  setMode('face');
  showScreen('home');
  playIntro();
}

/** Gets ready to measure from the face or from a finger. Start is pressed after that. */
function setMode(chosen) {
  stop();
  mode = chosen;
  clearResult();
  $('camera').dataset.mode = mode;
  $('breathing').hidden = mode === 'finger';
  markPressed('[data-mode-choice]', (button) => button.dataset.modeChoice === mode);
  label($('start'), 'start');
  showMessage(mode === 'face' ? 'ready' : 'readyFinger');
  showScreen('check');
}

async function start() {
  const run = ++runNumber;
  clearResult();
  showScreen('check');
  label($('start'), 'stop');
  tell(mode === 'face' ? 'still' : 'coverCamera');

  try {
    const wait = new Promise((resolve) => setTimeout(resolve, FACE_FINDER_WAIT));
    await Promise.all([openCamera(video, mode), Promise.race([faceFinder, wait])]);
  } catch (error) {
    if (run !== runNumber) return;
    stop();
    tell(error.name === 'NotFoundError' ? 'noCamera' : 'blocked');
    return;
  }
  if (run !== runNumber) {
    if (!check) closeCamera(video);
    return;
  }

  if (mode === 'finger' && !(await turnOnFlash(video))) tell('noFlash');
  check = new Check(mode);
  $('camera').classList.add('checking');
  liveTimer = setInterval(updateLive, LIVE_UPDATE_GAP);
  video.requestVideoFrameCallback(readFrame);
  updatePlace();
}

function stop() {
  runNumber++;
  check = null;
  clearInterval(liveTimer);
  closeCamera(video);
  $('camera').classList.remove('checking');
  showProgress(0);
  moveOval(null);
  label($('start'), 'again');
}

function readFrame(now, { captureTime, mediaTime }) {
  if (!check) return;
  check.addFrame(video, (captureTime ?? mediaTime * 1000) / 1000);
  if (check.problem) {
    showReading(check);
    tell(check.problem);
  }
  moveOval(check.ovalPosition(video));
  showProgress(check.seconds / CHECK_SECONDS);
  if (mode === 'finger') showFingerWave(check.wave);
  video.requestVideoFrameCallback(readFrame);
}

function updateLive() {
  if (check.problem || check.seconds < 2) return;
  if (check.seconds < SETTLE_SECONDS) {
    showMessage(mode === 'face' ? 'still' : 'stillFinger');
    return;
  }
  check.updateLive();
  showReading(check);
  debug?.showDetails(check, video);
  if (check.seconds >= CHECK_SECONDS) finishIfClear();
  else if (check.justMoved) tell('moved');
  else showMessage('secondsLeft', Math.ceil(CHECK_SECONDS - check.seconds));
}

/** A noisy camera gets a little longer before we give up. */
function finishIfClear() {
  const reading = check.read();
  if (reading.pulse === null && check.seconds < LONGEST_CHECK) tell('almost');
  else finish(reading);
}

function finish({ pulse, breaths }) {
  showReading({ pulse, breaths, wave: check.wave });
  debug?.saveReadings(check);
  stop();
  if (pulse === null) {
    tell(mode === 'face' ? 'unclear' : 'unclearFinger');
    return;
  }
  const tiredness = guessTiredness({ pulse, breaths });
  result = { time: new Date(), pulse, breaths, tiredness, said: '', chat: [] };
  $('scene').dataset.action = 'stand';
  showResult();
  showScreen('result');
  showMessage('done', pulse);
  getAdvice(speak(words('done', pulse), language)); // Gemini thinks while the number is read out
}

// ---- drawing ----

function showReading({ pulse = null, breaths = null, wave = [] } = {}) {
  for (const [id, value] of Object.entries({ pulse, breaths })) {
    $(id).textContent = value ?? '--';
    $(id).classList.toggle('waiting', value === null);
  }
  drawWave(wave);
}

function showFingerWave(wave) {
  drawWave(wave);
  const highest = Math.max(...wave.map(Math.abs), 1e-4);
  const beat = Math.max(-0.6, (wave.at(-1) ?? 0) / highest);
  $('heart').style.transform = `scale(${0.9 + 0.1 * beat})`;
}

function drawWave(wave) {
  const canvas = $('wave');
  const width = Math.round(canvas.clientWidth * devicePixelRatio);
  const height = Math.round(canvas.clientHeight * devicePixelRatio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const context = canvas.getContext('2d');
  context.clearRect(0, 0, width, height);
  if (wave.length < 2) return;
  const highest = Math.max(...wave.map(Math.abs), 1e-9);
  context.strokeStyle = getComputedStyle(canvas).color;
  context.lineWidth = 4 * devicePixelRatio;
  context.lineJoin = 'round';
  context.beginPath();
  wave.forEach((value, i) => {
    context.lineTo((i / (wave.length - 1)) * width, height / 2 - (value / highest) * height * 0.42);
  });
  context.stroke();
}

/** Fills the ring around the face and climbs the track, one Google colour for each quarter. */
function showProgress(done) {
  const [start, end] = [0.05, 0.95]; // where Katra and Bhawan sit across the track
  $('track').style.setProperty('--climbed', start + (end - start) * Math.min(1, done));
  document.querySelectorAll('.stops li').forEach((stop, i) => {
    stop.classList.toggle('reached', done > 0 && done >= i / 4);
  });
  document.querySelectorAll('#ring path').forEach((quarter, i) => {
    const filled = Math.min(1, Math.max(0, done * 4 - i));
    quarter.style.strokeDasharray = `${filled} 2`;
    quarter.style.visibility = filled ? 'visible' : 'hidden';
  });
}

function moveOval(position) {
  const { x, y, scale } = position ?? { x: 0, y: 0, scale: 1 };
  $('oval').setAttribute('transform', `translate(${x} ${y}) scale(${scale})`);
}

// ---- the result ----

function clearResult() {
  result = null;
  stopAdvice();
  showResult();
  showReading();
}

function showResult() {
  if (!result) return;
  const note = (title) => writeNote(TEXT[language], title, { ...result, place });
  $('family').href = whatsappLink(note('noteTitle'));
  $('hospital').href = hospitalChat
    ? `api/hospital?note=${encodeURIComponent(note('noteHelp'))}`
    : 'tel:108';
  label($('hospital'), hospitalChat ? 'hospital' : 'call108');
  markPressed('[data-tired]', (button) => Number(button.dataset.tired) === result.tiredness);
}

/** Someone whose place is unknown is treated as being on the climb, where rest matters most. */
function getAdvice(opening) {
  advise({ ...result, trip: trip ?? 'climb' }, language, opening);
}

function ask(question) {
  result.said = question;
  result.chat.push({ role: 'user', text: question });
  showResult();
  getAdvice();
}

async function askAloud() {
  const quiet = stopAdvice();
  $('mic').classList.add('listening');
  $('question').value = '';
  $('speech').textContent = words('listening');
  const forResult = result;
  await quiet; // or the microphone would hear our own voice
  const heard = await listen(language, (soFar) => ($('question').value = soFar)).catch((error) => {
    console.warn('Could not listen.', error.message);
    return '';
  });
  $('mic').classList.remove('listening');
  if (result !== forResult) return; // a new check started meanwhile
  if (heard) ask(heard);
  else $('speech').textContent = words('notHeard');
}

// ---- start the page ----

$('begin').onclick = start;
$('start').onclick = () => ($('start').dataset.text === 'stop' ? goHome() : start());
$('ask').onsubmit = (event) => {
  event.preventDefault();
  const question = $('question').value.trim();
  if (question) ask(question);
};
$('mic').hidden = !canListen;
$('mic').onclick = askAloud;
$('place').onclick = updatePlace;
for (const button of document.querySelectorAll('[data-language]')) {
  button.onclick = () => setLanguage(button.dataset.language);
}
for (const button of document.querySelectorAll('[data-mode-choice]')) {
  button.onclick = () => setMode(button.dataset.modeChoice);
}
for (const button of document.querySelectorAll('[data-trip]')) {
  button.onclick = () => {
    tripIsChosen = true;
    setTrip(button.dataset.trip);
  };
}
for (const button of document.querySelectorAll('[data-tired]')) {
  button.onclick = () => {
    result.tiredness = Number(button.dataset.tired);
    showResult();
    getAdvice();
  };
}

setLanguage(language in TEXT ? language : 'hi');
goHome();
updatePlace();

// Only the laptop's own server can open WhatsApp to the hospital. Elsewhere the button calls 108.
fetch('api/status')
  .then((response) => response.json())
  .then(({ hospital }) => (hospitalChat = hospital))
  .catch(() => console.info('No server, so the page uses its saved advice.'));

// Keeps a copy of the app on the phone, so it opens on the track with no network.
navigator.serviceWorker?.register('sw.js').catch((error) => console.warn('No offline copy.', error));
