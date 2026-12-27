/**
 * What Gemini may use, in short passages from pages people can check.
 * A fact with a `trip` is only given to people on that part of the yatra.
 */

const NHS = 'https://www.nhs.uk';

export const FACTS = [
  {
    text: 'Breathing exercise: sit with both feet flat on the ground. Breathe in gently through the nose, counting 1 to 5. Breathe out gently through the mouth, counting 1 to 5. Repeat for at least 5 minutes.',
    source: 'NHS',
    link: `${NHS}/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/`,
  },
  {
    text: 'Drinking: start with small sips of water, then slowly drink more. Tea, coffee and alcohol dry the body out. Feeling thirsty, dizzy or light-headed, or having a dry mouth, are signs of too little water.',
    source: 'NHS',
    link: `${NHS}/conditions/dehydration/`,
  },
  {
    text: 'Feeling faint or dizzy: lie down straight away with the legs raised a little higher than the body. If that is not possible, sit with the head lowered between the knees. Drink water.',
    source: 'Barnsley Hospital NHS',
    link: 'https://www.barnsleyhospital.nhs.uk/services/a-and-e/fainting',
  },
  {
    text: 'Feeling too hot: move to a cool place, take off extra clothes such as a jacket, and drink plenty of water. People should feel better within 30 minutes. If they do not, get emergency help.',
    source: 'NHS',
    link: `${NHS}/conditions/heat-exhaustion-heatstroke/`,
  },
  {
    text: 'Chest pain: sudden chest pain that does not go away or spreads, or chest pain with sweating, feeling sick, light-headed or short of breath, needs emergency help at once.',
    source: 'NHS',
    link: `${NHS}/symptoms/chest-pain/`,
  },
  {
    text: 'Trouble breathing: gasping, choking, not being able to get words out, a tight chest, or lips turning pale or blue need emergency help at once.',
    source: 'NHS',
    link: `${NHS}/symptoms/shortness-of-breath/`,
  },
  {
    text: 'Pulse: a usual resting pulse is 60 to 100 beats a minute when sitting, calm and well. Exercise, heat, worry and pain can raise it.',
    source: 'American Heart Association',
    link: 'https://www.heart.org/en/health-topics/high-blood-pressure/the-facts-about-high-blood-pressure/all-about-heart-rate-pulse',
  },
  {
    text: 'Medical posts on the track are at Banganga, Adhkuwari, Himkoti, Bhawan and Bhairon, and there is a hospital at Sanjichhat. The ambulance number is 108.',
    source: 'Scoop News Jammu',
    link: 'http://www.scoopnews.in/det.aspx?q=56957',
  },
  {
    trip: 'planning',
    text: 'Getting ready: a brisk 10-minute walk every day is a good start. Add distance little by little if you are not very active. Brisk means you can still talk, but not sing.',
    source: 'NHS',
    link: `${NHS}/live-well/exercise/walking-for-health/`,
  },
  {
    trip: 'planning',
    text: 'Asking first: anyone with a long-term health condition or worries about exercise should talk to their doctor before doing more.',
    source: 'Unicity Medical Centre NHS',
    link: 'https://www.unicitymedicalcentre.nhs.uk/national-walking-month-may-2026/',
  },
  ...['planning', 'katra'].map((trip) => ({
    trip,
    text: 'Registration: every pilgrim needs the free RFID yatra card from the Shrine Board. The climb must begin within 12 hours of getting the card, and pilgrims must be back in Katra within 24 hours. The climb is about 13 km.',
    source: 'India TV News',
    link: 'https://www.indiatvnews.com/news/india/vaishno-devi-yatra-gets-new-timing-rules-begin-within-12-hours-return-within-24-2025-12-24-1023056',
  })),
];
