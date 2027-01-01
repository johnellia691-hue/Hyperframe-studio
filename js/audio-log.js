// TEMPORARY audio state log, to be removed with audio-diagnostic.js.
// Holds states and timings only (no clip names or files), and survives a Safari restart.
const KEY = 'hyperframe.audiolog';

export function readAudioLog() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
export function audioLog(message) {
  console.info('[audio]', message);
  try { localStorage.setItem(KEY, JSON.stringify([...readAudioLog(), `${new Date().toISOString().slice(11, 19)} ${message}`].slice(-60))); } catch { /* storage full or blocked */ }
}
