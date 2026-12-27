/** Where the person is: a Google Maps link for the notes, and which part of the yatra they are on. */

const KATRA = { latitude: 32.9925, longitude: 74.9318 };
const BHAWAN = { latitude: 33.0303, longitude: 74.9485 };
const TOWN = 5; // km around Katra
const MOUNTAIN = 3.7; // km around Bhawan, which takes in the track but not the town

export async function findPlace() {
  const { coords } = await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  });
  const { latitude, longitude } = coords;
  return {
    trip: tripAt(coords),
    link: `https://maps.google.com/?q=${latitude.toFixed(5)},${longitude.toFixed(5)}`,
  };
}

/** On the mountain they are climbing, in town they are about to start, anywhere else they are planning. */
export function tripAt(here) {
  if (distance(here, BHAWAN) < MOUNTAIN) return 'climb';
  return distance(here, KATRA) < TOWN ? 'katra' : 'planning';
}

/** Kilometres between two points. Treating the ground as flat is accurate enough this close. */
function distance(a, b) {
  const north = (a.latitude - b.latitude) * 111.2;
  const east = (a.longitude - b.longitude) * 111.2 * Math.cos((b.latitude * Math.PI) / 180);
  return Math.hypot(north, east);
}
