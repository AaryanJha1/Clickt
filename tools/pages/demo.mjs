// The Demo page: the step-by-step player (each part's app recording, Next to move on),
// a "find a feature" search, the five parts, and the whole film with music in a dialog.
// assets/js/demo.js makes it work; without JavaScript the recording keeps the browser's
// own controls and the step lists stay readable.
import { icon } from '../lib/icons.mjs';
import { url, storeButtons, androidDialog } from '../lib/shell.mjs';
import { film, player, filmDialog, filmButton, ICON_SEARCH } from '../lib/demo.mjs';

// The ideas under the search box: [copy key, query]. Each query finds real steps
// with the search in assets/js/demo.js; "|" separates alternatives.
const IDEAS = [
  ['record', 'record meeting|record'],
  ['tasks', 'tasks note'],
  ['repeat', 'repeat'],
  ['assign', 'give task'],
  ['ask', 'invite'],
  ['data', 'csv excel'],
  ['question', 'ask data|answers numbers|finding'],
  ['export', 'powerpoint'],
  ['present', 'full screen|second screen'],
  ['ai', 'ai|copilot'],
];
// A few steps per part to show on its card; each one plays that step.
const HIGHLIGHTS = {
  notes: ['record', 'extract', 'aiForm', 'languages'],
  checklist: ['priority', 'deadline', 'copilot'],
  teams: ['newTask', 'newInvite', 'announce', 'copilot'],
  builder: ['addData', 'run', 'copilot'],
  presentation: ['brand', 'slideCopilot', 'present', 'export'],
};

export default function demo(p) {
  const results = film.parts.map((part) => part.steps.map((s, i) => `<li class="df-item" style="--c:var(--${part.id})" data-part="${part.id}" hidden>
        <button type="button" class="df-hit" data-ds-jump="${part.id}:${i + 1}">
          <span class="mod mod--${part.id}">${p.t(`demo.part.${part.id}.name`)}</span>
          <span class="df-txt"><b>${p.t(`demo.step.${part.id}.${s.id}.t`)}</b> <span>${p.t(`demo.step.${part.id}.${s.id}.l`)}</span></span>
          <span class="df-go">${icon('arrow')}</span>
        </button>
      </li>`).join('')).join('');

  const cards = film.parts.map((part, i) => {
    const index = Object.fromEntries(part.steps.map((s, n) => [s.id, n + 1]));
    const hl = HIGHLIGHTS[part.id].filter((id) => index[id]).map((id) => `<li><button type="button" class="chip demo-hl" data-ds-jump="${part.id}:${index[id]}"><span class="dot"></span>${p.t(`demo.step.${part.id}.${id}.t`)}</button></li>`).join('');
    return `<article class="card demo-part" data-reveal style="--d:${i % 3};--c:var(--${part.id})">
        <div class="demo-part-top"><span class="ico-box">${icon(part.id)}</span><span class="mod mod--${part.id}">${p.t(`demo.part.${part.id}.name`)}</span></div>
        ${p.e('h3', `demo.part.${part.id}.line`)}
        <p class="demo-part-meta">${part.steps.length} ${p.t('demo.facts.steps')} · ${p.t(`demo.parts.on.${part.device}`)}</p>
        <div class="demo-part-hl">${p.e('span', 'demo.parts.includes', 'class="demo-part-label"')}<ul>${hl}</ul></div>
        <div class="demo-part-actions">
          <button type="button" class="btn btn--sm" data-ds-jump="${part.id}:0">${icon('play')}${p.t('demo.parts.watch')}</button>
          <a class="link-arrow" href="${url(part.id)}"><span>${p.t('demo.parts.more')} ${p.t(`demo.part.${part.id}.name`)}</span>${icon('arrow')}</a>
        </div>
      </article>`;
  }).join('');

  return `
<section class="page-hero demo-hero">
  <span class="glow glow--blue" style="width:640px;height:640px;left:-12%;top:-30%"></span>
  <span class="glow glow--peach" style="width:520px;height:520px;right:-10%;top:0"></span>
  <div class="wrap demo-head">
    <nav class="crumbs" data-reveal><a href="/">Clickt</a><span aria-hidden="true">/</span><span>${p.t('prod.crumbProduct')}</span><span aria-hidden="true">/</span><span>${p.t('demo.crumb')}</span></nav>
    ${p.e('h1', 'demo.title', 'class="title demo-title" data-reveal="wipe"')}
    ${p.e('p', 'demo.lead', 'class="lead" data-reveal style="--d:2"')}
    <div class="actions" data-reveal style="--d:3">
      <a class="btn btn--primary" href="#watch" data-ds-start>${icon('play')}${p.t('demo.watch')}</a>
      ${filmButton(p)}
    </div>
  </div>
</section>

<section class="section section--tight demo-watch" id="watch">
  <div class="wrap">
    ${player(p, { whole: true, foot: filmButton(p, 'ds-filmlink') })}
  </div>
</section>

<section class="section section--tight" id="find" data-demo-find-sec hidden>
  <div class="wrap wrap--narrow">
    <div class="sec-head center">${p.e('span', 'demo.find.kicker', 'class="eyebrow"')}${p.e('h2', 'demo.find.title', 'class="title" data-reveal="wipe"')}${p.e('p', 'demo.find.lead', 'class="lead"')}</div>
    <div class="df" data-demo-find>
      <div class="df-box">
        ${ICON_SEARCH}
        <input type="search" class="df-input" autocomplete="off" spellcheck="false" ${p.at({ 'aria-label': 'demo.find.label', placeholder: 'demo.find.placeholder' })}>
        <button type="button" class="df-clear" data-demo-clear hidden>${p.t('demo.find.clear')}</button>
      </div>
      <ul class="df-ideas">${IDEAS.map(([k, q]) => `<li><button type="button" class="chip" data-q="${q}">${p.t(`demo.find.ideas.${k}`)}</button></li>`).join('')}</ul>
      <ol class="df-results" aria-live="polite">${results}</ol>
      ${p.e('p', 'demo.find.none', 'class="df-none" hidden')}
    </div>
  </div>
</section>

<section class="section section--paper2" id="parts">
  <div class="wrap">
    <div class="sec-head">${p.e('span', 'demo.parts.kicker', 'class="eyebrow"')}${p.e('h2', 'demo.parts.title', 'class="title" data-reveal="wipe"')}${p.e('p', 'demo.parts.lead', 'class="lead"')}</div>
    <div class="demo-parts">${cards}</div>
  </div>
</section>

<section class="section section--tight" id="try">
  <div class="wrap">
    <div class="endcard" data-reveal="scale">
      <span class="glow glow--violet" style="width:520px;height:520px;left:-10%;top:-40%;opacity:.5"></span><span class="glow glow--peach" style="width:420px;height:420px;right:-8%;bottom:-40%;opacity:.35"></span>
      ${p.e('span', 'demo.end.kicker', 'class="eyebrow" style="color:rgba(255,255,255,.7)"')}
      ${p.e('h2', 'demo.end.title', 'class="title" style="margin-top:18px"')}
      ${p.e('p', 'demo.end.lead', 'class="lead"')}
      ${storeButtons(p)}
      <p class="note"><a href="${url('pricing')}" style="text-decoration:underline">${p.t('modulePages.common.ctaViewPlans')}</a></p>
    </div>
  </div>
</section>
${filmDialog(p)}
${androidDialog(p)}
`;
}
