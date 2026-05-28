// Aleatorización reproducible Fisher-Yates seedada por intent_id (E5 §15.2, RN-MT-03).
// Garantiza: mismo intent → mismo orden (consistencia interna); intents distintos → órdenes
// distintos (anti-azar); reconstrucción para auditoría (no se almacena el orden).
import { sha256 } from './crypto-util.js';

// Generador pseudoaleatorio determinista (mulberry32) con semilla derivada del hash.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFrom(str) {
  const hex = sha256(String(str)).slice(0, 8);
  return parseInt(hex, 16) >>> 0;
}

// Fisher-Yates clásico con semilla derivada (no muta la lista de entrada).
export function shuffleSeeded(list, seedStr) {
  const arr = list.slice();
  const rand = mulberry32(seedFrom(seedStr));
  for (let i = arr.length - 1; i >= 1; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
