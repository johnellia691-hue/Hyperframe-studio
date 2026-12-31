// Pure editing rules for scene audio: { tracks: [...], clips: [...] }. Every function returns a new object.
import { uid } from './store.js';

export const MAX_SECONDS = 300, MAX_TRACKS = 8, MAX_CLIPS = 60, MIN_CLIP = 0.1;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const round = (v) => Math.round(v * 1000) / 1000;
export const audioEnd = (audio) => Math.max(0, ...(audio?.clips || []).map((c) => (Number(c.t) || 0) + (Number(c.duration) || 0)));

export const newTrack = (name) => ({ id: uid(), name, type: 'audio', volume: 1, mute: false, solo: false });

// Accepts v0.8.0a data and repairs missing fields. It never drops a track or clip.
export function normalize(audio) {
  const tracks = (audio?.tracks || []).map((t, n) => ({ ...t, id: t.id || uid(), name: t.name || `Audio ${n + 1}` }));
  const clips = (audio?.clips || []).map((c) => ({ offset: 0, volume: 1, fadeIn: 0, fadeOut: 0, lineId: null, ...c, id: c.id || uid(), t: Number(c.t) || 0, duration: Number(c.duration) || 0 }));
  if (!tracks.length) tracks.push(newTrack('Audio 1'));
  for (const c of clips) if (!tracks.some((t) => t.id === c.trackId)) c.trackId = tracks[0].id;
  return { ...audio, tracks, clips };
}

const editClip = (audio, id, change) => ({ ...audio, clips: audio.clips.map((c) => (c.id === id ? { ...c, ...change(c) } : c)) });
const editTrack = (audio, id, change) => ({ ...audio, tracks: audio.tracks.map((t) => (t.id === id ? { ...t, ...change(t) } : t)) });

export function addTrack(audio) {
  if (audio.tracks.length >= MAX_TRACKS) return audio;
  let n = audio.tracks.length + 1;
  while (audio.tracks.some((t) => t.name === `Audio ${n}`)) n++;
  return { ...audio, tracks: [...audio.tracks, newTrack(`Audio ${n}`)] };
}
export const renameTrack = (audio, id, name) => editTrack(audio, id, () => ({ name: name.trim().slice(0, 40) || 'Audio' }));
export const toggleMute = (audio, id) => editTrack(audio, id, (t) => ({ mute: !t.mute }));
// Removes the track with its clips. One track always remains.
export function removeTrack(audio, id) {
  const tracks = audio.tracks.filter((t) => t.id !== id);
  return { ...audio, tracks: tracks.length ? tracks : [newTrack('Audio 1')], clips: audio.clips.filter((c) => c.trackId !== id) };
}

export const makeClip = ({ assetId, name, duration, trackId, t }) => ({
  id: uid(), trackId, assetId, name, t: round(clamp(t, 0, MAX_SECONDS - duration)), offset: 0, duration, volume: 1, fadeIn: 0, fadeOut: 0, lineId: null,
});
export const moveClip = (audio, id, t, trackId) => editClip(audio, id, (c) => ({
  t: round(clamp(t, 0, Math.max(0, MAX_SECONDS - c.duration))),
  trackId: audio.tracks.some((x) => x.id === trackId) ? trackId : c.trackId,
}));
// edge is 'start' or 'end', time is the new timeline position of that edge.
// length is the whole file's duration. The file itself is never changed.
export const trimClip = (audio, id, edge, time, length) => editClip(audio, id, (c) => {
  const offset = c.offset || 0, end = c.t + c.duration;
  if (edge === 'start') {
    const t = round(clamp(time, Math.max(0, c.t - offset), end - MIN_CLIP));
    return { t, offset: round(offset + t - c.t), duration: round(end - t) };
  }
  const longest = Math.min((length ?? offset + c.duration) - offset, MAX_SECONDS - c.t);
  return { duration: round(clamp(time - c.t, Math.min(MIN_CLIP, longest), longest)) };
});
export const setVolume = (audio, id, volume) => editClip(audio, id, () => ({ volume: clamp(volume, 0, 1.5) }));
export function duplicateClip(audio, id) {
  const clip = audio.clips.find((c) => c.id === id);
  if (!clip || audio.clips.length >= MAX_CLIPS) return { audio, id: null };
  const after = clip.t + clip.duration;
  const copy = { ...clip, id: uid(), t: after + clip.duration <= MAX_SECONDS ? round(after) : clip.t, lineId: null };
  return { audio: { ...audio, clips: [...audio.clips, copy] }, id: copy.id };
}
export const removeClip = (audio, id) => ({ ...audio, clips: audio.clips.filter((c) => c.id !== id) });

// Row number for each clip so overlapping clips on one track stay visible.
export function rows(clips) {
  const ends = [], out = new Map();
  for (const c of [...clips].sort((a, b) => a.t - b.t)) {
    let row = ends.findIndex((end) => end <= c.t + 0.001);
    if (row < 0) row = ends.length;
    ends[row] = c.t + c.duration;
    out.set(c.id, row);
  }
  return out;
}
