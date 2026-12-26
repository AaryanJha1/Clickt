// The product demo on the site: its data and the player on the Demo page
// (tools/pages/demo.mjs). Product pages play their part's recording in the hero
// (tools/pages/product.mjs, assets/js/herovideo.js).
//
// The step player shows a part's own app recording in a device frame and plays it by
// itself, resting on each step's card long enough to read it, with the step's words
// beside it. Back steps back and stays there; Play goes on; Next and the step list skip
// about. On iPad it zooms in on the card and the control it points at.
// assets/js/demo.js drives it; assets/css/demo.css styles it.
// The whole film (with music) opens in a dialog. Videos, posters and demo-film.json
// come from Video/series/demo-web.mjs.
import fs from 'node:fs';
import { icon } from './icons.mjs';

// The demo shows the "?" guides, which reach people with the first store release that
// has them. false = no Demo page, no menu or footer link, no product-page section.
export const DEMO_ON = true;

export const film = JSON.parse(fs.readFileSync(new URL('../content/demo-film.json', import.meta.url), 'utf8'));
export const partById = Object.fromEntries(film.parts.map((p) => [p.id, p]));

// Same as url() in shell.mjs, which imports DEMO_ON from here.
const url = (name) => (name === 'home' ? '/' : `/pages/${name}.html`);
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const n2 = (n) => String(n).padStart(2, '0');
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
export const ICON_SEARCH = svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>');
const ICON_BACK = svg('<path d="M15 18l-6-6 6-6"/>');
const ICON_NEXT = svg('<path d="M9 18l6-6-6-6"/>');
const ICON_ZOOM = svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/>');
const ICON_FILM = svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3V9z"/>');

const stepKey = (part, s) => `demo.step.${part.id}.${s.id}`;

// What the script needs, per part: media, recording size, and for the welcome card and
// each step where it stops (t), where its move begins (press), and where to look.
const playerData = (parts) => JSON.stringify(Object.fromEntries(parts.map((p) => [p.id, {
  device: p.device, w: p.w, h: p.h, end: p.end, media: p.media,
  intro: p.intro, steps: p.steps.map(({ press, t, next, card, spot, focus }) => ({ press, t, next, card, spot, focus })),
}]))).replace(/</g, '\\u003c');

// The words beside the device: one block for the welcome card and one per step; the
// script shows the current one. Plain HTML, so the language toggle and search see them.
function captions(p, part, first) {
  const intro = `<div class="ds-cap" data-ds-cap="${part.id}:0"${first ? '' : ' hidden'}>
          <p class="ds-kicker"><span class="ds-dot"></span>${p.t(`demo.part.${part.id}.name`)} · ${part.steps.length} ${p.t('demo.facts.steps')}</p>
          ${p.e('h3', `demo.part.${part.id}.line`, 'class="ds-title"')}
          ${p.e('p', 'demo.player.introLine', 'class="ds-line"')}
        </div>`;
  const steps = part.steps.map((s, i) => `<div class="ds-cap" data-ds-cap="${part.id}:${i + 1}" hidden>
          <p class="ds-kicker"><span class="ds-dot"></span>${p.t(`demo.part.${part.id}.name`)} · <span class="ds-count">${i + 1}<span class="ds-of">/${part.steps.length}</span></span></p>
          <h3 class="ds-title">${p.t(`${stepKey(part, s)}.t`)}</h3>
          <p class="ds-line">${p.t(`${stepKey(part, s)}.l`)}</p>
        </div>`).join('');
  return intro + steps;
}

function stepList(p, part, { whole }) {
  const items = part.steps.map((s, i) => `<li><button type="button" class="ds-step" data-ds-go="${i + 1}"><span class="ds-n">${n2(i + 1)}</span><span class="ds-st">${p.t(`${stepKey(part, s)}.t`)}</span></button></li>`).join('');
  return `<ol class="ds-steps" data-ds-steps="${part.id}" style="--c:var(--${part.id})" ${p.at({ 'aria-label': `demo.part.${part.id}.name` })}>${items}</ol>`;
}

// whole: the Demo page (all five parts, tabs). Otherwise one product page's part.
export function player(p, { whole = false, part: only = null, foot = '' } = {}) {
  const parts = whole ? film.parts : [partById[only]];
  const first = parts[0];
  const tabs = whole ? `<div class="ds-tabs" role="group" ${p.at({ 'aria-label': 'demo.player.parts' })}>${parts.map((part, i) => `<button type="button" class="ds-tab${i === 0 ? ' is-on' : ''}" data-ds-part="${part.id}" style="--c:var(--${part.id})">
          <span class="ds-tab-ico">${icon(part.id)}</span>
          <span class="ds-tab-txt"><b>${p.t(`demo.part.${part.id}.name`)}</b><span>${part.steps.length} ${p.t('demo.facts.steps')} · ${p.t(`demo.parts.on.${part.device}`)}</span></span>
          <span class="ds-prog" aria-hidden="true"><i></i></span>
        </button>`).join('')}</div>` : '';
  return `<div class="frame vignette ds${whole ? ' ds--all' : ' ds--one'}" data-ds data-ds-part-now="${first.id}" style="--mc:var(--${first.id})">${whole ? parts.map((part) => `<span class="ds-anchor" id="${part.id}"></span>`).join('') : ''}
    <i class="mk"></i><i class="mk"></i><i class="mk"></i><i class="mk"></i>
    ${tabs}
    <div class="ds-grid">
      <div class="ds-device-col">
        <div class="ds-device ${first.device === 'ipad' ? 'tablet' : 'phone'}" data-ds-device>
          <div class="screen">
            <div class="ds-stage" data-ds-stage>
              <video class="ds-video" src="${first.media.src}" data-lite-src="${first.media.lite}" poster="${first.media.poster}" width="${first.w}" height="${first.h}" preload="metadata" muted playsinline controls ${p.at({ 'aria-label': 'demo.player.label' })}></video>
              <img class="ds-still" src="${first.media.poster}" width="${first.w}" height="${first.h}" alt="" aria-hidden="true" decoding="async">
              <span class="ds-ring" aria-hidden="true"></span>
            </div>
            <button type="button" class="ds-hit" data-ds-hit tabindex="-1" ${p.at({ 'aria-label': 'demo.player.toggle' })}></button>
            <div class="ds-end" data-ds-end>
              ${p.e('p', 'demo.player.doneTitle', 'class="ds-end-title"')}
              <div class="ds-end-actions">
                ${whole ? `<button type="button" class="btn btn--primary btn--sm" data-ds-nextpart>${p.t('demo.player.nextPart')}${icon('arrow')}</button>` : `<a class="btn btn--primary btn--sm" href="${url('demo')}#${first.id}">${p.t('demo.section.full')}${icon('arrow')}</a>`}
                <button type="button" class="btn btn--sm ds-again" data-ds-again>${icon('replay')}${p.t('demo.player.again')}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="ds-side">
        <div class="ds-caps" aria-live="polite">${parts.map((part, n) => captions(p, part, n === 0)).join('')}</div>
        <div class="ds-ctrl">
          <button type="button" class="ds-btn ds-back" data-ds-back ${p.at({ 'aria-label': 'demo.player.back', title: 'demo.player.back' })}>${ICON_BACK}</button>
          <button type="button" class="ds-btn ds-play" data-ds-play aria-pressed="true"><span class="when-paused">${icon('play')}${p.t('demo.player.play')}</span><span class="when-playing">${icon('pause')}${p.t('demo.player.pause')}</span></button>
          <button type="button" class="ds-btn ds-next" data-ds-next><span class="ds-timer" aria-hidden="true"></span>${p.t('demo.player.next')}${ICON_NEXT}</button>
        </div>
        <div class="ds-progress" aria-hidden="true"><i></i></div>
        <div class="ds-lists">${parts.map((part) => stepList(p, part, { whole })).join('')}</div>
        <div class="ds-foot">
          <button type="button" class="ds-zoom" data-ds-zoom aria-pressed="true">${ICON_ZOOM}${p.t('demo.player.zoom')}</button>
          ${p.e('span', 'demo.player.keys', 'class="ds-keys"')}
          ${foot}
        </div>
      </div>
    </div>
    <script type="application/json" data-ds-data>${playerData(parts)}</script>
  </div>`;
}

// The whole film with music, in a dialog: [data-ds-film-open] buttons open it.
export function filmDialog(p) {
  return `<dialog class="dialog ds-film" data-ds-film ${p.at({ 'aria-label': 'demo.film.label' })}>
  <button class="dialog-x" type="button" data-ds-film-close ${p.at({ 'aria-label': 'shell.dialog.close' })}>${icon('x')}</button>
  <video class="ds-film-video" data-src="${film.film.src}" data-lite-src="${film.film.lite}" poster="${film.film.poster}" width="720" height="1280" preload="none" controls playsinline></video>
</dialog>`;
}
export const filmButton = (p, cls = 'btn btn--ghost') => `<button type="button" class="${cls}" data-ds-film-open>${ICON_FILM}${p.t('demo.film.watch')}</button>`;
