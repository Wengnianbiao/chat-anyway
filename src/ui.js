import arrow from 'lucide/icons/arrow-up.svg?raw';
import at from 'lucide/icons/at-sign.svg?raw';
import check from 'lucide/icons/check.svg?raw';
import chevronDown from 'lucide/icons/chevron-down.svg?raw';
import chevronRight from 'lucide/icons/chevron-right.svg?raw';
import coffee from 'lucide/icons/coffee.svg?raw';
import compass from 'lucide/icons/compass.svg?raw';
import database from 'lucide/icons/database.svg?raw';
import download from 'lucide/icons/download.svg?raw';
import ellipsis from 'lucide/icons/ellipsis.svg?raw';
import feather from 'lucide/icons/feather.svg?raw';
import flask from 'lucide/icons/flask-conical.svg?raw';
import heart from 'lucide/icons/heart.svg?raw';
import lightbulb from 'lucide/icons/lightbulb.svg?raw';
import messages from 'lucide/icons/messages-square.svg?raw';
import orbit from 'lucide/icons/orbit.svg?raw';
import panelLeft from 'lucide/icons/panel-left.svg?raw';
import panelRight from 'lucide/icons/panel-right.svg?raw';
import pencil from 'lucide/icons/pencil.svg?raw';
import play from 'lucide/icons/play.svg?raw';
import plus from 'lucide/icons/plus.svg?raw';
import settings from 'lucide/icons/settings-2.svg?raw';
import sparkles from 'lucide/icons/sparkles.svg?raw';
import stop from 'lucide/icons/square.svg?raw';
import trash from 'lucide/icons/trash-2.svg?raw';
import upload from 'lucide/icons/upload.svg?raw';
import users from 'lucide/icons/users-round.svg?raw';
import x from 'lucide/icons/x.svg?raw';
import { appearances } from './state.js';

const icons = {
  arrow, at, check, chevronDown, chevronRight, coffee, compass, database, download, ellipsis, feather,
  flask, heart, lightbulb, messages, orbit, panelLeft, panelRight, pencil, play,
  plus, settings, sparkles, stop, trash, upload, users, x,
};

export function icon(name) {
  return icons[name].replace('<svg', '<svg aria-hidden="true" focusable="false"');
}

export function escape(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function avatar(appearance) {
  if (appearance === 'me') return '<span class="avatar tone-me" aria-hidden="true">我</span>';
  const { color, icon: glyph } = appearances[appearance] ?? appearances[0];
  return `<span class="avatar tone-${color}">${icon(glyph)}</span>`;
}

export function iconButton(action, glyph, label, extra = '') {
  return `<button type="button" class="icon-button ${extra}" data-action="${action}" title="${label}" aria-label="${label}">${icon(glyph)}</button>`;
}
