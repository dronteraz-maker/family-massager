import { api, uploadMedia, uploadPostFile, downloadMedia, mediaUrl } from './api.js';
import { createIdentity, unlockIdentity, rewrapIdentityBackup, encryptPayload, decryptPayload, encryptAttachment, decryptAttachment } from './secure.js';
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
  key: [['circle', { cx: '8', cy: '15', r: '5' }], ['path', { d: 'm11.5 11.5 8-8L22 6l-2 2 2 2-3 3-2-2-3 3' }]],
  download: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['path', { d: 'm7 10 5 5 5-5M12 15V3' }]],
  video: [['rect', { x: '3', y: '5', width: '13', height: '14', rx: '2' }], ['path', { d: 'm16 10 5-3v10l-5-3' }]],
  phone: [['path', { d: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3.2a2 2 0 0 1-.6 1.7L7.2 10.4a16 16 0 0 0 6.4 6.4l1.8-1.8a2 2 0 0 1 1.7-.6l3.2.5a2 2 0 0 1 1.7 2Z' }]],
  sparkle: [['path', { d: 'm12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z' }], ['path', { d: 'm19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z' }]],
  edit: [['path', { d: 'M12 20h9' }], ['path', { d: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z' }]],
  headphones: [['path', { d: 'M3 14v-3a9 9 0 0 1 18 0v3' }], ['path', { d: 'M5 14h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2Zm14 0h-1a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2Z' }]],
  clock: [['circle', { cx: '12', cy: '12', r: '10' }], ['path', { d: 'M12 6v6l4 2' }]],
  check: [['path', { d: 'm5 12 4 4L19 6' }]],
  doubleCheck: [['path', { d: 'm18 6-8 8-4-4' }], ['path', { d: 'm22 10-8 8-4-4' }]],
  more: [['circle', { cx: '5', cy: '12', r: '1' }], ['circle', { cx: '12', cy: '12', r: '1' }], ['circle', { cx: '19', cy: '12', r: '1' }]],
  closeCircle: [['circle', { cx: '12', cy: '12', r: '10' }], ['path', { d: 'm15 9-6 6m0-6 6 6' }]],
  copy: [['rect', { x: '8', y: '8', width: '13', height: '13', rx: '2' }], ['path', { d: 'M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3' }]],
  eyeOff: [['path', { d: 'm3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8' }], ['path', { d: 'M9.9 5.2A10.9 10.9 0 0 1 12 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.2-2.4 3.3M6.2 6.2C3.9 7.7 2.6 10 2.5 12c.4 1 1.6 2.8 3.7 4.2A10 10 0 0 0 12 18c.8 0 1.5-.1 2.2-.3' }]],
  flag: [['path', { d: 'M5 21V4m0 0c5-4 9 4 15 0v12c-6 4-10-4-15 0' }]],
  trash: [['path', { d: 'M3 6h18m-2 0-1 14H6L5 6m3 0V4h8v2m-6 4v6m4-6v6' }]]
};

const FRIEND_FILTERS = [
  ['firstName', 'Имя', 'Имя'],
  ['lastName', 'Фамилия', 'Фамилия'],
  ['username', '@username', 'Например, @maria_k'],
  ['city', 'Город', 'Город'],
  ['gender', 'Пол', 'Любой пол'],
  ['school', 'Школа', 'Название или сокращение'],
  ['education', 'Учёба', 'Вуз, колледж или филиал'],
  ['work', 'Работа', 'Компания или должность']
];
const MUSIC_FILTERS = [['mine', 'Моя музыка'], ['friends', 'Музыка друзей'], ['others', 'Другие пользователи']];
const CLIP_FILTERS = [['mine', 'Мои ритмы'], ['friends', 'Ритмы друзей'], ['others', 'Другие пользователи']];

const SEARCH_CATEGORIES = [
  { key: 'people', label: 'Люди', page: 'friends', icon: 'users' },
  { key: 'posts', label: 'Публикации', page: 'feed', icon: 'pulse' },
  { key: 'music', label: 'Музыка', page: 'music', icon: 'music' },
  { key: 'clips', label: 'Ритмы', page: 'clips', icon: 'video' }
];

const state = {
  user: null, privateKey: null, keyBackup: null, hasAccounts: true, authMode: 'login', unlockMode: false,
  pages: {}, activePage: 'chats', currentPeer: null, chatList: [], chatSearch: '', failedChatMessages: new Map(), users: [], usersQuery: '', globalSearchTimer: null, peopleSearchTimer: null,
  friends: [], friendsLoaded: false, friendDataPromise: null, incomingRequests: [], friendsFinderOpen: false, peopleLoadToken: 0, friendPollTimer: null, incomingLoadToken: 0,
  referenceData: { cities: [], institutions: [] }, referenceDataPromise: null,
  posts: [], profilePosts: [], viewedProfile: null, viewingProfileId: null,
  tracks: [], clips: [], musicFilter: 'mine', clipsFilter: 'mine', activeMessages: [], pendingMessageIds: new Set(), expandedPostId: null, chatLoadToken: 0,
  globalSearchResults: null, globalSearchToken: 0, globalSearchQuery: '', globalSearchLoadingQuery: '',
  feedFilter: 'all', settings: null, blockedUsers: [], sessions: [], notificationAudioContext: null,
  modal: null, socket: null, audio: null, playingTrack: null, recording: null,
  postDraft: null, postDrafts: { photos: [], music: null, video: null, file: null }, trackDraft: null, clipDraft: null, profileAvatarDraft: null, avatarData: null, selectedFile: null,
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
function verifiedNameBadge() {
  const badge = el('span', 'pulse-verified-badge');
  badge.title = 'Значок первых 100 пользователей Пульса';
  badge.setAttribute('role', 'img'); badge.setAttribute('aria-label', 'Значок первых 100 пользователей Пульса');
  badge.append(svgIcon('pulse', 12));
  return badge;
}
function appendFullName(parent, user) {
  const fullName = typeof user === 'string' ? user : String(user?.fullName || user?.ownerName || user?.username || '');
  const pulseVerified = typeof user === 'object' && Boolean(user?.pulseVerified ?? user?.ownerVerified);
  parent.append(el('span', 'verified-name-text', fullName));
  if (pulseVerified) parent.append(verifiedNameBadge());
  return parent;
}
function fullNameElement(tag, className, user) {
  const element = el(tag, className);
  return appendFullName(element, user);
}
function safeMedia(src) { return mediaUrl(src); }
function shortTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}
function messageDeliveryState(message) {
  if (message?.failed) return 'failed';
  if (message?.readAt) return 'read';
  if (message?.deliveredAt) return 'delivered';
  return 'sent';
}
function messageStatusIndicator(status) {
  if (!status) return null;
  const labels = { failed: 'Не отправлено', sent: 'Отправлено', delivered: 'Доставлено', read: 'Прочитано' };
  const indicator = el('span', `message-state message-state--${status}`);
  indicator.setAttribute('role', 'img'); indicator.setAttribute('aria-label', labels[status] || 'Статус сообщения');
  indicator.append(status === 'failed' ? document.createTextNode('!') : svgIcon(status === 'delivered' || status === 'read' ? 'doubleCheck' : 'check', 16));
  return indicator;
}
function messagePreview(payload) {
  return payload?.type === 'image' ? 'Фото' : payload?.type === 'audio' ? 'Голосовое сообщение' : payload?.text || 'Вложение';
}
function toast(message) {
  const layer = document.querySelector('.toast-layer');
  if (!layer) return;
  const item = el('div', 'toast'); item.append(svgIcon('check', 16), el('span', '', message)); layer.replaceChildren(item);
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => layer.replaceChildren(), 3300);
}
function applyUserSettings(settings) {
  state.settings = settings || null;
  const preferences = settings?.preferences || {};
  const brightness = Number(preferences.pulseBrightness ?? .35);
  document.documentElement.style.setProperty('--pulse-brightness', String(Number.isFinite(brightness) ? Math.min(1, Math.max(0, brightness)) : .35));
  document.body.classList.toggle('pulse-ecg-muted', preferences.backgroundPulse === false);
}
function playNotificationSound() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    const context = state.notificationAudioContext ||= new AudioContextClass();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const oscillator = context.createOscillator(); const gain = context.createGain(); const now = context.currentTime;
    oscillator.type = 'sine'; oscillator.frequency.value = 740;
    gain.gain.setValueAtTime(.0001, now); gain.gain.linearRampToValueAtTime(.035, now + .018); gain.gain.linearRampToValueAtTime(.0001, now + .16);
    oscillator.connect(gain); gain.connect(context.destination); oscillator.start(now); oscillator.stop(now + .17);
    oscillator.addEventListener('ended', () => { oscillator.disconnect(); gain.disconnect(); }, { once: true });
  } catch { /* Sound is optional and must never block messaging. */ }
}
function notifyUser(preference, title, body) {
  const preferences = state.settings?.preferences || {};
  if (preferences[preference] === false) return;
  const userBody = body && typeof body === 'object' && body.user ? body : null;
  const bodyText = userBody ? `${userBody.prefix || ''}${userBody.user.fullName || userBody.user.username || ''}` : String(body || '');
  if (preferences.sounds !== false) playNotificationSound();
  if (preferences.browserNotifications !== false && typeof window.Notification === 'function' && window.Notification.permission === 'granted') {
    try { new window.Notification(title, { body: bodyText, icon: '/assets/favicon.png', tag: `pulse-${preference}` }); } catch { /* Browser notifications are best-effort. */ }
  }
  if (!document.hidden && userBody) {
    const layer = document.querySelector('.toast-layer');
    if (layer) {
      const item = el('div', 'toast'); item.append(svgIcon('check', 16));
      const text = el('span'); append(text, `${title}: ${userBody.prefix || ''}`); appendFullName(text, userBody.user); item.append(text); layer.replaceChildren(item);
      clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => layer.replaceChildren(), 3300);
    }
  } else if (!document.hidden) toast(`${title}: ${bodyText}`);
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
  let matches = []; let activeIndex = -1; let keepClosed = false;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); activeIndex = -1; };
  const render = () => {
    if (keepClosed) { close(); return; }
    matches = autocompleteMatches(kind, input.value); activeIndex = -1;
    list.replaceChildren();
    for (const [index, item] of matches.entries()) {
      const option = el('button', 'autocomplete-option', item.label); option.type = 'button'; option.id = `${list.id}-option-${index}`;
      option.setAttribute('role', 'option'); option.setAttribute('aria-selected', 'false');
      option.addEventListener('pointerdown', (event) => event.preventDefault());
      option.addEventListener('click', () => {
        input.value = item.value; keepClosed = true; close(); input.dispatchEvent(new Event('input', { bubbles: true })); input.focus({ preventScroll: true });
        setTimeout(() => { keepClosed = false; close(); }, 0);
      });
      list.append(option);
    }
    list.hidden = matches.length === 0; input.setAttribute('aria-expanded', String(matches.length > 0));
  };
  input.addEventListener('input', render);
  input.addEventListener('focus', render);
  input.addEventListener('blur', close);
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
  const parts = el('div', 'birth-date-parts');
  const makeSelect = (part, label, placeholder, values) => {
    const select = el('select'); select.dataset.birthDatePart = part; select.setAttribute('aria-label', label); select.required = required;
    const blank = el('option', '', placeholder); blank.value = ''; select.append(blank);
    for (const [value, text] of values) { const option = el('option', '', text); option.value = value; select.append(option); }
    return select;
  };
  const monthNames = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const day = makeSelect('day', 'День рождения', 'День', []);
  const month = makeSelect('month', 'Месяц рождения', 'Месяц', monthNames.map((name, index) => [String(index + 1).padStart(2, '0'), name]));
  const currentYear = new Date().getFullYear();
  const year = makeSelect('year', 'Год рождения', 'Год', Array.from({ length: currentYear - 1899 }, (_, index) => {
    const value = String(currentYear - index); return [value, value];
  }));
  const hidden = el('input'); hidden.type = 'hidden'; hidden.name = 'birthDate'; hidden.dataset.role = 'birth-date-value';
  const help = el('span', 'birth-date-help'); help.setAttribute('aria-live', 'polite');
  append(parts, day, month, year); field.append(parts, hidden, help);
  const requiredMessage = 'Укажите день, месяц и год рождения.';
  const pad = (value) => String(value).padStart(2, '0');
  const isLeapYear = (value) => value % 4 === 0 && (value % 100 !== 0 || value % 400 === 0);
  const daysInSelectedMonth = () => {
    const monthNumber = Number(month.value); const yearNumber = Number(year.value);
    if (!monthNumber) return 31;
    if (monthNumber === 2) return yearNumber && !isLeapYear(yearNumber) ? 28 : 29;
    return [4, 6, 9, 11].includes(monthNumber) ? 30 : 31;
  };
  let adjustmentMessage = '';
  const updateDays = () => {
    const previousDay = day.value; const maxDays = daysInSelectedMonth();
    const blank = el('option', '', 'День'); blank.value = '';
    day.replaceChildren(blank, ...Array.from({ length: maxDays }, (_, index) => {
      const value = pad(index + 1); const option = el('option', '', value); option.value = value; return option;
    }));
    if (!previousDay) { day.value = ''; return null; }
    const previousNumber = Number(previousDay);
    if (previousNumber <= maxDays) { day.value = pad(previousNumber); return null; }
    day.value = pad(maxDays);
    return { previousNumber, adjustedNumber: maxDays, maxDays };
  };
  const toIso = () => {
    if (!day.value || !month.value || !year.value) return '';
    const iso = `${String(year.value).padStart(4, '0')}-${pad(month.value)}-${pad(day.value)}`;
    const date = new Date(`${iso}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : '';
  };
  const sync = () => {
    hidden.value = toIso();
    for (const select of [day, month, year]) select.setCustomValidity('');
    if (!required && !day.value && !month.value && !year.value) { help.textContent = ''; return; }
    if (!day.value || !month.value || !year.value) {
      const missing = [day, month, year].find((select) => !select.value) || day;
      missing.setCustomValidity(requiredMessage); help.textContent = requiredMessage;
      return;
    }
    const monthNumber = Number(month.value); const yearNumber = Number(year.value); const dayNumber = Number(day.value);
    const maxDays = daysInSelectedMonth();
    if (dayNumber > maxDays) {
      const reason = `Дата не существует: в ${monthNames[monthNumber - 1].toLocaleLowerCase('ru-RU')} ${yearNumber} года ${maxDays} ${maxDays === 1 ? 'день' : maxDays < 5 ? 'дня' : 'дней'}.`;
      day.setCustomValidity(reason); help.textContent = reason;
      return;
    }
    if (!hidden.value) {
      const reason = 'Выберите существующую дату рождения.';
      day.setCustomValidity(reason); help.textContent = reason;
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    if (hidden.value > todayIso) {
      const reason = 'Дата рождения не может быть в будущем.';
      day.setCustomValidity(reason); help.textContent = reason;
      return;
    }
    help.textContent = adjustmentMessage;
  };
  for (const select of [day, month, year]) select.addEventListener('change', () => {
    adjustmentMessage = '';
    const adjustment = updateDays();
    if (adjustment) {
      const monthLabel = month.value ? monthNames[Number(month.value) - 1].toLocaleLowerCase('ru-RU') : 'выбранном месяце';
      const yearLabel = year.value ? ` ${year.value} года` : '';
      adjustmentMessage = `В ${monthLabel}${yearLabel} нет ${adjustment.previousNumber}-го числа — выбран ${adjustment.adjustedNumber}-й день.`;
    }
    sync();
  });
  if (initialIso) {
    const match = String(initialIso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      year.value = String(Number(match[1])); month.value = match[2]; updateDays(); day.value = match[3];
    } else updateDays();
  } else updateDays();
  sync();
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
  document.title = 'ПУЛЬС — ближе к людям'; document.body.classList.remove('pulse-fixed-layout');
  root.replaceChildren();
  const shell = el('main', 'auth-shell'); shell.append(el('div', 'auth-backdrop'), createPulseEcgLayer('auth'));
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
    form.classList.add('auth-register-form');
    const row = el('div', 'auth-grid auth-account-grid');
    const firstName = textInput('firstName', 'Имя · до 32 символов'); firstName.autocomplete = 'given-name'; firstName.required = true; firstName.maxLength = 32;
    const lastName = textInput('lastName', 'Фамилия · до 32 символов'); lastName.autocomplete = 'family-name'; lastName.required = true; lastName.maxLength = 32;
    const username = textInput('username', 'Имя в Пульсе'); username.autocomplete = 'username'; username.required = true; username.minLength = 3; username.maxLength = 24;
    const login = textInput('login', 'Email или логин'); login.autocomplete = 'email'; login.required = true; login.maxLength = 254;
    const password = textInput('password', 'Не менее 10 символов', 'password'); password.autocomplete = 'new-password'; password.required = true; password.minLength = 10; password.maxLength = 128; password.dataset.role = 'password-strength';
    const passwordField = formField('Пароль', password);
    const meter = el('span', 'password-meter-fill'); const meterTrack = el('div', 'password-meter'); meterTrack.append(meter);
    const strength = el('span', 'password-hint', 'Добавьте длину, цифры и разные регистры.'); append(passwordField, meterTrack, strength); passwordField.dataset.strength = 'true';
    const passwordRepeat = textInput('passwordRepeat', 'Повторите пароль', 'password'); passwordRepeat.autocomplete = 'new-password'; passwordRepeat.required = true; passwordRepeat.maxLength = 128;
    const checkPasswordMatch = () => passwordRepeat.setCustomValidity(passwordRepeat.value && passwordRepeat.value !== password.value ? 'Пароли не совпадают.' : '');
    password.addEventListener('input', checkPasswordMatch); passwordRepeat.addEventListener('input', checkPasswordMatch);
    row.append(formField('Имя', firstName), formField('Фамилия', lastName), formField('Никнейм · @username', username), formField('Email или логин', login), passwordField, formField('Повторите пароль', passwordRepeat));
    const avatarInput = el('input'); avatarInput.type = 'file'; avatarInput.name = 'avatar'; avatarInput.accept = 'image/jpeg,image/png,image/webp'; avatarInput.hidden = true; avatarInput.dataset.role = 'avatar-file';
    const avatarRow = el('div', 'auth-avatar-row');
    const preview = el('span', 'user-avatar avatar user-avatar--large avatar-preview'); preview.append(svgIcon('users', 24));
    const avatarCopy = el('div', 'auth-avatar-copy');
    append(avatarCopy, el('strong', '', 'Фото профиля'), el('span', '', 'JPEG, PNG или WebP · до 3 МБ'), actionButton('Выбрать фото', 'choose-avatar', 'image', 'secondary-button'));
    append(avatarRow, preview, avatarCopy, avatarInput);
    const profileSection = el('section', 'auth-profile-section');
    profileSection.append(el('h2', 'auth-profile-title', 'Анкета'));
    const profileGrid = el('div', 'auth-grid auth-profile-grid');
    const city = textInput('city', 'Город'); city.maxLength = 100; city.required = true; city.dataset.autocomplete = 'city'; city.classList.add('city-input');
    const cityRequiredMessage = 'Укажите город — это поле обязательно для регистрации.';
    city.setCustomValidity(cityRequiredMessage);
    city.addEventListener('input', () => city.setCustomValidity(city.value.trim() ? '' : cityRequiredMessage));
    const birthDate = birthDateField('Дата рождения', '', { required: true });
    const gender = selectInput('gender', [['', 'Выберите пол'], ['female', 'Женский'], ['male', 'Мужской'], ['other', 'Другое']]); gender.required = true;
    const school = textInput('school', 'Школа или сокращение'); school.maxLength = 160; school.dataset.autocomplete = 'school';
    const education = textInput('education', 'Вуз, колледж или филиал'); education.maxLength = 160; education.dataset.autocomplete = 'education';
    const work = textInput('work', 'Компания или должность'); work.maxLength = 160;
    const interests = textInput('interests', 'Интересы'); interests.maxLength = 240;
    const bio = el('textarea'); bio.name = 'bio'; bio.maxLength = 600; bio.rows = 2; bio.placeholder = 'Коротко расскажите о себе…';
    profileGrid.append(
      formField('Город', city), birthDate, formField('Пол', gender), formField('Школа', school),
      formField('Образование', education), formField('Работа', work), formField('Интересы', interests),
      formField('О себе', bio, 'auth-profile-bio')
    );
    profileSection.append(profileGrid);
    form.append(row, avatarRow, profileSection);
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
      if (password !== String(formData.get('passwordRepeat') || '')) throw new Error('Пароли не совпадают. Проверьте оба поля.');
      const firstName = String(formData.get('firstName') || '').trim(); const lastName = String(formData.get('lastName') || '').trim();
      if (!firstName || !lastName) throw new Error('Укажите имя и фамилию отдельно.');
      const identity = await createIdentity(password);
      const response = await api('/api/auth/register', { method: 'POST', body: {
        firstName, lastName, username: formData.get('username'), login: formData.get('login'), password,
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
const labels = { feed: 'Лента', chats: 'Чаты', friends: 'Друзья', music: 'Музыка', clips: 'Ритмы', profile: 'Профиль' };
function createPulseEcgLayer(context = 'app') {
  const layer = el('div', `pulse-ecg-layer pulse-ecg-layer--${context}`); layer.setAttribute('aria-hidden', 'true');
  const pathData = 'M18 52 H58 L75 52 L89 45 L102 61 L119 15 L135 84 L153 52 H342';
  for (const side of ['left', 'right']) {
    const svg = document.createElementNS(SVG_NS, 'svg'); svg.setAttribute('class', `pulse-ecg-trace pulse-ecg-${side}`);
    svg.setAttribute('viewBox', '0 0 360 100'); svg.setAttribute('preserveAspectRatio', 'none');
    for (const className of ['pulse-ecg-base', 'pulse-ecg-runner']) {
      const path = document.createElementNS(SVG_NS, 'path'); path.setAttribute('class', className); path.setAttribute('d', pathData); path.setAttribute('pathLength', '1000'); svg.append(path);
    }
    layer.append(svg);
  }
  return layer;
}
function showDeactivatedAccount() {
  document.title = 'Аккаунт деактивирован — ПУЛЬС'; document.body.classList.remove('pulse-fixed-layout');
  root.replaceChildren(); const shell = el('main', 'auth-shell'); shell.append(el('div', 'auth-backdrop'), createPulseEcgLayer('auth')); const card = el('section', 'auth-card deactivated-card');
  append(card, authLogo(), el('h1', 'auth-title', 'Аккаунт деактивирован'), el('p', 'auth-subtitle', 'Профиль скрыт от других людей. Вы можете восстановить его или выйти из аккаунта.'));
  const actions = el('div', 'deactivated-actions'); actions.append(actionButton('Восстановить аккаунт', 'reactivate-account', 'check', 'primary-button'), actionButton('Выйти', 'logout', 'logout', 'secondary-button'));
  card.append(actions); shell.append(card); root.append(shell);
}
async function mountApplication() {
  if (state.user?.deactivated) { showDeactivatedAccount(); return; }
  if (!state.user || !state.privateKey) return;
  try { const { settings } = await api('/api/settings'); applyUserSettings(settings); }
  catch { applyUserSettings(null); }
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
  const dock = buildPlayerDock(); header.append(dock);
  const modalRoot = el('div', 'modal-root'); modalRoot.setAttribute('aria-live', 'polite');
  const toastLayer = el('div', 'toast-layer'); toastLayer.setAttribute('aria-live', 'polite');
  append(shell, header, main, modalRoot, toastLayer); root.append(createPulseEcgLayer(), shell); enhanceAutocomplete(root);
  setupAudioDock(dock);
  updateHeaderUser();
  switchPage(state.activePage, false);
  connectRealtime();
  void refreshChats().catch((error) => showPageError('chats', error.message));
  void loadIncomingRequests().catch(() => {});
  clearInterval(state.friendPollTimer);
  state.friendPollTimer = setInterval(() => {
    if (state.user) void loadIncomingRequests().catch(() => {});
  }, 30_000);
}
function buildHeader() {
  const appHeader = el('div', 'app-header');
  const header = el('header', 'topbar');
  const brand = el('button', 'brand'); brand.type = 'button'; brand.dataset.action = 'navigate'; brand.dataset.page = 'feed';
  const mark = el('span', 'brand-mark'); const svg = document.createElementNS(SVG_NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  const pulsePath = document.createElementNS(SVG_NS, 'path'); pulsePath.setAttribute('d', icons.pulse[0][1].d); svg.append(pulsePath); mark.append(svg);
  append(brand, mark, el('span', 'brand-word', 'ПУЛЬС'), el('span', 'brand-caption', 'Люди · Музыка · Больше, чем общение'));
  const actions = el('div', 'header-actions');
  const searchLabel = el('div', 'global-search'); searchLabel.append(svgIcon('search', 17));
  const search = el('input'); search.type = 'search'; search.maxLength = 80; search.placeholder = 'Поиск по Пульсу…'; search.autocomplete = 'off'; search.setAttribute('aria-label', 'Поиск по Пульсу'); search.setAttribute('role', 'combobox'); search.setAttribute('aria-autocomplete', 'list'); search.setAttribute('aria-haspopup', 'listbox'); search.setAttribute('aria-controls', 'global-search-results'); search.setAttribute('aria-expanded', 'false'); search.dataset.role = 'global-search';
  const clearSearch = iconButton('clear-global-search', 'close', 'Очистить поиск', 'global-search-clear'); clearSearch.hidden = true;
  const searchDropdown = el('div', 'global-search-dropdown'); searchDropdown.id = 'global-search-results'; searchDropdown.hidden = true; searchDropdown.setAttribute('role', 'region'); searchDropdown.setAttribute('aria-label', 'Результаты поиска'); searchDropdown.setAttribute('aria-live', 'polite');
  append(searchLabel, search, clearSearch, searchDropdown);
  const notifications = iconButton('notifications', 'bell', 'Уведомления'); notifications.classList.add('notification-button'); notifications.setAttribute('aria-haspopup', 'dialog');
  const notificationCount = el('span', 'notification-count'); notificationCount.dataset.role = 'notifications-count'; notificationCount.hidden = true; notifications.append(notificationCount);
  const profile = el('button', 'profile-trigger'); profile.type = 'button'; profile.dataset.action = 'navigate'; profile.dataset.page = 'profile';
  append(profile, avatar(state.user, 'small'), (() => { const copy = el('span', 'profile-trigger-copy'); append(copy, fullNameElement('strong', '', state.user), el('small', '', `@${state.user.username}`)); return copy; })());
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
  const copy = el('span', 'profile-trigger-copy'); append(copy, fullNameElement('strong', '', state.user), el('small', '', `@${state.user.username}`)); profile.append(copy);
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
  document.body.classList.add('pulse-fixed-layout');
  const viewedUser = name === 'profile' ? state.viewedProfile?.user : null;
  document.title = viewedUser ? `${viewedUser.fullName} — ПУЛЬС` : `${labels[name]} — ПУЛЬС`;
  for (const [pageName, page] of Object.entries(state.pages)) page.hidden = pageName !== name;
  if (name !== 'chats') state.pageParts.chats?.chatLayout?.classList.remove('conversation-open');
  document.querySelectorAll('[data-nav]').forEach((tab) => {
    const active = tab.dataset.nav === name;
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
  });
  const search = document.querySelector('[data-role="global-search"]');
  if (search) search.placeholder = name === 'friends' ? 'Найти человека…' : 'Поиск по Пульсу…';
  if (name === 'chats') {
    state.chatSearch = search?.value.trim() || '';
    const chatSearch = document.querySelector('[data-role="chat-search"]');
    if (chatSearch) chatSearch.value = state.chatSearch;
    renderChatList();
  }
  if (load) void refreshPage(name);
}
async function refreshPage(name) {
  if (!state.user) return;
  try {
    if (name === 'feed') await loadPosts(false);
    else if (name === 'chats') await refreshChats();
    else if (name === 'friends') await loadPeople(searchValue() || readPeopleFilters());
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
function closeGlobalSearch(collapse = true) {
  const wrapper = document.querySelector('.global-search'); const dropdown = wrapper?.querySelector('.global-search-dropdown');
  const input = wrapper?.querySelector('[data-role="global-search"]');
  if (dropdown) dropdown.hidden = true;
  input?.setAttribute('aria-expanded', 'false');
  if (collapse) {
    clearTimeout(state.globalSearchTimer); state.globalSearchTimer = null;
    if (state.globalSearchLoadingQuery) { state.globalSearchToken++; state.globalSearchLoadingQuery = ''; }
    wrapper?.classList.remove('search-open');
  }
}
function renderGlobalSearchLoading(query) {
  const wrapper = document.querySelector('.global-search'); const dropdown = wrapper?.querySelector('.global-search-dropdown');
  if (!wrapper || !dropdown || !query) return closeGlobalSearch();
  wrapper.classList.add('search-open'); dropdown.hidden = false;
  wrapper.querySelector('[data-role="global-search"]')?.setAttribute('aria-expanded', 'true');
  const heading = el('div', 'global-search-dropdown-heading'); append(heading, el('strong', '', 'Поиск по Пульсу'), el('span', '', `«${query}»`));
  dropdown.replaceChildren(heading, el('p', 'global-search-loading', 'Ищем людей, публикации, музыку и ритмы…'));
}
function createGlobalSearchResult(kind, item) {
  const button = el('button', 'global-search-result'); button.type = 'button'; button.dataset.action = kind === 'people' ? 'open-user-profile' : 'open-global-search-result'; button.dataset.kind = kind; button.dataset.id = item.id;
  const copy = el('span', 'global-search-result-copy');
  if (kind === 'people') {
    button.append(avatar(item, 'small')); append(copy, fullNameElement('strong', '', item), el('small', '', `@${item.username}`));
  } else if (kind === 'posts') {
    button.append(svgIcon('pulse', 19)); append(copy, fullNameElement('strong', '', item.author), el('small', '', item.content || 'Публикация без текста'));
  } else if (kind === 'music') {
    button.append(svgIcon('music', 19));
    const byline = el('small');
    if (item.artist && item.artist !== item.ownerName) byline.append(document.createTextNode(`${item.artist} · `));
    appendFullName(byline, { fullName: item.ownerName, ownerVerified: item.ownerVerified });
    append(copy, el('strong', '', item.title), byline);
  } else {
    button.append(svgIcon('video', 19)); append(copy, el('strong', '', item.caption || 'Ритм'), fullNameElement('small', '', item.author));
  }
  button.append(copy); return button;
}
function renderGlobalSearchResults(results, query = searchValue()) {
  const wrapper = document.querySelector('.global-search'); const dropdown = wrapper?.querySelector('.global-search-dropdown');
  if (!wrapper || !dropdown || !query) return closeGlobalSearch();
  wrapper.classList.add('search-open'); dropdown.hidden = false;
  wrapper.querySelector('[data-role="global-search"]')?.setAttribute('aria-expanded', 'true');
  const heading = el('div', 'global-search-dropdown-heading');
  append(heading, el('strong', '', 'Результаты поиска'), el('span', '', `«${query}»`));
  dropdown.replaceChildren(heading);
  if (!results) { dropdown.append(el('p', 'global-search-loading', 'Поиск временно недоступен. Попробуйте ещё раз.')); return; }
  const total = SEARCH_CATEGORIES.reduce((count, category) => count + (results[category.key] || []).length, 0);
  if (!total) dropdown.append(el('p', 'global-search-no-results', 'Ничего не найдено. Попробуйте изменить запрос.'));
  for (const category of SEARCH_CATEGORIES) {
    const items = results[category.key] || [];
    const section = el('section', 'global-search-category');
    const title = el('strong', '', `${category.label} · ${items.length}`);
    const showAll = actionButton('Все', 'open-global-search-category', 'chevron', 'quiet-button global-search-show-all'); showAll.dataset.kind = category.key;
    const subheading = el('div', 'global-search-category-heading'); append(subheading, title, showAll); section.append(subheading);
    if (items.length) for (const item of items) section.append(createGlobalSearchResult(category.key, item));
    else section.append(el('p', 'global-search-category-empty', 'Совпадений нет'));
    dropdown.append(section);
  }
}
async function requestGlobalSearch(rawQuery) {
  const query = String(rawQuery || '').trim().slice(0, 80);
  const clearButton = document.querySelector('.global-search-clear');
  if (clearButton) clearButton.hidden = !query;
  if (!query) {
    state.globalSearchToken++; state.globalSearchResults = null; state.globalSearchQuery = ''; state.globalSearchLoadingQuery = '';
    closeGlobalSearch(); return;
  }
  if (state.globalSearchQuery === query && state.globalSearchResults) { renderGlobalSearchResults(state.globalSearchResults, query); return; }
  if (state.globalSearchLoadingQuery === query) { renderGlobalSearchLoading(query); return; }
  const token = ++state.globalSearchToken; state.globalSearchQuery = query; state.globalSearchLoadingQuery = query; state.globalSearchResults = null;
  renderGlobalSearchLoading(query);
  try {
    const response = await api(`/api/search?q=${encodeURIComponent(query)}`);
    if (token !== state.globalSearchToken || query !== searchValue()) return;
    state.globalSearchLoadingQuery = ''; state.globalSearchResults = response.results || { people: [], posts: [], music: [], clips: [] };
    renderGlobalSearchResults(state.globalSearchResults, query);
  } catch {
    if (token !== state.globalSearchToken || query !== searchValue()) return;
    state.globalSearchLoadingQuery = ''; renderGlobalSearchResults(null, query);
  }
}
async function clearGlobalSearch() {
  clearTimeout(state.globalSearchTimer); state.globalSearchTimer = null;
  const input = document.querySelector('[data-role="global-search"]'); if (input) input.value = '';
  const clearButton = document.querySelector('.global-search-clear'); if (clearButton) clearButton.hidden = true;
  state.globalSearchToken++; state.globalSearchResults = null; state.globalSearchQuery = ''; state.globalSearchLoadingQuery = '';
  closeGlobalSearch(); await applyGlobalSearch('');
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
  const layout = el('div', 'feed-layout'); const main = el('section', 'feed-main');
  const filters = el('div', 'feed-filters');
  for (const [value, label] of [['friends', 'Друзья'], ['recommendations', 'Рекомендации'], ['all', 'Все люди']]) {
    const button = el('button', `feed-filter ${state.feedFilter === value ? 'active' : ''}`, label); button.type = 'button';
    button.dataset.action = 'set-feed-filter'; button.dataset.filter = value; button.setAttribute('aria-pressed', String(state.feedFilter === value)); filters.append(button);
  }
  const list = el('div', 'post-list'); list.dataset.role = 'post-list';
  const aside = el('aside', 'feed-aside');
  const asidePanel = el('section', 'glass-card aside-panel'); append(asidePanel, el('h2', '', 'Ваш круг'), el('p', '', 'Здесь появятся публикации людей, которых вы найдёте в Пульсе.'), actionButton('Найти людей', 'navigate-friends', 'users', 'secondary-button'));
  append(main, filters, list); append(aside, asidePanel); append(layout, main, aside); base.content.append(layout);
}
function setFeedFilterState(filter) {
  state.feedFilter = ['friends', 'recommendations', 'all'].includes(filter) ? filter : 'all';
  document.querySelectorAll('.feed-filter').forEach((button) => {
    const active = button.dataset.filter === state.feedFilter; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
  });
}
async function loadPosts(mineOnly = false) {
  const query = mineOnly ? '?mine=1' : `?filter=${encodeURIComponent(state.feedFilter)}`;
  const { posts } = await api(`/api/posts${query}`);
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
    const isProfileWall = container.dataset.role === 'profile-post-list';
    const messages = {
      friends: ['Пока нет публикаций друзей', 'Когда друзья поделятся моментами, они появятся здесь.'],
      recommendations: ['Рекомендаций пока нет', 'Заполните интересы и город в профиле — так Пульс сможет подобрать публикации.'],
      all: ['Лента пока пуста', 'Публикации людей с открытыми профилями появятся здесь.']
    };
    const [title, description] = query ? ['Совпадений нет', 'Попробуйте изменить поисковый запрос.']
      : isProfileWall ? ['Публикаций пока нет', 'Опубликуйте первую запись на своей стене.'] : messages[state.feedFilter] || messages.all;
    container.replaceChildren(emptyState('message', title, description, query || isProfileWall ? (isProfileWall ? 'Опубликовать запись' : 'Найти людей') : 'Найти людей', query ? 'navigate-friends' : (isProfileWall ? 'new-post' : 'navigate-friends')));
    return;
  }
  container.replaceChildren(...visible.map(renderPostCard));
}
function renderPostCard(post) {
  const card = el('article', 'glass-card post-card'); card.dataset.postId = post.id;
  const head = el('div', 'post-card-head'); append(head, avatar(post.author, 'small'));
  const author = el('div', 'post-author'); append(author, fullNameElement('strong', '', post.author), el('span', '', `@${post.author.username} · ${shortTime(post.createdAt)}`));
  const more = iconButton('post-more', 'more', 'Действия с записью'); more.dataset.id = post.id;
  more.setAttribute('aria-haspopup', 'menu');
  more.setAttribute('aria-expanded', String(state.openPostMenuId === post.id));
  append(head, author, more);
  if (state.openPostMenuId === post.id) head.append(renderPostMenu(post));
  card.append(head);
  if (post.content) card.append(el('p', 'post-content', post.content));
  if (post.location || post.mood) {
    const context = el('div', 'post-context');
    if (post.location) append(context, el('span', '', `📍 ${post.location}`));
    if (post.mood) append(context, el('span', '', `☺ ${post.mood}`));
    card.append(context);
  }
  renderPostAttachments(post, card);
  if (post.poll) card.append(renderPoll(post));
  const controls = el('div', 'post-controls');
  const like = el('button', `post-like ${post.liked ? 'liked' : ''}`); like.type = 'button'; like.dataset.action = 'like-post'; like.dataset.id = post.id; like.setAttribute('aria-pressed', String(Boolean(post.liked))); append(like, svgIcon('pulse', 16), el('span', '', String(post.likes || 0)));
  const comments = el('button', ''); comments.type = 'button'; comments.dataset.action = 'focus-post-comment'; comments.dataset.id = post.id; append(comments, svgIcon('comment', 16), el('span', '', `Комментарии · ${(post.comments || []).length}`));
  const share = el('button', ''); share.type = 'button'; share.dataset.action = 'share-post'; share.dataset.id = post.id; append(share, svgIcon('send', 15), el('span', '', 'Поделиться'));
  controls.append(like, comments, share); card.append(controls, renderComments(post));
  return card;
}
function renderPostAttachments(post, card) {
  const attachments = Array.isArray(post.attachments) ? post.attachments : [];
  const photos = attachments.filter((attachment) => attachment.kind === 'photo' && safeMedia(attachment.mediaUrl));
  if (photos.length) {
    const gallery = el('div', `post-photo-gallery ${photos.length === 1 ? 'single-photo' : ''}`);
    for (const attachment of photos) {
      const image = el('img', 'post-media'); image.src = safeMedia(attachment.mediaUrl); image.alt = 'Фото в публикации'; image.loading = 'lazy'; gallery.append(image);
    }
    card.append(gallery);
  } else if (safeMedia(post.mediaUrl)) {
    const image = el('img', 'post-media'); image.src = safeMedia(post.mediaUrl); image.alt = 'Фото в публикации'; image.loading = 'lazy'; card.append(image);
  }
  for (const attachment of attachments.filter((item) => item.kind !== 'photo')) {
    const row = el('div', `post-attachment post-attachment-${attachment.kind}`);
    if (attachment.kind === 'music' && safeMedia(attachment.mediaUrl)) {
      const title = el('strong', '', attachment.label || attachment.name || 'Аудио');
      const audio = el('audio'); audio.controls = true; audio.preload = 'metadata'; audio.src = safeMedia(attachment.mediaUrl); append(row, svgIcon('music', 18), title, audio);
    } else if (attachment.kind === 'video' && safeMedia(attachment.mediaUrl)) {
      const video = el('video', 'post-video'); video.controls = true; video.playsInline = true; video.preload = 'metadata'; video.src = safeMedia(attachment.mediaUrl); row.append(video);
      if (attachment.label) row.append(el('span', '', attachment.label));
    } else if (attachment.kind === 'file' && attachment.fileId) {
      const link = el('a', 'post-file-link'); link.href = attachment.fileUrl || `/api/post-files/${encodeURIComponent(attachment.fileId)}`; link.download = attachment.name || 'Документ';
      append(link, svgIcon('upload', 18), el('span', '', attachment.name || 'Скачать файл'), el('small', '', formatFileSize(attachment.size))); row.append(link);
    }
    if (row.childNodes.length) card.append(row);
  }
}
function formatFileSize(size) {
  const bytes = Number(size) || 0;
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}
function renderPoll(post) {
  const poll = post.poll; const section = el('section', 'post-poll');
  append(section, el('h3', '', poll.question), el('small', 'poll-meta', `${poll.totalVotes || 0} голосов · ${poll.anonymous ? 'анонимный опрос' : 'открытый опрос'}${poll.multiple ? ' · можно выбрать несколько' : ''}`));
  const form = el('form', 'poll-vote-form'); form.dataset.form = 'poll-vote'; form.dataset.id = post.id;
  for (const [index, option] of poll.options.entries()) {
    const label = el('label', 'poll-option'); const input = el('input'); input.type = poll.multiple ? 'checkbox' : 'radio'; input.name = 'optionIndexes'; input.value = String(index); input.checked = (poll.myVotes || []).includes(index);
    const percent = poll.totalVotes ? Math.round(option.votes * 100 / poll.totalVotes) : 0;
    const bar = el('span', 'poll-option-fill'); bar.style.width = `${percent}%`;
    append(label, input, el('span', 'poll-option-label', option.label), el('strong', '', `${option.votes} · ${percent}%`), bar); form.append(label);
  }
  const submit = el('button', 'secondary-button poll-submit', poll.myVotes?.length ? 'Обновить голос' : 'Проголосовать'); submit.type = 'submit'; form.append(submit); section.append(form); return section;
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
    const text = row.lastElementChild; text.append(fullNameElement('strong', '', comment.author), document.createTextNode(comment.content)); box.append(row);
  }
  const form = el('form', 'comment-form'); form.dataset.form = 'post-comment'; form.dataset.id = post.id;
  const input = el('input'); input.name = 'content'; input.placeholder = 'Напишите комментарий…'; input.maxLength = 500; input.required = true;
  const submit = iconButton('noop', 'send', 'Отправить комментарий'); submit.type = 'submit'; submit.className = 'comment-submit'; submit.removeAttribute('data-action'); form.append(input, submit); box.append(form); return box;
}
function openPostModal() {
  disposePostDrafts();
  const { body, form } = createModal('Новая запись', 'Расскажите о моменте и прикрепите фото, музыку, видео, файл или опрос.');
  form.dataset.form = 'create-post'; state.modal.type = 'create-post';
  const textarea = el('textarea'); textarea.name = 'content'; textarea.maxLength = 4000; textarea.placeholder = 'Что хотите рассказать?'; textarea.className = 'composer-input';
  const hiddenFiles = [
    ['post-photos', 'image/jpeg,image/png,image/webp', true], ['post-music', 'audio/mpeg,audio/ogg,audio/wav,audio/webm,audio/mp4', false],
    ['post-video', 'video/mp4,video/webm,video/quicktime', false], ['post-file-attachment', '*/*', false]
  ].map(([role, accept, multiple]) => { const input = el('input'); input.type = 'file'; input.accept = accept; input.multiple = multiple; input.hidden = true; input.dataset.role = role; return input; });
  const tools = el('div', 'composer-tools post-composer-tools');
  tools.append(actionButton('Фото', 'choose-post-image', 'image', 'secondary-button'), actionButton('Музыка', 'choose-post-music', 'music', 'secondary-button'), actionButton('Видео', 'choose-post-video', 'video', 'secondary-button'), actionButton('Файл', 'choose-post-file', 'upload', 'secondary-button'), actionButton('Опрос', 'toggle-post-poll', 'users', 'secondary-button'), actionButton('😊', 'toggle-emoji-picker', null, 'secondary-button'));
  const previews = el('div', 'post-draft-list'); previews.dataset.role = 'post-draft-list';
  const emojiPicker = el('div', 'emoji-picker'); emojiPicker.hidden = true;
  for (const emoji of ['😀', '😊', '😍', '😂', '🥰', '🎉', '❤️', '✨', '🌿', '☕', '🎧', '📍']) {
    const button = el('button', 'emoji-choice', emoji); button.type = 'button'; button.dataset.action = 'insert-post-emoji'; button.dataset.emoji = emoji; emojiPicker.append(button);
  }
  const metaGrid = el('div', 'post-meta-grid'); const location = textInput('location', 'Где это было?'); location.maxLength = 120; location.dataset.autocomplete = 'city';
  const mood = textInput('mood', 'Ваше настроение'); mood.maxLength = 80; append(metaGrid, formField('Локация', location), formField('Настроение', mood));
  const poll = el('section', 'poll-compose'); poll.dataset.role = 'post-poll'; poll.hidden = true;
  const pollQuestion = textInput('pollQuestion', 'Задайте вопрос'); pollQuestion.maxLength = 200;
  const options = el('div', 'poll-compose-options');
  for (let index = 0; index < 2; index++) options.append(makePollComposeOption(index + 1));
  const pollFlags = el('div', 'poll-compose-flags');
  const anonymous = el('label', 'setting-check'); const anonymousInput = el('input'); anonymousInput.type = 'checkbox'; anonymousInput.name = 'pollAnonymous'; append(anonymous, anonymousInput, 'Анонимный опрос');
  const multiple = el('label', 'setting-check'); const multipleInput = el('input'); multipleInput.type = 'checkbox'; multipleInput.name = 'pollMultiple'; append(multiple, multipleInput, 'Можно выбрать несколько вариантов');
  append(pollFlags, anonymous, multiple);
  append(poll, formField('Вопрос', pollQuestion), options, actionButton('Добавить вариант', 'add-poll-option', 'plus', 'quiet-button'), pollFlags);
  const progress = el('div', 'upload-progress'); progress.dataset.role = 'upload-progress'; progress.hidden = true;
  const progressFill = el('i', 'upload-progress-fill'); const progressLabel = el('span', '', 'Подготовка вложений…'); append(progress, progressFill, progressLabel);
  const error = el('div', 'inline-error');
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button'));
  const publish = el('button', 'primary-button', 'Опубликовать'); publish.type = 'submit'; footer.append(publish);
  form.append(formField('Текст', textarea), tools, emojiPicker, previews, ...hiddenFiles, metaGrid, poll, progress, error, footer); body.append(form);
  renderPostDraftPreviews(); enhanceAutocomplete(body);
}
function makePollComposeOption(index) {
  const row = el('div', 'poll-compose-option'); const input = textInput(`pollOption${index}`, `Вариант ${index}`, 'text'); input.maxLength = 100; input.dataset.role = 'poll-option-input';
  const remove = iconButton('remove-poll-option', 'close', 'Удалить вариант', 'icon-only');
  append(row, input, remove); return row;
}
function renderPostDraftPreviews() {
  const container = document.querySelector('[data-role="post-draft-list"]'); if (!container) return;
  const entries = [...state.postDrafts.photos.map((draft, index) => ({ draft, kind: 'photos', index })),
    ...['music', 'video', 'file'].filter((kind) => state.postDrafts[kind]).map((kind) => ({ draft: state.postDrafts[kind], kind, index: 0 }))];
  container.replaceChildren(...entries.map(({ draft, kind, index }) => {
    const tile = el('div', 'post-draft-item');
    if (kind === 'photos') { const image = el('img'); image.src = draft.url; image.alt = draft.name; tile.append(image); }
    const detail = el('span', 'post-draft-copy'); append(detail, el('strong', '', draft.name), el('small', '', formatFileSize(draft.size)));
    const remove = iconButton('remove-post-attachment', 'close', 'Убрать вложение', 'icon-only'); remove.dataset.kind = kind; remove.dataset.index = String(index);
    append(tile, detail, remove); return tile;
  }));
}
async function publishPost(form) {
  const data = new FormData(form); const content = data.get('content')?.toString().trim() || '';
  const submit = form.querySelector('[type="submit"]'); const progress = form.querySelector('[data-role="upload-progress"]'); submit.disabled = true;
  const drafts = state.postDrafts;
  const attachmentCount = drafts.photos.length + Number(Boolean(drafts.music)) + Number(Boolean(drafts.video)) + Number(Boolean(drafts.file));
  const pollContainer = form.querySelector('[data-role="post-poll"]');
  const question = data.get('pollQuestion')?.toString().trim() || '';
  const selectedOptions = [...form.querySelectorAll('[data-role="poll-option-input"]')].map((input) => input.value.trim()).filter(Boolean);
  if (attachmentCount > 12) { updateError(form, 'К записи можно прикрепить не более 12 вложений.'); submit.disabled = false; return; }
  if (pollContainer && !pollContainer.hidden && (!question || question.length > 200 || selectedOptions.length < 2 || selectedOptions.length > 6 || selectedOptions.some((value) => value.length > 100))) {
    updateError(form, 'Опрос должен содержать вопрос и от 2 до 6 непустых вариантов.'); submit.disabled = false; return;
  }
  const attachmentRows = []; const uploadQueue = [
    ...drafts.photos.map((draft) => ({ draft, kind: 'image', attachmentKind: 'photo' })),
    ...(drafts.music ? [{ draft: drafts.music, kind: 'audio', attachmentKind: 'music' }] : []),
    ...(drafts.video ? [{ draft: drafts.video, kind: 'video', attachmentKind: 'video' }] : [])
  ];
  try {
    let completed = 0;
    for (const item of uploadQueue) {
      const media = await uploadDraft(item.draft, item.kind, (percent) => {
        if (progress) { progress.hidden = false; progress.dataset.progress = String(percent); progress.querySelector('.upload-progress-fill')?.style.setProperty('--progress', `${Math.round(percent)}%`); progress.querySelector('span').textContent = `Загружаем вложения · ${Math.round((completed + percent / 100) / Math.max(1, uploadQueue.length) * 100)}%`; }
      });
      completed += 1; attachmentRows.push({ kind: item.attachmentKind, mediaId: media.id, label: item.attachmentKind === 'music' ? item.draft.name : '' });
    }
    if (drafts.file) {
      const blob = await loadDraftBlob(drafts.file.id); if (!blob) throw new Error('Черновик файла не найден. Выберите его ещё раз.');
      const file = new File([blob], drafts.file.name, { type: drafts.file.type });
      const response = await uploadPostFile(file, (percent) => {
        if (progress) { progress.hidden = false; progress.querySelector('.upload-progress-fill')?.style.setProperty('--progress', `${Math.round(percent)}%`); progress.querySelector('span').textContent = `Загружаем файл · ${Math.round(percent)}%`; }
      });
      attachmentRows.push({ kind: 'file', fileId: response.file.id, label: response.file.name });
    }
    const poll = pollContainer && !pollContainer.hidden ? {
      question, options: selectedOptions, anonymous: data.has('pollAnonymous'), multiple: data.has('pollMultiple')
    } : undefined;
    const body = { content, attachments: attachmentRows, location: data.get('location')?.toString().trim() || '', mood: data.get('mood')?.toString().trim() || '', ...(poll ? { poll } : {}) };
    const { post } = await api('/api/posts', { method: 'POST', body });
    for (const draft of [...drafts.photos, drafts.music, drafts.video, drafts.file].filter(Boolean)) disposeDraft(draft);
    state.postDrafts = { photos: [], music: null, video: null, file: null };
    state.profilePosts = [post, ...(state.profilePosts || []).filter((item) => item.id !== post.id)];
    state.posts = [post, ...state.posts.filter((item) => item.id !== post.id)];
    closeModal();
    if (state.activePage === 'profile') renderProfile();
    if (state.activePage === 'feed') renderPostList(state.pageParts.feed.content.querySelector('[data-role="post-list"]'), state.posts);
    toast('Запись опубликована.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; if (progress) progress.hidden = true; }
}
function openShareModal(post) {
  const { body } = createModal('Поделиться в чате', 'Выберите диалог. Текст записи будет зашифрован для собеседника.');
  const list = el('div', 'share-list');
  if (!state.chatList.length) list.append(emptyState('message', 'Диалогов пока нет', 'Найдите человека и начните переписку, чтобы делиться записями.', 'Найти людей', 'navigate-friends'));
  for (const chat of state.chatList) {
    const button = el('button', 'modal-contact'); button.type = 'button'; button.dataset.action = 'share-to-peer'; button.dataset.id = chat.peer.id;
    append(button, avatar(chat.peer, 'small'), fullNameElement('span', '', chat.peer), svgIcon('chevron', 15)); list.append(button);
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
  state.profilePosts = (state.profilePosts || []).filter((post) => post.id !== postId);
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
async function focusFeedPost(postId) {
  if (!state.user || !state.pages?.feed) return;
  setFeedFilterState('all'); switchPage('feed', false); await loadPosts(false);
  const card = [...(state.pageParts.feed.content.querySelectorAll('.post-card'))].find((item) => item.dataset.postId === postId);
  if (!card) { toast('Запись не найдена или скрыта из этой ленты.'); return; }
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.add('post-highlight'); setTimeout(() => card.classList.remove('post-highlight'), 2200);
}
async function openSharedPostFromHash() {
  const match = location.hash.match(/^#post=([^&]+)$/);
  if (!match || !state.user || !state.pages?.feed) return;
  let postId; try { postId = decodeURIComponent(match[1]); } catch { return; }
  await focusFeedPost(postId);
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
      preview = messagePreview(payload);
    } catch { /* A corrupt message never exposes server data as plaintext. */ }
    return { ...chat, preview };
  }));
  state.chatList = resolved;
  renderChatList();
}
function renderChatList() {
  const container = state.pageParts.chats?.chatList; if (!container) return;
  const chats = state.chatList.map((chat) => ({ ...chat, displayPreview: chat.preview, displayCreatedAt: chat.lastMessage.createdAt }));
  for (const [peerId, failure] of state.failedChatMessages) {
    const index = chats.findIndex((chat) => chat.peer.id === peerId);
    if (index >= 0) {
      const chat = chats[index];
      if (chat.lastMessage.clientMessageId === failure.clientMessageId || chat.lastMessage.createdAt > failure.createdAt) {
        state.failedChatMessages.delete(peerId);
        continue;
      }
      chat.displayPreview = failure.preview; chat.displayCreatedAt = failure.createdAt; chat.displayStatus = 'failed';
    } else {
      chats.push({
        peer: failure.peer, preview: failure.preview, displayPreview: failure.preview,
        displayCreatedAt: failure.createdAt, displayStatus: 'failed', localFailure: true,
        lastMessage: { senderId: state.user?.id, createdAt: failure.createdAt, failed: true }
      });
    }
  }
  const q = state.chatSearch.trim().toLocaleLowerCase('ru-RU');
  const visible = chats.filter((chat) => `${chat.peer.fullName} @${chat.peer.username} ${chat.displayPreview}`.toLocaleLowerCase('ru-RU').includes(q));
  if (!visible.length) {
    const hasChats = chats.length > 0;
    container.replaceChildren(emptyState('message', hasChats ? 'Диалог не найден' : 'Активных диалогов пока нет', hasChats ? 'Попробуйте изменить поиск.' : 'Найдите человека в Пульсе и напишите ему первым.', 'Найти людей', 'navigate-friends'));
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const chat of visible) {
    const row = el('div', `chat-list-row ${state.currentPeer?.id === chat.peer.id ? 'active' : ''}`);
    const open = el('button', 'chat-list-open'); open.type = 'button'; open.dataset.action = 'open-peer'; open.dataset.id = chat.peer.id; open.setAttribute('aria-label', `Открыть диалог с ${chat.peer.fullName}`);
    const copy = el('span', 'chat-list-copy');
    append(copy, fullNameElement('strong', '', chat.peer), el('span', 'chat-row-preview', chat.displayPreview)); open.append(copy);
    const profile = el('button', 'chat-peer-profile'); profile.type = 'button'; profile.dataset.action = 'open-user-profile'; profile.dataset.id = chat.peer.id; profile.setAttribute('aria-label', `Открыть профиль ${chat.peer.fullName}`);
    profile.append(avatar(chat.peer, ''));
    const meta = el('span', 'chat-row-meta');
    const time = el('time', 'chat-row-time', shortTime(chat.displayCreatedAt));
    const timestamp = Number(chat.displayCreatedAt);
    if (Number.isFinite(timestamp)) time.dateTime = new Date(timestamp).toISOString();
    meta.append(time);
    const status = chat.displayStatus || (chat.lastMessage.senderId === state.user?.id ? messageDeliveryState(chat.lastMessage) : '');
    if (status) meta.append(messageStatusIndicator(status));
    append(row, profile, open, meta); fragment.append(row);
  }
  container.replaceChildren(fragment);
}
async function openConversation(peerId) {
  let peer = state.chatList.find((chat) => chat.peer.id === peerId)?.peer || state.failedChatMessages.get(peerId)?.peer || state.users.find((user) => user.id === peerId);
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
    void acknowledgeVisibleConversation();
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
  const identity = el('button', 'conversation-name conversation-profile'); identity.type = 'button'; identity.dataset.action = 'open-user-profile'; identity.dataset.id = peer.id; identity.setAttribute('aria-label', `Открыть профиль ${peer.fullName}`);
  const identityCopy = el('span', 'conversation-profile-copy'); append(identityCopy, fullNameElement('strong', '', peer), el('span', '', peer.online ? 'в сети' : `@${peer.username}`));
  append(identity, avatar(peer), identityCopy);
  const lock = el('span', 'encryption-chip'); lock.append(svgIcon('lock', 12), document.createTextNode('E2EE'));
  append(header, back, identity, lock);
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
  if (state.typingPeerId === state.currentPeer?.id) {
    const typing = el('div', 'muted small'); appendFullName(typing, state.currentPeer); typing.append(document.createTextNode(' печатает…')); fragment.append(typing);
  }
  list.replaceChildren(fragment); list.scrollTop = list.scrollHeight;
}
function renderMessage(message) {
  const outgoing = message.senderId === state.user.id;
  const row = el('div', `message-row ${outgoing ? 'outgoing' : ''}`);
  const peer = state.currentPeer;
  if (!outgoing) append(row, el('span', 'message-avatar', null));
  if (!outgoing) row.firstElementChild.replaceWith(avatar(peer, 'small'));
  const wrap = el('div', 'message-bubble-wrap');
  const meta = el('div', 'message-meta'); meta.append(el('time', '', shortTime(message.createdAt)));
  if (outgoing) {
    const status = messageDeliveryState(message);
    if (status) meta.append(messageStatusIndicator(status));
  }
  if (message.decryptFailed) {
    const bubble = el('div', 'message-bubble', 'Не удалось расшифровать сообщение на этом устройстве.');
    bubble.append(meta); wrap.append(bubble);
  } else {
    const payload = message.payload || {};
    if (payload.type === 'image' && message.mediaSrc) {
      const img = el('img', 'message-attachment'); img.src = message.mediaSrc; img.alt = payload.attachment?.name || 'Зашифрованное изображение'; img.loading = 'lazy'; wrap.append(img);
      if (payload.text) {
        const caption = el('div', 'message-bubble', payload.text); caption.append(meta); wrap.append(caption);
      } else wrap.append(meta);
    } else if (payload.type === 'audio' && message.mediaSrc) {
      const audio = el('audio', 'message-audio'); audio.controls = true; audio.preload = 'metadata'; audio.src = message.mediaSrc; wrap.append(audio, meta);
    } else {
      const bubble = el('div', 'message-bubble', payload.text || 'Вложение');
      bubble.append(meta); wrap.append(bubble);
    }
  }
  row.append(wrap); return row;
}
function applyMessageReceipt(peerId, receipt, mode) {
  const messageIds = new Set(receipt?.messageIds || []);
  if (!messageIds.size) return;
  const deliveredAt = receipt.deliveredAt || receipt.readAt || null;
  const readAt = receipt.readAt || (mode === 'read' ? deliveredAt : null);
  for (const message of state.activeMessages) {
    if (!messageIds.has(message.id)) continue;
    message.deliveredAt ||= deliveredAt;
    if (readAt) message.readAt ||= readAt;
  }
  const chat = state.chatList.find((item) => item.peer.id === peerId);
  if (chat && messageIds.has(chat.lastMessage.id)) {
    chat.lastMessage.deliveredAt ||= deliveredAt;
    if (readAt) chat.lastMessage.readAt ||= readAt;
  }
  renderChatList();
  if (state.activePage === 'chats' && state.currentPeer?.id === peerId) renderMessageList();
}
async function sendMessageReceipt(peerId, messageIds, mode) {
  const ids = [...new Set((messageIds || []).filter((id) => typeof id === 'string' && id))].slice(0, 200);
  if (!ids.length) return null;
  const receipt = await api(`/api/messages/${encodeURIComponent(peerId)}/${mode}`, { method: 'POST', body: { messageIds: ids } });
  applyMessageReceipt(peerId, receipt, mode);
  return receipt;
}
async function acknowledgeVisibleConversation() {
  if (document.hidden || state.activePage !== 'chats' || !state.currentPeer) return;
  const peerId = state.currentPeer.id;
  const unreadIds = state.activeMessages
    .filter((message) => message.recipientId === state.user?.id && !message.readAt && !message.decryptFailed)
    .map((message) => message.id);
  if (unreadIds.length) await sendMessageReceipt(peerId, unreadIds, 'read').catch((error) => console.warn('Не удалось подтвердить прочтение:', error));
  const undeliveredIds = state.activeMessages
    .filter((message) => message.recipientId === state.user?.id && !message.deliveredAt)
    .map((message) => message.id);
  if (undeliveredIds.length) await sendMessageReceipt(peerId, undeliveredIds, 'delivered').catch((error) => console.warn('Не удалось подтвердить доставку:', error));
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
  const clientMessageId = crypto.randomUUID();
  let attachment = null; let attachmentId = null; let localUrl = ''; let draftId = null;
  let payload = file ? { type: fileKind, text: content } : { type: 'text', text: content };
  try {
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
    const result = await api('/api/messages', { method: 'POST', body: { recipientId: peer.id, ...envelope, attachmentId, clientMessageId } });
    state.failedChatMessages.delete(peer.id);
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
    state.failedChatMessages.set(peer.id, { peer, clientMessageId, preview: messagePreview(payload), createdAt: Date.now() });
    renderChatList();
    void refreshChats().catch(() => {});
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
  if (row.recipientId === state.user.id) {
    const activeItem = state.activeMessages.find((item) => item.id === row.id);
    const canReadNow = isCurrentConversation && !document.hidden && activeItem && !activeItem.decryptFailed;
    await sendMessageReceipt(peerId, [row.id], canReadNow ? 'read' : 'delivered').catch((error) => console.warn('Не удалось подтвердить сообщение:', error));
  }
  if (row.senderId !== state.user.id && !(isCurrentConversation && !document.hidden)) {
    const sender = state.currentPeer?.id === row.senderId ? state.currentPeer : state.chatList.find((chat) => chat.peer.id === row.senderId)?.peer;
    notifyUser('notifyMessages', 'Новое сообщение', sender ? { prefix: 'От ', user: sender } : 'От собеседника');
  }
  await refreshChats().catch(() => {});
}

/* People search */
function buildFriendsPage(base) {
  const requestButton = actionButton('Заявки', 'view-incoming-requests', 'users', 'secondary-button incoming-requests-button');
  requestButton.dataset.role = 'incoming-requests-button';
  const badge = el('span', 'request-count', '0'); badge.dataset.role = 'incoming-count'; requestButton.append(badge);
  base.header.append(requestButton);
  const columns = el('div', 'friends-columns');
  const friendsSection = el('section', 'friends-section friends-panel');
  const friendsHeading = el('div', 'friends-directory-head');
  append(friendsHeading, el('div', '', null));
  append(friendsHeading.firstElementChild, el('h2', 'friends-section-title', 'Мои друзья'), el('p', 'muted small', 'Люди, с которыми вы уже на связи'));
  const friends = el('div', 'friends-grid friends-overview-grid'); friends.dataset.role = 'confirmed-friends';
  append(friendsSection, friendsHeading, friends);

  const directory = el('section', 'friends-directory friends-panel');
  const directoryHead = el('div', 'friends-directory-head');
  append(directoryHead, el('div', '', null));
  append(directoryHead.firstElementChild, el('h2', 'friends-section-title', 'Люди в Пульсе'), el('p', 'muted small', 'Открытые профили и друзья сообщества'));
  const finderToggle = actionButton('Найти людей', 'toggle-friend-finder', 'search', 'secondary-button friends-finder-toggle');
  finderToggle.setAttribute('aria-expanded', 'false'); finderToggle.setAttribute('aria-controls', 'friends-filter-panel');
  directoryHead.append(finderToggle);
  const panel = el('div', 'friends-filter-panel'); panel.id = 'friends-filter-panel'; panel.hidden = true;
  const filters = el('div', 'friends-filter-grid');
  for (const [key, labelText, placeholder] of FRIEND_FILTERS) {
    const field = el('label', 'friend-filter'); field.append(el('span', '', labelText));
    let input;
    if (key === 'gender') input = selectInput(key, [['', 'Любой пол'], ['female', 'Женский'], ['male', 'Мужской'], ['other', 'Другое']]);
    else {
      input = el('input'); input.type = 'search'; input.placeholder = placeholder; input.autocomplete = 'off';
      if (key === 'city') input.dataset.autocomplete = 'city';
      if (key === 'school') input.dataset.autocomplete = 'school';
      if (key === 'education') input.dataset.autocomplete = 'education';
    }
    input.dataset.role = 'friends-filter'; input.dataset.filter = key; input.setAttribute('aria-label', `Фильтр: ${labelText}`);
    input.title = placeholder;
    if (['username', 'school', 'education', 'work'].includes(key)) { field.classList.add('friend-filter-tooltip'); field.dataset.tooltip = placeholder; }
    field.append(input); filters.append(field);
  }
  const filterActions = el('div', 'friends-filter-actions');
  filterActions.append(actionButton('Очистить фильтры', 'clear-friends-search', null, 'quiet-button'), actionButton('Обновить список', 'refresh-people', 'users', 'secondary-button'));
  append(panel, filters, filterActions);
  const allUsers = el('div', 'friends-grid friends-directory-grid'); allUsers.dataset.role = 'people-results';
  append(directory, directoryHead, panel, allUsers); append(columns, friendsSection, directory); base.content.append(columns);
  base.confirmedFriends = friends; base.peopleResults = allUsers; base.incomingRequestsButton = requestButton;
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
    state.friends = collection.friends || []; state.friendsLoaded = true; state.incomingLoadToken++; state.incomingRequests = collection.incomingRequests || [];
    state.users = users || [];
    syncIncomingRequestBadges(); renderNotificationRequests();
    if (state.activePage === 'music') renderTracks();
    if (state.activePage === 'clips') renderClips();
    clearPageError('friends');
    state.usersQuery = queryLabel; renderFriendSections(); renderPeople();
  } catch (error) {
    if (loadToken !== state.peopleLoadToken) return;
    throw error;
  }
}
function friendCard(user, section = 'directory') {
  const incoming = section === 'incoming';
  const card = el('article', `glass-card friend-card ${section === 'directory' ? 'friend-card-compact' : ''}${incoming ? ' friend-card-request' : ''}`);
  card.dataset.action = 'open-user-profile'; card.dataset.id = user.id; card.tabIndex = 0; card.setAttribute('aria-label', `Открыть профиль ${user.fullName}`);
  const head = el('div', 'friend-card-head'); const info = el('div', 'friend-card-info');
  append(info, fullNameElement('strong', '', user), el('span', '', `@${user.username}`)); append(head, avatar(user, 'small'), info);
  const status = el('div', `friend-card-status ${user.online ? 'online' : 'offline'}`);
  append(status, el('i', 'online-dot-small'), user.online ? 'в сети' : (user.status || 'на связи'));
  const details = el('div', 'friend-card-details');
  for (const [icon, value] of [['pin', user.city], ['graduation', user.school], ['graduation', user.education], ['briefcase', user.work]]) {
    if (!value || (incoming && icon !== 'pin')) continue;
    const fact = el('span'); append(fact, svgIcon(icon, 13), value); details.append(fact);
  }
  const actions = el('div', 'friend-card-actions');
  const button = (label, action, className = 'secondary-button', icon = null) => {
    const item = actionButton(label, action, icon, className); item.dataset.id = user.id; return item;
  };
  if (incoming) {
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
  if (incoming) {
    const metadata = el('div', 'friend-request-meta'); metadata.append(status); if (details.firstElementChild) metadata.append(details.firstElementChild);
    append(card, head, metadata, actions);
  } else append(card, head, status, details, actions);
  return card;
}
function syncIncomingRequestBadges() {
  const count = state.incomingRequests.length;
  const requestButton = state.pageParts.friends?.incomingRequestsButton;
  const requestBadge = requestButton?.querySelector('[data-role="incoming-count"]');
  if (requestBadge) { requestBadge.textContent = String(count); requestBadge.hidden = count === 0; }
  requestButton?.classList.toggle('has-requests', count > 0);
  const notificationButton = document.querySelector('[data-action="notifications"]');
  const notificationBadge = notificationButton?.querySelector('[data-role="notifications-count"]');
  if (notificationBadge) { notificationBadge.textContent = count > 99 ? '99+' : String(count); notificationBadge.hidden = count === 0; }
  notificationButton?.classList.toggle('has-notifications', count > 0);
  notificationButton?.setAttribute('aria-label', count ? `Уведомления, входящих заявок: ${count}` : 'Уведомления');
}
async function loadIncomingRequests() {
  if (state.friendDataPromise) return state.friendDataPromise;
  const token = ++state.incomingLoadToken; const userId = state.user?.id;
  const request = api('/api/friends').then((collection) => {
    if (token !== state.incomingLoadToken || userId !== state.user?.id) return;
    state.friends = collection.friends || []; state.friendsLoaded = true;
    state.incomingRequests = collection.incomingRequests || [];
    syncIncomingRequestBadges(); renderIncomingRequests(); renderNotificationRequests();
    if (state.activePage === 'music') renderTracks();
    if (state.activePage === 'clips') renderClips();
    return state.incomingRequests;
  }).finally(() => { if (state.friendDataPromise === request) state.friendDataPromise = null; });
  state.friendDataPromise = request;
  return request;
}
async function ensureFriendsLoaded() {
  if (state.friendsLoaded) return state.friends;
  await loadIncomingRequests();
  return state.friends;
}
function renderFriendSections() {
  const friends = state.pageParts.friends?.confirmedFriends;
  if (!friends) return;
  friends.classList.toggle('is-single', state.friends.length <= 1);
  const friendsFragment = document.createDocumentFragment();
  if (state.friends.length) for (const user of state.friends) friendsFragment.append(friendCard(user, 'friend'));
  else friendsFragment.append(emptyState('users', 'Пока нет друзей', 'Когда вы подтвердите заявку, друзья появятся в этом списке.', 'Найти людей', 'toggle-friend-finder'));
  friends.replaceChildren(friendsFragment);
  syncIncomingRequestBadges(); renderIncomingRequests(); renderNotificationRequests();
}
function incomingFriendRequestCountLabel(count) {
  const remainder10 = count % 10; const remainder100 = count % 100;
  const phrase = remainder10 === 1 && remainder100 !== 11 ? 'входящая заявка'
    : remainder10 >= 2 && remainder10 <= 4 && (remainder100 < 12 || remainder100 > 14) ? 'входящие заявки'
      : 'входящих заявок';
  return `${count} ${phrase} в друзья`;
}
function renderIncomingRequests() {
  const list = document.querySelector('[data-role="incoming-requests-list"]');
  if (list) list.replaceChildren(...(state.incomingRequests.length
    ? state.incomingRequests.map((user) => friendCard(user, 'incoming'))
    : [emptyState('users', 'Заявок пока нет', 'Когда кто-нибудь отправит вам заявку, она появится здесь.')]));
  const count = state.incomingRequests.length;
  const subtitle = document.querySelector('.modal-root .modal > p');
  if (state.modal?.type === 'incoming-requests' && subtitle) subtitle.textContent = `${incomingFriendRequestCountLabel(count)}.`;
}
function renderNotificationRequests() {
  const list = document.querySelector('[data-role="notification-requests"]'); if (!list) return;
  list.replaceChildren(...(state.incomingRequests.length
    ? state.incomingRequests.map((user) => friendCard(user, 'incoming'))
    : [emptyState('bell', 'Пока тихо', 'Новых уведомлений пока нет.', '', '')]));
}
async function openIncomingRequestsModal() {
  try { await loadIncomingRequests(); } catch (error) { toast(error.message || 'Не удалось загрузить заявки.'); }
  const count = state.incomingRequests.length;
  const { body, modal } = createModal('Входящие заявки', `${incomingFriendRequestCountLabel(count)}.`); modal.classList.add('incoming-requests-modal');
  const list = el('div', 'incoming-request-list'); list.dataset.role = 'incoming-requests-list'; body.append(list); state.modal.type = 'incoming-requests'; renderIncomingRequests();
}
function renderPeople() {
  const container = state.pageParts.friends?.peopleResults; if (!container) return;
  container.classList.toggle('is-single', state.users.length <= 1);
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
function createMediaFilterBar(filters, action, accessibleLabel, selected) {
  const bar = el('div', 'media-filter-bar'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', accessibleLabel);
  for (const [key, label] of filters) {
    const button = el('button', `media-filter${key === selected ? ' active' : ''}`, label);
    button.type = 'button'; button.dataset.action = action; button.dataset.filter = key;
    button.setAttribute('aria-pressed', String(key === selected)); bar.append(button);
  }
  return bar;
}
function syncMediaFilterBar(bar, selected) {
  for (const button of bar?.querySelectorAll('[data-filter]') || []) {
    const active = button.dataset.filter === selected; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
  }
}
function mediaOwnerGroup(ownerId) {
  if (ownerId === state.user?.id) return 'mine';
  return state.friends.some((friend) => friend.id === ownerId) ? 'friends' : 'others';
}
function buildMusicPage(base) {
  const actions = el('div', 'page-actions');
  const fileInput = el('input'); fileInput.type = 'file'; fileInput.accept = 'audio/mpeg,audio/ogg,audio/wav,audio/webm,audio/mp4'; fileInput.hidden = true; fileInput.dataset.role = 'track-file';
  actions.append(fileInput, actionButton('Загрузить аудио', 'choose-track', 'upload', 'primary-button')); base.header.append(actions);
  const filters = createMediaFilterBar(MUSIC_FILTERS, 'set-music-filter', 'Фильтр музыки', state.musicFilter);
  const layout = el('div', 'music-layout'); const list = el('div', 'track-list'); list.dataset.role = 'track-list';
  const aside = el('section', 'glass-card aside-panel music-library-panel'); append(aside, el('h2', '', 'Ваша библиотека'), el('p', '', 'Добавляйте аудио, которым хотите делиться. Файлы сохраняются на сервере, а не в localStorage.'), el('div', 'muted small', 'Поддерживаются MP3, OGG, WAV, WebM и MP4 · до 100 МБ на трек.'));
  append(layout, list, aside); base.content.append(filters, layout); base.trackList = list; base.musicFilterBar = filters;
}
async function loadTracks() {
  const [collection] = await Promise.all([api('/api/tracks'), ensureFriendsLoaded()]);
  clearPageError('music'); state.tracks = collection.tracks || [];
  const refreshed = state.tracks.find((track) => track.id === state.playingTrack?.id);
  if (refreshed) { state.playingTrack = { ...state.playingTrack, ...refreshed }; updatePlayerDock(state.playingTrack); }
  renderTracks();
}
function trackById(trackId) {
  return state.tracks.find((track) => track.id === trackId) || null;
}
function updatePlayerDock(track = state.playingTrack) {
  if (!track) return;
  const dock = document.querySelector('.player-dock'); if (!dock) return;
  dock.hidden = false;
  const copy = dock.querySelector('[data-role="dock-copy"]');
  const artist = el('span');
  if (track.artist && track.artist !== track.ownerName) artist.textContent = track.artist;
  else appendFullName(artist, { fullName: track.ownerName, ownerVerified: track.ownerVerified });
  copy?.replaceChildren(el('strong', '', track.title), artist);
  const favorite = dock.querySelector('[data-role="player-favorite"]');
  if (favorite) {
    favorite.dataset.id = track.id; favorite.classList.toggle('active', Boolean(track.favorite)); favorite.setAttribute('aria-pressed', String(Boolean(track.favorite)));
    const label = track.favorite ? 'Убрать из избранного' : 'В избранное'; favorite.setAttribute('aria-label', label); favorite.title = label;
  }
}
function syncTrackPlaybackControls() {
  for (const button of document.querySelectorAll('[data-action="play-track"]')) {
    const playing = state.playingTrack?.id === button.dataset.id && state.audio && !state.audio.paused;
    const label = playing ? 'Пауза' : 'Играть';
    button.replaceChildren(svgIcon(playing ? 'pause' : 'play', 16), el('span', '', label));
    button.setAttribute('aria-label', label); button.title = label;
  }
}
function syncTrackFavoriteControls(trackId) {
  const track = trackById(trackId) || (state.playingTrack?.id === trackId ? state.playingTrack : null);
  if (!track) return;
  const label = track.favorite ? 'Убрать из избранного' : 'В избранное';
  for (const button of document.querySelectorAll('[data-action="favorite-track"]')) {
    if (button.dataset.id !== trackId) continue;
    button.classList.toggle('active', Boolean(track.favorite)); button.setAttribute('aria-pressed', String(Boolean(track.favorite)));
    button.setAttribute('aria-label', label); button.title = label;
  }
}
async function toggleTrackFavorite(trackId) {
  const result = await api(`/api/tracks/${encodeURIComponent(trackId)}/favorite`, { method: 'POST', body: {} });
  for (const track of state.tracks) if (track.id === trackId) track.favorite = Boolean(result.favorite);
  if (state.playingTrack?.id === trackId) state.playingTrack.favorite = Boolean(result.favorite);
  syncTrackFavoriteControls(trackId); updatePlayerDock(state.playingTrack?.id === trackId ? state.playingTrack : undefined);
}
function renderTracks() {
  const list = state.pageParts.music?.trackList; if (!list) return;
  syncMediaFilterBar(state.pageParts.music.musicFilterBar, state.musicFilter);
  const query = searchValue().toLocaleLowerCase('ru-RU');
  const categoryTracks = state.tracks.filter((track) => mediaOwnerGroup(track.ownerId) === state.musicFilter);
  const tracks = categoryTracks.filter((track) => !query || `${track.title} ${track.artist || ''} ${track.ownerName || ''}`.toLocaleLowerCase('ru-RU').includes(query));
  if (!tracks.length) {
    if (query) {
      list.replaceChildren(emptyState('search', 'Треки не найдены', 'Измените запрос или очистите поиск.', 'Очистить поиск', 'clear-global-search'));
    } else if (state.musicFilter === 'mine') {
      list.replaceChildren(emptyState('music', 'В вашей библиотеке пока пусто', 'Загрузите первый аудиофайл — он появится в вашей библиотеке.', 'Загрузить трек', 'choose-track'));
    } else if (state.musicFilter === 'friends') {
      list.replaceChildren(emptyState('music', 'У друзей пока нет музыки', 'Треки друзей, доступные вам по настройкам приватности, появятся здесь.'));
    } else {
      list.replaceChildren(emptyState('music', 'Открытой музыки пока нет', 'Здесь появятся треки других пользователей, чьи профили доступны вам.'));
    }
    return;
  }
  const rows = tracks.map((track) => {
    const row = el('article', 'glass-card track-row'); row.dataset.trackId = track.id;
    const cover = el('span', `avatar ${colorClass({ id: track.id })}`); cover.append(svgIcon('music', 18));
    const copy = el('div', 'track-row-copy'); const byline = el('span');
    if (track.artist && track.artist !== track.ownerName) byline.append(document.createTextNode(`${track.artist} · `));
    appendFullName(byline, { fullName: track.ownerName, ownerVerified: track.ownerVerified });
    append(copy, el('strong', '', track.title), byline);
    const playing = state.playingTrack?.id === track.id && state.audio && !state.audio.paused;
    const play = actionButton(playing ? 'Пауза' : 'Играть', 'play-track', playing ? 'pause' : 'play', 'secondary-button'); play.dataset.id = track.id;
    const label = track.favorite ? 'Убрать из избранного' : 'В избранное';
    const favorite = iconButton('favorite-track', 'pulse', label, 'icon-only favorite-track'); favorite.dataset.id = track.id; favorite.classList.toggle('active', Boolean(track.favorite)); favorite.setAttribute('aria-pressed', String(Boolean(track.favorite)));
    append(row, cover, copy, play, favorite); return row;
  }); list.replaceChildren(...rows);
}

function openTrackModal() {
  if (!state.trackDraft) return;
  const { body, form } = createModal('Добавить аудио', 'Укажите название и исполнителя. Трек сохранится в библиотеке — запись в ленте не создаётся.'); form.dataset.form = 'create-track'; state.modal.type = 'create-track';
  const defaultTitle = state.trackDraft.name.replace(/\.[^.]+$/, '').slice(0, 120);
  const title = textInput('title', 'Название трека', 'text', defaultTitle); title.required = true; title.maxLength = 120;
  const artist = textInput('artist', 'Имя исполнителя', 'text', state.user.fullName); artist.required = true; artist.maxLength = 120;
  const progress = el('div', 'upload-progress'); progress.dataset.role = 'track-upload-progress'; progress.hidden = true;
  const fill = el('i', 'upload-progress-fill'); const label = el('span', '', 'Подготовка аудиофайла…'); append(progress, fill, label);
  const error = el('div', 'inline-error'); form.append(formField('Название', title), formField('Исполнитель', artist), progress, error);
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button')); const submit = el('button', 'primary-button', 'Сохранить трек'); submit.type = 'submit'; footer.append(submit); form.append(footer); body.append(form);
}
async function createTrack(form) {
  const data = new FormData(form); const submit = form.querySelector('[type="submit"]'); const progress = form.querySelector('[data-role="track-upload-progress"]'); submit.disabled = true;
  try {
    const media = await uploadDraft(state.trackDraft, 'audio', (percent) => {
      progress.hidden = false; progress.querySelector('.upload-progress-fill').style.setProperty('--progress', `${Math.round(percent)}%`); progress.querySelector('span').textContent = `Загрузка аудио · ${Math.round(percent)}%`;
    });
    await api('/api/tracks', { method: 'POST', body: { title: data.get('title'), artist: data.get('artist'), mediaId: media.id } });
    disposeDraft(state.trackDraft); state.trackDraft = null; closeModal(); await loadTracks(); toast('Трек добавлен в библиотеку.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; progress.hidden = true; }
}
function playTrack(track) {
  if (!track) return;
  const audio = state.audio; if (!audio) return;
  const selected = { ...track, ...(trackById(track.id) || {}) };
  if (state.playingTrack?.id === selected.id && audio.src) {
    state.playingTrack = { ...state.playingTrack, ...selected };
    if (audio.ended) audio.currentTime = 0;
    if (audio.paused) audio.play().catch(() => toast('Браузер не смог продолжить воспроизведение.'));
    updatePlayerDock(state.playingTrack); syncTrackPlaybackControls(); return;
  }
  state.playingTrack = selected;
  audio.src = safeMedia(selected.mediaUrl); audio.load(); audio.play().catch(() => toast('Браузер не смог воспроизвести этот файл.'));
  updatePlayerDock(selected); syncTrackPlaybackControls();
}
function closePlayer() {
  const audio = state.audio; if (!audio) return;
  audio.pause(); audio.currentTime = 0; audio.removeAttribute('src'); audio.load(); state.playingTrack = null;
  const dock = document.querySelector('.player-dock'); if (dock) dock.hidden = true;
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
  actions.append(fileInput, actionButton('Загрузить ритм', 'choose-clip', 'upload', 'primary-button')); base.header.append(actions);
  const filters = createMediaFilterBar(CLIP_FILTERS, 'set-clips-filter', 'Фильтр ритмов', state.clipsFilter);
  const list = el('div', 'clip-grid'); list.dataset.role = 'clip-list'; base.content.append(filters, list); base.clipFilterBar = filters; base.clipList = list;
}
async function loadClips() {
  const [collection] = await Promise.all([api('/api/clips'), ensureFriendsLoaded()]);
  clearPageError('clips'); state.clips = collection.clips || []; renderClips();
}
function renderClips() {
  const container = state.pageParts.clips?.clipList; if (!container) return;
  syncMediaFilterBar(state.pageParts.clips.clipFilterBar, state.clipsFilter);
  const query = searchValue().toLocaleLowerCase('ru-RU');
  const categoryClips = state.clips.filter((clip) => mediaOwnerGroup(clip.author.id) === state.clipsFilter);
  const clips = categoryClips.filter((clip) => !query || `${clip.caption || ''} ${clip.author.fullName} @${clip.author.username}`.toLocaleLowerCase('ru-RU').includes(query));
  if (!clips.length) {
    if (query) {
      container.replaceChildren(emptyState('search', 'Ритмы не найдены', 'Измените запрос или очистите поиск.', 'Очистить поиск', 'clear-global-search'));
    } else if (state.clipsFilter === 'mine') {
      container.replaceChildren(emptyState('video', 'Ваших ритмов пока нет', 'Загрузите короткое видео — оно появится в этом разделе.', 'Загрузить ритм', 'choose-clip'));
    } else if (state.clipsFilter === 'friends') {
      container.replaceChildren(emptyState('video', 'У друзей пока нет ритмов', 'Ритмы друзей, доступные вам по настройкам приватности, появятся здесь.'));
    } else {
      container.replaceChildren(emptyState('video', 'Открытых ритмов пока нет', 'Здесь появятся ритмы других пользователей, чьи профили доступны вам.'));
    }
    return;
  }
  const existing = new Map([...container.querySelectorAll('.clip-card[data-clip-id]')].map((card) => [card.dataset.clipId, card]));
  clips.forEach((clip, index) => {
    const card = existing.get(clip.id) || createClipCard(clip); existing.delete(clip.id); updateClipCard(card, clip);
    const atIndex = container.children[index]; if (atIndex !== card) container.insertBefore(card, atIndex || null);
  });
  for (const card of existing.values()) card.remove();
  container.querySelector('.empty-state')?.remove();
}
function createClipCard(clip) {
  const card = el('article', 'glass-card clip-card'); card.dataset.clipId = clip.id;
  const frame = el('div', 'clip-video-frame'); const video = el('video'); video.controls = true; video.preload = 'metadata'; video.playsInline = true; video.dataset.role = 'clip-video'; frame.append(video);
  const meta = el('div', 'clip-meta'); const author = el('strong'); author.dataset.role = 'clip-author'; const caption = el('p'); caption.dataset.role = 'clip-caption'; append(meta, author, caption);
  const controls = el('div', 'post-controls'); const like = el('button', 'post-like'); like.type = 'button'; like.dataset.action = 'like-clip'; like.append(svgIcon('pulse', 16), el('span', '', '0'));
  const comments = el('button'); comments.type = 'button'; comments.dataset.action = 'focus-clip-comment'; comments.append(svgIcon('comment', 16), el('span', '', 'Комментарии · 0'));
  controls.append(like, comments); const commentList = el('div', 'comment-list clip-comments'); commentList.dataset.role = 'clip-comments';
  const items = el('div', 'clip-comment-items'); items.dataset.role = 'clip-comment-items'; commentList.append(items);
  const form = el('form', 'comment-form'); form.dataset.form = 'clip-comment'; const input = el('input'); input.name = 'content'; input.maxLength = 500; input.placeholder = 'Добавить комментарий…'; input.required = true;
  const submit = el('button', 'comment-submit'); submit.type = 'submit'; submit.append(svgIcon('send', 15)); form.append(input, submit); commentList.append(form);
  meta.append(controls, commentList); card.append(frame, meta); return card;
}
function updateClipCard(card, clip) {
  card.dataset.clipId = clip.id;
  const video = card.querySelector('[data-role="clip-video"]'); const source = safeMedia(clip.mediaUrl);
  if (video && video.dataset.mediaUrl !== source) { video.dataset.mediaUrl = source; video.src = source; }
  if (video) video.setAttribute('aria-label', clip.caption || 'Ритм');
  const authorName = card.querySelector('[data-role="clip-author"]'); authorName.replaceChildren(); appendFullName(authorName, clip.author);
  card.querySelector('[data-role="clip-caption"]').textContent = clip.caption || 'Без описания';
  const like = card.querySelector('[data-action="like-clip"]'); like.dataset.id = clip.id; like.classList.toggle('liked', Boolean(clip.liked)); like.setAttribute('aria-pressed', String(Boolean(clip.liked))); like.querySelector('span').textContent = String(clip.likes || 0);
  const comments = card.querySelector('[data-action="focus-clip-comment"]'); comments.dataset.id = clip.id; comments.querySelector('span').textContent = `Комментарии · ${(clip.comments || []).length}`;
  const items = card.querySelector('[data-role="clip-comment-items"]'); const existing = new Set([...items.querySelectorAll('[data-comment-id]')].map((row) => row.dataset.commentId));
  for (const comment of clip.comments || []) if (!existing.has(comment.id)) items.append(createClipCommentRow(comment));
  card.querySelector('[data-form="clip-comment"]').dataset.id = clip.id;
}
function createClipCommentRow(comment) {
  const row = el('div', 'comment-row'); row.dataset.commentId = comment.id; row.append(avatar(comment.author, 'small'));
  const copy = el('span'); copy.append(fullNameElement('strong', '', comment.author), document.createTextNode(comment.content)); row.append(copy); return row;
}
function openClipModal() {
  const { body, form } = createModal('Новый ритм', 'Ритм появится в разделе «Ритмы». Автоматическая запись в ленте не создаётся.'); form.dataset.form = 'create-clip'; state.modal.type = 'create-clip';
  const caption = el('textarea'); caption.name = 'caption'; caption.maxLength = 500; caption.placeholder = 'Добавьте короткое описание…';
  const preview = el('video', 'clip-preview'); preview.controls = true; preview.src = state.clipDraft?.url || ''; preview.hidden = !state.clipDraft;
  const error = el('div', 'inline-error'); form.append(formField('Подпись', caption), preview, error);
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button')); const submit = el('button', 'primary-button', 'Опубликовать ритм'); submit.type = 'submit'; footer.append(submit); form.append(footer); body.append(form);
}
async function createClip(form) {
  const caption = new FormData(form).get('caption')?.toString().trim() || '';
  const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
  try {
    const media = await uploadDraft(state.clipDraft, 'video');
    await api('/api/clips', { method: 'POST', body: { caption, mediaId: media.id } });
    disposeDraft(state.clipDraft); state.clipDraft = null; closeModal(); await loadClips(); toast('Ритм опубликован.');
  } catch (error) { updateError(form, error.message); submit.disabled = false; }
}

/* Profile */
function buildProfilePage(base) {
  const profileRoot = el('div', 'profile-root'); base.content.append(profileRoot); base.profileRoot = profileRoot;
}
async function loadProfile() {
  if (state.viewingProfileId) {
    const profile = await api(`/api/users/${encodeURIComponent(state.viewingProfileId)}/profile`);
    state.viewedProfile = profile; state.currentUserProfile = profile.user;
    state.profilePosts = profile.posts || [];
    document.title = `${profile.user.fullName} — ПУЛЬС`; renderProfile(); return;
  }
  state.viewedProfile = null;
  state.currentUserProfile = (await api('/api/session')).user;
  state.profilePosts = await loadPosts(true);
  renderProfile();
}
function renderProfile() {
  const container = state.pageParts.profile?.profileRoot; if (!container || !state.user) return;
  const profile = state.currentUserProfile || state.user; const isOwn = profile.id === state.user.id;
  const hero = el('section', 'glass-card profile-hero'); const cover = el('div', 'profile-cover'); const mark = el('span', 'profile-cover-mark'); mark.append(svgIcon('pulse', 68)); cover.append(mark);
  const main = el('div', 'profile-main'); const profileAvatar = avatar(profile, 'xlarge');
  if (profile.avatarUrl) { profileAvatar.dataset.action = 'open-profile-avatar'; profileAvatar.style.cursor = 'zoom-in'; }
  append(main, profileAvatar);
  const identity = el('div', 'profile-identity'); append(identity, fullNameElement('h1', '', profile), el('p', 'profile-handle', `@${profile.username}`));
  if (isOwn) {
    const status = actionButton(profile.status || 'Добавить статус', 'edit-status', 'edit', 'profile-status-trigger'); status.setAttribute('aria-label', 'Редактировать статус профиля'); identity.append(status);
  } else if (profile.status) identity.append(el('p', 'profile-status-text', profile.status));
  const buttons = el('div', 'page-actions profile-actions');
  if (isOwn) {
    buttons.append(actionButton('Редактировать профиль', 'edit-profile', 'edit', 'secondary-button'), iconButton('open-settings', 'key', 'Настройки', 'icon-only'), actionButton('Выйти', 'logout', 'logout', 'secondary-button'));
  } else {
    buttons.append(actionButton('Назад', 'back-to-friends', 'arrowLeft', 'secondary-button'));
    if (profile.canMessage) buttons.append(actionButton('Написать', 'open-peer', 'message', 'primary-button'));
    if (profile.friendshipStatus === 'none') buttons.append(actionButton('Добавить в друзья', 'send-friend-request', 'plus', 'secondary-button'));
    else if (profile.friendshipStatus === 'pending-outgoing') buttons.append(actionButton('Заявка отправлена', 'noop', null, 'secondary-button'));
    buttons.append(actionButton('Заблокировать', 'block-profile', 'close', 'quiet-button'));
    for (const button of [...buttons.querySelectorAll('[data-id]')]) button.dataset.id = profile.id;
    buttons.querySelectorAll('[data-action="open-peer"],[data-action="send-friend-request"],[data-action="block-profile"]').forEach((button) => { button.dataset.id = profile.id; });
  }
  append(main, identity, buttons); hero.append(cover, main);
  const contentPosts = state.profilePosts || [];
  const details = el('div', 'profile-details');
  const stats = [[isOwn ? 'Диалоги' : 'Друзья', isOwn ? String(state.chatList.length) : (profile.friendshipStatus === 'accepted' ? 'Вы друзья' : 'Пульс')], ['Публикации', String(contentPosts.length)]];
  for (const [label, value] of stats) { const stat = el('div', 'profile-stat'); append(stat, el('strong', '', value), label); details.append(stat); }
  const columns = el('div', 'profile-columns');
  const about = el('section', 'glass-card profile-panel profile-about');
  const aboutHead = el('div', 'profile-panel-heading'); append(aboutHead, el('h2', '', 'Информация о профиле'));
  about.append(aboutHead);
  if (profile.createdAt) about.append(el('p', 'muted small profile-account-meta', `В Пульсе с ${shortTime(profile.createdAt) || 'недавно'} · @${profile.username}`));
  const factRows = [
    ['sparkle', 'Пол', formatGender(profile.gender)], ['calendar', 'Дата рождения', formatBirthDate(profile.birthDate)],
    ['pin', 'Город', profile.city], ['graduation', 'Школа', profile.school], ['graduation', 'Образование', profile.education], ['briefcase', 'Работа', profile.work]
  ];
  const facts = el('div', 'profile-facts');
  for (const [icon, label, value] of factRows) if (isOwn || value) facts.append(profileFact(icon, label, value || 'Не указано'));
  if (facts.childNodes.length) about.append(facts);
  if (isOwn || profile.bio) { const bio = el('section', 'profile-bio'); append(bio, el('h3', '', 'О себе'), el('p', '', profile.bio || 'Добавьте несколько слов о себе.')); about.append(bio); }
  if (isOwn || profile.interests) { const interests = el('section', 'profile-interests'); append(interests, el('h3', '', 'Интересы'), el('p', '', profile.interests || 'Пока не указаны')); about.append(interests); }
  const posts = el('section', 'profile-wall'); const heading = el('div', 'section-heading');
  append(heading, el('h2', '', isOwn ? 'Моя стена' : 'Публикации'));
  if (isOwn) heading.append(actionButton('Новая запись', 'new-post', 'plus', 'secondary-button'));
  const postList = el('div', 'post-list'); postList.dataset.role = 'profile-post-list'; append(posts, heading, postList);
  append(columns, about, posts); append(hero, details);
  container.replaceChildren(hero, columns); renderPostList(postList, contentPosts);
}

function openProfileAvatar() {
  const profile = state.currentUserProfile || state.user; if (!profile?.avatarUrl) return;
  const { body, modal } = createModal(profile.fullName, `@${profile.username}`); const title = modal.querySelector('.modal-heading h2');
  title.replaceChildren(); appendFullName(title, profile); modal.setAttribute('aria-label', profile.fullName);
  const image = el('img', 'profile-avatar-large'); image.src = safeMedia(profile.avatarUrl); image.alt = `Аватар ${profile.fullName}`; body.append(image);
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
  const interests = textInput('interests', 'Интересы', 'text', profile.interests || ''); interests.maxLength = 240;
  const status = textInput('status', 'Короткая строка о настроении', 'text', profile.status || ''); status.maxLength = 50;
  const bio = el('textarea'); bio.name = 'bio'; bio.maxLength = 600; bio.rows = 4; bio.placeholder = 'Расскажите о себе…'; bio.value = profile.bio || '';
  append(grid,
    formField('Город', city), birthDate, formField('Пол', gender), formField('Школа', school),
    formField('Образование', education), formField('Работа', work),
    formField('Интересы', interests), formField('Статус', status),
    formField('О себе', bio, 'profile-bio-field')
  );
  const error = el('div', 'inline-error');
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button'));
  const submit = el('button', 'primary-button', 'Сохранить изменения'); submit.type = 'submit'; footer.append(submit);
  form.append(avatarRow, grid, error, footer); body.append(form); enhanceAutocomplete(body);
}
async function saveProfile(form) {
  const data = new FormData(form); const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
  const payload = {
    bio: data.get('bio')?.toString() || '', city: data.get('city')?.toString() || '',
    birthDate: data.get('birthDate')?.toString() || '', gender: data.get('gender')?.toString() || '',
    school: data.get('school')?.toString() || '', education: data.get('education')?.toString() || '',
    work: data.get('work')?.toString() || '', interests: data.get('interests')?.toString() || '',
    status: data.get('status')?.toString() || ''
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
  const input = textInput('status', 'Ваш статус', 'text', (state.currentUserProfile || state.user).status || ''); input.maxLength = 50;
  const error = el('div', 'inline-error'); form.append(formField('Статус', input), error);
  const footer = el('div', 'modal-actions'); footer.append(actionButton('Отмена', 'close-modal', null, 'secondary-button')); const submit = el('button', 'primary-button', 'Сохранить'); submit.type = 'submit'; footer.append(submit); form.append(footer); body.append(form);
}
async function updateStatus(form) {
  const status = new FormData(form).get('status')?.toString().trim() || '';
  try { const { user } = await api('/api/profile', { method: 'PATCH', body: { status } }); state.user = user; state.currentUserProfile = user; closeModal(); updateHeaderUser(); renderProfile(); toast('Статус обновлён.'); }
  catch (error) { updateError(form, error.message); }
}

async function openSettingsModal() {
  const [{ settings, privacy, blockedUsers }, { sessions }] = await Promise.all([api('/api/settings'), api('/api/sessions')]);
  applyUserSettings(settings); state.blockedUsers = blockedUsers || []; state.sessions = sessions || [];
  const { modal, body } = createModal('Настройки аккаунта', 'Управляйте приватностью, безопасностью, уведомлениями и данными.'); modal.classList.add('settings-modal');
  const privacySection = el('section', 'settings-section'); privacySection.append(el('h3', '', 'Приватность'));
  const privacyGrid = el('div', 'settings-grid');
  const visibility = selectInput('profileVisibility', [['public', 'Открытый'], ['friends', 'Только друзьям'], ['private', 'Закрытый']], privacy.profileVisibility || 'public'); visibility.dataset.setting = 'profileVisibility';
  const messagePrivacy = selectInput('messagePrivacy', [['everyone', 'Все пользователи'], ['friends', 'Только друзья'], ['nobody', 'Никто']], privacy.messagePrivacy || 'everyone'); messagePrivacy.dataset.setting = 'messagePrivacy';
  privacyGrid.append(formField('Кто видит профиль', visibility), formField('Кто может писать', messagePrivacy));
  privacySection.append(privacyGrid, el('p', 'muted small', 'Правила видимости проверяются сервером для анкет, публикаций, ритмов, треков и вложений.'));
  const fieldLabels = { birthDate: 'Дата рождения', city: 'Город', gender: 'Пол', school: 'Школа', education: 'Образование', work: 'Работа', interests: 'Интересы', bio: 'О себе', status: 'Статус' };
  const fieldGrid = el('div', 'settings-field-grid');
  for (const [key, label] of Object.entries(fieldLabels)) {
    const select = selectInput(`field-${key}`, [['everyone', 'Все'], ['friends', 'Друзья'], ['nobody', 'Никто']], settings.fieldVisibility?.[key] || 'everyone');
    select.dataset.fieldVisibility = key; fieldGrid.append(formField(label, select));
  }
  const hideOnline = el('input'); hideOnline.type = 'checkbox'; hideOnline.checked = Boolean(settings.hideOnline); hideOnline.dataset.setting = 'hideOnline';
  const hideOnlineLabel = el('label', 'setting-check'); append(hideOnlineLabel, hideOnline, 'Скрывать статус «в сети»'); privacySection.append(fieldGrid, hideOnlineLabel);
  const blocked = el('div', 'blocked-user-list'); blocked.dataset.role = 'blocked-users';
  privacySection.append(el('h4', 'settings-subtitle', 'Чёрный список'), blocked);
  const security = el('section', 'settings-section'); security.append(el('h3', '', 'Безопасность'));
  security.append(el('p', 'muted small', 'Пароль защищает вход, а резервная копия содержит только зашифрованный приватный ключ.'));
  const passwordForm = el('form', 'settings-password-form'); passwordForm.dataset.form = 'change-password';
  const currentPassword = textInput('currentPassword', 'Текущий пароль', 'password'); currentPassword.autocomplete = 'current-password'; currentPassword.required = true;
  const newPassword = textInput('newPassword', 'Новый пароль · от 10 символов', 'password'); newPassword.autocomplete = 'new-password'; newPassword.minLength = 10; newPassword.required = true;
  const repeatPassword = textInput('repeatPassword', 'Повторите новый пароль', 'password'); repeatPassword.autocomplete = 'new-password'; repeatPassword.required = true;
  const passwordError = el('div', 'inline-error'); passwordForm.append(formField('Изменить пароль', currentPassword), formField('Новый пароль', newPassword), formField('Повтор нового пароля', repeatPassword), passwordError);
  const passwordSubmit = el('button', 'secondary-button', 'Сменить пароль'); passwordSubmit.type = 'submit'; passwordForm.append(passwordSubmit); security.append(passwordForm);
  const backupRow = el('div', 'settings-action-row'); append(backupRow, el('span', '', `Зашифрованная копия ключа ${state.keyBackup ? 'сохранена' : 'не найдена'}`), actionButton('Скачать копию', 'download-key-backup', 'download', 'secondary-button'));
  security.append(backupRow);
  const backupForm = el('form', 'settings-backup-form'); backupForm.dataset.form = 'save-key-backup';
  const backupPassword = textInput('currentPassword', 'Подтвердите паролем', 'password'); backupPassword.autocomplete = 'current-password'; backupPassword.required = true;
  backupForm.append(formField('Обновить зашифрованную копию', backupPassword)); const backupSubmit = el('button', 'secondary-button', 'Обновить копию'); backupSubmit.type = 'submit'; backupForm.append(backupSubmit); security.append(backupForm);
  security.append(actionButton('Завершить все другие сессии', 'revoke-other-sessions', 'logout', 'quiet-button'));
  const sessionsList = el('div', 'session-list'); sessionsList.dataset.role = 'session-list'; security.append(el('h4', 'settings-subtitle', 'Активные сессии'), sessionsList);
  const prefs = settings.preferences || {}; const preferences = el('section', 'settings-section'); preferences.append(el('h3', '', 'Уведомления и интерфейс'));
  const preferenceRows = [
    ['sounds', 'Звуки интерфейса'], ['notifyMessages', 'Уведомлять о сообщениях'], ['notifyFriendRequests', 'Уведомлять о заявках'],
    ['browserNotifications', 'Браузерные уведомления'], ['backgroundPulse', 'Анимация ЭКГ-фона']
  ];
  const preferencesGrid = el('div', 'settings-preferences');
  for (const [key, label] of preferenceRows) { const input = el('input'); input.type = 'checkbox'; input.checked = prefs[key] !== false; input.dataset.preference = key; const row = el('label', 'setting-check'); append(row, input, label); preferencesGrid.append(row); }
  const brightness = el('input'); brightness.type = 'range'; brightness.min = '0'; brightness.max = '1'; brightness.step = '0.05'; brightness.value = String(prefs.pulseBrightness ?? .35); brightness.dataset.preference = 'pulseBrightness';
  preferencesGrid.append(formField('Яркость анимации', brightness)); preferences.append(preferencesGrid);
  const dataSection = el('section', 'settings-section settings-data-section'); dataSection.append(el('h3', '', 'Данные и аккаунт'));
  dataSection.append(el('p', 'muted small', 'Экспорт включает анкету, публикации и зашифрованные сообщения. Удаление аккаунта необратимо.'));
  const dataActions = el('div', 'settings-action-row'); dataActions.append(actionButton('Экспортировать данные', 'export-account-data', 'download', 'secondary-button'), actionButton('Деактивировать', 'confirm-deactivate', 'eyeOff', 'quiet-button'), actionButton('Удалить аккаунт', 'confirm-delete-account', 'trash', 'danger-button'));
  dataSection.append(dataActions);
  body.append(privacySection, security, preferences, dataSection);
  const saveButton = actionButton('Сохранить настройки', 'save-settings', 'check', 'primary-button settings-save'); body.append(saveButton);
  renderSettingsLists(); state.modal.type = 'settings';
}
function renderSettingsLists() {
  const blocked = document.querySelector('[data-role="blocked-users"]');
  if (blocked) blocked.replaceChildren(...(state.blockedUsers.length ? state.blockedUsers.map((user) => {
    const row = el('div', 'settings-list-row'); append(row, avatar(user, 'small'), fullNameElement('span', '', user)); const unblock = actionButton('Разблокировать', 'unblock-user', null, 'quiet-button'); unblock.dataset.id = user.id; row.append(unblock); return row;
  }) : [el('p', 'muted small', 'Чёрный список пуст.') ]));
  const sessions = document.querySelector('[data-role="session-list"]');
  if (sessions) sessions.replaceChildren(...(state.sessions.length ? state.sessions.map((session) => {
    const row = el('div', 'settings-list-row session-row'); append(row, el('span', '', `${session.current ? 'Эта сессия' : 'Другая сессия'} · ${new Date(session.createdAt).toLocaleString('ru-RU')}`));
    if (!session.current) { const end = actionButton('Завершить', 'revoke-session', null, 'quiet-button'); end.dataset.id = session.id; row.append(end); }
    return row;
  }) : [el('p', 'muted small', 'Активных сессий нет.') ]));
}
async function saveSettings() {
  const fieldVisibility = Object.fromEntries([...document.querySelectorAll('[data-field-visibility]')].map((select) => [select.dataset.fieldVisibility, select.value]));
  const preferences = Object.fromEntries([...document.querySelectorAll('[data-preference]')].map((input) => [input.dataset.preference, input.type === 'checkbox' ? input.checked : Number(input.value)]));
  const payload = {
    profileVisibility: document.querySelector('[data-setting="profileVisibility"]')?.value,
    messagePrivacy: document.querySelector('[data-setting="messagePrivacy"]')?.value,
    fieldVisibility,
    hideOnline: Boolean(document.querySelector('[data-setting="hideOnline"]')?.checked),
    preferences
  };
  if (preferences.browserNotifications && typeof window.Notification === 'function' && window.Notification.permission === 'default') {
    try { await window.Notification.requestPermission(); } catch { /* Permission prompts may be unavailable in some browsers. */ }
  }
  const { settings, user } = await api('/api/settings', { method: 'PATCH', body: payload });
  applyUserSettings(settings); state.user = user; state.currentUserProfile = user; updateHeaderUser(); renderProfile();
  toast('Настройки сохранены.');
}
async function changePassword(form) {
  const data = new FormData(form); const currentPassword = String(data.get('currentPassword') || ''); const newPassword = String(data.get('newPassword') || '');
  if (newPassword !== String(data.get('repeatPassword') || '')) throw new Error('Новые пароли не совпадают.');
  if (newPassword.length < 10) throw new Error('Новый пароль должен содержать не менее 10 символов.');
  const backup = await rewrapIdentityBackup(currentPassword, newPassword, state.keyBackup);
  await api('/api/account/password', { method: 'POST', body: { currentPassword, newPassword, keyBackup: backup } });
  state.keyBackup = backup; form.reset(); toast('Пароль и резервная копия ключа обновлены.');
}
async function saveKeyBackup(form) {
  const password = new FormData(form).get('currentPassword')?.toString() || '';
  const backup = await rewrapIdentityBackup(password, password, state.keyBackup);
  await api('/api/account/key-backup', { method: 'PATCH', body: { currentPassword: password, keyBackup: backup } });
  state.keyBackup = backup; toast('Резервная копия ключа обновлена.');
}
function downloadJsonFile(filename, value) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); state.objectUrls.add(url);
  const link = el('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  setTimeout(() => { URL.revokeObjectURL(url); state.objectUrls.delete(url); }, 1000);
}
async function exportAccountData() {
  const data = await api('/api/account/export'); downloadJsonFile('pulse-account-export.json', data);
}
function openAccountConfirmation(action) {
  const deleting = action === 'delete'; const title = deleting ? 'Удалить аккаунт?' : 'Деактивировать аккаунт?';
  const { body, form } = createModal(title, deleting ? 'Удалятся профиль, публикации, файлы и сессии. Это нельзя отменить.' : 'Профиль и контент скроются до повторной активации. Для возврата потребуется снова войти.');
  form.dataset.form = deleting ? 'delete-account' : 'deactivate-account'; state.modal.type = 'account-confirmation';
  const confirmation = textInput('confirm', deleting ? 'Введите DELETE' : 'Введите DEACTIVATE'); confirmation.required = true;
  const error = el('div', 'inline-error'); form.append(formField('Подтверждение', confirmation));
  if (deleting) { const password = textInput('password', 'Текущий пароль', 'password'); password.required = true; form.append(formField('Текущий пароль', password)); }
  form.append(error);
  const actions = el('div', 'modal-actions'); actions.append(actionButton('Отмена', 'close-modal', null, 'secondary-button'));
  const submit = el('button', deleting ? 'danger-button' : 'primary-button', deleting ? 'Удалить навсегда' : 'Деактивировать'); submit.type = 'submit'; actions.append(submit); form.append(actions); body.append(form);
}
async function deactivateAccount(form) {
  const confirm = new FormData(form).get('confirm');
  await api('/api/account/deactivate', { method: 'POST', body: { confirm } });
  await logout();
}
async function deleteAccount(form) {
  const data = new FormData(form); await api('/api/account', { method: 'DELETE', body: { confirm: data.get('confirm'), password: data.get('password') } });
  const userId = state.user.id;
  try { await removePrivateKey(userId); } catch { /* Continue account cleanup. */ }
  clearInterval(state.friendPollTimer); state.friendPollTimer = null;
  clearTimeout(state.globalSearchTimer); clearTimeout(state.peopleSearchTimer);
  state.globalSearchTimer = null; state.peopleSearchTimer = null; state.globalSearchToken++; state.incomingLoadToken++;
  state.globalSearchResults = null; state.globalSearchQuery = ''; state.globalSearchLoadingQuery = '';
  state.socket?.disconnect(); state.socket = null; state.audio?.pause(); state.audio = null;
  state.notificationAudioContext?.close().catch(() => {}); state.notificationAudioContext = null;
  if (state.recording) { state.recording.stream.getTracks().forEach((track) => track.stop()); state.recording = null; }
  closeModal(); disposePostDrafts();
  for (const draft of [state.trackDraft, state.clipDraft, state.profileAvatarDraft]) disposeDraft(draft);
  revokeUrls();
  Object.assign(state, { user: null, privateKey: null, keyBackup: null, currentPeer: null, currentUserProfile: null, viewingProfileId: null, viewedProfile: null, chatSearch: '', globalSearchResults: null, globalSearchQuery: '', globalSearchLoadingQuery: '', settings: null, blockedUsers: [], sessions: [], friendsLoaded: false, friendDataPromise: null, musicFilter: 'mine', clipsFilter: 'mine', friends: [], incomingRequests: [], postDraft: null, postDrafts: { photos: [], music: null, video: null, file: null }, trackDraft: null, clipDraft: null, profileAvatarDraft: null, posts: [], profilePosts: [], tracks: [], clips: [] });
  applyUserSettings(null); document.querySelector('.modal-root')?.replaceChildren(); showAuth({ mode: 'login', hasAccounts: true });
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
  if (type === 'create-post') disposePostDrafts();
  if (type === 'create-track' && state.trackDraft) { disposeDraft(state.trackDraft); state.trackDraft = null; }
  if (type === 'create-clip' && state.clipDraft) { disposeDraft(state.clipDraft); state.clipDraft = null; }
  if (type === 'update-profile' && state.profileAvatarDraft) { disposeDraft(state.profileAvatarDraft); state.profileAvatarDraft = null; }
  document.querySelector('.modal-root')?.replaceChildren(); state.modal = null;
}
async function validateFile(file, kind) {
  if (!(file instanceof Blob) || !file.size) throw new Error('Файл пустой или недоступен.');
  const limits = { image: 10 * 1024 * 1024, audio: 100 * 1024 * 1024, video: 50 * 1024 * 1024 };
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
async function uploadDraft(draft, kind, onProgress) {
  if (!draft) throw new Error('Файл не выбран.');
  const blob = await loadDraftBlob(draft.id);
  if (!blob) throw new Error('Черновик файла не найден. Выберите его ещё раз.');
  const file = new File([blob], draft.name, { type: draft.type });
  await validateFile(file, kind);
  const response = await uploadMedia(file, kind, false, onProgress);
  return response.media;
}
function disposeDraft(draft) {
  if (!draft) return;
  removeDraftBlob(draft.id).catch(() => {});
  if (draft.url) { URL.revokeObjectURL(draft.url); state.objectUrls.delete(draft.url); }
}
function disposePostDrafts() {
  for (const draft of [...state.postDrafts.photos, state.postDrafts.music, state.postDrafts.video, state.postDrafts.file].filter(Boolean)) disposeDraft(draft);
  if (state.postDraft) disposeDraft(state.postDraft);
  state.postDraft = null; state.postDrafts = { photos: [], music: null, video: null, file: null };
}
function revokeUrls() { for (const url of state.objectUrls) URL.revokeObjectURL(url); state.objectUrls.clear(); }

/* Authenticated interaction handlers */
root.addEventListener('click', async (event) => {
  const isSmallScreen = Boolean(window.matchMedia?.('(max-width:760px)').matches);
  const searchLabel = event.target.closest('.global-search');
  if (isSmallScreen && searchLabel && !event.target.closest('[data-action]')) {
    searchLabel.classList.add('search-open');
    searchLabel.querySelector('[data-role="global-search"]')?.focus();
    return;
  }
  const target = event.target.closest('[data-action]');
  if (target?.closest('.global-search-dropdown')) closeGlobalSearch();
  if (!target) {
    if (state.openPostMenuId && !event.target.closest('.post-actions-menu')) { state.openPostMenuId = null; renderActivePosts(); }
    return;
  }
  const action = target.dataset.action;
  try {
    if (action === 'auth-mode') { state.avatarData = null; showAuth({ mode: target.dataset.mode, hasAccounts: state.hasAccounts }); }
    else if (action === 'retry-page') await refreshPage(target.dataset.page);
    else if (action === 'navigate') {
      if (target.dataset.page === 'profile') { state.viewingProfileId = null; state.viewedProfile = null; }
      switchPage(target.dataset.page);
    }
    else if (action === 'navigate-friends') switchPage('friends');
    else if (action === 'open-user-profile') {
      state.viewingProfileId = target.dataset.id; state.viewedProfile = null; state.currentUserProfile = null; state.profilePosts = [];
      state.pageParts.profile?.profileRoot.replaceChildren(el('p', 'muted small', 'Загружаем профиль…'));
      switchPage('profile', false);
      try { await loadProfile(); } catch (error) {
        state.viewingProfileId = null; state.viewedProfile = null; state.currentUserProfile = state.user; state.profilePosts = [];
        state.pageParts.profile?.profileRoot.replaceChildren(emptyState('users', 'Профиль недоступен', error.message, 'Назад', 'back-to-friends'));
      }
    }
    else if (action === 'back-to-friends') { state.viewingProfileId = null; state.viewedProfile = null; switchPage('friends'); }
    else if (action === 'open-profile-avatar') openProfileAvatar();
    else if (action === 'block-profile') {
      await api(`/api/blocks/${encodeURIComponent(target.dataset.id)}`, { method: 'POST', body: {} });
      state.viewingProfileId = null; state.viewedProfile = null; switchPage('friends'); await loadPeople(readPeopleFilters()); toast('Пользователь заблокирован.');
    }
    else if (action === 'view-incoming-requests') await openIncomingRequestsModal();
    else if (action === 'clear-global-search') await clearGlobalSearch();
    else if (action === 'open-global-search-category') await openGlobalSearchCategory(target.dataset.kind);
    else if (action === 'open-global-search-result') await openGlobalSearchResult(target.dataset.kind, target.dataset.id);
    else if (action === 'reactivate-account') {
      await api('/api/account/reactivate', { method: 'POST', body: {} }); state.user = (await api('/api/session')).user; await mountApplication(); toast('Аккаунт восстановлен.');
    }
    else if (action === 'open-settings') await openSettingsModal();
    else if (action === 'save-settings') await saveSettings();
    else if (action === 'unblock-user') {
      await api(`/api/blocks/${encodeURIComponent(target.dataset.id)}`, { method: 'DELETE' });
      state.blockedUsers = state.blockedUsers.filter((user) => user.id !== target.dataset.id); renderSettingsLists(); await loadPeople(readPeopleFilters()); toast('Пользователь разблокирован.');
    }
    else if (action === 'revoke-session') {
      await api(`/api/sessions/${encodeURIComponent(target.dataset.id)}`, { method: 'DELETE' }); state.sessions = state.sessions.filter((session) => session.id !== target.dataset.id); renderSettingsLists(); toast('Сессия завершена.');
    }
    else if (action === 'revoke-other-sessions') {
      const others = state.sessions.filter((session) => !session.current);
      for (const session of others) await api(`/api/sessions/${encodeURIComponent(session.id)}`, { method: 'DELETE' });
      state.sessions = state.sessions.filter((session) => session.current); renderSettingsLists(); toast('Другие сессии завершены.');
    }
    else if (action === 'export-account-data') await exportAccountData();
    else if (action === 'download-key-backup') downloadJsonFile('pulse-encrypted-key-backup.json', state.keyBackup);
    else if (action === 'confirm-deactivate') openAccountConfirmation('deactivate');
    else if (action === 'confirm-delete-account') openAccountConfirmation('delete');
    else if (action === 'close-player') closePlayer();
    else if (action === 'set-feed-filter') {
      setFeedFilterState(target.dataset.filter); await loadPosts(false);
    }
    else if (action === 'set-music-filter') {
      if (MUSIC_FILTERS.some(([key]) => key === target.dataset.filter)) state.musicFilter = target.dataset.filter;
      renderTracks();
    }
    else if (action === 'set-clips-filter') {
      if (CLIP_FILTERS.some(([key]) => key === target.dataset.filter)) state.clipsFilter = target.dataset.filter;
      renderClips();
    }
    else if (action === 'new-post') openPostModal();
    else if (action === 'choose-post-image') document.querySelector('[data-role="post-photos"]')?.click();
    else if (action === 'choose-post-music') document.querySelector('[data-role="post-music"]')?.click();
    else if (action === 'choose-post-video') document.querySelector('[data-role="post-video"]')?.click();
    else if (action === 'choose-post-file') document.querySelector('[data-role="post-file-attachment"]')?.click();
    else if (action === 'remove-post-attachment') {
      const { kind, index } = target.dataset; const draft = kind === 'photos' ? state.postDrafts.photos.splice(Number(index), 1)[0] : state.postDrafts[kind];
      if (kind !== 'photos') state.postDrafts[kind] = null; disposeDraft(draft); renderPostDraftPreviews();
    }
    else if (action === 'toggle-post-poll') { const poll = document.querySelector('[data-role="post-poll"]'); if (poll) poll.hidden = !poll.hidden; }
    else if (action === 'add-poll-option') {
      const options = document.querySelector('.poll-compose-options'); if (options && options.children.length < 6) options.append(makePollComposeOption(options.children.length + 1));
    }
    else if (action === 'remove-poll-option') {
      const options = target.closest('.poll-compose-options'); const row = target.closest('.poll-compose-option'); if (options?.children.length > 2) row?.remove();
    }
    else if (action === 'toggle-emoji-picker') { const picker = document.querySelector('.emoji-picker'); if (picker) picker.hidden = !picker.hidden; }
    else if (action === 'insert-post-emoji') {
      const input = document.querySelector('.modal [name="content"]'); if (input) { const start = input.selectionStart; const end = input.selectionEnd; input.setRangeText(target.dataset.emoji || '', start, end, 'end'); input.focus(); }
    }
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
      await loadPeople(readPeopleFilters()); if (state.viewingProfileId === target.dataset.id) await loadProfile(); toast('Заявка в друзья отправлена.');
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
      await clearGlobalSearch();
    }
    else if (action === 'choose-avatar') document.querySelector('[data-role="avatar-file"]')?.click();
    else if (action === 'choose-message-image') document.querySelector('[data-role="message-image-file"]')?.click();
    else if (action === 'start-recording') await toggleRecording();
    else if (action === 'like-post') await togglePostLike(target.dataset.id);
    else if (action === 'focus-post-comment') target.closest('.post-card')?.querySelector('.comment-form input')?.focus();
    else if (action === 'share-post') { const post = activePosts().find((item) => item.id === target.dataset.id); if (post) openShareModal(post); }
    else if (action === 'share-to-peer') { const post = state.modal?.post; const peerId = target.dataset.id; closeModal(); switchPage('chats'); await openConversation(peerId); if (post) await sendChatMessage(`Поделился записью: ${post.content || 'посмотрите фото в ленте'}`); }
    else if (action === 'choose-track') document.querySelector('[data-role="track-file"]')?.click();
    else if (action === 'play-track') {
      const track = state.tracks.find((item) => item.id === target.dataset.id);
      if (track) { if (state.playingTrack?.id === track.id && state.audio && !state.audio.paused) state.audio.pause(); else playTrack(track); }
    }
    else if (action === 'toggle-play') togglePlayer();
    else if (action === 'favorite-track') await toggleTrackFavorite(target.dataset.id);
    else if (action === 'choose-clip') document.querySelector('[data-role="clip-file"]')?.click();
    else if (action === 'like-clip') await toggleClipLike(target.dataset.id);
    else if (action === 'focus-clip-comment') target.closest('.clip-card')?.querySelector('.clip-comments input')?.focus();
    else if (action === 'edit-status') openStatusModal();
    else if (action === 'edit-profile') openEditProfileModal();
    else if (action === 'choose-profile-avatar') {
      (document.querySelector('.modal [data-role="profile-edit-avatar-file"]') || document.querySelector('[data-role="profile-avatar-file"]'))?.click();
    }
    else if (action === 'logout') await logout();
    else if (action === 'notifications') await openNotificationModal();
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
    else if (form.dataset.form === 'change-password') await changePassword(form);
    else if (form.dataset.form === 'save-key-backup') await saveKeyBackup(form);
    else if (form.dataset.form === 'deactivate-account') await deactivateAccount(form);
    else if (form.dataset.form === 'delete-account') await deleteAccount(form);
    else if (form.dataset.form === 'poll-vote') await submitPollVote(form);
  } catch (error) { updateError(form, error.message || 'Не удалось сохранить данные.'); }
});

root.addEventListener('focusin', (event) => {
  if (!event.target.matches('[data-role="global-search"]')) return;
  const query = event.target.value.trim();
  if (!query) return;
  if (state.globalSearchQuery === query && state.globalSearchResults) renderGlobalSearchResults(state.globalSearchResults, query);
  else void requestGlobalSearch(query);
});
document.addEventListener('pointerdown', (event) => {
  const wrapper = document.querySelector('.global-search');
  if (wrapper && !wrapper.contains(event.target)) closeGlobalSearch();
});
root.addEventListener('input', (event) => {
  const target = event.target;
  if (target.matches('[data-role="password-strength"]')) updatePasswordMeter(target);
  if (target.matches('[data-role="global-search"]')) {
    const query = target.value;
    clearTimeout(state.globalSearchTimer); state.globalSearchTimer = null;
    if (!query.trim()) { void applyGlobalSearch(''); void requestGlobalSearch(''); }
    else state.globalSearchTimer = setTimeout(() => { state.globalSearchTimer = null; void applyGlobalSearch(query); void requestGlobalSearch(query); }, 220);
  }
  if (target.matches('[data-role="friends-filter"]') && target.tagName !== 'SELECT') {
    clearTimeout(state.peopleSearchTimer);
    state.peopleSearchTimer = setTimeout(() => { state.peopleSearchTimer = null; void loadPeople(readPeopleFilters()).catch((error) => showPageError('friends', error.message)); }, 220);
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
    clearTimeout(state.peopleSearchTimer); state.peopleSearchTimer = null;
    void loadPeople(readPeopleFilters()).catch((error) => showPageError('friends', error.message));
    return;
  }
  try {
    if (input.matches('[data-role="avatar-file"]')) {
      const file = input.files?.[0]; if (!file) return;
      state.avatarData = await prepareAvatar(file);
      const preview = document.querySelector('.avatar-preview'); if (preview) { const img = el('img'); img.src = state.avatarData; img.alt = 'Предпросмотр аватара'; preview.replaceChildren(img); }
    } else if (input.matches('[data-role="post-photos"]')) {
      const files = [...(input.files || [])]; input.value = '';
      for (const file of files) {
        if (state.postDrafts.photos.length + Number(Boolean(state.postDrafts.music)) + Number(Boolean(state.postDrafts.video)) + Number(Boolean(state.postDrafts.file)) >= 12) { toast('К записи можно прикрепить не более 12 вложений.'); break; }
        await validateFile(file, 'image'); state.postDrafts.photos.push(await saveDraft(file));
      }
      renderPostDraftPreviews();
    } else if (input.matches('[data-role="post-music"]') || input.matches('[data-role="post-video"]') || input.matches('[data-role="post-file-attachment"]')) {
      const file = input.files?.[0]; input.value = ''; if (!file) return;
      const kind = input.matches('[data-role="post-music"]') ? 'music' : input.matches('[data-role="post-video"]') ? 'video' : 'file';
      if (kind === 'music') await validateFile(file, 'audio');
      else if (kind === 'video') await validateFile(file, 'video');
      else if (file.size > 20 * 1024 * 1024) throw new Error('Файл публикации должен быть не больше 20 МБ.');
      const draft = await saveDraft(file); if (state.postDrafts[kind]) disposeDraft(state.postDrafts[kind]); state.postDrafts[kind] = draft; renderPostDraftPreviews();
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
  if (page === 'chats') {
    state.chatSearch = query.trim();
    const chatSearch = document.querySelector('[data-role="chat-search"]');
    if (chatSearch) chatSearch.value = state.chatSearch;
    renderChatList(); return;
  }
  if (page === 'feed' || page === 'profile') renderActivePosts();
  if (page === 'music') renderTracks();
  if (page === 'clips') renderClips();
}
async function openGlobalSearchCategory(kind) {
  const category = SEARCH_CATEGORIES.find((item) => item.key === kind); if (!category) return;
  closeGlobalSearch();
  if (kind === 'posts') setFeedFilterState('all');
  switchPage(category.page, false); await refreshPage(category.page);
}
function highlightSearchResult(element) {
  if (!element) { toast('Результат больше недоступен или скрыт настройками приватности.'); return; }
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  element.classList.add('search-result-highlight'); setTimeout(() => element.classList.remove('search-result-highlight'), 2200);
}
async function openGlobalSearchResult(kind, id) {
  closeGlobalSearch();
  if (kind === 'posts') { await focusFeedPost(id); return; }
  if (kind === 'music') {
    switchPage('music', false); await refreshPage('music');
    const track = state.tracks.find((item) => item.id === id);
    if (track) { state.musicFilter = mediaOwnerGroup(track.ownerId); renderTracks(); }
    highlightSearchResult([...document.querySelectorAll('.track-row[data-track-id]')].find((row) => row.dataset.trackId === id)); return;
  }
  if (kind === 'clips') {
    switchPage('clips', false); await refreshPage('clips');
    const clip = state.clips.find((item) => item.id === id);
    if (clip) { state.clipsFilter = mediaOwnerGroup(clip.author.id); renderClips(); }
    highlightSearchResult([...document.querySelectorAll('.clip-card[data-clip-id]')].find((card) => card.dataset.clipId === id));
  }
}

async function submitMessageForm(form) {
  const text = new FormData(form).get('text')?.toString() || '';
  await sendChatMessage(text);
}
async function submitPostComment(form) {
  const content = new FormData(form).get('content')?.toString().trim() || '';
  if (!content) return;
  await api(`/api/posts/${encodeURIComponent(form.dataset.id)}/comments`, { method: 'POST', body: { content } });
  if (state.activePage === 'profile' && state.viewingProfileId) await loadProfile();
  else await loadPosts(state.activePage === 'profile');
}
async function submitClipComment(form) {
  const input = form.querySelector('input[name="content"]'); const content = input?.value.trim() || '';
  if (!content) return;
  const { comment } = await api(`/api/clips/${encodeURIComponent(form.dataset.id)}/comments`, { method: 'POST', body: { content } });
  const clip = state.clips.find((item) => item.id === form.dataset.id);
  if (clip) { clip.comments = [...(clip.comments || []), comment]; renderClips(); }
  const stillMountedCard = [...document.querySelectorAll('.clip-card[data-clip-id]')].find((card) => card.dataset.clipId === form.dataset.id);
  const stillMountedInput = stillMountedCard?.querySelector('.clip-comments input');
  if (stillMountedInput) { stillMountedInput.value = ''; stillMountedInput.focus(); }
}
async function toggleClipLike(clipId) {
  const result = await api(`/api/clips/${encodeURIComponent(clipId)}/like`, { method: 'POST', body: {} });
  for (const clip of state.clips) if (clip.id === clipId) { clip.liked = result.liked; clip.likes = result.likes; }
  for (const button of document.querySelectorAll('[data-action="like-clip"]')) {
    if (button.dataset.id !== clipId) continue;
    button.classList.toggle('liked', Boolean(result.liked)); button.setAttribute('aria-pressed', String(Boolean(result.liked)));
    const count = button.querySelector('span'); if (count) count.textContent = String(result.likes);
  }
}
async function submitPollVote(form) {
  const optionIndexes = [...form.querySelectorAll('input[name="optionIndexes"]:checked')].map((input) => Number(input.value));
  if (!optionIndexes.length) throw new Error('Выберите хотя бы один вариант.');
  const { poll } = await api(`/api/posts/${encodeURIComponent(form.dataset.id)}/vote`, { method: 'POST', body: { optionIndexes } });
  const post = [...state.posts, ...(state.profilePosts || [])].find((item) => item.id === form.dataset.id);
  if (post) { post.poll = poll; renderActivePosts(); }
}
async function togglePostLike(postId) {
  const result = await api(`/api/posts/${encodeURIComponent(postId)}/like`, { method: 'POST', body: {} });
  for (const post of [...state.posts, ...state.profilePosts]) if (post.id === postId) { post.liked = result.liked; post.likes = result.likes; }
  for (const button of document.querySelectorAll('[data-action="like-post"]')) {
    if (button.dataset.id !== postId) continue;
    button.classList.toggle('liked', Boolean(result.liked)); button.setAttribute('aria-pressed', String(Boolean(result.liked)));
    const count = button.querySelector('span'); if (count) count.textContent = String(result.likes);
  }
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
    if (state.currentPeer?.id === userId) { const status = document.querySelector('.conversation-profile-copy > span'); if (status) status.textContent = online ? 'в сети' : `@${state.currentPeer.username}`; }
  });
  socket.on('message:new', (row) => { void receiveSocketMessage(row).catch((error) => console.warn('Не удалось обновить переписку:', error)); });
  socket.on('message:delivered', (receipt) => { applyMessageReceipt(receipt?.recipientId, receipt, 'delivered'); });
  socket.on('message:read', (receipt) => { applyMessageReceipt(receipt?.readerId, receipt, 'read'); });
  socket.on('friend-request:new', ({ user } = {}) => {
    if (state.activePage === 'friends') void loadPeople(searchValue() || readPeopleFilters()).catch((error) => showPageError('friends', error.message));
    else void loadIncomingRequests().catch(() => {});
    notifyUser('notifyFriendRequests', 'Новая заявка в друзья', user ? { user } : 'Пользователь');
  });
  socket.on('friendship:update', () => {
    if (state.activePage === 'friends') void loadPeople(searchValue() || readPeopleFilters()).catch((error) => showPageError('friends', error.message));
    else void loadIncomingRequests().catch(() => {});
    if (state.activePage === 'profile' && state.viewingProfileId) void loadProfile().catch((error) => showPageError('profile', error.message));
  });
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
  const favorite = iconButton('favorite-track', 'pulse', 'В избранное', 'icon-only favorite-track'); favorite.dataset.role = 'player-favorite';
  const toggle = iconButton('toggle-play', 'play', 'Воспроизвести');
  const close = iconButton('close-player', 'close', 'Закрыть плеер');
  audio.addEventListener('ended', playNextTrack);
  audio.addEventListener('play', () => { toggle.replaceChildren(svgIcon('pause', 18)); toggle.setAttribute('aria-label', 'Пауза'); syncTrackPlaybackControls(); });
  audio.addEventListener('pause', () => { toggle.replaceChildren(svgIcon('play', 18)); toggle.setAttribute('aria-label', 'Воспроизвести'); syncTrackPlaybackControls(); });
  audio.addEventListener('error', () => { if (state.playingTrack) toast('Аудиофайл недоступен.'); });
  append(dock, copy, audio, favorite, toggle, close);
}

/* Clips, media and account cleanup */
async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); }
  catch (error) { toast(error.message); return; }
  clearInterval(state.friendPollTimer); state.friendPollTimer = null;
  clearTimeout(state.globalSearchTimer); clearTimeout(state.peopleSearchTimer);
  state.globalSearchTimer = null; state.peopleSearchTimer = null; state.globalSearchToken++; state.incomingLoadToken++;
  state.globalSearchResults = null; state.globalSearchQuery = ''; state.globalSearchLoadingQuery = '';
  state.socket?.disconnect(); state.socket = null; state.audio?.pause(); state.audio = null;
  state.notificationAudioContext?.close().catch(() => {}); state.notificationAudioContext = null;
  if (state.recording) { state.recording.stream.getTracks().forEach((track) => track.stop()); state.recording = null; }
  closeModal(); disposePostDrafts();
  for (const draft of [state.trackDraft, state.clipDraft, state.profileAvatarDraft]) disposeDraft(draft);
  try { await removePrivateKey(state.user.id); } catch { /* The session is revoked even if local cleanup is unavailable. */ }
  revokeUrls(); state.peopleLoadToken++;
  Object.assign(state, {
    user: null, privateKey: null, keyBackup: null, currentPeer: null, currentUserProfile: null, viewingProfileId: null, viewedProfile: null,
    chatSearch: '', chatList: [], failedChatMessages: new Map(), users: [], friends: [], friendsLoaded: false, friendDataPromise: null, incomingRequests: [], usersQuery: '', posts: [], profilePosts: [], tracks: [], clips: [], musicFilter: 'mine', clipsFilter: 'mine', activeMessages: [], pendingMessageIds: new Set(),
    globalSearchResults: null, globalSearchQuery: '', globalSearchLoadingQuery: '',
    settings: null, blockedUsers: [], sessions: [],
    postDraft: null, postDrafts: { photos: [], music: null, video: null, file: null }, trackDraft: null, clipDraft: null, profileAvatarDraft: null, typingPeerId: null, friendsFinderOpen: false,
    expandedPostId: null, expandedClipId: null, openPostMenuId: null, activePage: 'chats'
  });
  applyUserSettings(null);
  showAuth({ mode: 'login', hasAccounts: true });
}
async function openNotificationModal() {
  try { await loadIncomingRequests(); } catch (error) { toast(error.message || 'Не удалось загрузить уведомления.'); }
  const count = state.incomingRequests.length;
  const { modal, body } = createModal('Уведомления'); modal.classList.add('notifications-modal');
  const list = el('div', 'incoming-request-list'); list.dataset.role = 'notification-requests'; body.append(list);
  if (count) body.append(actionButton('Открыть все заявки', 'view-incoming-requests', 'users', 'secondary-button'));
  state.modal.type = 'notifications'; renderNotificationRequests();
}

/* Delegated input and page actions */
root.addEventListener('keydown', (event) => {
  const friendCardElement = event.target.closest?.('.friend-card[data-action="open-user-profile"]');
  if (friendCardElement && event.target === friendCardElement && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); friendCardElement.click(); return; }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.querySelector('[data-role="global-search"]')?.focus(); }
  if (event.target.matches('[data-role="message-input"]') && event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.target.closest('form')?.requestSubmit(); }
  if (event.key === 'Escape' && state.modal) closeModal();
  else if (event.key === 'Escape' && state.openPostMenuId) { state.openPostMenuId = null; renderActivePosts(); }
  else if (event.key === 'Escape') closeGlobalSearch();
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
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void acknowledgeVisibleConversation();
});
window.addEventListener('focus', () => { void acknowledgeVisibleConversation(); });

bootstrap();
