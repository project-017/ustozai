import { waitUntil } from '@vercel/functions';

// Javob qaytgandan keyin ham davom etadigan ish: ota-ona kutib qolmaydi
export function background(promise) {
  waitUntil(promise.catch((e) => console.error('background', e)));
}
