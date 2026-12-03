import { LANGUAGES } from '../../shared/i18n.ts';
import type { Track } from '../../shared/protocol.ts';
import { AUTO_LANGUAGE, type Settings } from '../../shared/settings.ts';
import { ext } from '../api.ts';
import { formatDiagnostics } from './diagnostics.ts';
import { buildPopupModel, liveElapsedOf, progressOf, type Banner, type Card, type Pill } from './popupModel.ts';
import type { PopupMessage, Status } from '../status.ts';

const REFRESH_MS = 1500;
const PROGRESS_TICK_MS = 1000;
const COPIED_RESET_MS = 2000;

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const master = byId<HTMLButtonElement>('master');
const masterText = byId('masterText');
const langNote = byId('langNote');
const langSelect = byId<HTMLSelectElement>('lang');
const copyDiagnostics = byId<HTMLButtonElement>('copyDiag');

let latest: Status | undefined;
let lastRendered = '';
let progressTrack: Track | null = null;
let progressFill: HTMLElement | null = null;
let progressElapsed: HTMLElement | null = null;

// --- small DOM helpers ------------------------------------------------------------------------

function element(tag: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(href: string, className: string, text: string): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.className = className;
  anchor.textContent = text;
  return anchor;
}

// Stroke icons, in the style of Lucide, as the path data of a 24x24 viewBox.
const ICONS = {
  alert: [
    'M12 8v5',
    'M12 17h.01',
    'M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  ],
  offline: ['M2 2l20 20', 'M8.5 16.5a5 5 0 0 1 7 0', 'M5 12.9a10 10 0 0 1 5.2-2.7', 'M19 12.9a10 10 0 0 0-2.4-1.7', 'M12 20h.01'],
  refresh: ['M21 12a9 9 0 1 1-2.6-6.4', 'M21 3v6h-6'],
  spinner: ['M21 12a9 9 0 1 1-6.2-8.6'],
  pause: ['M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0', 'M10 9v6', 'M14 9v6'],
  info: ['M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0', 'M12 16v-4', 'M12 8h.01'],
  music: ['M9 18V5l12-2v13', 'M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M15 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
} as const;

function icon(paths: readonly string[], size = 15, className?: string): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);
  for (const d of paths) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

async function copyText(text: string, button: HTMLButtonElement, idleLabel: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copy failed';
  }
  setTimeout(() => (button.textContent = idleLabel), COPIED_RESET_MS);
}

// --- rendering --------------------------------------------------------------------------------

function chip(name: string, { tone, text }: Pill): HTMLElement {
  const node = element('div', `chip ${tone}`);
  const label = element('div');
  label.append(element('b', undefined, name), element('span', undefined, text));
  node.append(element('i', `dot ${tone}`), label);
  return node;
}

function reconnectButton(busy: boolean): HTMLButtonElement {
  const button = element('button', 'btn primary') as HTMLButtonElement;
  if (busy) {
    button.disabled = true;
    button.append(icon(ICONS.spinner, 15, 'spin'), 'Reconnecting…');
  } else {
    button.append(icon(ICONS.refresh), 'Reconnect to Discord');
    button.addEventListener('click', () => void send({ type: 'reconnect' }));
  }
  return button;
}

function renderBanner(banner: Banner | null): void {
  const container = byId('banner');
  if (!banner) return container.replaceChildren();

  const box = element('div', `banner ${banner.tone}`);
  box.setAttribute('role', banner.reconnect === 'busy' ? 'status' : 'alert');

  const head = element('div', 'banner-head');
  const symbol = element('span', 'banner-icon');
  symbol.setAttribute('aria-hidden', 'true');
  symbol.append(icon(banner.reconnect ? ICONS.offline : ICONS.alert, 16));
  const message = element('div');
  message.append(element('strong', undefined, banner.title), element('p', 'banner-body', banner.body));
  head.append(symbol, message);
  box.append(head);

  if (banner.command) {
    const command = banner.command;
    const row = element('div', 'code');
    const copy = element('button', 'btn primary small', 'Copy') as HTMLButtonElement;
    copy.addEventListener('click', () => void copyText(command, copy, 'Copy'));
    row.append(element('span', undefined, command), copy);
    box.append(row);
  }
  if (banner.reconnect) box.append(reconnectButton(banner.reconnect === 'busy'));
  if (banner.detail) box.append(element('div', 'detail', banner.detail));
  container.replaceChildren(box);
}

function artwork(card: Card): HTMLElement {
  const cover = element('div', 'cover');
  if (card.imageText) cover.title = card.imageText;
  if (!card.artworkUrl) return cover;

  const image = document.createElement('img');
  image.className = 'art';
  image.src = card.artworkUrl;
  image.alt = '';
  image.referrerPolicy = 'no-referrer';
  image.addEventListener('error', () => image.remove());
  cover.append(image);

  // Like on Discord, the icon needs the artwork to sit on.
  const badge = document.createElement('img');
  badge.className = 'badge';
  badge.src = card.playbackIcon;
  badge.alt = '';
  if (card.playbackText) badge.title = card.playbackText;
  badge.addEventListener('error', () => badge.remove());
  cover.append(badge);
  return cover;
}

function renderCard(card: Card, note: string, now: Track): HTMLElement[] {
  const hero = element('div', card.dim ? 'hero dim' : 'hero');

  if (card.artworkUrl) {
    const glow = document.createElement('img');
    glow.className = 'glow';
    glow.src = card.artworkUrl;
    glow.alt = '';
    glow.referrerPolicy = 'no-referrer';
    glow.addEventListener('error', () => glow.remove());
    hero.append(glow);
  }

  const state = element('div', 'state');
  if (card.dim) {
    state.append(icon(ICONS.pause, 13));
  } else {
    const bars = element('span', card.paused ? 'eq paused' : 'eq');
    bars.setAttribute('aria-hidden', 'true');
    bars.append(element('i'), element('i'), element('i'));
    state.append(bars);
  }
  state.append(card.header);
  hero.append(state);

  const meta = element('div', 'meta');
  const song = element('div', 'song', card.title);
  song.title = card.title; // A long title is cut with an ellipsis; the browser shows it in full on hover.
  meta.append(song);
  meta.append(
    card.artistUrl ? link(card.artistUrl, 'artist', card.artist) : element('span', 'artist', card.artist),
  );

  const body = element('div', 'card-body');
  const top = element('div', 'card-top');
  top.append(artwork(card), meta);
  body.append(top);

  progressTrack = null;
  progressFill = null;
  progressElapsed = null;
  if (card.progress) {
    const bar = element('div', 'track');
    progressFill = element('i');
    bar.append(progressFill);
    progressElapsed = element('span');
    const row = element('div', 'progress');
    row.append(progressElapsed, bar, element('span', undefined, progressOf(now, Date.now())?.total));
    body.append(row);
    progressTrack = now;
    tickProgress();
  } else if (card.live && liveElapsedOf(now, Date.now()) !== null) {
    // No bar: a live stream has no end, so only how long it has been live.
    progressElapsed = element('span');
    const row = element('div', 'progress');
    row.append(progressElapsed, element('span', undefined, 'Live'));
    body.append(row);
    progressTrack = now;
    tickProgress();
  }
  hero.append(body);

  // Buttons are only worth showing while Discord shows them too.
  if (!card.dim) {
    card.buttons.forEach((button, index) => {
      const anchor = link(button.url, index === 0 ? 'btn primary' : 'btn', button.label);
      if (index === 0 && card.buttons.length > 1) anchor.prepend(icon(ICONS.music));
      hero.append(anchor);
    });
  }

  const nodes: HTMLElement[] = [element('div', 'now-title', 'On Discord · Preview'), hero];
  if (note) {
    const hint = element('p', 'hint');
    hint.append(icon(ICONS.info, 14), note);
    nodes.push(hint);
  }
  return nodes;
}

function renderNow(status: Status): void {
  const model = buildPopupModel(status);
  const container = byId('now');
  progressTrack = null;

  if (!model.card || !status.now) {
    const empty = element('div', 'empty');
    const disc = element('div', 'disc');
    disc.setAttribute('aria-hidden', 'true');
    disc.append(icon(ICONS.music, 22));
    empty.append(
      disc,
      element('strong', undefined, 'Nothing playing'),
      element('p', undefined, 'Press play on YouTube Music and it shows up here.'),
      link('https://music.youtube.com', 'btn primary', 'Open YouTube Music'),
    );
    container.replaceChildren(empty);
    return;
  }
  container.replaceChildren(...renderCard(model.card, model.note, status.now));
}

function tickProgress(): void {
  if (!progressTrack || !progressElapsed) return;
  if (progressTrack.live) {
    progressElapsed.textContent = liveElapsedOf(progressTrack, Date.now());
    return;
  }
  if (!progressFill) return;
  const progress = progressOf(progressTrack, Date.now());
  if (!progress) return;
  progressFill.style.width = `${progress.fraction * 100}%`;
  progressElapsed.textContent = progress.elapsed;
}

function isEditing(control: Element): boolean {
  return document.activeElement === control;
}

function renderSettings(settings: Settings, languageNote: string): void {
  master.setAttribute('aria-checked', String(settings.enabled));
  masterText.textContent = settings.enabled ? 'On' : 'Off';
  langNote.textContent = languageNote;
  // Leave a dropdown alone while the user has it open.
  if (!isEditing(langSelect)) langSelect.value = settings.language;
}

function render(status: Status): void {
  latest = status;
  // Heartbeats change little; rebuilding the DOM only when something changed keeps hover and focus.
  const key = JSON.stringify(status);
  if (key !== lastRendered) {
    lastRendered = key;
    const model = buildPopupModel(status);
    byId('health').replaceChildren(chip('Helper', model.health.host), chip('Discord', model.health.discord));
    renderBanner(model.banner);
    renderNow(status);
    renderSettings(status.settings, model.languageNote);
    byId('version').textContent = `Version ${status.version}`;
  }
}

// --- talking to the background script -----------------------------------------------------------

async function send(message: PopupMessage): Promise<void> {
  try {
    const status: Status | undefined = await ext.runtime.sendMessage(message);
    if (status) render(status);
  } catch {
    // The background script was not listening yet; the next refresh will retry.
  }
}

function change(patch: Partial<Settings>): void {
  void send({ type: 'setSettings', patch });
}

// --- wiring -------------------------------------------------------------------------------------

const automatic = document.createElement('option');
automatic.value = AUTO_LANGUAGE;
automatic.textContent = 'Automatic';
langSelect.append(automatic);
for (const { code, name } of LANGUAGES) {
  const option = document.createElement('option');
  option.value = code;
  option.textContent = name;
  langSelect.append(option);
}

master.addEventListener('click', () => latest && change({ enabled: !latest.settings.enabled }));
langSelect.addEventListener('change', () => change({ language: langSelect.value }));
copyDiagnostics.addEventListener('click', () => {
  if (!latest) return;
  const text = formatDiagnostics(latest, {
    userAgent: navigator.userAgent,
    browserLanguage: ext.i18n.getUILanguage(),
  });
  void copyText(text, copyDiagnostics, 'Copy diagnostics');
});

void send({ type: 'getStatus' });
setInterval(() => void send({ type: 'getStatus' }), REFRESH_MS);
setInterval(tickProgress, PROGRESS_TICK_MS);
