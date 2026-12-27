# Dhadkan: project brief

A web page that reads pulse and breathing from a camera, speaks Dogri or Hindi, and makes a short slip to send to a doctor on WhatsApp.

**Story:** the road is shut and the doctor is on a video call. The doctor can see your face but cannot feel your pulse. Dhadkan gives them the number.

I am one person with about 90 minutes at a hackathon. The pitch is 60 seconds and the audience votes. Reliable beats clever.

## Rules
- One file, `index.html`, with plain HTML, CSS and JavaScript. No framework, no build step, no backend, no login.
- Works offline once loaded. No video or picture is ever saved or uploaded.
- Do only the step I ask for. Do not add features. Keep the page working after every step.
- If `index.html` already exists, keep its signal maths (between the "signal maths" comments) exactly as it is.
- Never show a made-up, default or demo number. If the signal is weak, say so.
- Never say "diagnosis", "stressed", "healthy", "normal heart" or "safe". Dhadkan measures, the doctor decides.
- Do not add blood pressure, oxygen or webcam HRV. They are not reliable here.

## Features
1. **No touch (webcam):** 30-second check. Live pulse after about 10 seconds, breathing after about 18.
2. **Finger (phone back camera with flash):** backup when the webcam cannot read someone. Pulse and HRV.
3. **Doctor's slip:** time, pulse, breaths, method, and how tense the person feels (1 to 5).
4. **Send on WhatsApp:** opens `https://wa.me/?text=...` with the slip as text. Only when the person taps it.
5. **Language:** Dogri and Hindi text, plus recorded voice clips.

## Signal maths (use this if building from scratch)
- Camera 640x480 at 30 fps. Draw each frame to a 320x240 canvas. Use `requestVideoFrameCallback` and its `captureTime` or `mediaTime` for timestamps, not a fixed 30 fps.
- Face goes in an on-screen oval, centre (160,106), radii about 59 x 78 on the 320x240 canvas. Average R, G, B in 3 patches as x,y,w,h: forehead 134,40,52,18; cheeks 116,104,26,30 and 178,104,26,30.
- Resample to 30 Hz. Pulse wave by the POS method (Wang et al. 2017) with a 1.6 s sliding window, for each patch and for the average of all three. Keep the clearest.
- Remove slow drift with a 1.2 s moving average, apply a Hann window, get power for every rate from 40 to 240 a minute, multiply power by rate. Score = P(f) + 0.5 x P(2f) for f from 43 to 184. The best score is the pulse.
- Clearness q = best score / median power away from f and 2f. Live, on the last 12 s, show the pulse only if q > 26. At the end, on 30 s, only if q > 22. Otherwise show "Not clear enough".
- Breathing: vertical shift of the shoulder area between frames by least squares, added up, 5 s drift removed, strongest rate from 6 to 45 a minute. Show only if that peak holds over 40% of the power.
- Finger mode: ask for the torch, average R and G over the whole frame, invert, same rate method. HRV (RMSSD) from the steepest rise of each beat, only if q > 250.

## Look
- Must be readable from the back of a hall on a projector: the pulse number is the biggest thing on the screen.
- Deep red stage, white numbers, no emoji.

## Run
Camera only works on `localhost` or `https`. Locally: `npx serve .` and open the localhost link in Chrome.
