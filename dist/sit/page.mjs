import { createRoom } from './bell.mjs';

export const $ = id => document.getElementById(id);

export function write(element, text) {
  if ($(element).textContent !== text) $(element).textContent = text;
}

// Shows only the parts of the page that belong to this moment.
export function show(view) {
  document.body.dataset.view = view;
  document.querySelectorAll('main [data-view]').forEach(part => { part.hidden = !part.dataset.view.split(' ').includes(view); });
}

export const dayText = startsAt => new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(startsAt);

// Sound has to be opened by a tap. Resolves to null where there is none.
let sound = null;
export async function openSound() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    // Lets an iPhone play the bell even when its silent switch is on.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    if (!sound) {
      const audio = new Audio();
      sound = { audio, room: createRoom(audio, audio.destination) };
    }
    await sound.audio.resume();
    return sound.audio.state === 'running' ? sound : null;
  } catch { return null; }
}

// Lets a word rise from its person's line, never past the edge of the water.
export function float(water, seat, word, across = water.acrossOf(seat)) {
  const drop = document.createElement('span');
  drop.textContent = word;
  drop.style.top = `${water.heightOf(seat)}px`;
  drop.addEventListener('animationend', () => drop.remove());
  $('words').append(drop);
  const width = $('words').clientWidth;
  const half = Math.min(width, drop.offsetWidth) / 2;
  drop.style.left = `${Math.max(half, Math.min(width - half, across * width))}px`;
}

export async function share(message, button) {
  const label = button.textContent;
  try {
    if (navigator.share) { await navigator.share(message); return; }
    await navigator.clipboard.writeText(message.url);
    button.textContent = 'Link copied';
    button.disabled = true;
    setTimeout(() => { button.textContent = label; button.disabled = false; }, 2500);
  } catch (error) {
    if (error.name !== 'AbortError') $('note').textContent = `Copy this link: ${message.url}`;
  }
}

export function savePicture(card, startsAt) {
  card.toBlob(async blob => {
    const file = new File([blob], `in-flow-${new Date(startsAt).toISOString().slice(0, 10)}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  });
}
