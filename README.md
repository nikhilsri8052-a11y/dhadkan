# Dhadkan

A 30-second check for people going to Vaishno Devi, using only a camera. It reads your pulse and
breathing, then Gemini shows you how to rest.

More than 90 lakh people make the 13 km climb in a year. Most have no smartwatch, and many are
parents and grandparents who push on when they should stop. Dhadkan speaks Hindi and Dogri, and
follows the yatra: it helps you get ready at home, start rested in Katra, and rest on the climb.

## How it works

1. **Look at the camera for 30 seconds.** Each heartbeat changes the colour of the skin very
   slightly. Dhadkan reads the pulse from that (POS method, Wang et al. 2017), and breathing from
   the movement of the shoulders.
2. **Gemini shows you what to do.** It answers in steps like `breathe → "In through your nose,
   count to 5"`. The action moves the yatri on the screen, and the words are spoken aloud.
3. **Ask it anything**, by voice or by typing.
4. **Tell someone.** One tap writes a WhatsApp message to the hospital or your family with your
   numbers, your own words and a map link. You press send.

## Google technology

| What | Its job |
| --- | --- |
| Gemini API | Turns the readings, the question and the facts into spoken steps with actions |
| MediaPipe Face Detector | Finds the face, on the device, so the check follows a person who moves |
| Google Maps links | Shows the hospital or the family where the person is |
| Chrome speech | Listens to questions and reads the answers aloud |
| Firebase Hosting | Serves the public page over https, which phone cameras need |
| Google Sans | One typeface for Hindi, Dogri and English |

**Grounded answers (RAG).** Gemini may only use the short passages in `server/facts.js`, which come
from the NHS, the American Heart Association and news reports on the shrine. They are picked by
where the person is, and the page links to the one Gemini used most. The set is small enough to
need no vector database.

**Always an answer.** If a model fails or takes longer than 2.5 seconds, the next of nine joins in and
the first good answer wins. With no internet, the page uses saved advice.

## What it promises

- **No picture leaves the device.** The pulse, breathing, tiredness and words go to Gemini. The
  location goes only into the messages the person sends.
- **No made-up numbers.** If the signal is weak it shows `--` and says so. Tiredness is labelled as
  a guess, and the person can change it.
- **Urgent words never wait for AI.** Chest pain, trouble breathing or passing out goes straight to
  "get help".
- **No permission to climb.** Gemini is told never to say that someone is fit to go on.

Dhadkan is not a medical device.

## Run it

Needs Node 22 or newer. Put these in a file called `.env`, which is never served or uploaded:

```
GEMINI_API_KEY=your key from aistudio.google.com/apikey
HOSPITAL_NUMBER=the WhatsApp number for "Tell the hospital"
```

Then run `npm start` and open http://localhost:3000 in Chrome.

The public page is at https://dhadkan-jammu.web.app. It has no server, so it uses the saved advice, and
the hospital button calls 108. To update it:

```
npx firebase-tools deploy --only hosting --project dhadkan-jammu
```

## Where things are

| File | Job |
| --- | --- |
| `js/app.js` | Connects the page to everything below |
| `js/check.js`, `js/signal.js` | The 30-second check, and its maths |
| `js/coach.js` | The yatri who shows and says each step |
| `js/result.js` | The tiredness guess and the WhatsApp notes |
| `js/maps.js` | Where the person is, and which part of the yatra that means |
| `js/text.js` | Every word, in Dogri, Hindi and English |
| `js/camera.js`, `js/face-finder.js`, `js/voice.js` | Camera, MediaPipe and speech |
| `server/` | Serves the page, asks Gemini, and keeps the key and the number private |
| `sw.js` | Keeps a copy on the device for use without internet |
| `vendor/` | MediaPipe (Apache 2.0) and Google Sans (Open Font License) |
