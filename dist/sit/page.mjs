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

// A calendar entry that opens the sit, with a gentle warning ten minutes before.
export function remind({ id, startsAt, minutes, title, url }) {
  const moment = time => new Date(time).toISOString().replace(/[-:]|\.\d+/g, '');
  const plain = text => text.replace(/[\\;,]/g, '\\$&');
  const entry = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//in flow//Sit together//EN', 'BEGIN:VEVENT', `UID:${id}@in-flow`,
    `DTSTAMP:${moment(Date.now())}`, `DTSTART:${moment(startsAt)}`, `DTEND:${moment(startsAt + minutes * 60000)}`,
    `SUMMARY:${plain(title)}`, `DESCRIPTION:${plain(url)}`, `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT10M', `DESCRIPTION:${plain(title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  // The format allows no line longer than 75 bytes; a line that begins with a space goes on from the last.
  const text = entry.map(line => line.match(/.{1,24}/gu).join('\r\n ')).join('\r\n') + '\r\n';
  download(new Blob([text], { type: 'text/calendar' }), 'in-flow.ics');
}

function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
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

// Every picture carries the app's address, small and faint, for anyone who wonders where it came from.
export function savePicture(card, startsAt, ink = '#6f7b98') {
  const context = card.getContext('2d');
  context.textAlign = 'center';
  context.fillStyle = ink;
  context.font = `${Math.round(card.width * .0215)}px Arial, Helvetica, sans-serif`;
  context.fillText('provatidis.com/inflow', card.width / 2, card.height - card.width * .034);
  card.toBlob(async blob => {
    const file = new File([blob], `in-flow-${new Date(startsAt).toISOString().slice(0, 10)}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
    }
    download(blob, file.name);
  });
}
