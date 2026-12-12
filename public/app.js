import { api, uploadMedia, downloadMedia, mediaUrl } from './api.js';
import { createIdentity, unlockIdentity, encryptPayload, decryptPayload, encryptAttachment, decryptAttachment } from './secure.js';
import { savePrivateKey, loadPrivateKey, removePrivateKey, saveDraftBlob, loadDraftBlob, removeDraftBlob } from './vault.js';

const root = document.querySelector('#app');
const SVG_NS = 'http://www.w3.org/2000/svg';
const icons = {
  pulse: [['path', { d: 'M2 12h5l3-9 5 18 3-9h4' }]], search: [['circle', { cx: '11', cy: '11', r: '7' }], ['path', { d: 'm20 20-4-4' }]],
  bell: [['path', { d: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9' }], ['path', { d: 'M10 21h4' }]],
  plus: [['path', { d: 'M12 5v14M5 12h14' }]], close: [['path', { d: 'm18 6-12 12M6 6l12 12' }]],
  message: [['path', { d: 'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z' }]],
  users: [['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' }]],
  music: [['path', { d: 'M9 18V5l12-2v13' }], ['circle', { cx: '6', cy: '18', r: '3' }], ['circle', { cx: '18', cy: '16', r: '3' }]],
  play: [['path', { d: 'm8 5 11 7-11 7V5Z', fill: 'currentColor', stroke: 'none' }]], pause: [['path', { d: 'M8 5h3v14H8zM15 5h3v14h-3z', fill: 'currentColor', stroke: 'none' }]],
  heart: [['path', { d: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z' }]],
  comment: [['path', { d: 'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z' }]],
  image: [['rect', { x: '3', y: '3', width: '18', height: '18', rx: '3' }], ['circle', { cx: '8.5', cy: '8.5', r: '1.5' }], ['path', { d: 'm21 15-5-5L5 21' }]],
  mic: [['rect', { x: '9', y: '2', width: '6', height: '12', rx: '3' }], ['path', { d: 'M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8' }]],
  lock: [['rect', { x: '4', y: '10', width: '16', height: '11', rx: '2' }], ['path', { d: 'M8 10V7a4 4 0 1 1 8 0v3' }]],
  send: [['path', { d: 'm22 2-7 20-4-9-9-4 20-7ZM22 2 11 13' }]],
  arrowLeft: [['path', { d: 'm15 18-6-6 6-6M20 12H9' }]], chevron: [['path', { d: 'm9 18 6-6-6-6' }]],
  upload: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['path', { d: 'm17 8-5-5-5 5m5-5v12' }]],
  pin: [['path', { d: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z' }], ['circle', { cx: '12', cy: '10', r: '2.5' }]],
  graduation: [['path', { d: 'm2 10 10-5 10 5-10 5-10-5Z' }], ['path', { d: 'M6 12v5c3.5 2.5 8.5 2.5 12 0v-5m4-2v6' }]],
  briefcase: [['rect', { x: '3', y: '7', width: '18', height: '14', rx: '2' }], ['path', { d: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18m-11 0v2h4v-2' }]],
  calendar: [['rect', { x: '3', y: '5', width: '18', height: '16', rx: '2' }], ['path', { d: 'M16 3v4M8 3v4M3 11h18' }]],
  logout: [['path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }], ['path', { d: 'm16 17 5-5-5-5M21 12H9' }]],
  shield: [['path', { d: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z' }], ['path', { d: 'm9 12 2 2 4-4' }]],
  video: [['rect', { x: '3', y: '5', width: '13', height: '14', rx: '2' }], ['path', { d: 'm16 10 5-3v10l-5-3' }]],
  phone: [['path', { d: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3.2a2 2 0 0 1-.6 1.7L7.2 10.4a16 16 0 0 0 6.4 6.4l1.8-1.8a2 2 0 0 1 1.7-.6l3.2.5a2 2 0 0 1 1.7 2Z' }]],
  sparkle: [['path', { d: 'm12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z' }], ['path', { d: 'm19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z' }]],
  edit: [['path', { d: 'M12 20h9' }], ['path', { d: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z' }]],
  headphones: [['path', { d: 'M3 14v-3a9 9 0 0 1 18 0v3' }], ['path', { d: 'M5 14h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2Zm14 0h-1a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2Z' }]],
  clock: [['circle', { cx: '12', cy: '12', r: '10' }], ['path', { d: 'M12 6v6l4 2' }]],
  check: [['path', { d: 'm5 12 4 4L19 6' }]],
  more: [['circle', { cx: '5', cy: '12', r: '1' }], ['circle', { cx: '12', cy: '12', r: '1' }], ['circle', { cx: '19', cy: '12', r: '1' }]],
  closeCircle: [['circle', { cx: '12', cy: '12', r: '10' }], ['path', { d: 'm15 9-6 6m0-6 6 6' }]],
  copy: [['rect', { x: '8', y: '8', width: '13', height: '13', rx: '2' }], ['path', { d: 'M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3' }]],
  eyeOff: [['path', { d: 'm3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8' }], ['path', { d: 'M9.9 5.2A10.9 10.9 0 0 1 12 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.2-2.4 3.3M6.2 6.2C3.9 7.7 2.6 10 2.5 12c.4 1 1.6 2.8 3.7 4.2A10 10 0 0 0 12 18c.8 0 1.5-.1 2.2-.3' }]],
  flag: [['path', { d: 'M5 21V4m0 0c5-4 9 4 15 0v12c-6 4-10-4-15 0' }]],
  trash: [['path', { d: 'M3 6h18m-2 0-1 14H6L5 6m3 0V4h8v2m-6 4v6m4-6v6' }]]
};

const FRIEND_FILTERS = [
  ['firstName', 'Имя', 'Например, Мария'],
  ['lastName', 'Фамилия', 'Например, Иванова'],
  ['username', '@username', 'Например, @maria_k'],
  ['city', 'Город', 'Ростов или Ростов-на-Дону'],
  ['gender', 'Пол', 'Любой пол'],
  ['school', 'Школа', 'Название или сокращение'],
  ['education', 'Учёба', 'Вуз, колледж или филиал'],
  ['work', 'Работа', 'Компания или должность']
];

const state = {
  user: null, privateKey: null, keyBackup: null, hasAccounts: true, authMode: 'login', unlockMode: false,
  pages: {}, activePage: 'chats', currentPeer: null, chatList: [], chatSearch: '', users: [], usersQuery: '', searchTimer: null,
  friends: [], incomingRequests: [], friendsFinderOpen: false, peopleLoadToken: 0,
  referenceData: { cities: [], institutions: [] }, referenceDataPromise: null,
  posts: [], tracks: [], clips: [], activeMessages: [], pendingMessageIds: new Set(), expandedPostId: null, chatLoadToken: 0,
  modal: null, socket: null, audio: null, playingTrack: null, recording: null,
  postDraft: null, trackDraft: null, clipDraft: null, profileAvatarDraft: null, avatarData: null, selectedFile: null,
  openPostMenuId: null, objectUrls: new Set(), toastTimer: null, typingPeerId: null, currentUserProfile: null
};

function el(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null && text !== undefined) element.textContent = String(text);
  return element;
}
function append(parent, ...children) {
  for (const child of children) if (child !== null && child !== undefined) parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return parent;
}
function svgIcon(name, size = 18) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', String(size)); svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of icons[name] || icons.sparkle) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
    svg.append(shape);
  }
  return svg;
}
function actionButton(label, action, iconName = null, className = 'secondary-button') {
  const button = el('button', className);
  button.type = 'button'; button.dataset.action = action; button.append(...(iconName ? [svgIcon(iconName, 16)] : []), el('span', '', label));
  return button;
}
function iconButton(action, iconName, label, className = 'icon-only') {
  const button = el('button', className); button.type = 'button'; button.dataset.action = action; button.setAttribute('aria-label', label); button.title = label; button.append(svgIcon(iconName, 18)); return button;
}
function initials(user) {
  const name = String(user?.fullName || user?.username || '').trim();
  const parts = name.replace(/^@/, '').split(/[\s._-]+/).filter(Boolean);
  return (parts.slice(0, 2).map((part) => [...part][0]).join('') || '•').toLocaleUpperCase('ru-RU');
}
function colorClass(user) {
  const value = String(user?.id || user?.username || 'pulse');
  let hash = 0; for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return `tone-${Math.abs(hash) % 6}`;
}
function avatar(user, size = '') {
  const modifier = size ? `user-avatar--${size}` : 'user-avatar--default';
  const image = el('span', `user-avatar avatar ${modifier} ${size} ${colorClass(user)}${user?.online ? ' online' : ''}`);
  image.setAttribute('aria-label', user?.fullName || user?.username || 'Профиль');
  const url = mediaUrl(user?.avatarUrl);
  if (url) { const img = el('img'); img.src = url; img.alt = ''; img.loading = 'lazy'; image.append(img); }
  else image.append(el('span', 'avatar-initials', initials(user)));
  return image;
}
function safeMedia(src) { return mediaUrl(src); }
function shortTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}
function toast(message) {
  const layer = document.querySelector('.toast-layer');
  if (!layer) return;
  const item = el('div', 'toast'); item.append(svgIcon('check', 16), el('span', '', message)); layer.replaceChildren(item);
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => layer.replaceChildren(), 3300);
}
function makePage(title, subtitle) {
  const page = el('section', 'page-area'); page.dataset.page = title.toLocaleLowerCase('ru-RU');
  const header = el('header', 'page-header'); append(header, el('div', '', null));
  const titleBlock = header.firstElementChild; append(titleBlock, el('h1', '', title), el('p', '', subtitle));
  const content = el('div', 'page-content'); append(page, header, content);
  return { page, header, titleBlock, content };
}
function emptyState(iconName, title, description, actionLabel = '', action = '') {
  const panel = el('div', 'empty-state');
  append(panel, el('span', 'empty-icon'), el('h2', '', title), el('p', '', description));
  panel.querySelector('.empty-icon').append(svgIcon(iconName, 24));
  if (actionLabel && action) panel.append(actionButton(actionLabel, action, 'plus', 'primary-button'));
  return panel;
}
function formField(labelText, input, className = '') {
  const label = el('label', `form-field ${className}`);
  const heading = el('span', 'form-field-label', labelText);
  if (input?.required || input?.querySelector?.('[required]')) {
    const star = el('span', 'required-star', '*'); star.setAttribute('aria-hidden', 'true'); heading.append(star);
  }
  label.append(heading, input); return label;
}
function selectInput(name, options, value = '') {
  const select = el('select'); select.name = name;
  for (const [optionValue, label] of options) {
    const option = el('option', '', label); option.value = optionValue; select.append(option);
  }
  select.value = value;
  return select;
}
function textInput(name, placeholder, type = 'text', value = '') {
  const input = el('input'); input.type = type; input.name = name; input.placeholder = placeholder; input.value = value;
  input.autocomplete = type === 'password' ? 'current-password' : 'off'; return input;
}
function normalizedSuggestion(value) {
  return String(value || '').normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').trim();
}
async function loadReferenceData() {
  if (state.referenceDataPromise) return state.referenceDataPromise;
  state.referenceDataPromise = Promise.all([
    fetch('/data/russian-cities.json', { credentials: 'same-origin', cache: 'force-cache' }).then((response) => response.ok ? response.json() : []),
    fetch('/data/institutions.json', { credentials: 'same-origin', cache: 'force-cache' }).then((response) => response.ok ? response.json() : [])
  ]).then(([cities, institutions]) => {
    state.referenceData = {
      cities: Array.isArray(cities) ? cities : [],
      institutions: Array.isArray(institutions) ? institutions : []
    };
    return state.referenceData;
  }).catch(() => state.referenceData);
  return state.referenceDataPromise;
}
function autocompleteMatches(kind, rawQuery) {
  const query = normalizedSuggestion(rawQuery);
  if (query.length < 2) return [];
  if (kind === 'city') {
    return state.referenceData.cities.map((item) => {
      const name = normalizedSuggestion(item.name); const region = normalizedSuggestion(item.region);
      const match = name.includes(query) || region.includes(query);
      const score = name === query ? 0 : name.startsWith(query) ? 1 : region.startsWith(query) ? 2 : 3;
      return { value: item.name, label: `${item.name} · ${item.region}`, searchMatch: match, score };
    }).filter((item) => item.searchMatch).sort((a, b) => a.score - b.score || a.label.localeCompare(b.label, 'ru')).slice(0, 8);
  }
  return state.referenceData.institutions.map((item) => {
    const school = item.type === 'school';
    const allowed = kind === 'school' ? school : !school;
    const aliases = Array.isArray(item.aliases) ? item.aliases : [];
    const searchValues = [item.name, item.city, ...aliases].map(normalizedSuggestion);
    const matchIndex = searchValues.findIndex((value) => value.includes(query));
    const score = searchValues.some((value) => value === query) ? 0
      : searchValues.some((value) => value.startsWith(query)) ? 1 : 2;
    const suffix = item.city ? ` · ${item.city}` : '';
    return { value: item.name, label: `${item.name}${suffix}`, searchMatch: allowed && matchIndex >= 0, score };
  }).filter((item) => item.searchMatch).sort((a, b) => a.score - b.score || a.label.localeCompare(b.label, 'ru')).slice(0, 8);
}
let autocompleteSequence = 0;
function bindAutocomplete(input) {
  if (input.dataset.autocompleteReady) return;
  input.dataset.autocompleteReady = 'true';
  const kind = input.dataset.autocomplete;
  const wrapper = el('div', 'autocomplete-wrap');
  const list = el('div', 'autocomplete-list');
  list.id = `pulse-suggestions-${++autocompleteSequence}`; list.setAttribute('role', 'listbox'); list.hidden = true;
  input.parentNode.insertBefore(wrapper, input); wrapper.append(input, list);
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id); input.setAttribute('aria-expanded', 'false');
  let matches = []; let activeIndex = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); activeIndex = -1; };
  const render = () => {
    matches = autocompleteMatches(kind, input.value); activeIndex = -1;
    list.replaceChildren();
    for (const [index, item] of matches.entries()) {
      const option = el('button', 'autocomplete-option', item.label); option.type = 'button'; option.id = `${list.id}-option-${index}`;
      option.setAttribute('role', 'option'); option.setAttribute('aria-selected', 'false');
      option.addEventListener('pointerdown', (event) => event.preventDefault());
      option.addEventListener('click', () => {
        input.value = item.value; close(); input.dispatchEvent(new Event('input', { bubbles: true })); input.focus();
      });
      list.append(option);
    }
    list.hidden = matches.length === 0; input.setAttribute('aria-expanded', String(matches.length > 0));
  };
  input.addEventListener('input', render);
  input.addEventListener('focus', render);
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (event) => {
    if (list.hidden || !matches.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      activeIndex = (activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
      for (const [index, option] of [...list.children].entries()) {
        const active = index === activeIndex; option.classList.toggle('active', active); option.setAttribute('aria-selected', String(active));
      }
      input.setAttribute('aria-activedescendant', `${list.id}-option-${activeIndex}`);
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault(); list.children[activeIndex]?.click();
    } else if (event.key === 'Escape') close();
  });
}
function enhanceAutocomplete(container = document) {
  const attach = () => container.querySelectorAll('[data-autocomplete]').forEach((input) => {
    if (input.isConnected) bindAutocomplete(input);
  });
  if (state.referenceData.cities.length || state.referenceData.institutions.length) { attach(); return; }
  void loadReferenceData().then(attach);
}
function birthDateField(labelText, initialIso = '', { required = false } = {}) {
  const field = el('div', 'form-field birth-date-field');
  const fieldTitle = el('span', 'form-field-label', labelText);
  if (required) { const star = el('span', 'required-star', '*'); star.setAttribute('aria-hidden', 'true'); fieldTitle.append(star); }
  field.append(fieldTitle);
  const control = el('div', 'birth-date-control');
  const parts = el('div', 'birth-date-parts');
  const makeSelect = (part, label, placeholder, values) => {
    const select = el('select'); select.dataset.birthDatePart = part; select.setAttribute('aria-label', label);
    const blank = el('option', '', placeholder); blank.value = ''; select.append(blank);
    for (const [value, text] of values) { const option = el('option', '', text); option.value = value; select.append(option); }
    return select;
  };
  const day = makeSelect('day', 'День рождения', 'День', Array.from({ length: 31 }, (_, index) => {
    const value = String(index + 1).padStart(2, '0'); return [value, value];
  }));
  const monthNames = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const month = makeSelect('month', 'Месяц рождения', 'Месяц', monthNames.map((name, index) => [String(index + 1).padStart(2, '0'), name]));
  const currentYear = new Date().getFullYear();
  const year = makeSelect('year', 'Год рождения', 'Год', Array.from({ length: currentYear - 1899 }, (_, index) => {
    const value = String(currentYear - index); return [value, value];
  }));
  append(parts, day, month, year);
  const manual = el('input', 'birth-date-manual'); manual.type = 'text'; manual.name = 'birthDateDisplay';
  manual.inputMode = 'numeric'; manual.autocomplete = 'bday'; manual.placeholder = 'ДД.ММ.ГГГГ'; manual.maxLength = 10;
  manual.setAttribute('aria-label', labelText); manual.required = required;
  const requiredMessage = 'Укажите дату рождения — это поле обязательно для регистрации.';
  manual.setCustomValidity(required ? requiredMessage : '');
  const hidden = el('input'); hidden.type = 'hidden'; hidden.name = 'birthDate'; hidden.dataset.role = 'birth-date-value';
  const hint = el('small', 'birth-date-help', 'Выберите день, месяц и год или введите дату в формате ДД.ММ.ГГГГ.');
  append(control, parts, manual, hidden, hint); field.append(control);

  const pad = (value) => String(value).padStart(2, '0');
  const toIso = (dayValue, monthValue, yearValue) => {
    if (!dayValue || !monthValue || !yearValue) return '';
    const iso = `${String(yearValue).padStart(4, '0')}-${pad(monthValue)}-${pad(dayValue)}`;
    const date = new Date(`${iso}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso || iso > new Date().toISOString().slice(0, 10)) return '';
    return iso;
  };
  const showIso = (iso) => {
    const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match || !toIso(match[3], match[2], match[1])) return false;
    const [, y, m, d] = match;
    day.value = d; month.value = m; year.value = String(Number(y));
    manual.value = `${d}.${m}.${y}`; hidden.value = iso; manual.setCustomValidity('');
    return true;
  };
  const syncFromParts = () => {
    const iso = toIso(day.value, month.value, year.value);
    hidden.value = '';
    if (!iso) {
      manual.value = '';
      const hasSelection = Boolean(day.value || month.value || year.value);
      manual.setCustomValidity(hasSelection ? 'Выберите корректные день, месяц и год не позднее сегодняшнего дня.' : (required ? requiredMessage : ''));
      return;
    }
    showIso(iso);
  };
  const syncFromManual = () => {
    const digits = manual.value.replace(/\D/g, '').slice(0, 8);
    const display = digits.length > 4 ? `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`
      : digits.length > 2 ? `${digits.slice(0, 2)}.${digits.slice(2)}` : digits;
    manual.value = display;
    hidden.value = '';
    if (!digits) {
      day.value = ''; month.value = ''; year.value = ''; manual.setCustomValidity(required ? requiredMessage : ''); return;
    }
    if (digits.length !== 8) { manual.setCustomValidity('Введите дату полностью в формате ДД.ММ.ГГГГ.'); return; }
    const iso = toIso(digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8));
    if (!iso) { manual.setCustomValidity('Укажите существующую дату не позднее сегодняшнего дня.'); return; }
    showIso(iso);
  };
  for (const select of [day, month, year]) select.addEventListener('change', syncFromParts);
  manual.addEventListener('input', syncFromManual);
  if (initialIso) showIso(initialIso);
  return field;
}
function updateError(container, message) {
  const target = container?.querySelector('.auth-error, .inline-error');
  if (target) target.textContent = message || '';
}

/* Authentication gateway */
function authLogo() {
  const brand = el('div', 'auth-brand'); const mark = el('span', 'brand-mark');
  const svg = document.createElementNS(SVG_NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2.1'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(SVG_NS, 'path'); path.setAttribute('d', icons.pulse[0][1].d); svg.append(path); mark.append(svg);
  append(brand, mark, el('strong', '', 'ПУЛЬС')); return brand;
}
function showAuth({ mode = 'login', hasAccounts = true, unlock = false, prefillLogin = '', error = '' } = {}) {
  state.authMode = mode; state.hasAccounts = hasAccounts; state.unlockMode = unlock; state.authError = error; state.prefillLogin = prefillLogin;
  root.replaceChildren();
  const shell = el('main', 'auth-shell'); append(shell, el('div', 'auth-backdrop'));
  const card = el('section', 'auth-card');
  append(card, authLogo());
  const title = el('h1', 'auth-title', unlock ? 'Разблокировать профиль' : (mode === 'register' ? 'Создайте свой Пульс' : 'С возвращением'));
  const subtitle = el('p', 'auth-subtitle', unlock ? 'Введите пароль, чтобы восстановить закрытый ключ и открыть свои переписки.' : (mode === 'register' ? 'Создайте аккаунт и найдите людей, с которыми хочется быть на связи.' : 'Войдите, чтобы быть ближе к своим людям.'));
  append(card, title, subtitle);
  if (!unlock) {
    const tabs = el('div', 'auth-tabs');
    const loginTab = el('button', `auth-tab ${mode === 'login' ? 'active' : ''}`, 'Войти'); loginTab.type = 'button'; loginTab.dataset.action = 'auth-mode'; loginTab.dataset.mode = 'login';
    const registerTab = el('button', `auth-tab ${mode === 'register' ? 'active' : ''}`, 'Создать аккаунт'); registerTab.type = 'button'; registerTab.dataset.action = 'auth-mode'; registerTab.dataset.mode = 'register';
    tabs.append(loginTab, registerTab); card.append(tabs);
  }
  const form = el('form', 'auth-form'); form.dataset.form = mode === 'register' && !unlock ? 'register' : 'login';
  const errorBox = el('div', 'auth-error'); errorBox.setAttribute('role', 'alert'); errorBox.textContent = error;
  if (mode === 'register' && !unlock) {
    const row = el('div', 'auth-grid');
    const fullName = textInput('fullName', 'Например, Анна Петрова'); fullName.autocomplete = 'name'; fullName.required = true; fullName.maxLength = 80;
    const username = textInput('username', 'Имя в Пульсе'); username.autocomplete = 'username'; username.required = true; username.minLength = 3; username.maxLength = 24;
    row.append(formField('Имя и фамилия', fullName), formField('Никнейм · @username', username));
    const login = textInput('login', 'Email или логин'); login.autocomplete = 'email'; login.required = true; login.maxLength = 254;
    const password = textInput('password', 'Не менее 10 символов', 'password'); password.autocomplete = 'new-password'; password.required = true; password.minLength = 10; password.maxLength = 128; password.dataset.role = 'password-strength';
    const passwordField = formField('Пароль', password);
    const meter = el('span', 'password-meter-fill'); const meterTrack = el('div', 'password-meter'); meterTrack.append(meter);
    const strength = el('span', 'password-hint', 'Добавьте длину, цифры и разные регистры.'); append(passwordField, meterTrack, strength); passwordField.dataset.strength = 'true';
    const avatarInput = el('input'); avatarInput.type = 'file'; avatarInput.name = 'avatar'; avatarInput.accept = 'image/jpeg,image/png,image/webp'; avatarInput.hidden = true; avatarInput.dataset.role = 'avatar-file';
    const avatarRow = el('div', 'auth-avatar-row');
    const preview = el('span', 'user-avatar avatar user-avatar--large avatar-preview'); preview.append(svgIcon('users', 24));
    const avatarCopy = el('div', 'auth-avatar-copy');
    append(avatarCopy, el('strong', '', 'Фото профиля'), el('span', '', 'JPEG, PNG или WebP · до 3 МБ'), actionButton('Выбрать фото', 'choose-avatar', 'image', 'secondary-button'));
    append(avatarRow, preview, avatarCopy, avatarInput);
    const profileSection = el('section', 'auth-profile-section');
    profileSection.append(el('h2', 'auth-profile-title', 'Анкета'));
    const profileGrid = el('div', 'auth-grid auth-profile-grid');
    const city = textInput('city', 'Например, Ростов-на-Дону'); city.maxLength = 100; city.required = true; city.dataset.autocomplete = 'city'; city.classList.add('city-input');
    const cityRequiredMessage = 'Укажите город — это поле обязательно для регистрации.';
    city.setCustomValidity(cityRequiredMessage);
    city.addEventListener('input', () => city.setCustomValidity(city.value.trim() ? '' : cityRequiredMessage));
    const birthDate = birthDateField('Дата рождения', '', { required: true });
    const gender = selectInput('gender', [['', 'Выберите пол'], ['female', 'Женский'], ['male', 'Мужской'], ['other', 'Другое']]); gender.required = true;
    const school = textInput('school', 'Школа или сокращение'); school.maxLength = 160; school.dataset.autocomplete = 'school';
    const education = textInput('education', 'Вуз, колледж или филиал'); education.maxLength = 160; education.dataset.autocomplete = 'education';
    const work = textInput('work', 'Компания или должность'); work.maxLength = 160;
    const interests = textInput('interests', 'Например, музыка, путешествия'); interests.maxLength = 240;
    const bio = el('textarea'); bio.name = 'bio'; bio.maxLength = 600; bio.rows = 3; bio.placeholder = 'Коротко расскажите о себе…';
    profileGrid.append(
      formField('Город', city), birthDate, formField('Пол', gender), formField('Школа', school),
      formField('Образование', education), formField('Работа', work), formField('Интересы', interests),
      formField('О себе', bio, 'auth-profile-bio')
    );
    profileSection.append(profileGrid);
    form.append(row, formField('Email или логин', login), passwordField, avatarRow, profileSection);
  } else {
    const login = textInput('login', 'Email или никнейм', 'text', prefillLogin); login.autocomplete = 'username'; login.required = true; login.maxLength = 254;
    const password = textInput('password', unlock ? 'Пароль для расшифровки ключа' : 'Пароль', 'password'); password.autocomplete = 'current-password'; password.required = true; password.maxLength = 128;
    form.append(formField('Email или никнейм', login), formField('Пароль', password));
  }
  form.append(errorBox);
  const submit = el('button', 'primary-button auth-submit', mode === 'register' && !unlock ? 'Зарегистрироваться' : 'Войти в Пульс'); submit.type = 'submit';
  form.append(submit);
  const footnote = el('p', 'auth-footnote', 'Приватный ключ шифрования создаётся в браузере и не передаётся серверу в открытом виде.');
  append(card, form, footnote); shell.append(card); root.append(shell); enhanceAutocomplete(root);
}
function passwordScore(value) {
  let score = 0;
  if (value.length >= 10) score++;
  if (value.length >= 14) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value)) score++;
  if (/[^a-zA-Z0-9]/.test(value)) score++;
  return Math.min(5, score);
}
function updatePasswordMeter(input) {
  const field = input.closest('[data-strength]'); if (!field) return;
  const score = passwordScore(input.value);
  const meter = field.querySelector('.password-meter-fill');
  const text = field.querySelector('.password-hint');
  const labels = ['Добавьте длину, цифры и разные регистры.', 'Очень слабый', 'Слабый', 'Средний', 'Хороший', 'Надёжный пароль'];
  meter.style.width = `${score * 20}%`;
  meter.dataset.score = String(score);
  text.textContent = labels[score];
  meter.classList.toggle('strong', score >= 4);
}
function readDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Не удалось прочитать файл.')); reader.readAsDataURL(file);
  });
}
async function prepareAvatar(file) {
  await validateFile(file, 'image');
  if (file.size > 3 * 1024 * 1024) throw new Error('Аватар должен быть меньше 3 МБ.');
  const image = await createImageBitmap(file);
  const edge = 512; const ratio = Math.min(1, edge / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.width * ratio)); canvas.height = Math.max(1, Math.round(image.height * ratio));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height); image.close?.();
  return canvas.toDataURL('image/jpeg', .84);
}
async function submitAuth(form) {
  const formData = new FormData(form); const submit = form.querySelector('[type="submit"]'); const errorBox = form.querySelector('.auth-error');
  submit.disabled = true; submit.textContent = state.authMode === 'register' && !state.unlockMode ? 'Создаём аккаунт…' : 'Проверяем…';
  if (errorBox) errorBox.textContent = '';
  try {
    const password = String(formData.get('password') || '');
    if (form.dataset.form === 'register') {
      const identity = await createIdentity(password);
      const response = await api('/api/auth/register', { method: 'POST', body: {
        fullName: formData.get('fullName'), username: formData.get('username'), login: formData.get('login'), password,
        publicKey: identity.publicKey, keyBackup: identity.keyBackup, avatarData: state.avatarData || null,
        bio: formData.get('bio') || '', city: formData.get('city') || '', birthDate: formData.get('birthDate') || '',
        gender: formData.get('gender') || '', school: formData.get('school') || '',
        education: formData.get('education') || '', work: formData.get('work') || '', interests: formData.get('interests') || ''
      } });
      await savePrivateKey(response.user.id, identity.privateKey);
      state.user = response.user; state.privateKey = identity.privateKey; state.keyBackup = response.keyBackup; state.avatarData = null;
    } else {
      const response = await api('/api/auth/login', { method: 'POST', body: { login: formData.get('login'), password } });
      let privateKey = await loadPrivateKey(response.user.id);
      if (!privateKey) privateKey = await unlockIdentity(password, response.keyBackup);
      await savePrivateKey(response.user.id, privateKey);
      state.user = response.user; state.privateKey = privateKey; state.keyBackup = response.keyBackup;
    }
    state.unlockMode = false;
    await mountApplication();
    await openSharedPostFromHash();
  } catch (error) {
    if (errorBox) errorBox.textContent = error.message || 'Не удалось войти. Попробуйте ещё раз.';
    submit.disabled = false; submit.textContent = form.dataset.form === 'register' ? 'Зарегистрироваться' : 'Войти в Пульс';
  }
}

/* Application shell and state-driven navigation */
const pages = ['feed', 'chats', 'friends', 'music', 'clips', 'profile'];
const labels = { feed: 'Лента', chats: 'Чаты', friends: 'Друзья', music: 'Музыка', clips: 'Клипы', profile: 'Профиль' };
async function mountApplication() {
  if (!state.user || !state.privateKey) return;
  if (state.socket) { state.socket.disconnect(); state.socket = null; }
  state.audio?.pause(); state.audio = null; state.playingTrack = null;
  revokeUrls();
  root.replaceChildren();
  const shell = el('div', 'app-shell');
  const header = buildHeader();
  const main = el('main', 'main-pages');
  state.pages = {};
  state.pageParts = {};
  for (const pageName of pages) {
    const built = buildPage(pageName);
    built.page.hidden = pageName !== state.activePage;
    state.pages[pageName] = built.page;
    state.pageParts[pageName] = built;
    main.append(built.page);
  }
  const dock = buildPlayerDock();
  const modalRoot = el('div', 'modal-root'); modalRoot.setAttribute('aria-live', 'polite');
  const toastLayer = el('div', 'toast-layer'); toastLayer.setAttribute('aria-live', 'polite');
  append(shell, header, main, dock, modalRoot, toastLayer); root.append(shell); enhanceAutocomplete(root);
  setupAudioDock(dock);
  updateHeaderUser();
  switchPage(state.activePage, false);
  connectRealtime();
}
function buildHeader() {
  const appHeader = el('div', 'app-header');
  const header = el('header', 'topbar');
  const brand = el('button', 'brand'); brand.type = 'button'; brand.dataset.action = 'navigate'; brand.dataset.page = 'feed';
  const mark = el('span', 'brand-mark'); const svg = document.createElementNS(SVG_NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  const pulsePath = document.createElementNS(SVG_NS, 'path'); pulsePath.setAttribute('d', icons.pulse[0][1].d); svg.append(pulsePath); mark.append(svg);
  append(brand, mark, el('span', 'brand-word', 'ПУЛЬС'), el('span', 'brand-caption', 'Люди · Музыка · Больше, чем общение'));
  const actions = el('div', 'header-actions');
  const searchLabel = el('label', 'global-search'); searchLabel.append(svgIcon('search', 17));
  const search = el('input'); search.type = 'search'; search.placeholder = 'Поиск по Пульсу…'; search.autocomplete = 'off'; search.setAttribute('aria-label', 'Поиск по Пульсу'); search.dataset.role = 'global-search'; searchLabel.append(search);
  const notifications = iconButton('notifications', 'bell', 'Уведомления'); notifications.classList.add('notification-button');
  const profile = el('button', 'profile-trigger'); profile.type = 'button'; profile.dataset.action = 'navigate'; profile.dataset.page = 'profile';
  append(profile, avatar(state.user, 'small'), (() => { const copy = el('span', 'profile-trigger-copy'); append(copy, el('strong', '', state.user.fullName), `@${state.user.username}`); return copy; })());
  append(actions, searchLabel, notifications, profile); append(header, brand, actions);
  const nav = el('nav', 'primary-nav'); nav.setAttribute('aria-label', 'Разделы Пульса');
  for (const page of pages.filter((key) => key !== 'profile')) {
    const tab = el('button', `nav-tab ${page === state.activePage ? 'active' : ''}`, labels[page]); tab.type = 'button'; tab.dataset.action = 'navigate'; tab.dataset.page = page; tab.dataset.nav = page; nav.append(tab);
  }
  appHeader.append(header, nav);
  return appHeader;
}
function updateHeaderUser() {
  const header = document.querySelector('.topbar'); if (!header) return;
  const profile = header.querySelector('.profile-trigger'); if (!profile) return;
  profile.replaceChildren(avatar(state.user, 'small'));
  const copy = el('span', 'profile-trigger-copy'); append(copy, el('strong', '', state.user.fullName), `@${state.user.username}`); profile.append(copy);
}
function buildPage(name) {
  const title = labels[name];
  const subtitles = { feed: 'Моменты людей, которые вам близки', chats: 'Личные переписки защищены ECDH и AES-GCM', friends: 'Найдите людей и начните общение', music: 'Музыка, которой делятся пользователи', clips: 'Короткие видео сообщества', profile: 'Ваш аккаунт и публикации' };
  const base = makePage(title, subtitles[name]);
  base.page.dataset.page = name;
  if (name === 'feed') buildFeedPage(base);
  if (name === 'chats') buildChatsPage(base);
  if (name === 'friends') buildFriendsPage(base);
  if (name === 'music') buildMusicPage(base);
  if (name === 'clips') buildClipsPage(base);
  if (name === 'profile') buildProfilePage(base);
  return base;
}
function switchPage(name, load = true) {
  if (!state.pages?.[name]) return;
  state.activePage = name;
  for (const [pageName, page] of Object.entries(state.pages)) page.hidden = pageName !== name;
  if (name !== 'chats') state.pageParts.chats?.chatLayout?.classList.remove('conversation-open');
  document.querySelectorAll('[data-nav]').forEach((tab) => {
    const active = tab.dataset.nav === name;
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
  });
  const search = document.querySelector('[data-role="global-search"]');
  if (search) search.placeholder = name === 'friends' ? 'Найти человека…' : 'Поиск по Пульсу…';
  if (load) void refreshPage(name);
}
async function refreshPage(name) {
  if (!state.user) return;
  try {
    if (name === 'feed') await loadPosts(false);
    else if (name === 'chats') await refreshChats();
    else if (name === 'friends') await loadPeople(readPeopleFilters());
    else if (name === 'music') await loadTracks();
    else if (name === 'clips') await loadClips();
    else if (name === 'profile') await loadProfile();
  } catch (error) { showPageError(name, error.message); }
}
function showPageError(name, message) {
  const content = state.pageParts[name]?.content; if (!content) return;
  let error = content.querySelector('[data-role="page-error"]');
  if (!error) {
    error = el('div', 'page-error'); error.dataset.role = 'page-error'; error.setAttribute('role', 'alert');
    error.append(svgIcon('closeCircle', 17), el('span', '', message), actionButton('Повторить', 'retry-page', 'arrowLeft', 'quiet-button'));
    error.querySelector('[data-action="retry-page"]').dataset.page = name;
    content.prepend(error);
  } else error.querySelector('span').textContent = message;
}
function clearPageError(name) {
  state.pageParts[name]?.content.querySelector('[data-role="page-error"]')?.remove();
}
function searchValue() {
  return document.querySelector('[data-role="global-search"]')?.value?.trim() || '';
}
function readPeopleFilters() {
  return Object.fromEntries(FRIEND_FILTERS.map(([key]) => [
    key, document.querySelector(`[data-role="friends-filter"][data-filter="${key}"]`)?.value?.trim() || ''
  ]));
}
function describePeopleFilters(filters) {
  return FRIEND_FILTERS.filter(([key]) => filters[key]).map(([key, label]) => `${label}: ${filters[key]}`).join(' · ');
}

/* Feed */
function buildFeedPage(base) {
  const headerActions = el('div', 'page-actions');
  headerActions.append(actionButton('Новая запись', 'new-post', 'plus', 'primary-button')); base.header.append(headerActions);
  const layout = el('div', 'feed-layout'); const main = el('section', 'feed-main'); const list = el('div', 'post-list'); list.dataset.role = 'post-list';
  const aside = el('aside', 'feed-aside');
  const asidePanel = el('section', 'glass-card aside-panel'); append(asidePanel, el('h2', '', 'Ваш круг'), el('p', '', 'Здесь появятся публикации людей, которых вы найдёте в Пульсе.'), actionButton('Найти людей', 'navigate-friends', 'users', 'secondary-button'));
  append(main, list); append(aside, asidePanel); append(layout, main, aside); base.content.append(layout);
}
async function loadPosts(mineOnly = false) {
  const { posts } = await api(`/api/posts${mineOnly ? '?mine=1' : ''}`);
  clearPageError(mineOnly ? 'profile' : 'feed');
  if (mineOnly) {
    state.profilePosts = posts;
    if (state.activePage === 'profile') renderPostList(state.pageParts.profile.profileRoot.querySelector('[data-role="profile-post-list"]'), posts);
  } else state.posts = posts;
  if (state.activePage === 'feed' && !mineOnly) renderPostList(state.pageParts.feed.content.querySelector('[data-role="post-list"]'), posts);
  return posts;
}
function activePostList() {
  return state.activePage === 'profile'
    ? state.pageParts.profile?.profileRoot?.querySelector('[data-role="profile-post-list"]')
    : state.pageParts.feed?.content?.querySelector('[data-role="post-list"]');
}
function activePosts() {
  return state.activePage === 'profile' ? state.profilePosts || [] : state.posts;
}
function renderActivePosts() { renderPostList(activePostList(), activePosts()); }
function renderPostList(container, posts) {
  if (!container) return;
  const query = (document.querySelector('[data-role="global-search"]')?.value || '').trim().toLocaleLowerCase('ru-RU');
  const visible = posts.filter((post) => !query || `${post.content} ${post.author.fullName} @${post.author.username}`.toLocaleLowerCase('ru-RU').includes(query));
  if (!visible.length) {
    container.replaceChildren(emptyState('message', query ? 'Совпадений нет' : 'В ленте пока пусто', query ? 'Попробуйте изменить поисковый запрос.' : 'Опубликуйте первую запись или найдите людей, чтобы наполнить ленту.', query ? 'Найти людей' : 'Опубликовать запись', query ? 'navigate-friends' : 'new-post'));
    return;
  }
  container.replaceChildren(...visible.map(renderPostCard));
}
function renderPostCard(post) {
  const card = el('article', 'glass-card post-card'); card.dataset.postId = post.id;
  const head = el('div', 'post-card-head'); append(head, avatar(post.author, 'small'));
  const author = el('div', 'post-author'); append(author, el('strong', '', post.author.fullName), el('span', '', `@${post.author.username} · ${shortTime(post.createdAt)}`));
  const more = iconButton('post-more', 'more', 'Действия с записью'); more.dataset.id = post.id;
  more.setAttribute('aria-haspopup', 'menu');
  more.setAttribute('aria-expanded', String(state.openPostMenuId === post.id));
  append(head, author, more);
  if (state.openPostMenuId === post.id) head.append(renderPostMenu(post));
  card.append(head);
  if (post.content) card.append(el('p', 'post-content', post.content));
  const imageUrl = safeMedia(post.mediaUrl);
  if (imageUrl) { const image = el('img', 'post-media'); image.src = imageUrl; image.alt = 'Фото в публикации'; image.loading = 'lazy'; card.append(image); }
  const controls = el('div', 'post-controls');
  const like = el('button', `post-like ${post.liked ? 'liked' : ''}`); like.type = 'button'; like.dataset.action = 'like-post'; like.dataset.id = post.id; append(like, svgIcon('heart', 16), el('span', '', String(post.likes || 0)));
  const comments = el('button', ''); comments.type = 'button'; comments.dataset.action = 'focus-post-comment'; comments.dataset.id = post.id; append(comments, svgIcon('comment', 16), el('span', '', `Комментарии · ${(post.comments || []).length}`));
  const share = el('button', ''); share.type = 'button'; share.dataset.action = 'share-post'; share.dataset.id = post.id; append(share, svgIcon('send', 15), el('span', '', 'Поделиться'));
  controls.append(like, comments, share); card.append(controls, renderComments(post));
  return card;
}
function renderPostMenu(post) {
  const menu = el('div', 'post-actions-menu'); menu.setAttribute('role', 'menu');
  const ownPost = post.author.id === state.user?.id;
  const actions = ownPost
    ? [['Редактировать', 'edit-post', 'edit'], ['Удалить', 'confirm-delete-post', 'trash']]
    : [['Скопировать ссылку', 'copy-post-link', 'copy'], ['Пожаловаться', 'report-post', 'flag'], ['Скрыть из ленты', 'hide-post', 'eyeOff']];
  for (const [label, action, icon] of actions) {
    const button = actionButton(label, action, icon, `post-menu-item${action === 'confirm-delete-post' ? ' danger' : ''}`);
    button.dataset.id = post.id; button.setAttribute('role', 'menuitem'); menu.append(button);
  }
  return menu;
}
function renderComments(post) {
  const box = el('div', 'comment-list');
  for (const comment of post.comments || []) {
    const row = el('div', 'comment-row'); append(row, avatar(comment.author, 'small'), el('span', '', null));
    const text = row.lastElementChild; text.append(el('strong', '', comment.author.fullName), document.createTextNode(comment.content)); box.append(row);
  }
  const form = el('form', 'comment-form'); form.dataset.form = 'post-comment'; form.dataset.id = post.id;
  const input = el('input'); input.name = 'content'; input.placeholder = 'Напишите комментарий…'; input.maxLength = 500; input.required = true;
  const submit = iconButton('noop', 'send', 'Отправить комментарий'); submit.type = 'submit'; submit.className = 'comment-submit'; submit.removeAttribute('data-action'); form.append(input, submit); box.append(form); return box;
}
function openPostModal() {
  const { backdrop, body, form } = createModal('Новая запись', 'Добавьте текст или прикрепите изображение.');
  form.dataset.form = 'create-post';
  const textarea = el('textarea'); textarea.name = 'content'; textarea.maxLength = 4000; textarea.placeholder = 'Что хотите рассказать?'; textarea.className = 'composer-input';
  const fileInput = el('input'); fileInput.type = 'file'; fileInput.accept = 'image/jpeg,image/png,image/webp'; fileInput.hidden = true; fileInput.dataset.role = 'post-file';
  const tools = el('div', 'composer-tools'); const attach = actionButton('Фото', 'choose-post-image', 'image', 'secondary-button'); const preview = el('img', 'draft-preview'); preview.hidden = true; preview.dataset.role = 'post-preview';
  append(tools, attach, fileInput); form.append(formField('Текст', textarea), tools, preview);
  const error = el('div', 'inline-error'); form.append(error);
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button'));
  const publish = el('button', 'primary-button', 'Опубликовать'); publish.type = 'submit'; footer.append(publish); form.append(footer); body.append(form); state.modal = { type: 'create-post', backdrop };
}
async function publishPost(form) {
  const content = new FormData(form).get('content')?.toString().trim() || '';
  const draft = state.postDraft;
  let mediaId = null;
  const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
  try {
    if (draft) mediaId = (await uploadDraft(draft, 'image')).id;
    const { post } = await api('/api/posts', { method: 'POST', body: { content, mediaId } });
    if (draft) { disposeDraft(draft); state.postDraft = null; }
    state.profilePosts = [post, ...(state.profilePosts || []).filter((item) => item.id !== post.id)];
    state.posts = [post, ...state.posts.filter((item) => item.id !== post.id)];
    closeModal();
    if (state.activePage === 'profile') renderProfile();
    if (state.activePage === 'feed') renderPostList(state.pageParts.feed.content.querySelector('[data-role="post-list"]'), state.posts);
    toast('Запись опубликована.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; }
}
function openShareModal(post) {
  const { body } = createModal('Поделиться в чате', 'Выберите диалог. Текст записи будет зашифрован для собеседника.');
  const list = el('div', 'share-list');
  if (!state.chatList.length) list.append(emptyState('message', 'Диалогов пока нет', 'Найдите человека и начните переписку, чтобы делиться записями.', 'Найти людей', 'navigate-friends'));
  for (const chat of state.chatList) {
    const button = el('button', 'modal-contact'); button.type = 'button'; button.dataset.action = 'share-to-peer'; button.dataset.id = chat.peer.id;
    append(button, avatar(chat.peer, 'small'), el('span', '', chat.peer.fullName), svgIcon('chevron', 15)); list.append(button);
  }
  body.append(list); state.modal = { type: 'share-post', post };
}
function openEditPostModal(post) {
  const { body, form } = createModal('Редактировать запись', 'Изменения сразу появятся в ленте.');
  form.dataset.form = 'edit-post'; form.dataset.id = post.id; state.modal.type = 'edit-post';
  const content = el('textarea'); content.name = 'content'; content.maxLength = 4000; content.rows = 6; content.className = 'composer-input'; content.value = post.content || '';
  const error = el('div', 'inline-error');
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button'));
  const submit = el('button', 'primary-button', 'Сохранить'); submit.type = 'submit'; footer.append(submit);
  form.append(formField('Текст записи', content), error, footer); body.append(form);
}
async function savePostEdit(form) {
  const content = new FormData(form).get('content')?.toString() || '';
  const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
  try {
    const { post } = await api(`/api/posts/${encodeURIComponent(form.dataset.id)}`, { method: 'PATCH', body: { content } });
    replacePostInState(post); state.openPostMenuId = null; closeModal(); renderActivePosts(); toast('Запись обновлена.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; }
}
function replacePostInState(post) {
  for (const list of [state.posts, state.profilePosts || []]) {
    const index = list.findIndex((item) => item.id === post.id);
    if (index !== -1) list[index] = post;
  }
}
function openDeletePostModal(postId) {
  const { body } = createModal('Удалить запись?', 'Запись и её комментарии будут удалены из ленты. Это действие нельзя отменить.');
  const error = el('div', 'inline-error'); error.dataset.role = 'delete-post-error';
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button'));
  const remove = actionButton('Удалить запись', 'delete-post', 'trash', 'danger-button'); remove.dataset.id = postId;
  footer.append(remove); body.append(error, footer); state.modal = { type: 'delete-post', postId };
}
async function deletePost(postId, button) {
  if (button) button.disabled = true;
  try {
    await api(`/api/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' });
    state.posts = state.posts.filter((post) => post.id !== postId);
    state.profilePosts = (state.profilePosts || []).filter((post) => post.id !== postId);
    if (state.expandedPostId === postId) state.expandedPostId = null;
    state.openPostMenuId = null; closeModal(); renderActivePosts(); toast('Запись удалена.');
  } catch (error) {
    const target = document.querySelector('[data-role="delete-post-error"]');
    if (target) target.textContent = error.message;
    if (button) button.disabled = false; else throw error;
  }
}
function openReportPostModal(postId) {
  const { body, form } = createModal('Пожаловаться на запись', 'Опишите причину — жалоба будет сохранена для проверки.');
  form.dataset.form = 'report-post'; form.dataset.id = postId; state.modal.type = 'report-post';
  const reason = el('textarea'); reason.name = 'reason'; reason.maxLength = 300; reason.rows = 3; reason.placeholder = 'Комментарий к жалобе · необязательно';
  const error = el('div', 'inline-error');
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button'));
  const submit = el('button', 'primary-button', 'Отправить жалобу'); submit.type = 'submit'; footer.append(submit);
  form.append(formField('Причина', reason), error, footer); body.append(form);
}
async function submitPostReport(form) {
  const reason = new FormData(form).get('reason')?.toString() || '';
  const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
  try {
    const result = await api(`/api/posts/${encodeURIComponent(form.dataset.id)}/report`, { method: 'POST', body: { reason } });
    closeModal(); toast(result.duplicate ? 'Вы уже отправляли жалобу на эту запись.' : 'Жалоба отправлена.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; }
}
async function hidePost(postId) {
  await api(`/api/posts/${encodeURIComponent(postId)}/hide`, { method: 'POST', body: {} });
  state.posts = state.posts.filter((post) => post.id !== postId);
  state.openPostMenuId = null; renderActivePosts(); toast('Запись скрыта из вашей ленты.');
}
async function copyPostLink(postId) {
  const url = `${window.location.origin}${window.location.pathname}#post=${encodeURIComponent(postId)}`;
  try {
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(url); copied = true; } catch { /* Try the same-origin fallback below. */ }
    }
    if (!copied) {
      const input = el('textarea'); input.value = url; input.setAttribute('readonly', '');
      input.style.position = 'fixed'; input.style.opacity = '0'; document.body.append(input);
      try { input.select(); copied = document.execCommand('copy'); }
      finally { input.remove(); }
    }
    if (!copied) throw new Error('Буфер обмена недоступен.');
    state.openPostMenuId = null; renderActivePosts(); toast('Ссылка на запись скопирована.');
  } catch { toast('Не удалось скопировать ссылку. Проверьте доступ к буферу обмена.'); }
}
async function openSharedPostFromHash() {
  const match = location.hash.match(/^#post=([^&]+)$/);
  if (!match || !state.user || !state.pages?.feed) return;
  let postId; try { postId = decodeURIComponent(match[1]); } catch { return; }
  switchPage('feed', false); await loadPosts(false);
  const card = [...(state.pageParts.feed.content.querySelectorAll('.post-card'))].find((item) => item.dataset.postId === postId);
  if (!card) { toast('Запись не найдена или скрыта из этой ленты.'); return; }
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.add('post-highlight'); setTimeout(() => card.classList.remove('post-highlight'), 2200);
}

/* Chat list and end-to-end encrypted conversations */
function buildChatsPage(base) {
  const layout = el('div', 'chat-layout');
  const sidebar = el('aside', 'glass-card chat-sidebar');
  const head = el('div', 'chat-sidebar-head');
  const findPerson = actionButton('Найти собеседника', 'navigate-friends', 'plus', 'secondary-button chat-find-person');
  findPerson.setAttribute('aria-label', 'Найти и добавить собеседника');
  append(head, el('h2', 'section-title', 'Диалоги'), findPerson);
  const tools = el('div', 'chat-sidebar-tools');
  const search = el('label', 'search-field'); search.append(svgIcon('search', 15)); const input = el('input'); input.placeholder = 'Поиск диалогов'; input.dataset.role = 'chat-search'; search.append(input); tools.append(search);
  const list = el('div', 'chat-list'); list.dataset.role = 'chat-list';
  append(sidebar, head, tools, list);
  const main = el('section', 'glass-card conversation'); main.dataset.role = 'chat-main';
  main.append(emptyState('message', 'Выберите диалог', 'Найдите человека в разделе «Друзья» и напишите ему первым.', 'Найти людей', 'navigate-friends'));
  append(layout, sidebar, main); base.content.append(layout);
  base.chatLayout = layout; base.chatList = list; base.chatMain = main;
}
async function refreshChats() {
  const response = await api('/api/chats');
  clearPageError('chats');
  const chats = response.chats || [];
  const resolved = await Promise.all(chats.map(async (chat) => {
    let preview = 'Зашифрованное сообщение';
    try {
      const payload = await decryptPayload(state.privateKey, chat.peer.publicKey, state.user.id, chat.peer.id, chat.lastMessage.iv, chat.lastMessage.ciphertext);
      preview = payload.type === 'image' ? 'Фото' : payload.type === 'audio' ? 'Голосовое сообщение' : payload.text || 'Вложение';
    } catch { /* A corrupt message never exposes server data as plaintext. */ }
    return { ...chat, preview };
  }));
  state.chatList = resolved;
  renderChatList();
}
function renderChatList() {
  const container = state.pageParts.chats?.chatList; if (!container) return;
  const q = state.chatSearch.trim().toLocaleLowerCase('ru-RU');
  const visible = state.chatList.filter((chat) => `${chat.peer.fullName} @${chat.peer.username} ${chat.preview}`.toLocaleLowerCase('ru-RU').includes(q));
  if (!visible.length) {
    container.replaceChildren(emptyState('message', state.chatList.length ? 'Диалог не найден' : 'Активных диалогов пока нет', state.chatList.length ? 'Попробуйте изменить поиск.' : 'Найдите человека в Пульсе и напишите ему первым.', 'Найти людей', 'navigate-friends'));
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const chat of visible) {
    const row = el('button', `chat-list-row ${state.currentPeer?.id === chat.peer.id ? 'active' : ''}`); row.type = 'button'; row.dataset.action = 'open-peer'; row.dataset.id = chat.peer.id;
    const copy = el('span', 'chat-row-copy'); const top = el('span', 'chat-row-top'); append(top, el('strong', '', chat.peer.fullName), el('time', '', shortTime(chat.lastMessage.createdAt)));
    const bottom = el('span', 'chat-row-bottom'); bottom.append(el('span', '', chat.preview));
    append(copy, top, bottom); append(row, avatar(chat.peer, ''), copy); fragment.append(row);
  }
  container.replaceChildren(fragment);
}
async function openConversation(peerId) {
  let peer = state.chatList.find((chat) => chat.peer.id === peerId)?.peer || state.users.find((user) => user.id === peerId);
  if (!peer) peer = (await api(`/api/users/${encodeURIComponent(peerId)}`)).user;
  const token = ++state.chatLoadToken;
  releaseMessageUrls();
  state.pageParts.chats.chatLayout?.classList.add('conversation-open');
  state.currentPeer = peer; state.activeMessages = []; state.typingPeerId = null;
  renderChatList(); buildConversation(peer, true);
  const list = state.pageParts.chats.chatMain.querySelector('[data-role="message-list"]');
  if (list) list.replaceChildren(encryptionNote(), el('p', 'muted small', 'Загружаем переписку…'));
  try {
    const data = await api(`/api/messages/${encodeURIComponent(peer.id)}`);
    if (token !== state.chatLoadToken || state.currentPeer?.id !== peer.id) return;
    data.peer.canMessage = Boolean(data.canSend);
    state.currentPeer = data.peer;
    for (const row of data.messages) {
      if (state.activeMessages.some((item) => item.id === row.id)) continue;
      const item = await decryptMessageRow(row, data.peer);
      if (token !== state.chatLoadToken || state.currentPeer?.id !== peer.id) {
        if (item.mediaSrc?.startsWith('blob:')) { URL.revokeObjectURL(item.mediaSrc); state.objectUrls.delete(item.mediaSrc); }
        return;
      }
      if (!state.activeMessages.some((existing) => existing.id === row.id)) state.activeMessages.push(item);
      else if (item.mediaSrc?.startsWith('blob:')) { URL.revokeObjectURL(item.mediaSrc); state.objectUrls.delete(item.mediaSrc); }
    }
    state.activeMessages.sort((a, b) => a.createdAt - b.createdAt);
    buildConversation(data.peer, false);
    renderMessageList();
  } catch (error) { if (token === state.chatLoadToken) toast(error.message); }
}
function encryptionNote() {
  const note = el('div', 'encryption-note'); note.append(svgIcon('lock', 13), document.createTextNode('Сквозное шифрование · ECDH P-256 + AES-GCM 256')); return note;
}
function buildConversation(peer, showLoading = false) {
  const main = state.pageParts.chats?.chatMain; if (!main) return;
  main.replaceChildren();
  const header = el('header', 'conversation-head');
  const back = iconButton('back-chat', 'arrowLeft', 'К диалогам', 'icon-only back-chat');
  const identity = el('div', 'conversation-name'); append(identity, el('strong', '', peer.fullName), el('span', '', peer.online ? 'в сети' : `@${peer.username}`));
  const lock = el('span', 'encryption-chip'); lock.append(svgIcon('lock', 12), document.createTextNode('E2EE'));
  append(header, back, avatar(peer), identity, lock);
  const messages = el('div', 'message-list'); messages.dataset.role = 'message-list'; messages.setAttribute('aria-live', 'polite');
  let composeWrap;
  let textarea = null;
  if (peer.canMessage !== false) {
    composeWrap = el('div', 'message-compose-wrap');
    const form = el('form', 'message-composer'); form.dataset.form = 'send-message';
    const fileInput = el('input'); fileInput.type = 'file'; fileInput.accept = 'image/jpeg,image/png,image/webp'; fileInput.hidden = true; fileInput.dataset.role = 'message-image-file';
    const attach = iconButton('choose-message-image', 'image', 'Прикрепить изображение', 'composer-icon');
    textarea = el('textarea'); textarea.name = 'text'; textarea.placeholder = 'Написать сообщение…'; textarea.rows = 1; textarea.maxLength = 4000; textarea.dataset.role = 'message-input';
    const mic = iconButton('start-recording', 'mic', 'Записать голосовое сообщение', 'composer-icon');
    const send = iconButton('noop', 'send', 'Отправить сообщение', 'composer-send'); send.type = 'submit'; send.className = 'composer-send'; send.removeAttribute('data-action');
    append(form, fileInput, attach, textarea, mic, send); composeWrap.append(form);
  } else {
    composeWrap = el('div', 'message-restriction');
    composeWrap.append(svgIcon('lock', 17), el('span', '', 'Пользователь ограничил входящие сообщения. Отправить сообщение сейчас нельзя.'));
  }
  append(main, header, messages, composeWrap);
  if (showLoading) { messages.append(encryptionNote(), el('p', 'muted small', 'Загружаем переписку…')); }
  state.pageParts.chats.messageList = messages; state.pageParts.chats.messageInput = textarea;
  if (!showLoading) renderMessageList();
}
function makeMessageItem(row, payload, mediaSrc = '') {
  return { ...row, payload, mediaSrc, decryptFailed: !payload };
}
function releaseMessageUrls(messages = state.activeMessages) {
  for (const message of messages) {
    if (message.mediaSrc?.startsWith('blob:')) {
      URL.revokeObjectURL(message.mediaSrc); state.objectUrls.delete(message.mediaSrc);
    }
  }
}
async function decryptMessageRow(row, peer) {
  try {
    const payload = await decryptPayload(state.privateKey, peer.publicKey, state.user.id, peer.id, row.iv, row.ciphertext);
    if (payload.attachment && row.attachmentId === payload.attachment.id) {
      const encrypted = await downloadMedia(payload.attachment.id);
      const plain = await decryptAttachment(state.privateKey, peer.publicKey, state.user.id, peer.id, payload.attachment.iv, encrypted);
      const blob = new Blob([plain], { type: payload.attachment.mime });
      const url = URL.createObjectURL(blob); state.objectUrls.add(url);
      return makeMessageItem(row, payload, url);
    }
    return makeMessageItem(row, payload);
  } catch (error) {
    console.warn('Сообщение оставлено зашифрованным:', error);
    return makeMessageItem(row, null);
  }
}
function renderMessageList() {
  const list = state.pageParts.chats?.messageList; if (!list) return;
  const fragment = document.createDocumentFragment(); fragment.append(encryptionNote());
  if (!state.activeMessages.length) fragment.append(emptyState('message', 'Начните разговор', 'Сообщения шифруются на устройстве отправителя. Сервер хранит только IV и шифротекст.', '', ''));
  else for (const message of state.activeMessages) fragment.append(renderMessage(message));
  if (state.typingPeerId === state.currentPeer?.id) fragment.append(el('div', 'muted small', `${state.currentPeer.fullName} печатает…`));
  list.replaceChildren(fragment); list.scrollTop = list.scrollHeight;
}
function renderMessage(message) {
  const outgoing = message.senderId === state.user.id;
  const row = el('div', `message-row ${outgoing ? 'outgoing' : ''}`);
  const peer = state.currentPeer;
  if (!outgoing) append(row, el('span', 'message-avatar', null));
  if (!outgoing) row.firstElementChild.replaceWith(avatar(peer, 'small'));
  const wrap = el('div', 'message-bubble-wrap');
  if (message.decryptFailed) wrap.append(el('div', 'message-bubble', 'Не удалось расшифровать сообщение на этом устройстве.'));
  else {
    const payload = message.payload || {};
    if (payload.type === 'image' && message.mediaSrc) {
      const img = el('img', 'message-attachment'); img.src = message.mediaSrc; img.alt = payload.attachment?.name || 'Зашифрованное изображение'; img.loading = 'lazy'; wrap.append(img);
      if (payload.text) wrap.append(el('div', 'message-bubble', payload.text));
    } else if (payload.type === 'audio' && message.mediaSrc) {
      const audio = el('audio', 'message-audio'); audio.controls = true; audio.preload = 'metadata'; audio.src = message.mediaSrc; wrap.append(audio);
    } else wrap.append(el('div', 'message-bubble', payload.text || 'Вложение'));
  }
  const meta = el('div', 'message-meta'); meta.append(el('time', '', shortTime(message.createdAt))); wrap.append(meta); row.append(wrap); return row;
}
async function sendChatMessage(text, file = null, fileKind = 'image') {
  const peer = state.currentPeer;
  if (!peer) { toast('Сначала выберите собеседника.'); return; }
  const content = String(text || '').trim();
  if (!content && !file) return;
  const conversationToken = state.chatLoadToken;
  const form = state.pageParts.chats?.chatMain.querySelector('.message-composer');
  const messageInput = form?.querySelector('[name="text"]'); const initialInputValue = messageInput?.value;
  const sendButton = form?.querySelector('[type="submit"]'); if (sendButton) sendButton.disabled = true;
  let attachment = null; let attachmentId = null; let localUrl = ''; let draftId = null;
  try {
    let payload;
    if (file) {
      await validateFile(file, fileKind);
      draftId = crypto.randomUUID(); await saveDraftBlob(draftId, file);
      const draft = await loadDraftBlob(draftId);
      const encrypted = await encryptAttachment(state.privateKey, peer.publicKey, state.user.id, peer.id, await draft.arrayBuffer());
      const uploaded = await uploadMedia(new Blob([encrypted.ciphertext]), 'encrypted', true);
      attachmentId = uploaded.media.id;
      attachment = { id: attachmentId, iv: encrypted.iv, mime: file.type, name: String(file.name || (fileKind === 'image' ? 'изображение' : 'голосовое сообщение')).slice(0, 120), kind: fileKind };
      localUrl = URL.createObjectURL(file); state.objectUrls.add(localUrl);
      await removeDraftBlob(draftId); draftId = null;
      payload = { type: fileKind, text: content, attachment };
    } else payload = { type: 'text', text: content };
    const envelope = await encryptPayload(state.privateKey, peer.publicKey, state.user.id, peer.id, payload);
    const clientMessageId = crypto.randomUUID();
    const result = await api('/api/messages', { method: 'POST', body: { recipientId: peer.id, ...envelope, attachmentId, clientMessageId } });
    if (state.currentPeer?.id === peer.id && state.chatLoadToken === conversationToken) {
      const item = makeMessageItem(result.message, payload, localUrl);
      if (!state.activeMessages.some((existing) => existing.id === item.id)) state.activeMessages.push(item);
      else if (localUrl) { URL.revokeObjectURL(localUrl); state.objectUrls.delete(localUrl); localUrl = ''; }
      renderMessageList(); renderChatList();
      if (messageInput && messageInput.value === initialInputValue) messageInput.value = '';
      state.pageParts.chats.messageInput?.focus();
    } else if (localUrl) {
      URL.revokeObjectURL(localUrl); state.objectUrls.delete(localUrl); localUrl = '';
    }
    await refreshChats().catch((error) => console.warn('Не удалось обновить список переписок:', error));
  } catch (error) {
    if (draftId) await removeDraftBlob(draftId).catch(() => {});
    if (localUrl) { URL.revokeObjectURL(localUrl); state.objectUrls.delete(localUrl); }
    if (error.code === 'MESSAGING_RESTRICTED' && state.currentPeer?.id === peer.id) {
      peer.canMessage = false; state.currentPeer.canMessage = false; buildConversation(peer, false);
    }
    toast(error.message || 'Не удалось отправить сообщение.');
  }
  finally { if (sendButton) sendButton.disabled = false; }
}
async function receiveSocketMessage(row) {
  if (!row?.id || !state.user) return;
  const peerId = row.senderId === state.user.id ? row.recipientId : row.senderId;
  const isCurrentConversation = state.currentPeer?.id === peerId && state.activePage === 'chats';
  const loadToken = state.chatLoadToken;
  if (isCurrentConversation && !state.pendingMessageIds.has(row.id) && !state.activeMessages.some((item) => item.id === row.id)) {
    state.pendingMessageIds.add(row.id);
    try {
      const item = await decryptMessageRow(row, state.currentPeer);
      if (loadToken === state.chatLoadToken && state.currentPeer?.id === peerId
        && !state.activeMessages.some((existing) => existing.id === item.id)) {
        state.activeMessages.push(item); renderMessageList();
      } else if (item.mediaSrc?.startsWith('blob:')) {
        URL.revokeObjectURL(item.mediaSrc); state.objectUrls.delete(item.mediaSrc);
      }
    } finally { state.pendingMessageIds.delete(row.id); }
  }
  await refreshChats().catch(() => {});
}

/* People search */
function buildFriendsPage(base) {
  const overview = el('section', 'friends-overview');
  const friendsSection = el('section', 'friends-section');
  friendsSection.append(el('h2', 'friends-section-title', 'Подтверждённые друзья'));
  const friends = el('div', 'friends-grid friends-overview-grid'); friends.dataset.role = 'confirmed-friends';
  friendsSection.append(friends);
  const requestsSection = el('section', 'friends-section');
  requestsSection.append(el('h2', 'friends-section-title', 'Входящие заявки'));
  const requests = el('div', 'friends-grid friends-overview-grid'); requests.dataset.role = 'incoming-requests';
  requestsSection.append(requests); append(overview, friendsSection, requestsSection);

  const directory = el('section', 'friends-directory');
  const directoryHead = el('div', 'friends-directory-head');
  append(directoryHead, el('div', '', null));
  append(directoryHead.firstElementChild, el('h2', 'friends-section-title', 'Люди в Пульсе'), el('p', 'muted small', 'Все пользователи с открытым профилем и ваши друзья'));
  const finderToggle = actionButton('Найти Пульс', 'toggle-friend-finder', 'search', 'secondary-button friends-finder-toggle');
  finderToggle.setAttribute('aria-expanded', 'false'); finderToggle.setAttribute('aria-controls', 'friends-filter-panel');
  directoryHead.append(finderToggle);
  const panel = el('div', 'friends-filter-panel'); panel.id = 'friends-filter-panel'; panel.hidden = true;
  const filters = el('div', 'friends-filter-grid');
  for (const [key, labelText, placeholder] of FRIEND_FILTERS) {
    const field = el('label', 'friend-filter'); field.append(el('span', '', labelText));
    let input;
    if (key === 'gender') {
      input = selectInput(key, [['', 'Любой пол'], ['female', 'Женский'], ['male', 'Мужской'], ['other', 'Другое']]);
    } else {
      input = el('input'); input.type = 'search'; input.placeholder = placeholder; input.autocomplete = 'off';
      if (key === 'city') input.dataset.autocomplete = 'city';
      if (key === 'school') input.dataset.autocomplete = 'school';
      if (key === 'education') input.dataset.autocomplete = 'education';
    }
    input.dataset.role = 'friends-filter'; input.dataset.filter = key; input.setAttribute('aria-label', `Фильтр: ${labelText}`);
    field.append(input); filters.append(field);
  }
  const filterActions = el('div', 'friends-filter-actions');
  filterActions.append(actionButton('Очистить фильтры', 'clear-friends-search', null, 'quiet-button'), actionButton('Обновить список', 'refresh-people', 'users', 'secondary-button'));
  append(panel, filters, filterActions);
  const allUsers = el('div', 'friends-grid friends-directory-grid'); allUsers.dataset.role = 'people-results';
  append(directory, directoryHead, panel, allUsers);
  append(base.content, overview, directory);
  base.confirmedFriends = friends; base.incomingRequests = requests; base.peopleResults = allUsers;
  state.friendsFinderOpen = false;
  enhanceAutocomplete(base.content);
}
async function loadPeople(criteria = readPeopleFilters()) {
  const loadToken = ++state.peopleLoadToken;
  try {
    const collection = await api('/api/friends');
    const params = new URLSearchParams(); let queryLabel = '';
    if (typeof criteria === 'string') {
      const query = criteria.trim(); if (query) params.set('q', query);
      queryLabel = query;
    } else {
      for (const [key] of FRIEND_FILTERS) {
        const value = String(criteria?.[key] || '').trim();
        if (value) params.set(key, value);
      }
      queryLabel = describePeopleFilters(criteria || {});
    }
    let users = collection.users || [];
    if (params.size) ({ users } = await api(`/api/users?${params.toString()}`));
    if (loadToken !== state.peopleLoadToken) return;
    state.friends = collection.friends || []; state.incomingRequests = collection.incomingRequests || [];
    state.users = users || [];
    clearPageError('friends');
    state.usersQuery = queryLabel; renderFriendSections(); renderPeople();
  } catch (error) {
    if (loadToken !== state.peopleLoadToken) return;
    throw error;
  }
}
function friendCard(user, section = 'directory') {
  const card = el('article', `glass-card friend-card ${section === 'directory' ? 'friend-card-compact' : ''}`);
  const head = el('div', 'friend-card-head'); const info = el('div', 'friend-card-info');
  append(info, el('strong', '', user.fullName), el('span', '', `@${user.username}`)); append(head, avatar(user, 'small'), info);
  const status = el('div', `friend-card-status ${user.online ? 'online' : 'offline'}`);
  append(status, el('i', 'online-dot-small'), user.online ? 'в сети' : (user.status || 'на связи'));
  const details = el('div', 'friend-card-details');
  for (const [icon, value] of [['pin', user.city], ['graduation', user.school], ['graduation', user.education], ['briefcase', user.work]]) {
    if (!value) continue;
    const fact = el('span'); append(fact, svgIcon(icon, 13), value); details.append(fact);
  }
  const actions = el('div', 'friend-card-actions');
  const button = (label, action, className = 'secondary-button', icon = null) => {
    const item = actionButton(label, action, icon, className); item.dataset.id = user.id; return item;
  };
  if (section === 'incoming') {
    actions.append(button('Принять заявку', 'accept-friend-request', 'primary-button'), button('Отклонить', 'decline-friend-request', 'quiet-button'));
  } else if (section === 'friend') {
    const message = button(user.canMessage ? 'Написать' : 'Сообщения закрыты', user.canMessage ? 'open-peer' : 'noop', user.canMessage ? 'primary-button' : 'secondary-button', 'message');
    if (!user.canMessage) message.disabled = true;
    actions.append(message, button('Удалить друга', 'remove-friend', 'quiet-button'));
  } else {
    const relation = user.friendshipStatus || 'none';
    if (relation === 'accepted') {
      const statusButton = button('В друзьях', 'noop', 'secondary-button'); statusButton.disabled = true; actions.append(statusButton);
    } else if (relation === 'pending-outgoing') {
      const statusButton = button('Заявка отправлена', 'noop', 'secondary-button'); statusButton.disabled = true; actions.append(statusButton);
    } else if (relation === 'pending-incoming') {
      actions.append(button('Принять', 'accept-friend-request', 'primary-button'), button('Отклонить', 'decline-friend-request', 'quiet-button'));
    } else actions.append(button('Добавить в друзья', 'send-friend-request', 'primary-button', 'plus'));
  }
  append(card, head, status, details, actions); return card;
}
function renderFriendSections() {
  const friends = state.pageParts.friends?.confirmedFriends;
  const incoming = state.pageParts.friends?.incomingRequests;
  if (!friends || !incoming) return;
  const friendsFragment = document.createDocumentFragment();
  if (state.friends.length) for (const user of state.friends) friendsFragment.append(friendCard(user, 'friend'));
  else friendsFragment.append(el('p', 'friends-empty', 'Пока нет подтверждённых друзей.'));
  friends.replaceChildren(friendsFragment);
  const incomingFragment = document.createDocumentFragment();
  if (state.incomingRequests.length) for (const user of state.incomingRequests) incomingFragment.append(friendCard(user, 'incoming'));
  else incomingFragment.append(el('p', 'friends-empty', 'Входящих заявок пока нет.'));
  incoming.replaceChildren(incomingFragment);
}
function renderPeople() {
  const container = state.pageParts.friends?.peopleResults; if (!container) return;
  if (!state.users.length) {
    const query = state.usersQuery || describePeopleFilters(readPeopleFilters()) || searchValue();
    container.replaceChildren(emptyState(
      'users', query ? 'Совпадений пока нет' : 'Новых пользователей пока нет',
      query ? 'Измените запрос или очистите фильтры. Закрытые профили не показываются в поиске.' : 'Когда в Пульсе появятся другие пользователи, они отобразятся здесь.',
      query ? 'Очистить фильтры' : 'Обновить список', query ? 'clear-friends-search' : 'refresh-people'
    ));
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const user of state.users) fragment.append(friendCard(user, 'directory'));
  container.replaceChildren(fragment);
}

/* Music library */
function buildMusicPage(base) {
  const actions = el('div', 'page-actions');
  const fileInput = el('input'); fileInput.type = 'file'; fileInput.accept = 'audio/mpeg,audio/ogg,audio/wav,audio/webm,audio/mp4'; fileInput.hidden = true; fileInput.dataset.role = 'track-file';
  actions.append(fileInput, actionButton('Загрузить аудио', 'choose-track', 'upload', 'primary-button')); base.header.append(actions);
  const layout = el('div', 'music-layout'); const list = el('div', 'track-list'); list.dataset.role = 'track-list';
  const aside = el('section', 'glass-card aside-panel'); append(aside, el('h2', '', 'Ваша библиотека'), el('p', '', 'Добавляйте аудио, которым хотите делиться. Файлы сохраняются на сервере, а не в localStorage.'), el('div', 'muted small', 'Поддерживаются MP3, OGG, WAV, WebM и MP4.'));
  append(layout, list, aside); base.content.append(layout); base.trackList = list;
}
async function loadTracks() {
  const { tracks } = await api('/api/tracks'); clearPageError('music'); state.tracks = tracks || []; renderTracks();
}
function renderTracks() {
  const list = state.pageParts.music?.trackList; if (!list) return;
  if (!state.tracks.length) { list.replaceChildren(emptyState('music', 'В музыке пока пусто', 'Загрузите первый аудиофайл — он появится в вашей библиотеке.', 'Загрузить трек', 'choose-track')); return; }
  const rows = state.tracks.map((track) => {
    const row = el('article', 'glass-card track-row'); const cover = el('span', `avatar ${colorClass({ id: track.id })}`); cover.append(svgIcon('music', 18));
    const copy = el('div', 'track-row-copy'); append(copy, el('strong', '', track.title), el('span', '', `${track.artist || track.ownerName} · ${track.ownerName}`));
    const play = actionButton(state.playingTrack?.id === track.id ? 'Пауза' : 'Играть', 'play-track', state.playingTrack?.id === track.id ? 'pause' : 'play', 'secondary-button'); play.dataset.id = track.id;
    const favorite = iconButton('favorite-track', 'heart', track.favorite ? 'Убрать из избранного' : 'В избранное'); favorite.dataset.id = track.id; favorite.classList.toggle('active', track.favorite);
    append(row, cover, copy, play, favorite); return row;
  }); list.replaceChildren(...rows);
}
function openTrackModal() {
  if (!state.trackDraft) return;
  const { body, form } = createModal('Добавить аудио', 'Укажите название и исполнителя.'); form.dataset.form = 'create-track'; state.modal.type = 'create-track';
  const defaultTitle = state.trackDraft.name.replace(/\.[^.]+$/, '').slice(0, 120);
  const title = textInput('title', 'Название трека', 'text', defaultTitle); title.required = true; title.maxLength = 120;
  const artist = textInput('artist', 'Имя исполнителя', 'text', state.user.fullName); artist.required = true; artist.maxLength = 120;
  const error = el('div', 'inline-error'); form.append(formField('Название', title), formField('Исполнитель', artist), error);
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button')); const submit = el('button', 'primary-button', 'Сохранить трек'); submit.type = 'submit'; footer.append(submit); form.append(footer); body.append(form);
}
async function createTrack(form) {
  const data = new FormData(form); const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
  try {
    const media = await uploadDraft(state.trackDraft, 'audio');
    await api('/api/tracks', { method: 'POST', body: { title: data.get('title'), artist: data.get('artist'), mediaId: media.id } });
    disposeDraft(state.trackDraft); state.trackDraft = null; closeModal(); await loadTracks(); toast('Трек добавлен в библиотеку.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; }
}
function playTrack(track) {
  if (!track) return;
  const audio = state.audio; if (!audio) return;
  state.playingTrack = track;
  audio.src = safeMedia(track.mediaUrl); audio.load(); audio.play().catch(() => toast('Браузер не смог воспроизвести этот файл.'));
  const dock = document.querySelector('.player-dock'); dock.hidden = false;
  const copy = dock.querySelector('[data-role="dock-copy"]'); copy.replaceChildren(el('strong', '', track.title), el('span', '', track.artist || track.ownerName));
  renderTracks();
}
function togglePlayer() {
  if (!state.audio || !state.playingTrack) { if (!state.tracks.length) toast('В библиотеке пока нет треков.'); else playTrack(state.tracks[0]); return; }
  if (state.audio.paused) state.audio.play().catch(() => toast('Не удалось запустить воспроизведение.'));
  else state.audio.pause();
}
function playNextTrack() {
  if (!state.tracks.length) return;
  const current = state.tracks.findIndex((track) => track.id === state.playingTrack?.id);
  playTrack(state.tracks[(current + 1 + state.tracks.length) % state.tracks.length]);
}

/* Clips */
function buildClipsPage(base) {
  const actions = el('div', 'page-actions'); const fileInput = el('input'); fileInput.type = 'file'; fileInput.accept = 'video/mp4,video/webm,video/quicktime'; fileInput.hidden = true; fileInput.dataset.role = 'clip-file';
  actions.append(fileInput, actionButton('Загрузить клип', 'choose-clip', 'upload', 'primary-button')); base.header.append(actions);
  const list = el('div', 'clip-grid'); list.dataset.role = 'clip-list'; base.content.append(list); base.clipList = list;
}
async function loadClips() { const { clips } = await api('/api/clips'); clearPageError('clips'); state.clips = clips || []; renderClips(); }
function renderClips() {
  const container = state.pageParts.clips?.clipList; if (!container) return;
  if (!state.clips.length) { container.replaceChildren(emptyState('video', 'Клипов пока нет', 'Загрузите короткое видео — оно появится здесь для вас и других пользователей.', 'Загрузить клип', 'choose-clip')); return; }
  container.replaceChildren(...state.clips.map((clip) => {
    const card = el('article', 'glass-card clip-card'); const frame = el('div', 'clip-video-frame');
    const video = el('video'); video.controls = true; video.preload = 'metadata'; video.playsInline = true; video.src = safeMedia(clip.mediaUrl); video.setAttribute('aria-label', clip.caption || 'Клип'); frame.append(video);
    const meta = el('div', 'clip-meta'); append(meta, el('strong', '', clip.author.fullName), el('p', '', clip.caption || 'Без описания'));
    const controls = el('div', 'post-controls'); const like = el('button', `post-like ${clip.liked ? 'liked' : ''}`); like.type = 'button'; like.dataset.action = 'like-clip'; like.dataset.id = clip.id; append(like, svgIcon('heart', 16), el('span', '', String(clip.likes || 0)));
    const comments = el('button'); comments.type = 'button'; comments.dataset.action = 'toggle-clip-comments'; comments.dataset.id = clip.id; append(comments, svgIcon('comment', 16), el('span', '', `Комментарии · ${(clip.comments || []).length}`)); controls.append(like, comments); meta.append(controls);
    if (state.expandedClipId === clip.id) meta.append(renderClipComments(clip)); card.append(frame, meta); return card;
  }));
}
function renderClipComments(clip) {
  const box = el('div', 'comment-list');
  for (const comment of clip.comments || []) { const row = el('div', 'comment-row'); row.append(avatar(comment.author, 'small')); const copy = el('span'); copy.append(el('strong', '', comment.author.fullName), document.createTextNode(comment.content)); row.append(copy); box.append(row); }
  const form = el('form', 'comment-form'); form.dataset.form = 'clip-comment'; form.dataset.id = clip.id; const input = el('input'); input.name = 'content'; input.maxLength = 500; input.placeholder = 'Добавить комментарий…'; input.required = true; const submit = el('button', 'comment-submit'); submit.type = 'submit'; submit.append(svgIcon('send', 15)); form.append(input, submit); box.append(form); return box;
}
function openClipModal() {
  const { body, form } = createModal('Новый клип', 'Видео проверяется по сигнатуре и сохраняется как файл, не в localStorage.'); form.dataset.form = 'create-clip'; state.modal.type = 'create-clip';
  const caption = el('textarea'); caption.name = 'caption'; caption.maxLength = 500; caption.placeholder = 'Добавьте короткое описание…';
  const preview = el('video', 'clip-preview'); preview.controls = true; preview.src = state.clipDraft?.url || ''; preview.hidden = !state.clipDraft;
  const error = el('div', 'inline-error'); form.append(formField('Подпись', caption), preview, error);
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button')); const submit = el('button', 'primary-button', 'Опубликовать клип'); submit.type = 'submit'; footer.append(submit); form.append(footer); body.append(form);
}
async function createClip(form) {
  const caption = new FormData(form).get('caption')?.toString().trim() || '';
  const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
  try {
    const media = await uploadDraft(state.clipDraft, 'video');
    await api('/api/clips', { method: 'POST', body: { caption, mediaId: media.id } });
    disposeDraft(state.clipDraft); state.clipDraft = null; closeModal(); await loadClips(); toast('Клип опубликован.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; }
}

/* Profile */
function buildProfilePage(base) {
  const profileRoot = el('div', 'profile-root'); base.content.append(profileRoot); base.profileRoot = profileRoot;
}
async function loadProfile() {
  state.currentUserProfile = (await api('/api/session')).user;
  state.profilePosts = await loadPosts(true);
  renderProfile();
}
function renderProfile() {
  const container = state.pageParts.profile?.profileRoot; if (!container || !state.user) return;
  const profile = state.currentUserProfile || state.user;
  const hero = el('section', 'glass-card profile-hero'); const cover = el('div', 'profile-cover'); const mark = el('span', 'profile-cover-mark'); mark.append(svgIcon('pulse', 68)); cover.append(mark);
  const main = el('div', 'profile-main'); append(main, avatar(profile, 'xlarge'));
  const identity = el('div', 'profile-identity');
  append(identity, el('h1', '', profile.fullName), el('p', 'profile-handle', `@${profile.username}`));
  const status = actionButton(profile.status || 'Добавить статус', 'edit-status', 'edit', 'profile-status-trigger');
  status.setAttribute('aria-label', 'Редактировать статус профиля'); identity.append(status);
  const buttons = el('div', 'page-actions profile-actions');
  buttons.append(actionButton('Редактировать профиль', 'edit-profile', 'edit', 'secondary-button'), actionButton('Выйти', 'logout', 'logout', 'secondary-button'));
  append(main, identity, buttons); hero.append(cover, main);
  const details = el('div', 'profile-details'); const stats = [
    ['Диалоги', String(state.chatList.length)], ['Публикации', String((state.profilePosts || []).length)], ['Треки', String(state.tracks.length)]
  ];
  for (const [label, value] of stats) { const stat = el('div', 'profile-stat'); append(stat, el('strong', '', value), label); details.append(stat); }
  const columns = el('div', 'profile-columns');
  const about = el('section', 'glass-card profile-panel profile-about');
  const aboutHead = el('div', 'profile-panel-heading'); append(aboutHead, el('h2', '', 'Информация о профиле'));
  about.append(aboutHead, el('p', 'muted small profile-account-meta', `Аккаунт создан ${shortTime(profile.createdAt) || 'сегодня'} · @${profile.username}`));
  const facts = el('div', 'profile-facts');
  facts.append(
    profileFact('sparkle', 'Пол', formatGender(profile.gender) || 'Не указан'),
    profileFact('calendar', 'Дата рождения', formatBirthDate(profile.birthDate) || 'Не указана'),
    profileFact('pin', 'Город', profile.city || 'Не указан'),
    profileFact('graduation', 'Школа', profile.school || 'Не указана'),
    profileFact('graduation', 'Образование', profile.education || 'Не указано'),
    profileFact('briefcase', 'Работа', profile.work || 'Не указана')
  );
  const bio = el('section', 'profile-bio'); append(bio, el('h3', '', 'О себе'), el('p', '', profile.bio || 'Добавьте несколько слов о себе.'));
  const interests = el('section', 'profile-interests'); append(interests, el('h3', '', 'Интересы'), el('p', '', profile.interests || 'Пока не указаны'));
  append(about, facts, bio, interests);
  const posts = el('section', 'profile-wall'); const heading = el('div', 'section-heading'); append(heading, el('h2', '', 'Моя стена'), actionButton('Новая запись', 'new-post', 'plus', 'secondary-button'));
  const postList = el('div', 'post-list'); postList.dataset.role = 'profile-post-list'; append(posts, heading, postList); append(columns, about, posts); append(hero, details); container.replaceChildren(hero, columns);
  renderPostList(postList, state.profilePosts || []);
}
function profileFact(iconName, label, value) {
  const fact = el('div', 'profile-fact'); const icon = el('span', 'profile-fact-icon'); icon.append(svgIcon(iconName, 16));
  const copy = el('span', 'profile-fact-copy'); append(copy, el('small', '', label), el('strong', '', value)); append(fact, icon, copy); return fact;
}
function formatBirthDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}
function formatGender(value) {
  return ({ female: 'Женский', male: 'Мужской', other: 'Другое' })[value] || '';
}
function openEditProfileModal() {
  const profile = state.currentUserProfile || state.user;
  const { modal, body, form } = createModal('Редактировать профиль', 'Информация появится в анкете и поможет людям найти вас.');
  modal.classList.add('profile-edit-modal');
  form.dataset.form = 'update-profile'; state.modal.type = 'update-profile';
  const avatarRow = el('div', 'profile-edit-avatar-row');
  const preview = avatar(profile, 'large'); preview.classList.add('profile-edit-avatar');
  const file = el('input'); file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp'; file.hidden = true; file.dataset.role = 'profile-edit-avatar-file';
  const avatarCopy = el('div', 'profile-edit-avatar-copy');
  append(avatarCopy, el('strong', '', 'Фото профиля'), el('span', '', 'JPEG, PNG или WebP · до 10 МБ'), actionButton('Выбрать фото', 'choose-profile-avatar', 'image', 'secondary-button'));
  avatarRow.append(preview, avatarCopy, file);
  const grid = el('div', 'profile-edit-grid');
  const city = textInput('city', 'Ваш город', 'text', profile.city || ''); city.maxLength = 100; city.dataset.autocomplete = 'city'; city.classList.add('city-input');
  const birthDate = birthDateField('Дата рождения', profile.birthDate || '', { required: false });
  const gender = selectInput('gender', [['', 'Выберите пол'], ['female', 'Женский'], ['male', 'Мужской'], ['other', 'Другое']], profile.gender || ''); gender.required = true;
  const school = textInput('school', 'Школа или сокращение', 'text', profile.school || ''); school.maxLength = 160; school.dataset.autocomplete = 'school';
  const education = textInput('education', 'Вуз, колледж или филиал', 'text', profile.education || ''); education.maxLength = 160; education.dataset.autocomplete = 'education';
  const work = textInput('work', 'Место работы или должность', 'text', profile.work || ''); work.maxLength = 160;
  const interests = textInput('interests', 'Например, музыка, бег, путешествия', 'text', profile.interests || ''); interests.maxLength = 240;
  const status = textInput('status', 'Короткая строка о настроении', 'text', profile.status || ''); status.maxLength = 160;
  const bio = el('textarea'); bio.name = 'bio'; bio.maxLength = 600; bio.rows = 4; bio.placeholder = 'Расскажите о себе…'; bio.value = profile.bio || '';
  append(grid,
    formField('Город', city), birthDate, formField('Пол', gender), formField('Школа', school),
    formField('Образование', education), formField('Работа', work),
    formField('Интересы', interests), formField('Статус', status),
    formField('О себе', bio, 'profile-bio-field')
  );
  const privacy = el('section', 'profile-privacy-section');
  privacy.append(el('h3', 'auth-profile-title', 'Приватность'));
  const privacyGrid = el('div', 'profile-edit-grid');
  const messagePrivacy = selectInput('messagePrivacy', [
    ['everyone', 'Все пользователи'], ['friends', 'Только друзья'], ['nobody', 'Никто']
  ], profile.messagePrivacy || 'everyone');
  const profileVisibility = selectInput('profileVisibility', [
    ['public', 'Открытый профиль'], ['friends', 'Только друзьям']
  ], profile.profileVisibility || 'public');
  privacyGrid.append(formField('Кто может писать', messagePrivacy), formField('Видимость анкеты', profileVisibility));
  privacy.append(privacyGrid);
  const error = el('div', 'inline-error');
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button'));
  const submit = el('button', 'primary-button', 'Сохранить изменения'); submit.type = 'submit'; footer.append(submit);
  form.append(avatarRow, grid, privacy, error, footer); body.append(form); enhanceAutocomplete(body);
}
async function saveProfile(form) {
  const data = new FormData(form); const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
  const payload = {
    bio: data.get('bio')?.toString() || '', city: data.get('city')?.toString() || '',
    birthDate: data.get('birthDate')?.toString() || '', gender: data.get('gender')?.toString() || '',
    school: data.get('school')?.toString() || '', education: data.get('education')?.toString() || '',
    work: data.get('work')?.toString() || '', interests: data.get('interests')?.toString() || '',
    status: data.get('status')?.toString() || '', messagePrivacy: data.get('messagePrivacy')?.toString() || 'everyone',
    profileVisibility: data.get('profileVisibility')?.toString() || 'public'
  };
  const draft = state.profileAvatarDraft;
  try {
    if (draft) payload.avatarMediaId = (await uploadDraft(draft, 'image')).id;
    const { user } = await api('/api/profile', { method: 'PATCH', body: payload });
    if (draft) disposeDraft(draft);
    state.profileAvatarDraft = null; state.user = user; state.currentUserProfile = user;
    closeModal(); updateHeaderUser(); renderProfile(); toast('Профиль обновлён.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; }
}
function openStatusModal() {
  const { body, form } = createModal('Изменить статус', 'Короткая строка, которая появится в вашем профиле.'); form.dataset.form = 'update-status';
  const input = textInput('status', 'Ваш статус', 'text', (state.currentUserProfile || state.user).status || ''); input.maxLength = 160;
  const error = el('div', 'inline-error'); form.append(formField('Статус', input), error);
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button')); const submit = el('button', 'primary-button', 'Сохранить'); submit.type = 'submit'; footer.append(submit); form.append(footer); body.append(form);
}
async function updateStatus(form) {
  const status = new FormData(form).get('status')?.toString().trim() || '';
  try { const { user } = await api('/api/profile', { method: 'PATCH', body: { status } }); state.user = user; state.currentUserProfile = user; closeModal(); updateHeaderUser(); renderProfile(); toast('Статус обновлён.'); }
  catch (error) { updateError(form, error.message); }
}

/* Modal, uploads and input validation */
function createModal(title, subtitle) {
  const mount = document.querySelector('.modal-root'); if (!mount) throw new Error('Окно недоступно.');
  mount.replaceChildren(); const backdrop = el('div', 'modal-backdrop'); backdrop.dataset.action = 'backdrop-close';
  const modal = el('section', 'modal'); modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', title);
  const head = el('div', 'modal-heading'); append(head, el('h2', '', title), iconButton('close-modal', 'close', 'Закрыть')); modal.append(head);
  if (subtitle) modal.append(el('p', '', subtitle));
  const body = el('div', 'modal-body'); const form = el('form', 'modal-form');
  modal.append(body); backdrop.append(modal); mount.append(backdrop); state.modal = { type: 'generic', backdrop, modal };
  return { backdrop, modal, body, form };
}
function closeModal() {
  const type = state.modal?.type;
  if (type === 'create-post' && state.postDraft) { disposeDraft(state.postDraft); state.postDraft = null; }
  if (type === 'create-track' && state.trackDraft) { disposeDraft(state.trackDraft); state.trackDraft = null; }
  if (type === 'create-clip' && state.clipDraft) { disposeDraft(state.clipDraft); state.clipDraft = null; }
  if (type === 'update-profile' && state.profileAvatarDraft) { disposeDraft(state.profileAvatarDraft); state.profileAvatarDraft = null; }
  document.querySelector('.modal-root')?.replaceChildren(); state.modal = null;
}
async function validateFile(file, kind) {
  if (!(file instanceof Blob) || !file.size) throw new Error('Файл пустой или недоступен.');
  const limits = { image: 10 * 1024 * 1024, audio: 20 * 1024 * 1024, video: 50 * 1024 * 1024 };
  if (file.size > limits[kind]) throw new Error(`Размер файла превышает лимит ${limits[kind] / 1024 / 1024} МБ.`);
  const mime = String(file.type || '').toLowerCase();
  const allowed = {
    image: ['image/jpeg', 'image/png', 'image/webp'],
    audio: ['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/mp4', 'audio/x-wav'],
    video: ['video/mp4', 'video/webm', 'video/quicktime']
  };
  if (!allowed[kind]?.includes(mime)) throw new Error(`Этот формат ${kind === 'image' ? 'изображения' : kind === 'audio' ? 'аудио' : 'видео'} не поддерживается.`);
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const ascii = (from, to) => String.fromCharCode(...bytes.slice(from, to));
  let valid = false;
  if (kind === 'image') valid = (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) || ascii(0, 8) === '\x89PNG\r\n\x1a\n' || (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP');
  if (kind === 'audio') valid = ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) || ascii(0, 4) === 'OggS' || (ascii(0, 4) === '\x1aE\xdf\xa3') || ascii(4, 8) === 'ftyp' || (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE');
  if (kind === 'video') valid = ascii(0, 4) === '\x1aE\xdf\xa3' || ascii(4, 8) === 'ftyp';
  if (!valid) throw new Error('Содержимое файла не совпадает с его типом.');
  return true;
}
async function saveDraft(file) {
  const id = crypto.randomUUID();
  await saveDraftBlob(id, file);
  const url = URL.createObjectURL(file); state.objectUrls.add(url);
  return { id, name: file.name || 'media', type: file.type, size: file.size, url };
}
async function uploadDraft(draft, kind) {
  if (!draft) throw new Error('Файл не выбран.');
  const blob = await loadDraftBlob(draft.id);
  if (!blob) throw new Error('Черновик файла не найден. Выберите его ещё раз.');
  const file = new File([blob], draft.name, { type: draft.type });
  await validateFile(file, kind);
  const response = await uploadMedia(file, kind);
  return response.media;
}
function disposeDraft(draft) {
  if (!draft) return;
  removeDraftBlob(draft.id).catch(() => {});
  if (draft.url) { URL.revokeObjectURL(draft.url); state.objectUrls.delete(draft.url); }
}
function revokeUrls() { for (const url of state.objectUrls) URL.revokeObjectURL(url); state.objectUrls.clear(); }

/* Authenticated interaction handlers */
root.addEventListener('click', async (event) => {
  const isSmallScreen = Boolean(window.matchMedia?.('(max-width:760px)').matches);
  const searchLabel = event.target.closest('.global-search');
  if (isSmallScreen && searchLabel) {
    searchLabel.classList.add('search-open');
    searchLabel.querySelector('input')?.focus();
    return;
  }
  if (isSmallScreen) document.querySelector('.global-search.search-open')?.classList.remove('search-open');
  const target = event.target.closest('[data-action]');
  if (!target) {
    if (state.openPostMenuId && !event.target.closest('.post-actions-menu')) { state.openPostMenuId = null; renderActivePosts(); }
    return;
  }
  const action = target.dataset.action;
  try {
    if (action === 'auth-mode') { state.avatarData = null; showAuth({ mode: target.dataset.mode, hasAccounts: state.hasAccounts }); }
    else if (action === 'retry-page') await refreshPage(target.dataset.page);
    else if (action === 'navigate') switchPage(target.dataset.page);
    else if (action === 'navigate-friends') switchPage('friends');
    else if (action === 'new-post') openPostModal();
    else if (action === 'choose-post-image') document.querySelector('[data-role="post-file"]')?.click();
    else if (action === 'post-more') { state.openPostMenuId = state.openPostMenuId === target.dataset.id ? null : target.dataset.id; renderActivePosts(); }
    else if (action === 'edit-post') {
      const post = activePosts().find((item) => item.id === target.dataset.id);
      state.openPostMenuId = null; renderActivePosts(); if (post) openEditPostModal(post);
    }
    else if (action === 'confirm-delete-post') { state.openPostMenuId = null; renderActivePosts(); openDeletePostModal(target.dataset.id); }
    else if (action === 'delete-post') await deletePost(target.dataset.id, target);
    else if (action === 'copy-post-link') await copyPostLink(target.dataset.id);
    else if (action === 'report-post') { state.openPostMenuId = null; renderActivePosts(); openReportPostModal(target.dataset.id); }
    else if (action === 'hide-post') await hidePost(target.dataset.id);
    else if (action === 'open-peer') { state.chatSearch = ''; switchPage('chats'); await openConversation(target.dataset.id); }
    else if (action === 'refresh-people') await loadPeople(readPeopleFilters());
    else if (action === 'toggle-friend-finder') {
      state.friendsFinderOpen = !state.friendsFinderOpen;
      const panel = document.querySelector('.friends-filter-panel'); const toggle = document.querySelector('.friends-finder-toggle');
      if (panel) panel.hidden = !state.friendsFinderOpen;
      toggle?.setAttribute('aria-expanded', String(state.friendsFinderOpen));
      if (state.friendsFinderOpen) document.querySelector('[data-role="friends-filter"]')?.focus();
    }
    else if (action === 'send-friend-request') {
      await api(`/api/friends/${encodeURIComponent(target.dataset.id)}/request`, { method: 'POST', body: {} });
      await loadPeople(readPeopleFilters()); toast('Заявка в друзья отправлена.');
    }
    else if (action === 'accept-friend-request') {
      await api(`/api/friends/${encodeURIComponent(target.dataset.id)}/accept`, { method: 'POST', body: {} });
      await loadPeople(readPeopleFilters()); toast('Теперь вы друзья.');
    }
    else if (action === 'decline-friend-request' || action === 'remove-friend') {
      await api(`/api/friends/${encodeURIComponent(target.dataset.id)}`, { method: 'DELETE' });
      await loadPeople(readPeopleFilters()); toast(action === 'remove-friend' ? 'Пользователь удалён из друзей.' : 'Заявка отклонена.');
    }
    else if (action === 'clear-friends-search') {
      document.querySelectorAll('[data-role="friends-filter"]').forEach((input) => { input.value = ''; });
      const globalSearch = document.querySelector('[data-role="global-search"]'); if (globalSearch) globalSearch.value = '';
      await loadPeople(readPeopleFilters());
    }
    else if (action === 'choose-avatar') document.querySelector('[data-role="avatar-file"]')?.click();
    else if (action === 'choose-message-image') document.querySelector('[data-role="message-image-file"]')?.click();
    else if (action === 'start-recording') await toggleRecording();
    else if (action === 'like-post') await togglePostLike(target.dataset.id);
    else if (action === 'focus-post-comment') target.closest('.post-card')?.querySelector('.comment-form input')?.focus();
    else if (action === 'share-post') { const post = activePosts().find((item) => item.id === target.dataset.id); if (post) openShareModal(post); }
    else if (action === 'share-to-peer') { const post = state.modal?.post; const peerId = target.dataset.id; closeModal(); switchPage('chats'); await openConversation(peerId); if (post) await sendChatMessage(`Поделился записью: ${post.content || 'посмотрите фото в ленте'}`); }
    else if (action === 'choose-track') document.querySelector('[data-role="track-file"]')?.click();
    else if (action === 'play-track') { const track = state.tracks.find((item) => item.id === target.dataset.id); if (track) { if (state.playingTrack?.id === track.id && state.audio && !state.audio.paused) state.audio.pause(); else playTrack(track); } }
    else if (action === 'toggle-play') togglePlayer();
    else if (action === 'favorite-track') { await api(`/api/tracks/${encodeURIComponent(target.dataset.id)}/favorite`, { method: 'POST', body: {} }); await loadTracks(); }
    else if (action === 'choose-clip') document.querySelector('[data-role="clip-file"]')?.click();
    else if (action === 'like-clip') { await api(`/api/clips/${encodeURIComponent(target.dataset.id)}/like`, { method: 'POST', body: {} }); await loadClips(); }
    else if (action === 'toggle-clip-comments') { state.expandedClipId = state.expandedClipId === target.dataset.id ? null : target.dataset.id; renderClips(); }
    else if (action === 'edit-status') openStatusModal();
    else if (action === 'edit-profile') openEditProfileModal();
    else if (action === 'choose-profile-avatar') {
      (document.querySelector('.modal [data-role="profile-edit-avatar-file"]') || document.querySelector('[data-role="profile-avatar-file"]'))?.click();
    }
    else if (action === 'logout') await logout();
    else if (action === 'notifications') openNotificationModal();
    else if (action === 'close-modal') closeModal();
    else if (action === 'backdrop-close' && event.target === target) closeModal();
    else if (action === 'back-chat') { releaseMessageUrls(); state.pageParts.chats.chatLayout.classList.remove('conversation-open'); state.currentPeer = null; state.activeMessages = []; state.pageParts.chats.chatMain.replaceChildren(emptyState('message', 'Выберите диалог', 'Или найдите человека в разделе «Друзья».', 'Найти людей', 'navigate-friends')); renderChatList(); }
    else if (action === 'attach-message-file') document.querySelector('[data-role="message-image-file"]')?.click();
  } catch (error) { toast(error.message || 'Не удалось выполнить действие.'); }
});

root.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-form]'); if (!form) return;
  event.preventDefault();
  try {
    if (form.dataset.form === 'register' || form.dataset.form === 'login') await submitAuth(form);
    else if (form.dataset.form === 'create-post') await publishPost(form);
    else if (form.dataset.form === 'post-comment') await submitPostComment(form);
    else if (form.dataset.form === 'send-message') await submitMessageForm(form);
    else if (form.dataset.form === 'create-track') await createTrack(form);
    else if (form.dataset.form === 'create-clip') await createClip(form);
    else if (form.dataset.form === 'clip-comment') await submitClipComment(form);
    else if (form.dataset.form === 'update-status') await updateStatus(form);
    else if (form.dataset.form === 'update-profile') await saveProfile(form);
    else if (form.dataset.form === 'edit-post') await savePostEdit(form);
    else if (form.dataset.form === 'report-post') await submitPostReport(form);
  } catch (error) { updateError(form, error.message || 'Не удалось сохранить данные.'); }
});

root.addEventListener('input', (event) => {
  const target = event.target;
  if (target.matches('[data-role="password-strength"]')) updatePasswordMeter(target);
  if (target.matches('[data-role="global-search"]')) {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => applyGlobalSearch(target.value), 220);
  }
  if (target.matches('[data-role="friends-filter"]') && target.tagName !== 'SELECT') {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => loadPeople(readPeopleFilters()).catch((error) => showPageError('friends', error.message)), 220);
  }
  if (target.matches('[data-role="chat-search"]')) { state.chatSearch = target.value; renderChatList(); }
  if (target.matches('[data-role="message-input"]') && state.socket && state.currentPeer) {
    clearTimeout(state.typingTimer); state.socket.emit('chat:typing', { recipientId: state.currentPeer.id, typing: true });
    state.typingTimer = setTimeout(() => state.socket.emit('chat:typing', { recipientId: state.currentPeer?.id, typing: false }), 900);
  }
});

root.addEventListener('change', async (event) => {
  const input = event.target;
  if (input.matches('[data-role="friends-filter"]') && input.tagName === 'SELECT') {
    clearTimeout(state.searchTimer);
    void loadPeople(readPeopleFilters()).catch((error) => showPageError('friends', error.message));
    return;
  }
  try {
    if (input.matches('[data-role="avatar-file"]')) {
      const file = input.files?.[0]; if (!file) return;
      state.avatarData = await prepareAvatar(file);
      const preview = document.querySelector('.avatar-preview'); if (preview) { const img = el('img'); img.src = state.avatarData; img.alt = 'Предпросмотр аватара'; preview.replaceChildren(img); }
    } else if (input.matches('[data-role="post-file"]')) {
      const file = input.files?.[0]; input.value = ''; if (!file) return;
      const draft = await saveDraft(file); if (state.postDraft) disposeDraft(state.postDraft); state.postDraft = draft;
      const preview = document.querySelector('[data-role="post-preview"]'); if (preview) { preview.hidden = false; preview.src = draft.url; }
    } else if (input.matches('[data-role="message-image-file"]')) {
      const file = input.files?.[0]; input.value = '';
      if (file) await sendChatMessage(state.pageParts.chats?.messageInput?.value || '', file, 'image');
    } else if (input.matches('[data-role="track-file"]')) {
      const file = input.files?.[0]; input.value = ''; if (!file) return;
      await validateFile(file, 'audio'); state.trackDraft = await saveDraft(file); openTrackModal();
    } else if (input.matches('[data-role="clip-file"]')) {
      const file = input.files?.[0]; input.value = ''; if (!file) return;
      await validateFile(file, 'video'); state.clipDraft = await saveDraft(file); openClipModal();
    } else if (input.matches('[data-role="profile-edit-avatar-file"]')) {
      const file = input.files?.[0]; input.value = ''; if (!file) return;
      await validateFile(file, 'image');
      const draft = await saveDraft(file);
      if (state.profileAvatarDraft) disposeDraft(state.profileAvatarDraft);
      state.profileAvatarDraft = draft;
      const preview = document.querySelector('.modal .profile-edit-avatar');
      if (preview) { const image = el('img'); image.src = draft.url; image.alt = 'Предпросмотр нового аватара'; preview.replaceChildren(image); }
    } else if (input.matches('[data-role="profile-avatar-file"]')) {
      const file = input.files?.[0]; input.value = ''; if (!file) return;
      await validateFile(file, 'image');
      const draft = await saveDraft(file);
      try {
        const media = await uploadDraft(draft, 'image');
        const { user } = await api('/api/profile', { method: 'PATCH', body: { avatarMediaId: media.id } });
        state.user = user; state.currentUserProfile = user; updateHeaderUser(); renderProfile(); toast('Аватар обновлён.');
      } finally { disposeDraft(draft); }
    }
  } catch (error) { toast(error.message || 'Не удалось обработать файл.'); }
});

async function applyGlobalSearch(query) {
  const page = state.activePage;
  if (page === 'friends') { await loadPeople(query.trim()).catch((error) => showPageError('friends', error.message)); return; }
  if (page === 'chats') { state.chatSearch = query.trim(); renderChatList(); return; }
  if (page === 'feed' || page === 'profile') renderActivePosts();
  if (page === 'music') renderTracks();
  if (page === 'clips') renderClips();
}

async function submitMessageForm(form) {
  const text = new FormData(form).get('text')?.toString() || '';
  await sendChatMessage(text);
}
async function submitPostComment(form) {
  const content = new FormData(form).get('content')?.toString().trim() || '';
  if (!content) return;
  await api(`/api/posts/${encodeURIComponent(form.dataset.id)}/comments`, { method: 'POST', body: { content } });
  await loadPosts(state.activePage === 'profile');
}
async function submitClipComment(form) {
  const content = new FormData(form).get('content')?.toString().trim() || '';
  if (!content) return;
  await api(`/api/clips/${encodeURIComponent(form.dataset.id)}/comments`, { method: 'POST', body: { content } }); await loadClips();
}
async function togglePostLike(postId) {
  await api(`/api/posts/${encodeURIComponent(postId)}/like`, { method: 'POST', body: {} }); await loadPosts(state.activePage === 'profile');
}
async function toggleRecording() {
  if (state.recording) { state.recording.recorder.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('Этот браузер не поддерживает запись голоса.'); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream); const chunks = []; const startedAt = Date.now();
    recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      const type = recorder.mimeType || 'audio/webm'; const blob = new Blob(chunks, { type });
      state.recording = null; const button = document.querySelector('[data-action="start-recording"]'); button?.classList.remove('recording');
      const file = new File([blob], `голосовое-${Date.now()}.webm`, { type: type.split(';')[0] });
      try { await sendChatMessage('', file, 'audio'); } catch (error) { toast(error.message); }
    };
    state.recording = { recorder, stream, startedAt }; recorder.start();
    document.querySelector('[data-action="start-recording"]')?.classList.add('recording');
    toast('Запись идёт. Нажмите микрофон ещё раз, чтобы отправить.');
  } catch { toast('Разрешите доступ к микрофону в настройках браузера.'); }
}
function connectRealtime() {
  if (typeof window.io !== 'function') { toast('Сервер реального времени недоступен. Перезагрузите страницу.'); return; }
  const socket = window.io({ withCredentials: true, transports: ['websocket', 'polling'] }); state.socket = socket;
  socket.on('connect_error', () => toast('Не удалось подключить обновления чатов.'));
  socket.on('presence:update', ({ userId, online }) => {
    for (const chat of state.chatList) if (chat.peer.id === userId) chat.peer.online = online;
    for (const user of [...state.users, ...state.friends, ...state.incomingRequests]) if (user.id === userId) user.online = online;
    renderChatList(); if (state.activePage === 'friends') { renderFriendSections(); renderPeople(); }
    if (state.currentPeer?.id === userId) { const status = document.querySelector('.conversation-name span'); if (status) status.textContent = online ? 'в сети' : `@${state.currentPeer.username}`; }
  });
  socket.on('message:new', (row) => { void receiveSocketMessage(row).catch((error) => console.warn('Не удалось обновить переписку:', error)); });
  socket.on('chat:typing', ({ userId, typing }) => {
    state.typingPeerId = typing ? userId : null;
    if (state.activePage === 'chats' && state.currentPeer?.id === userId) renderMessageList();
  });
}
function buildPlayerDock() {
  const dock = el('div', 'player-dock'); dock.hidden = true; dock.setAttribute('aria-label', 'Мини-плеер'); return dock;
}
function setupAudioDock(dock) {
  const copy = el('div', 'player-dock-copy'); copy.dataset.role = 'dock-copy';
  const audio = el('audio'); audio.controls = true; audio.preload = 'metadata'; audio.dataset.role = 'player-audio'; state.audio = audio;
  const toggle = iconButton('toggle-play', 'play', 'Воспроизвести');
  audio.addEventListener('ended', playNextTrack);
  audio.addEventListener('play', () => { toggle.replaceChildren(svgIcon('pause', 18)); toggle.setAttribute('aria-label', 'Пауза'); });
  audio.addEventListener('pause', () => { toggle.replaceChildren(svgIcon('play', 18)); toggle.setAttribute('aria-label', 'Воспроизвести'); });
  audio.addEventListener('error', () => { if (state.playingTrack) toast('Аудиофайл недоступен.'); });
  append(dock, avatar(state.user, 'small'), copy, audio, toggle);
}

/* Clips, media and account cleanup */
async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); }
  catch (error) { toast(error.message); return; }
  state.socket?.disconnect(); state.socket = null; state.audio?.pause(); state.audio = null;
  if (state.recording) { state.recording.stream.getTracks().forEach((track) => track.stop()); state.recording = null; }
  closeModal();
  for (const draft of [state.postDraft, state.trackDraft, state.clipDraft, state.profileAvatarDraft]) disposeDraft(draft);
  try { await removePrivateKey(state.user.id); } catch { /* The session is revoked even if local cleanup is unavailable. */ }
  revokeUrls(); state.peopleLoadToken++;
  Object.assign(state, {
    user: null, privateKey: null, keyBackup: null, currentPeer: null, currentUserProfile: null,
    chatList: [], users: [], friends: [], incomingRequests: [], usersQuery: '', posts: [], profilePosts: [], tracks: [], clips: [], activeMessages: [], pendingMessageIds: new Set(),
    postDraft: null, trackDraft: null, clipDraft: null, profileAvatarDraft: null, typingPeerId: null, friendsFinderOpen: false,
    expandedPostId: null, expandedClipId: null, openPostMenuId: null, activePage: 'chats'
  });
  showAuth({ mode: 'login', hasAccounts: true });
}
function openNotificationModal() {
  const { body } = createModal('Уведомления', 'Новых уведомлений пока нет. Когда кто-нибудь напишет или ответит, вы увидите это здесь.');
  body.append(emptyState('bell', 'Пока тихо', 'Уведомления появятся после активности в аккаунте.', '', ''));
}

/* Delegated input and page actions */
root.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.querySelector('[data-role="global-search"]')?.focus(); }
  if (event.target.matches('[data-role="message-input"]') && event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.target.closest('form')?.requestSubmit(); }
  if (event.key === 'Escape' && state.modal) closeModal();
  else if (event.key === 'Escape' && state.openPostMenuId) { state.openPostMenuId = null; renderActivePosts(); }
  else if (event.key === 'Escape') document.querySelector('.global-search.search-open')?.classList.remove('search-open');
});

// Page switching is a visibility/state update; the shared shell, navigation and styles are mounted once.
function markBootReady() { window.dispatchEvent(new Event('pulse:ready')); }
async function bootstrap() {
  try {
    const session = await api('/api/session', { timeout: 9_000 });
    if (session.user) {
      state.user = session.user; state.keyBackup = session.keyBackup;
      state.privateKey = await loadPrivateKey(session.user.id);
      if (!state.privateKey) {
        showAuth({ mode: 'login', unlock: true, hasAccounts: true, prefillLogin: session.user.username });
        markBootReady(); return;
      }
      await mountApplication();
      await openSharedPostFromHash();
      markBootReady(); return;
    }
    const meta = await api('/api/meta', { timeout: 9_000 });
    showAuth({ mode: meta.hasAccounts ? 'login' : 'register', hasAccounts: meta.hasAccounts });
    markBootReady();
  } catch (error) {
    root.replaceChildren(); const shell = el('main', 'auth-shell'); const card = el('section', 'auth-card');
    append(card, authLogo(), el('h1', 'auth-title', 'ПУЛЬС пока недоступен'), el('p', 'auth-subtitle', error.message || 'Не удалось связаться с сервером. Проверьте подключение и повторите попытку.'));
    const retry = actionButton('Попробовать снова', 'retry-bootstrap', 'arrowLeft', 'primary-button auth-submit'); card.append(retry); shell.append(card); root.append(shell);
    markBootReady();
  }
}
root.addEventListener('click', (event) => {
  if (event.target.closest('[data-action="retry-bootstrap"]')) bootstrap();
});
window.addEventListener('hashchange', () => {
  if (state.user) openSharedPostFromHash().catch((error) => toast(error.message));
});

bootstrap();
