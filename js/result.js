/** What to do with a finished check: a first guess at tiredness, and the WhatsApp notes. */

// The lowest reading that counts as tiredness 2, 3, 4 and 5.
const TIRED_PULSE = [85, 100, 115, 130]; // beats a minute
const TIRED_BREATHS = [17, 21, 25, 30]; // breaths a minute

/** Guesses tiredness from 1 to 5. The page calls it a guess, and the person can change it. */
export function guessTiredness({ pulse, breaths }) {
  const level = (value, steps) => 1 + steps.filter((step) => value >= step).length;
  return Math.max(level(pulse, TIRED_PULSE), level(breaths ?? 0, TIRED_BREATHS));
}

/** A note with the numbers, the person's own words and a map link. `title` is a key in text.js. */
export function writeNote(words, title, { time, pulse, breaths, tiredness, said, place }) {
  const fill = (key, value) => value && words[key].replace('{n}', () => value);
  return [
    words[title],
    time.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
    fill('notePulse', pulse),
    fill('noteBreaths', breaths),
    fill('noteTired', tiredness),
    fill('noteSaid', said),
    fill('notePlace', place?.link),
    words.noteEnd,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Opens WhatsApp with the note written. The person picks who gets it, and presses send. */
export const whatsappLink = (note) => `https://wa.me/?text=${encodeURIComponent(note)}`;
