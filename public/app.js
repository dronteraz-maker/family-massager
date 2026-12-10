(() => {
  'use strict';

  // Small DOM helpers and localStorage wrappers keep the prototype dependency-free.
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const root = document.getElementById('app');
  const nowTime = () => new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const safeImage = (src = '') => {
    const value = String(src || '');
    if (/^(data:image\/[a-zA-Z0-9.+-]+;base64,|blob:)/.test(value)) return escapeHTML(value);
    if (/^\/?assets\//.test(value)) return escapeHTML(value.replace(/^\/+/, ''));
    return '';
  };
  const getStored = (key) => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const loadJSON = (key, fallback) => {
    try { const value = getStored(key); return value ? JSON.parse(value) : fallback; }
    catch { return fallback; }
  };
  const saveJSON = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (error) { console.warn('Не удалось сохранить настройки Пульса:', error); showToast('В хранилище браузера закончилось место. Попробуйте удалить старые вложения.'); return false; }
  };
  const formatDuration = (seconds = 0) => {
    const value = Math.max(0, Math.floor(Number(seconds) || 0));
    return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
  };
  const formatTimeShort = (seconds = 0) => `${Math.floor((seconds || 0) / 60)}:${String((seconds || 0) % 60).padStart(2, '0')}`;
  const normalized = (value = '') => String(value).toLocaleLowerCase('ru-RU').trim();

  const LS = {
    key: 'pulse.device-key.v1', messages: 'pulse.encrypted-messages.v1', chats: 'pulse.chats.v1', settings: 'pulse.settings.v1',
    posts: 'pulse.posts.v1', favorites: 'pulse.favorites.v1', player: 'pulse.player.v1', profile: 'pulse.profile.v1',
    requests: 'pulse.requests.v1', clips: 'pulse.clips.v1', notifications: 'pulse.notifications.v1'
  };

  const ME = { id: 'me', name: 'Илья Морозов', gender: 'm', tone: 'me', online: true, status: 'Твой ритм. Наши люди.' };
  let people = [
    { id: 'alex', name: 'Алексей Смирнов', gender: 'm', tone: 'blue', online: true, close: true, location: 'Ростов-на-Дону', status: 'На вечерней прогулке', activity: 'Кино — «Пачка сигарет»', last: 'Скину координаты, там несложно…', time: '14:25', unread: 1 },
    { id: 'katya', name: 'Катя Волкова', gender: 'f', tone: 'rose', online: true, close: true, location: 'Ростов-на-Дону', status: 'На связи', activity: 'Мумий Тролль — «Медведица»', last: 'да, вечером созвонимся!', time: '13:50', unread: 2 },
    { id: 'dima', name: 'Дима Котов', gender: 'm', tone: 'slate', online: true, close: true, location: 'Ростов-на-Дону', status: 'Пьёт кофе и строит планы', activity: 'Би-2 — «Мой рок-н-ролл»', last: 'Уже выбрал место ☕', time: '12:17', unread: 0 },
    { id: 'vika', name: 'Вика Соколова', gender: 'f', tone: 'teal', online: true, close: false, location: 'Таганрог', status: 'Делится фотографиями', activity: 'слушает «Тёплые вечера»', last: 'Отправила фото', time: 'Вчера', unread: 0 },
    { id: 'sergey', name: 'Сергей Лебедев', gender: 'm', tone: 'amber', online: true, close: false, location: 'Ростов-на-Дону', status: 'Вернулся с прогулки', activity: 'Земфира — «Хочешь?»', last: 'На выходных точно увидимся', time: 'Вчера', unread: 0 },
    { id: 'lena', name: 'Лена Миронова', gender: 'f', tone: 'violet', online: true, close: false, location: 'Азов', status: 'Слушает музыку', activity: 'Моя Мишель — «Зима в сердце»', last: 'Как там ваш новый проект?', time: 'Пн', unread: 0 },
    { id: 'marina', name: 'Марина Крылова', gender: 'f', tone: 'coral', online: false, close: true, location: 'Ростов-на-Дону', status: 'Была недавно', activity: 'Чай и хорошая книга', last: 'Спасибо за рецепт 💛', time: 'Пн', unread: 0 },
    { id: 'pasha', name: 'Павел Андреев', gender: 'm', tone: 'mint', online: false, close: false, location: 'Новочеркасск', status: 'Был сегодня в 09:12', activity: 'Спокойный плейлист', last: 'Отлично, договорились', time: 'Вс', unread: 0 }
  ];

  const TRACKS = [
    { id: 'kino', title: 'Группа крови', artist: 'Кино', duration: 286, year: '1988', hue: '0deg' },
    { id: 'mumiy', title: 'Медведица', artist: 'Мумий Тролль', duration: 224, year: '2000', hue: '37deg' },
    { id: 'zemfira', title: 'Хочешь?', artist: 'Земфира', duration: 231, year: '1999', hue: '264deg' },
    { id: 'bi2', title: 'Мой рок-н-ролл', artist: 'Би-2', duration: 258, year: '2001', hue: '128deg' },
    { id: 'snipers', title: '31-я весна', artist: 'Ночные Снайперы', duration: 242, year: '2002', hue: '308deg' },
    { id: 'mich', title: 'Зима в сердце', artist: 'Моя Мишель', duration: 205, year: '2016', hue: '190deg' }
  ].map((track) => ({ ...track, cover: 'assets/music-cover.svg' }));
  const trackById = (id) => TRACKS.find((track) => track.id === id) || TRACKS[0];
  const personById = (id) => id === 'me' ? ME : people.find((person) => person.id === id) || people[0];

  const DEFAULT_CHATS = [
    { id: 'alex', kind: 'dm', personId: 'alex', preview: 'Скину координаты, там несложно…', time: '14:25', unread: 1 },
    { id: 'katya', kind: 'dm', personId: 'katya', preview: 'да, вечером созвонимся!', time: '13:50', unread: 2 },
    { id: 'dima', kind: 'dm', personId: 'dima', preview: 'Уже выбрал место ☕', time: '12:17', unread: 0 },
    { id: 'plans', kind: 'group', title: 'Субботний завтрак', members: ['katya', 'dima', 'vika'], preview: 'Катя: Столик на четверых забронировала', time: '11:03', unread: 4, muted: false },
    { id: 'vika', kind: 'dm', personId: 'vika', preview: 'Отправила фото', time: 'Вчера', unread: 0 },
    { id: 'family', kind: 'group', title: 'Семейный круг', members: ['marina', 'lena', 'pasha'], preview: 'Ты: Всем хорошего вечера 💛', time: 'Вчера', unread: 0, muted: true },
    { id: 'sergey', kind: 'dm', personId: 'sergey', preview: 'На выходных точно увидимся', time: 'Вчера', unread: 0 },
    { id: 'lena', kind: 'dm', personId: 'lena', preview: 'Как там ваш новый проект?', time: 'Пн', unread: 0 }
  ];
  const savedChatMeta = loadJSON(LS.chats, []);
  const chats = clone(DEFAULT_CHATS).map((chat) => {
    const saved = savedChatMeta.find((item) => item.id === chat.id);
    return saved ? { ...chat, unread: Number(saved.unread) || 0, time: saved.time || chat.time } : chat;
  });
  (savedChatMeta || []).forEach((saved) => {
    if (!chats.some((chat) => chat.id === saved.id)) {
      const { preview: _privatePreview, ...metadata } = saved;
      chats.push({ ...metadata, preview: 'Новый диалог' });
    }
  });

  const defaultRequests = [
    { id: 'igor', name: 'Игорь Антонов', gender: 'm', tone: 'amber', online: true, location: 'Ростов-на-Дону', activity: 'Новая музыка каждую пятницу', mutual: 4 },
    { id: 'polina', name: 'Полина Белова', gender: 'f', tone: 'violet', online: false, location: 'Батайск', activity: 'Любит долгие прогулки', mutual: 2 }
  ];
  const storedRequests = loadJSON(LS.requests, null);
  let requests = storedRequests === null ? defaultRequests : storedRequests;

  const DEFAULT_POSTS = [
    { id: 'post-vika', authorId: 'vika', time: '12 минут назад', text: 'Поймала тот самый мягкий вечерний свет. Иногда лучший план — просто идти без маршрута и замечать, как красиво вокруг ✨', image: 'assets/city-evening.svg', likes: 18, liked: false, comments: [{ authorId: 'katya', text: 'Очень атмосферно! 💛' }, { authorId: 'alex', text: 'Знакомый поворот у набережной?' }] },
    { id: 'post-katya', authorId: 'katya', time: '1 час назад', text: 'Устроили маленький воскресный завтрак без повода. Такие встречи хочется повторять чаще ☕', image: 'assets/cafe-window.svg', likes: 12, liked: false, comments: [{ authorId: 'vika', text: 'Красота и уют!' }] },
    { id: 'post-alex', authorId: 'alex', time: 'Вчера', text: 'Нашёл тихое место у воды — сохранить координаты для следующей прогулки? Там особенно хорошо на закате.', image: 'assets/lake-sunset.svg', likes: 24, liked: false, comments: [{ authorId: 'me', text: 'Обязательно! Уже собираю компанию 🙂' }] },
    { id: 'post-sergey', authorId: 'sergey', time: 'Вчера', text: 'Делюсь плейлистом для дороги домой. Проверено: вечерний город сразу становится чуть добрее.', trackId: 'zemfira', likes: 9, liked: false, comments: [] }
  ];
  const loadedPosts = loadJSON(LS.posts, null);
  let posts = loadedPosts === null ? clone(DEFAULT_POSTS) : loadedPosts;
  let favoriteTracks = loadJSON(LS.favorites, ['kino', 'zemfira']);
  const savedPlayer = loadJSON(LS.player, {});
  const savedProfile = loadJSON(LS.profile, {});
  const savedClipState = loadJSON(LS.clips, {});
  const noticesRead = loadJSON(LS.notifications, false);
  const savedSettings = loadJSON(LS.settings, {});

  const clipCatalog = [
    { id: 'clip-lake', title: 'Тихий вечер у воды', caption: 'Вышли за кофе и нашли это место. Оставлю здесь, чтобы не забыть 🌅', authorId: 'vika', src: 'assets/clip-lake.svg', tags: ['#вечер', '#рядом'], likes: 128, comments: [{ authorId: 'katya', text: 'Как красиво! Сохранила 💛' }, { authorId: 'alex', text: 'Там дорожка справа от моста?' }] },
    { id: 'clip-city', title: 'Город после дождя', caption: 'Пять минут до дома, а идти совсем не хочется. Ростов умеет быть киношным.', authorId: 'dima', src: 'assets/city-evening.svg', tags: ['#город', '#прогулка'], likes: 74, comments: [{ authorId: 'sergey', text: 'Люблю этот свет на мокром асфальте.' }] },
    { id: 'clip-coffee', title: 'Наш медленный завтрак', caption: 'Планы на утро: кофе, булочка и никаких планов ☕', authorId: 'katya', src: 'assets/cafe-window.svg', tags: ['#уют', '#выходные'], likes: 96, comments: [{ authorId: 'vika', text: 'Нужно повторить!' }] }
  ];

  const state = {
    tab: savedSettings.tab || 'chats', activeChat: savedSettings.activeChat || 'alex', mobileConversationOpen: false,
    chatFilter: 'all', chatSearch: '', globalSearch: '', friendsFilter: 'all', friendSearch: '',
    messagesByChat: {}, cryptoKey: null, cryptoEnabled: false, cryptoError: false, saveQueue: Promise.resolve(),
    chatDraft: '', postDraft: '', postDraftImage: '', postDraftTrack: '', openCommentsId: null,
    favoriteTracks, player: { trackId: TRACKS.some((t) => t.id === savedPlayer.trackId) ? savedPlayer.trackId : 'kino', playing: !!savedPlayer.playing, progress: Number(savedPlayer.progress) || 84 },
    profile: { status: savedProfile.status || 'Твой ритм. Наши люди.', city: 'Ростов-на-Дону', birthday: '14 апреля' },
    requests, clips: { liked: savedClipState.liked || {}, comments: savedClipState.comments || {} },
    currentClipIndex: 0, uploadedClip: null, clipPlaying: false, clipCommentsOpen: true,
    modal: null, notificationsOpen: false, notificationsRead: !!noticesRead,
    attachMenuOpen: false, emojiMenuOpen: false, typingChatId: null,
    recording: null, recordingInterval: null, audioElement: null, playingVoiceId: null, voiceTimer: null,
    toastTimer: null, imagePreview: null, callStatus: '', callTimer: null
  };

  // UI primitives: inline SVG icon set and local, illustrated avatars (no external assets/CDNs).
  function icons() {
    return {
      pulse: '<path d="M2 13h5l3-9 5 17 3-8h4"/><path d="M1 13h1m20 0h1"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
      plus: '<path d="M12 5v14M5 12h14"/>', message: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
      lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>', phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3.2a2 2 0 0 1-.6 1.7L7.2 10.4a16 16 0 0 0 6.4 6.4l1.8-1.8a2 2 0 0 1 1.7-.6l3.2.5a2 2 0 0 1 1.7 2Z"/>', video: '<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
      play: '<path d="m8 5 11 7-11 7V5Z" fill="currentColor" stroke="none"/>', pause: '<path d="M8 5h3v14H8zM15 5h3v14h-3z" fill="currentColor" stroke="none"/>', prev: '<path d="M6 5h2v14H6zM19 5 9 12l10 7V5Z" fill="currentColor" stroke="none"/>', next: '<path d="M16 5h2v14h-2zM5 5l10 7-10 7V5Z" fill="currentColor" stroke="none"/>',
      heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>', comment: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>', share: '<path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
      image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>', music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/>', smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>', send: '<path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/>',
      arrowLeft: '<path d="m15 18-6-6 6-6M20 12H9"/>', chevronRight: '<path d="m9 18 6-6-6-6"/>', chevronLeft: '<path d="m15 18-6-6 6-6"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
      pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>', clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
      close: '<path d="m18 6-12 12M6 6l12 12"/>', check: '<path d="m5 12 4 4L19 6"/>', doubleCheck: '<path d="m2 12 4 4L16 6M9 12l4 4L23 6"/>',
      musicNote: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', volume: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13"/>',
      shuffle: '<path d="m18 14 4 4-4 4M18 2l4 4-4 4"/><path d="M2 18h2.5a5 5 0 0 0 4-2l7-10a5 5 0 0 1 4-2H22M2 6h2.5a5 5 0 0 1 4 2l1 1m3 6 2 2a5 5 0 0 0 4 2H22"/>',
      edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>', camera: '<path d="M14 5h-4l-2 3H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-4l-2-3Z"/><circle cx="12" cy="13" r="3"/>',
      headphones: '<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><path d="M5 14h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2Zm14 0h-1a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2Z"/>',
      spark: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5m5-5v12"/>', globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z"/>',
      wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>',
      moreVertical: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>', star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
      calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
      sound: '<path d="M2 10v4m4-8v12m4-16v20m4-13v6m4-10v14m4-8v2"/>',
      shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
      volumeOff: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6m0-6 6 6"/>'
    };
  }
  const iconPaths = icons();
  function icon(name, size = 18, extra = '') {
    return `<svg class="${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.spark}</svg>`;
  }

  let avatarId = 0;
  const palette = {
    me: { bg: '#273d64', skin: '#eac1a7', hair: '#17283b', shirt: '#183d69', accent: '#5e9eff' },
    blue: { bg: '#284865', skin: '#eabfa7', hair: '#172638', shirt: '#1d4963', accent: '#54b9ec' },
    rose: { bg: '#65454e', skin: '#f0c7ad', hair: '#362331', shirt: '#b9677e', accent: '#ff9eb7' },
    slate: { bg: '#475464', skin: '#e3b697', hair: '#22252d', shirt: '#31516c', accent: '#94a8c1' },
    teal: { bg: '#285856', skin: '#f0c2a5', hair: '#372a2c', shirt: '#376d73', accent: '#72d2cb' },
    amber: { bg: '#71533c', skin: '#e8bd9d', hair: '#2b211d', shirt: '#78553d', accent: '#e3bb79' },
    violet: { bg: '#514164', skin: '#edc3a9', hair: '#261c31', shirt: '#695181', accent: '#b89aff' },
    coral: { bg: '#69494c', skin: '#e9c2a8', hair: '#2e2225', shirt: '#9b5a5c', accent: '#f69a8c' },
    mint: { bg: '#32534a', skin: '#dbb799', hair: '#202a28', shirt: '#477568', accent: '#82cfad' }
  };
  function avatar(person, size = '', showOnline = false, extraClass = '') {
    if (person?.kind === 'group' || person?.id === 'plans' || person?.id === 'family') {
      return `<span class="avatar group-avatar ${size} ${extraClass}" aria-label="${escapeHTML(person.title || 'Групповой чат')}"><svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><circle cx="24" cy="14" r="6" fill="currentColor"/><circle cx="11" cy="19" r="4.5" fill="currentColor" opacity=".78"/><circle cx="37" cy="19" r="4.5" fill="currentColor" opacity=".78"/><path d="M13 35c0-6.1 4.9-11 11-11s11 4.9 11 11v2H13v-2Z" fill="currentColor"/><path d="M3 35c0-4.5 3.6-8.1 8.1-8.1 1.8 0 3.5.6 4.8 1.6a12 12 0 0 0-3.8 8.5H3v-2Zm42 0v2h-9.1a12 12 0 0 0-3.8-8.5 8 8 0 0 1 4.8-1.6c4.5 0 8.1 3.6 8.1 8.1Z" fill="currentColor" opacity=".72"/></svg></span>`;
    }
    const p = person || ME;
    const colors = palette[p.tone] || palette.blue;
    const clipId = `avclip-${++avatarId}`;
    const isWoman = p.gender === 'f';
    const hairBack = isWoman
      ? '<path d="M14 27C10 12 18 4 31 4c13 0 20 8 17 24l-2 16c-2 7-6 11-13 12l-2-11-13 2-4 8c-7-2-10-9-9-17l2-11Z" fill="' + colors.hair + '"/>'
      : '<path d="M13 24C12 10 20 5 31 5c11 0 18 7 16 20-5-2-8-6-10-10-5 6-13 9-24 9Z" fill="' + colors.hair + '"/>';
    const hairTop = isWoman
      ? '<path d="M12 24C11 11 20 4 31 4c12 0 19 8 16 21-4-1-7-4-9-8-7 7-16 10-26 9Z" fill="' + colors.hair + '"/><path d="M13 22c-3 12-3 18 0 25" stroke="' + colors.hair + '" stroke-width="5" stroke-linecap="round"/>'
      : '<path d="M14 22C13 10 20 5 31 5c9 0 16 6 16 17-5-1-9-5-11-9-4 5-12 8-22 9Z" fill="' + colors.hair + '"/>';
    return `<span class="avatar ${size} ${extraClass}" aria-label="${escapeHTML(p.name || 'Пользователь')}"><svg viewBox="0 0 60 60" role="img" aria-hidden="true"><defs><clipPath id="${clipId}"><circle cx="30" cy="30" r="29"/></clipPath></defs><g clip-path="url(#${clipId})"><rect width="60" height="60" fill="${colors.bg}"/><circle cx="45" cy="10" r="22" fill="${colors.accent}" opacity=".17"/><path d="M1 61c1-15 9-23 20-25h18c12 3 19 11 21 25H1Z" fill="${colors.shirt}"/><path d="M22 35h16v10c-2 5-12 5-16 0V35Z" fill="${colors.skin}"/><path d="M14 27c0-14 7-21 17-21s17 7 17 21c0 12-7 19-17 19S14 39 14 27Z" fill="${colors.skin}"/>${hairBack}<path d="M20 26c2-1 4-1 6 0m8 0c2-1 4-1 6 0" stroke="#492f2a" stroke-width="1.4" stroke-linecap="round"/><circle cx="24" cy="28" r="1.3" fill="#26232a"/><circle cx="37" cy="28" r="1.3" fill="#26232a"/><path d="M28 31c-.5 3-1 4-2 5m-3 3c4 3 9 3 13-.1" stroke="#a36560" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="16" cy="30" rx="2.1" ry="3.5" fill="${colors.skin}"/><ellipse cx="45" cy="30" rx="2.1" ry="3.5" fill="${colors.skin}"/>${hairTop}<path d="M15 50c6 3 10 5 15 5s10-2 15-5" stroke="${colors.accent}" stroke-opacity=".45" stroke-width="1.4"/></g></svg>${showOnline && p.online ? '<i class="online-dot"></i>' : ''}</span>`;
  }

  function getChat(id = state.activeChat) { return chats.find((chat) => chat.id === id) || chats[0]; }
  function chatTitle(chat) { return chat.kind === 'group' ? chat.title : (personById(chat.personId)?.name || 'Новый диалог'); }
  function chatPerson(chat) {
    if (chat.kind !== 'group') return personById(chat.personId);
    return { kind: 'group', id: chat.id, title: chat.title };
  }
  function saveChatMeta() { saveJSON(LS.chats, chats.map(({ id, time, unread, members, kind, personId, title, muted }) => ({ id, time, unread, members, kind, personId, title, muted }))); }
  function previewForMessage(message) {
    if (!message) return 'Начать разговор';
    if (message.type === 'image') return '📷 Фото';
    if (message.type === 'voice') return '🎙 Голосовое сообщение';
    if (message.type === 'track') return `♫ ${trackById(message.trackId).title}`;
    return message.text || 'Новое сообщение';
  }
  function syncChatPreviewsFromMessages() {
    chats.forEach((chat) => {
      const messages = state.messagesByChat[chat.id] || [];
      const last = messages[messages.length - 1];
      if (last) { chat.preview = previewForMessage(last); chat.time = last.time || chat.time; }
    });
  }
  function saveSettings() { saveJSON(LS.settings, { tab: state.tab, activeChat: state.activeChat }); }
  function savePosts() { saveJSON(LS.posts, posts); }
  function saveClipState() { saveJSON(LS.clips, state.clips); }

  function makeSeedMessages() {
    return {
      alex: [
        { id: 'alex-1', from: 'them', senderId: 'alex', type: 'text', text: 'Привет! Как дела?', time: '14:22' },
        { id: 'alex-2', from: 'them', senderId: 'alex', type: 'text', text: 'Смотри, какую локацию сегодня нашёл. Это просто космос!', time: '14:23' },
        { id: 'alex-3', from: 'them', senderId: 'alex', type: 'image', image: 'assets/lake-sunset.svg', time: '14:23' },
        { id: 'alex-4', from: 'me', senderId: 'me', type: 'text', text: 'Вау! 😍 Невероятно красиво!', time: '14:24' },
        { id: 'alex-5', from: 'me', senderId: 'me', type: 'text', text: 'Где это? Хочу туда тоже!', time: '14:24' },
        { id: 'alex-6', from: 'them', senderId: 'alex', type: 'voice', duration: 28, simulated: true, time: '14:25' },
        { id: 'alex-7', from: 'them', senderId: 'alex', type: 'text', text: 'Скину координаты, там несложно добраться 👍', time: '14:25' },
        { id: 'alex-8', from: 'me', senderId: 'me', type: 'text', text: 'Отлично! Жду, спасибо!', time: '14:26' }
      ],
      katya: [
        { id: 'katya-1', from: 'them', senderId: 'katya', type: 'text', text: 'Нашла для нас уютное кафе возле набережной ☕', time: '13:48' },
        { id: 'katya-2', from: 'me', senderId: 'me', type: 'text', text: 'да, вечером созвонимся!', time: '13:50' }
      ],
      dima: [
        { id: 'dima-1', from: 'them', senderId: 'dima', type: 'text', text: 'В субботу обещают солнце. Может, устроим длинную прогулку?', time: '12:12' },
        { id: 'dima-2', from: 'me', senderId: 'me', type: 'text', text: 'Уже выбрал место ☕', time: '12:17' }
      ],
      plans: [
        { id: 'plans-1', from: 'them', senderId: 'katya', type: 'text', text: 'Всем привет! В субботу собираемся на поздний завтрак?', time: '10:49' },
        { id: 'plans-2', from: 'them', senderId: 'dima', type: 'text', text: 'Я за, знаю одно место с отличными сырниками 🙂', time: '10:53' },
        { id: 'plans-3', from: 'me', senderId: 'me', type: 'text', text: 'Звучит как идеальный план!', time: '10:57' },
        { id: 'plans-4', from: 'them', senderId: 'katya', type: 'text', text: 'Катя: Столик на четверых забронировала', time: '11:03' }
      ],
      vika: [{ id: 'vika-1', from: 'them', senderId: 'vika', type: 'text', text: 'Отправила фото с прогулки. Покажу остальные при встрече ✨', time: 'Вчера' }],
      family: [
        { id: 'family-1', from: 'them', senderId: 'marina', type: 'text', text: 'Кто-нибудь заберёт пирог у бабушки по дороге?', time: 'Вчера' },
        { id: 'family-2', from: 'me', senderId: 'me', type: 'text', text: 'Я заеду, не переживайте 💛', time: 'Вчера' }
      ],
      sergey: [{ id: 'sergey-1', from: 'them', senderId: 'sergey', type: 'text', text: 'На выходных точно увидимся. Есть идея насчёт маршрута.', time: 'Вчера' }],
      lena: [{ id: 'lena-1', from: 'them', senderId: 'lena', type: 'text', text: 'Как там ваш новый проект? Расскажешь при встрече?', time: 'Пн' }]
    };
  }

  // Encrypted chat repository. Messages are AES-GCM encrypted before any localStorage write.
  function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    return btoa(binary);
  }
  function base64ToBytes(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  async function prepareEncryption() {
    if (!window.crypto?.subtle) { state.cryptoError = true; return; }
    try {
      let raw = localStorage.getItem(LS.key);
      if (!raw) {
        const generated = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
        raw = bytesToBase64(new Uint8Array(await crypto.subtle.exportKey('raw', generated)));
        localStorage.setItem(LS.key, raw);
      }
      state.cryptoKey = await crypto.subtle.importKey('raw', base64ToBytes(raw), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
      state.cryptoEnabled = true;
    } catch (error) {
      console.warn('AES-GCM недоступен в этом окружении:', error);
      state.cryptoError = true;
    }
  }
  async function encryptText(text) {
    if (!state.cryptoKey) throw new Error('Ключ шифрования недоступен');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, state.cryptoKey, new TextEncoder().encode(text));
    return JSON.stringify({ algorithm: 'AES-GCM', iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(encrypted)) });
  }
  async function decryptText(payload) {
    const envelope = JSON.parse(payload);
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64ToBytes(envelope.iv) }, state.cryptoKey, base64ToBytes(envelope.data));
    return new TextDecoder().decode(decrypted);
  }
  async function loadMessages() {
    await prepareEncryption();
    const encrypted = getStored(LS.messages);
    if (encrypted && state.cryptoEnabled) {
      try {
        const parsed = JSON.parse(await decryptText(encrypted));
        if (parsed && typeof parsed === 'object') state.messagesByChat = parsed;
      } catch (error) {
        console.warn('Не удалось расшифровать сообщения, загружены демонстрационные данные:', error);
        state.messagesByChat = makeSeedMessages();
        state.cryptoError = true;
      }
    } else state.messagesByChat = makeSeedMessages();
    chats.forEach((chat) => { if (!Array.isArray(state.messagesByChat[chat.id])) state.messagesByChat[chat.id] = []; });
    if (encrypted && state.cryptoEnabled) syncChatPreviewsFromMessages();
    if (state.cryptoEnabled && !encrypted) persistMessages();
  }
  function persistMessages() {
    if (!state.cryptoEnabled || !state.cryptoKey) return Promise.resolve();
    const snapshot = JSON.stringify(state.messagesByChat);
    state.saveQueue = state.saveQueue.then(async () => {
      const encrypted = await encryptText(snapshot);
      localStorage.setItem(LS.messages, encrypted);
    }).catch((error) => {
      console.warn('Не удалось сохранить зашифрованные сообщения:', error);
      showToast('Не удалось сохранить переписку. Проверьте свободное место в браузере.');
    });
    return state.saveQueue;
  }

  // View renderers are split by product area; event delegation below keeps the SPA navigable.
  function trackCover(track, className = '') {
    return `<div class="album-cover ${className}"><img src="${safeImage(track.cover)}" alt="Обложка: ${escapeHTML(track.artist)} — ${escapeHTML(track.title)}" style="filter:hue-rotate(${escapeHTML(track.hue)}) saturate(.78)" loading="lazy"></div>`;
  }
  function renderHeader() {
    const tabs = [['feed', 'Лента'], ['chats', 'Чаты'], ['friends', 'Друзья'], ['music', 'Музыка'], ['clips', 'Клипы']];
    return `<div class="app-shell">
      <header class="topbar">
        <button class="brand" data-tab="feed" aria-label="ПУЛЬС — на главную">
          <span class="brand-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${iconPaths.pulse}</svg></span>
          <span class="brand-word">ПУЛЬС</span><span class="brand-divider"></span><span class="brand-caption">Люди<br>Музыка<br>Больше, чем общение</span>
        </button>
        <nav class="primary-nav" aria-label="Главная навигация">${tabs.map(([id, label]) => `<button class="nav-tab ${state.tab === id ? 'active' : ''}" data-tab="${id}">${label}</button>`).join('')}</nav>
        <div class="header-actions">
          <label class="global-search" data-action="focus-search" aria-label="Поиск по Пульсу">${icon('search', 17)}<input type="search" placeholder="Поиск по Пульсу..." value="${escapeHTML(state.globalSearch)}" data-focus="global-search" autocomplete="off"><span class="search-shortcut">⌘ K</span></label>
          <div class="header-popover-wrap">
            <button class="icon-button" data-action="notifications" aria-label="Уведомления">${icon('bell', 20)}${state.notificationsRead ? '' : '<i class="notification-dot"></i>'}</button>
            ${state.notificationsOpen ? renderNotifications() : ''}
          </div>
          <button class="profile-trigger" data-tab="profile" aria-label="Открыть профиль">${avatar(ME, 'small', true, 'avatar-ring')}<span class="profile-trigger-copy"><strong>Илья Морозов</strong>Твой ритм. Наши люди.</span></button>
        </div>
      </header>
      <main class="workspace" id="workspace">${renderWorkspace()}</main>
      <div id="modal-layer">${renderModal()}</div>
      <div id="toast-layer" aria-live="polite"></div>
      <input id="chat-image-input" class="hidden-input" type="file" accept="image/*" aria-label="Выбрать изображение">
      <input id="post-image-input" class="hidden-input" type="file" accept="image/*" aria-label="Прикрепить фото к записи">
      <input id="clip-video-input" class="hidden-input" type="file" accept="video/*" aria-label="Загрузить клип">
    </div>`;
  }
  function renderNotifications() {
    return `<div class="notification-panel"><div class="panel-heading"><h3>Уведомления</h3><button class="text-button" data-action="mark-notifications">Отметить всё</button></div>
      <div class="notification-item"><span class="notification-icon">${icon('heart', 15)}</span><span><strong>Катя Волкова</strong> отметила вашу запись</span></div>
      <div class="notification-item"><span class="notification-icon">${icon('users', 15)}</span><span><strong>Игорь Антонов</strong> хочет добавить вас в друзья</span></div>
      <div class="notification-item"><span class="notification-icon">${icon('music', 15)}</span><span>Лена и ещё 3 друга слушают музыку</span></div>
      <button class="notification-footer" data-action="open-requests">Посмотреть запросы в друзья</button></div>`;
  }

  function renderChatList() {
    const query = normalized(`${state.chatSearch} ${state.globalSearch}`);
    const filtered = chats.filter((chat) => {
      const matchesFilter = state.chatFilter === 'all' || (state.chatFilter === 'unread' && chat.unread > 0) || (state.chatFilter === 'groups' && chat.kind === 'group');
      const person = chatPerson(chat);
      const haystack = normalized(`${chatTitle(chat)} ${chat.preview || ''} ${person?.name || ''}`);
      return matchesFilter && (!query || haystack.includes(query));
    });
    if (!filtered.length) return '<div class="empty-list">Диалогов не найдено</div>';
    return filtered.map((chat) => {
      const who = chat.kind === 'dm' ? personById(chat.personId) : chat;
      const unread = Number(chat.unread) || 0;
      return `<button class="chat-row ${state.activeChat === chat.id ? 'active' : ''}" data-chat="${escapeHTML(chat.id)}">
        ${avatar(who, '', chat.kind === 'dm' && who.online)}
        <span class="chat-row-content"><span class="chat-row-line"><span class="chat-name">${escapeHTML(chatTitle(chat))}</span><time class="chat-time">${escapeHTML(chat.time || 'сейчас')}</time></span>
        <span class="chat-preview-line"><span class="chat-preview">${escapeHTML(chat.preview || 'Начните разговор')}</span>${unread ? `<span class="chat-badge ${unread < 3 ? 'soft' : ''}">${unread}</span>` : chat.muted ? `<span class="chat-mute">${icon('volumeOff', 12)}</span>` : ''}</span></span>
      </button>`;
    }).join('');
  }
  function renderOnlineFriends() {
    const online = people.filter((person) => person.online).slice(0, 7);
    return `<section class="glass-card online-card"><div class="online-card-head"><h2 class="section-title">Друзья онлайн</h2><button class="text-button" data-tab="friends">Все (${people.length}) ${icon('chevronRight', 13)}</button></div>
      <div class="online-people">${online.map((person) => `<button class="online-person" data-action="write-friend" data-person-id="${person.id}" title="Написать ${escapeHTML(person.name)}">${avatar(person, '', true)}<span>${escapeHTML(person.name.split(' ')[0])}</span></button>`).join('')}</div></section>`;
  }
  function renderMiniPlayer() {
    const track = trackById(state.player.trackId);
    const progress = Math.min(100, (state.player.progress / track.duration) * 100);
    return `<section class="glass-card mini-player" aria-label="Мини-плеер">
      <div class="mini-player-top">${trackCover(track)}<div class="mini-track-copy"><div class="mini-track-title">${escapeHTML(track.artist)} — ${escapeHTML(track.title)}</div><div class="mini-track-artist">${escapeHTML(track.artist)}</div></div>
        <button class="like-track ${state.favoriteTracks.includes(track.id) ? 'liked' : ''}" data-action="favorite-track" data-track-id="${track.id}" aria-label="Добавить в избранное">${icon('heart', 19)}</button></div>
      <div class="mini-progress-row"><span data-player-time="current">${formatDuration(state.player.progress)}</span><div class="progress-line" data-seek="mini" role="slider" aria-label="Позиция трека"><span data-player-progress style="width:${progress}%"></span></div><span data-player-time="total">${formatDuration(track.duration)}</span></div>
      <div class="mini-controls"><button class="icon-button" data-action="shuffle" aria-label="Случайный трек">${icon('shuffle', 16)}</button><button class="icon-button" data-action="previous-track" aria-label="Предыдущий трек">${icon('prev', 17)}</button><button class="icon-button play-control" data-action="toggle-play" aria-label="${state.player.playing ? 'Пауза' : 'Воспроизвести'}">${icon(state.player.playing ? 'pause' : 'play', 19)}</button><button class="icon-button" data-action="next-track" aria-label="Следующий трек">${icon('next', 17)}</button><button class="icon-button" data-action="volume" aria-label="Звук">${icon('volume', 17)}</button></div>
    </section>`;
  }
  function renderChatView() {
    const chat = getChat();
    const person = chatPerson(chat);
    const status = chat.kind === 'group' ? `${chat.members?.length || 3} участника · все рядом` : (person?.online ? 'в сети' : person?.status || 'был(а) недавно');
    const messages = state.messagesByChat[chat.id] || [];
    const typing = state.typingChatId === chat.id;
    return `<div class="chat-layout ${state.mobileConversationOpen ? 'conversation-open' : ''}">
      <aside class="left-rail">
        <section class="glass-card dialog-card">
          <div class="dialog-card-top"><h1 class="section-title">Диалоги <span class="dialog-count">${chats.length.toString().padStart(2, '0')}</span></h1><button class="round-icon" data-action="new-chat" aria-label="Новый диалог">${icon('plus', 19)}</button></div>
          <div class="dialog-filter-row" role="tablist" aria-label="Фильтр диалогов"><button class="filter-chip ${state.chatFilter === 'all' ? 'active' : ''}" data-action="chat-filter" data-value="all">Все</button><button class="filter-chip ${state.chatFilter === 'unread' ? 'active' : ''}" data-action="chat-filter" data-value="unread">Непрочитанные</button><button class="filter-chip ${state.chatFilter === 'groups' ? 'active' : ''}" data-action="chat-filter" data-value="groups">Группы</button></div>
          <label class="small-search">${icon('search', 15)}<input type="search" placeholder="Найти диалог..." value="${escapeHTML(state.chatSearch)}" data-focus="chat-search" autocomplete="off"></label>
          <div class="chat-list" id="chat-list">${renderChatList()}</div>
        </section>
        ${renderOnlineFriends()}
        ${renderMiniPlayer()}
      </aside>
      <section class="glass-card conversation" aria-label="Переписка с ${escapeHTML(chatTitle(chat))}">
        <header class="chat-header"><button class="back-button" data-action="back-to-chats" aria-label="К списку диалогов">${icon('arrowLeft', 20)}</button>${avatar(person, '', chat.kind === 'dm' && person.online)}<div class="chat-header-copy"><div class="chat-header-title">${escapeHTML(chatTitle(chat))}<span class="e2ee-pill" title="${state.cryptoEnabled ? 'Демо: сообщения шифруются AES-GCM на устройстве перед сохранением в localStorage' : 'Web Crypto недоступен в этом контексте'}">${icon('lock', 12)} ${state.cryptoEnabled ? 'Сквозное шифрование' : 'Шифрование недоступно'}</span></div><div class="chat-header-status"><i class="online-dot-text"></i>${escapeHTML(status)}</div></div>
          <div class="chat-header-actions"><button class="round-icon" data-action="call" data-person-id="${chat.kind === 'dm' ? chat.personId : (chat.members?.[0] || 'katya')}" aria-label="Позвонить">${icon('phone', 19)}</button><button class="round-icon" data-action="video-call" data-person-id="${chat.kind === 'dm' ? chat.personId : (chat.members?.[0] || 'katya')}" aria-label="Видеозвонок">${icon('video', 19)}</button><button class="round-icon" data-action="more-chat" aria-label="Параметры диалога">${icon('more', 19)}</button></div>
        </header>
        <div class="messages" id="messages">${renderMessages(chat, messages)}${typing ? `<div class="typing-indicator">${escapeHTML(chat.kind === 'dm' ? person.name.split(' ')[0] : 'Кто-то')} печатает <i></i><i></i><i></i></div>` : ''}</div>
        <div class="chat-composer-wrap">
          ${state.recording ? `<div class="recording-banner"><i class="recording-indicator"></i><span>Идёт запись · ${recordingTime()}</span><span class="muted">нажмите на микрофон, чтобы отправить</span></div>` : ''}
          <form class="composer" data-form="chat-message">
            <button class="composer-plus" type="button" data-action="toggle-attach" aria-label="Прикрепить">${icon('plus', 25)}</button>
            <textarea class="composer-input" rows="1" placeholder="Написать в Пульс..." data-focus="chat-draft" aria-label="Текст сообщения">${escapeHTML(state.chatDraft)}</textarea>
            <button class="composer-action" type="button" data-action="toggle-emoji" aria-label="Эмодзи">${icon('smile', 21)}</button>
            <button class="composer-action ${state.recording ? 'recording' : ''}" type="button" data-action="toggle-recording" aria-label="${state.recording ? 'Отправить запись' : 'Записать голосовое сообщение'}">${icon('mic', 21)}</button>
            <button class="composer-send" type="submit" aria-label="Отправить сообщение">${icon('send', 21)}</button>
          </form>
          ${state.attachMenuOpen ? `<div class="attach-menu"><button data-action="attach-chat-photo">${icon('image', 17)} Фото и изображение</button><button data-action="attach-chat-track">${icon('music', 17)} Поделиться треком</button></div>` : ''}
          ${state.emojiMenuOpen ? `<div class="emoji-menu">${['🙂','😍','✨','💛','☕','🌅','😂','👏','🥰','👍','🎵','🌿','😌','🤍','🎉','🙌','😎','🙏','🫶','❤️','🥹','😄','💫','👋','🍓','🌸','🚶','💬'].map((emoji) => `<button type="button" data-action="insert-emoji" data-emoji="${emoji}">${emoji}</button>`).join('')}</div>` : ''}
        </div>
      </section>
    </div>`;
  }
  function renderMessages(chat, messages) {
    if (!messages.length) return `<div class="encryption-note">${icon(state.cryptoEnabled ? 'lock' : 'shield', 12)} ${state.cryptoEnabled ? 'Сообщения шифруются AES-GCM и хранятся на этом устройстве' : 'Web Crypto появится в защищённом контексте'}</div><div class="empty-state">Здесь пока тихо. Напишите первым — друзья уже рядом 🙂</div>`;
    let lastSpeaker = '';
    const html = messages.map((message) => {
      const outgoing = message.from === 'me';
      const senderId = outgoing ? 'me' : (message.senderId || chat.personId || 'alex');
      const sender = personById(senderId);
      const showAvatar = !outgoing && lastSpeaker !== senderId;
      lastSpeaker = outgoing ? '' : senderId;
      let body = '';
      if (message.type === 'image') {
        body = `<div class="message-bubble message-image">${message.image ? `<img src="${safeImage(message.image)}" alt="Изображение в переписке" loading="lazy">` : ''}${message.text ? `<div class="message-image-caption">${escapeHTML(message.text)}</div>` : ''}</div>`;
      } else if (message.type === 'voice') {
        const bars = Array.from({ length: 34 }, (_, index) => {
          const height = 6 + ((index * 17 + String(message.id).length * 7 + (index % 5) * 11) % 22);
          return `<i style="height:${height}px"></i>`;
        }).join('');
        body = `<div class="message-bubble message-voice"><button class="voice-play" data-action="play-voice" data-message-id="${escapeHTML(message.id)}" aria-label="Прослушать голосовое">${icon(state.playingVoiceId === message.id ? 'pause' : 'play', 17)}</button><div class="voice-wave ${state.playingVoiceId === message.id ? 'playing' : ''}" data-action="play-voice" data-message-id="${escapeHTML(message.id)}">${bars}</div><span class="voice-duration">${formatDuration(message.duration || 0)}</span>${message.audioData ? `<audio class="voice-audio" preload="none" src="${escapeHTML(message.audioData)}"></audio>` : ''}</div>`;
      } else if (message.type === 'track') {
        const track = trackById(message.trackId);
        body = `<div class="message-bubble message-track"><span class="track-mini-art"><img src="${safeImage(track.cover)}" style="filter:hue-rotate(${escapeHTML(track.hue)})" alt=""></span><span class="track-mini-copy"><strong>${escapeHTML(track.artist)} — ${escapeHTML(track.title)}</strong><span>Поделились треком · ${formatDuration(track.duration)}</span></span><button class="track-mini-play" data-action="play-track" data-track-id="${track.id}" aria-label="Слушать трек">${icon('play', 17)}</button></div>`;
      } else {
        body = `<div class="message-bubble">${escapeHTML(message.text || '')}</div>`;
      }
      const meta = `<div class="message-meta"><time>${escapeHTML(message.time || '')}</time>${outgoing ? `<span class="message-ticks">${icon('doubleCheck', 13)}</span>` : ''}</div>`;
      return `<div class="message-row ${outgoing ? 'outgoing' : 'incoming'}"><span class="message-avatar ${showAvatar ? '' : 'spacer'}">${!outgoing && showAvatar ? avatar(sender, 'tiny-avatar') : ''}</span><span class="message-stack">${body}${meta}</span></div>`;
    }).join('');
    const day = `<div class="encryption-note" title="${state.cryptoEnabled ? 'Сообщения шифруются AES-GCM на этом устройстве перед записью в localStorage' : 'Безопасный контекст HTTPS нужен для Web Crypto'}">${icon(state.cryptoEnabled ? 'lock' : 'shield', 12)} ${state.cryptoEnabled ? 'Сообщения защищены · ключ хранится на устройстве' : 'Шифрование появится в защищённом контексте'}</div><div class="day-divider"><span>Сегодня</span></div>`;
    return day + html;
  }
  function recordingTime() {
    if (!state.recording) return '0:00';
    return formatDuration(Math.floor((Date.now() - state.recording.startedAt) / 1000));
  }

  function renderPostComposer() {
    const track = state.postDraftTrack ? trackById(state.postDraftTrack) : null;
    return `<section class="glass-card post-composer"><div class="post-composer-top">${avatar(ME, 'small', true)}<textarea class="post-compose-input" rows="2" placeholder="Что нового, Илья?" data-focus="post-draft">${escapeHTML(state.postDraft)}</textarea></div>
      ${state.postDraftImage ? `<div class="post-attachment-preview"><img src="${safeImage(state.postDraftImage)}" alt="Предпросмотр фото"><button class="modal-close" style="position:absolute;top:4px;right:4px;width:24px;height:24px" data-action="remove-post-image" aria-label="Убрать фото">${icon('close', 13)}</button></div>` : ''}
      ${track ? `<div class="post-track-attachment">${trackCover(track)}<div><strong>${escapeHTML(track.artist)} — ${escapeHTML(track.title)}</strong><span>Трек к публикации</span></div><button class="modal-close" data-action="remove-post-track" aria-label="Убрать трек">${icon('close', 14)}</button></div>` : ''}
      <div class="post-compose-footer"><div class="post-compose-tools"><button class="post-tool" data-action="attach-post-image">${icon('image', 16)} Фото</button><button class="post-tool" data-action="attach-post-track">${icon('music', 16)} Трек</button><span class="muted tiny">Делитесь моментами с близкими</span></div><button class="primary-button" data-action="publish-post">Опубликовать ${icon('send', 14)}</button></div></section>`;
  }
  function renderPost(post) {
    const author = personById(post.authorId);
    const comments = post.comments || [];
    const showComments = state.openCommentsId === post.id;
    const track = post.trackId ? trackById(post.trackId) : null;
    return `<article class="glass-card post-card">
      <div class="post-card-head">${avatar(author, '', author.online)}<div class="post-author-copy"><div class="post-author-name">${escapeHTML(author.name || ME.name)}</div><div class="post-author-meta">${escapeHTML(post.time || 'только что')} · <span title="Видно друзьям">${icon('users', 11)} друзья</span></div></div><button class="icon-button" data-action="post-more" aria-label="Дополнительно">${icon('moreVertical', 17)}</button></div>
      ${post.text ? `<div class="post-copy">${escapeHTML(post.text)}</div>` : ''}${post.image ? `<img class="post-image" src="${safeImage(post.image)}" alt="Фото в публикации" loading="lazy">` : ''}
      ${track ? `<div class="post-track-attachment">${trackCover(track)}<div><strong>${escapeHTML(track.artist)} — ${escapeHTML(track.title)}</strong><span>В подборке ${escapeHTML(author.name.split(' ')[0])}</span></div><button class="track-mini-play" data-action="play-track" data-track-id="${track.id}" aria-label="Слушать">${icon('play', 18)}</button></div>` : ''}
      <div class="post-actions"><button class="post-action ${post.liked ? 'liked' : ''}" data-action="like-post" data-post-id="${escapeHTML(post.id)}">${icon('heart', 16)} ${Number(post.likes) || 0}</button><button class="post-action" data-action="toggle-comments" data-post-id="${escapeHTML(post.id)}">${icon('comment', 16)} ${comments.length || 'Комментарий'}</button><button class="post-action share" data-action="share-post" data-post-id="${escapeHTML(post.id)}">${icon('share', 15)} Поделиться</button></div>
      ${showComments ? `<div class="post-comment-list">${comments.map((comment) => { const commenter = personById(comment.authorId); return `<div class="post-comment">${avatar(commenter, 'tiny-avatar')}<span><strong>${escapeHTML(commenter.name)}</strong>${escapeHTML(comment.text)}</span></div>`; }).join('') || '<span class="muted tiny">Пока нет комментариев — начните разговор.</span>'}<form class="post-comment-form" data-form="post-comment" data-post-id="${escapeHTML(post.id)}">${avatar(ME, 'tiny-avatar')}<input name="comment" placeholder="Напишите комментарий..." required maxlength="280" aria-label="Комментарий"><button type="submit" aria-label="Отправить комментарий">${icon('send', 15)}</button></form></div>` : ''}
    </article>`;
  }
  function renderFeed() {
    const query = normalized(state.globalSearch);
    const filtered = posts.filter((post) => {
      const author = personById(post.authorId);
      return !query || normalized(`${post.text || ''} ${author.name} ${post.trackId ? trackById(post.trackId).title : ''}`).includes(query);
    });
    const listening = ['katya', 'lena', 'sergey'].map((id) => personById(id));
    return `<div class="page-header-row"><div><h1 class="page-title">Лента</h1><p class="page-subtitle">Моменты, которыми делятся ваши люди</p></div><button class="secondary-button" data-action="feed-filter">${icon('users', 15)} Только близкие</button></div>
      <div class="feed-layout"><section class="feed-main">${renderPostComposer()}${filtered.length ? filtered.map(renderPost).join('') : '<div class="empty-state">Ничего не найдено. Попробуйте другой запрос.</div>'}</section>
        <aside class="feed-aside"><section class="glass-card aside-card"><div class="section-heading"><h2 class="section-title">Слушают друзья</h2><button class="text-button" data-tab="music">Все</button></div>${listening.map((person, index) => { const track = TRACKS[(index + 1) % TRACKS.length]; return `<div class="listen-friend">${avatar(person, '', person.online)}<div class="listen-friend-copy"><strong>${escapeHTML(person.name.split(' ')[0])} ${index === 0 ? '· сейчас' : ''}</strong><span><span class="music-note">♫</span> ${escapeHTML(track.artist)} — ${escapeHTML(track.title)}</span></div><button class="round-icon" style="width:31px;height:31px" data-action="play-track" data-track-id="${track.id}" aria-label="Слушать ${escapeHTML(track.title)}">${icon('play', 14)}</button></div>`; }).join('')}</section>
        <section class="glass-card aside-card aside-music-card"><div class="section-heading"><h2 class="section-title">Сейчас играет</h2><button class="text-button" data-tab="music">Музыка</button></div><div class="aside-mini-track">${trackCover(trackById(state.player.trackId))}<div class="aside-mini-track-copy"><strong>${escapeHTML(trackById(state.player.trackId).title)}</strong><span>${escapeHTML(trackById(state.player.trackId).artist)}</span></div><button class="round-icon" data-action="toggle-play" aria-label="${state.player.playing ? 'Пауза' : 'Играть'}">${icon(state.player.playing ? 'pause' : 'play', 15)}</button></div><div class="mini-progress-row" style="margin:12px 0 0"><span data-player-time="current">${formatDuration(state.player.progress)}</span><div class="progress-line" data-seek="mini"><span data-player-progress style="width:${Math.min(100, state.player.progress / trackById(state.player.trackId).duration * 100)}%"></span></div><span data-player-time="total">${formatDuration(trackById(state.player.trackId).duration)}</span></div></section>
        <section class="glass-card aside-card"><div class="section-heading"><h2 class="section-title">Ваш круг</h2>${icon('spark', 17)}</div><p class="muted tiny" style="line-height:1.55;margin:11px 0 13px">В Пульсе рядом те, с кем хочется делиться важным и обычным.</p><button class="secondary-button" style="width:100%" data-tab="friends">${icon('users', 15)} Посмотреть друзей</button></section></aside></div>`;
  }

  function renderFriendCard(person, request = false) {
    const online = !!person.online;
    const activity = person.activity || 'Новый друг в Пульсе';
    return `<article class="glass-card friend-card ${request ? 'request-card' : ''}"><div class="friend-card-top">${avatar(person, '', online)}<div class="friend-card-copy"><div class="friend-card-name">${escapeHTML(person.name)}</div><div class="friend-card-status ${activity.includes('слушает') || activity.includes('—') ? 'music-status' : ''}"><i class="status-dot"></i>${escapeHTML(request ? (online ? 'в сети' : 'недавно присоединился') : (activity.includes('—') ? `слушает ${activity.split('—').slice(1).join('—').trim()}` : person.status || (online ? 'в сети' : 'был(а) недавно')))}</div></div></div>
      <div class="friend-card-location">${request ? `${person.mutual || 2} общих друга · ${escapeHTML(person.location || 'Россия')}` : `${icon('pin', 12)} ${escapeHTML(person.location || 'Рядом с вами')}`}</div>
      <div class="friend-card-actions">${request ? `<button class="primary-button" data-action="accept-request" data-person-id="${person.id}">${icon('check', 14)} Принять</button><button class="secondary-button" data-action="decline-request" data-person-id="${person.id}">Не сейчас</button>` : `<button class="secondary-button" data-action="write-friend" data-person-id="${person.id}">${icon('message', 14)} Написать</button><button class="quiet-button" data-action="call" data-person-id="${person.id}">${icon('phone', 14)} Позвонить</button>`}</div></article>`;
  }
  function renderFriendsGrid() {
    const query = normalized(`${state.friendSearch} ${state.globalSearch}`);
    let list;
    if (state.friendsFilter === 'requests') list = requests;
    else list = people.filter((person) => state.friendsFilter === 'online' ? person.online : state.friendsFilter === 'close' ? person.close : true);
    list = list.filter((person) => !query || normalized(`${person.name} ${person.location || ''} ${person.status || ''} ${person.activity || ''}`).includes(query));
    if (!list.length) return `<div class="empty-state">${state.friendsFilter === 'requests' ? 'Новых заявок пока нет — всё спокойно 🙂' : 'Никого не нашли. Попробуйте изменить запрос.'}</div>`;
    return list.map((person) => renderFriendCard(person, state.friendsFilter === 'requests')).join('');
  }
  function renderFriends() {
    const filters = [['all', 'Все друзья'], ['online', 'Онлайн'], ['close', 'Близкие'], ['requests', `Заявки${requests.length ? ` · ${requests.length}` : ''}`]];
    return `<div class="page-header-row"><div><h1 class="page-title">Друзья</h1><p class="page-subtitle">${people.length} близких людей — всегда на связи</p></div><button class="primary-button" data-action="new-chat">${icon('plus', 16)} Найти друзей</button></div>
      <div class="friends-toolbar"><div class="friends-filters">${filters.map(([id, label]) => `<button class="filter-chip ${state.friendsFilter === id ? 'active' : ''}" data-action="friend-filter" data-value="${id}">${label}</button>`).join('')}</div><label class="page-search">${icon('search', 16)}<input type="search" placeholder="Поиск друзей..." value="${escapeHTML(state.friendSearch)}" data-focus="friend-search"></label></div>
      <div class="friends-grid" id="friends-grid">${renderFriendsGrid()}</div>`;
  }

  function renderMusicWave() {
    const track = trackById(state.player.trackId);
    const active = Math.floor(Math.min(1, state.player.progress / track.duration) * 42);
    return Array.from({ length: 42 }, (_, i) => {
      const height = 10 + ((i * 13 + (i % 7) * 17 + 5) % 36);
      return `<i class="${i <= active ? 'active' : ''}" style="--h:${height}px"></i>`;
    }).join('');
  }
  function renderMusic() {
    const track = trackById(state.player.trackId);
    const progress = Math.min(100, (state.player.progress / track.duration) * 100);
    const query = normalized(state.globalSearch);
    const filtered = TRACKS.filter((item) => !query || normalized(`${item.title} ${item.artist}`).includes(query));
    return `<div class="page-header-row"><div><h1 class="page-title">Музыка</h1><p class="page-subtitle">Плейлисты, которые звучат по-настоящему</p></div><button class="secondary-button" data-action="show-toast" data-message="Плейлист друзей обновлён">${icon('spark', 15)} Подборка для вас</button></div>
      <div class="music-page-grid"><section class="music-main"><div class="glass-card now-playing-card"><div class="now-playing-cover"><img src="${safeImage(track.cover)}" alt="Обложка ${escapeHTML(track.artist)} — ${escapeHTML(track.title)}" style="filter:hue-rotate(${escapeHTML(track.hue)}) saturate(.85)"></div><div class="now-playing-info"><span class="eyebrow">Сейчас звучит</span><h1>${escapeHTML(track.title)}</h1><div class="artist">${escapeHTML(track.artist)} <span class="muted">· ${escapeHTML(track.year)}</span></div><div class="now-playing-meta">${icon('headphones', 14)}<span>В вашей коллекции</span><span>·</span><span>Хороший выбор</span></div><div class="music-wave-progress" data-seek="hero" aria-label="Перемотка трека">${renderMusicWave()}</div><div class="music-timeline"><span data-player-time="current">${formatDuration(state.player.progress)}</span><span data-player-time="total">${formatDuration(track.duration)}</span></div><div class="music-player-controls"><button class="control-button" data-action="previous-track" aria-label="Предыдущий">${icon('prev', 18)}</button><button class="play-control" data-action="toggle-play" aria-label="${state.player.playing ? 'Пауза' : 'Воспроизвести'}">${icon(state.player.playing ? 'pause' : 'play', 19)}</button><button class="control-button" data-action="next-track" aria-label="Следующий">${icon('next', 18)}</button><button class="like-track ${state.favoriteTracks.includes(track.id) ? 'liked' : ''}" data-action="favorite-track" data-track-id="${track.id}" aria-label="Избранное">${icon('heart', 19)}</button></div></div></div>
        <section class="glass-card tracklist-card"><div class="tracklist-head"><h2 class="section-title">Ваша музыка</h2><span class="muted tiny">${filtered.length} треков</span></div>${filtered.map((item, index) => `<div class="track-row ${item.id === track.id ? 'active' : ''}" data-action="play-track" data-track-id="${item.id}"><span class="track-number">${item.id === track.id && state.player.playing ? icon('sound', 15) : String(index + 1).padStart(2, '0')}</span><span class="track-row-cover"><img src="${safeImage(item.cover)}" style="filter:hue-rotate(${escapeHTML(item.hue)})" alt=""></span><span class="track-row-copy"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.artist)} · ${escapeHTML(item.year)}</span></span><span class="track-row-duration">${formatDuration(item.duration)}</span><button class="track-play-button track-row-play" data-action="play-track" data-track-id="${item.id}" aria-label="Воспроизвести ${escapeHTML(item.title)}">${icon(item.id === track.id && state.player.playing ? 'pause' : 'play', 15)}</button><button class="like-track ${state.favoriteTracks.includes(item.id) ? 'liked' : ''}" data-action="favorite-track" data-track-id="${item.id}" aria-label="В избранное">${icon('heart', 16)}</button></div>`).join('') || '<div class="empty-state">Треки не найдены.</div>'}</section></section>
        <aside class="music-aside"><section class="glass-card aside-card"><div class="section-heading"><h2 class="section-title">Музыка друзей</h2><button class="text-button" data-tab="friends">В друзья</button></div>${['katya', 'vika', 'lena', 'sergey'].map((id, index) => { const person = personById(id), friendTrack = TRACKS[(index + 1) % TRACKS.length]; return `<div class="friend-music-item">${avatar(person, '', person.online)}<div class="friend-music-copy"><strong>${escapeHTML(person.name.split(' ')[0])} ${person.online ? '<span class="music-note">· в сети</span>' : ''}</strong><span>${escapeHTML(friendTrack.artist)} — ${escapeHTML(friendTrack.title)}</span></div><button class="round-icon" style="width:30px;height:30px" data-action="play-track" data-track-id="${friendTrack.id}" aria-label="Слушать">${icon('play', 13)}</button></div>`; }).join('')}</section>
          <section class="glass-card aside-card"><div class="section-heading"><h2 class="section-title">Избранное</h2>${icon('heart', 16)}</div><p class="muted tiny" style="line-height:1.55;margin:10px 0 12px">Треки, которые хочется оставить рядом. Список синхронизируется с мини-плеером.</p><div class="chip-row">${state.favoriteTracks.map((id) => { const fav = trackById(id); return `<button class="filter-chip active" data-action="play-track" data-track-id="${id}">${escapeHTML(fav.title)}</button>`; }).join('') || '<span class="muted tiny">Пока пусто</span>'}</div></section></aside></div>`;
  }

  function allClips() { return state.uploadedClip ? [state.uploadedClip, ...clipCatalog] : clipCatalog; }
  function currentClip() { const list = allClips(); return list[((state.currentClipIndex % list.length) + list.length) % list.length]; }
  function renderClips() {
    const clip = currentClip();
    const author = clip.authorId === 'me' ? ME : personById(clip.authorId);
    const comments = state.clips.comments[clip.id] || clip.comments || [];
    const liked = !!state.clips.liked[clip.id];
    const list = allClips();
    const clipMedia = clip.src?.startsWith('blob:')
      ? `<video class="uploaded-clip-video" src="${safeImage(clip.src)}" ${state.clipPlaying ? 'autoplay' : ''} muted loop playsinline controls></video>`
      : `<img src="${safeImage(clip.src)}" alt="Клип: ${escapeHTML(clip.title)}">`;
    return `<div class="clips-heading"><div><h1 class="page-title">Клипы</h1><p class="page-subtitle">Маленькие моменты — большая жизнь</p></div><button class="primary-button" data-action="upload-clip">${icon('upload', 16)} Загрузить свой клип</button></div>
      <div class="clips-layout"><section class="glass-card clip-card"><div class="clip-frame ${state.clipPlaying ? 'clip-playing' : ''}">${clipMedia}<div class="clip-overlay-top"><span class="clip-tag">${icon('spark', 12)} Пульс дня</span><span class="clip-tag">${icon('wifi', 12)} ${clip.duration || '0:18'}</span></div><button class="clip-center-play" data-action="clip-play" aria-label="${state.clipPlaying ? 'Пауза' : 'Воспроизвести'}">${icon(state.clipPlaying ? 'pause' : 'play', 25)}</button><div class="clip-bottom-overlay"><strong>${escapeHTML(author.name)}</strong><span>${escapeHTML(clip.title)}</span></div><div class="clip-progress"><span></span></div></div><div class="clip-switcher"><button data-action="clip-prev" aria-label="Предыдущий клип">${icon('chevronLeft', 17)}</button><div class="clip-dots">${list.map((item, index) => `<button class="${index === state.currentClipIndex ? 'active' : ''}" data-action="clip-index" data-index="${index}" aria-label="Клип ${index + 1}"></button>`).join('')}</div><button data-action="clip-next" aria-label="Следующий клип">${icon('chevronRight', 17)}</button></div></section>
      <section class="glass-card clip-details"><div class="clip-author">${avatar(author, '', author.online)}<div class="clip-author-copy"><strong>${escapeHTML(author.name)}</strong><span>${clip.authorId === 'me' ? 'ваш клип · только что' : 'вчера · рядом с вами'}</span></div><button class="round-icon" data-action="clip-more" aria-label="Дополнительно">${icon('moreVertical', 17)}</button></div><h2 class="clip-title">${escapeHTML(clip.title)}</h2><p class="clip-caption">${escapeHTML(clip.caption)}</p><div class="clip-tags">${(clip.tags || []).map((tag) => `<span>${escapeHTML(tag)}</span>`).join('')}</div><div class="clip-actions"><button class="clip-action ${liked ? 'liked' : ''}" data-action="clip-like" data-clip-id="${escapeHTML(clip.id)}">${icon('heart', 15)} ${Number(clip.likes || 0) + (liked ? 1 : 0)}</button><button class="clip-action" data-action="clip-comments">${icon('comment', 15)} ${comments.length} комментария</button><button class="clip-action" data-action="share-clip">${icon('share', 14)} Поделиться</button></div><div class="clip-comments-title">Комментарии <span class="muted">${comments.length}</span></div><div class="clip-comments">${state.clipCommentsOpen ? (comments.map((comment) => { const commenter = personById(comment.authorId); return `<div class="clip-comment">${avatar(commenter, 'tiny-avatar')}<span><strong>${escapeHTML(commenter.name.split(' ')[0])}</strong>${escapeHTML(comment.text)}</span></div>`; }).join('') || '<span class="muted tiny">Станьте первым, кто оставит комментарий.</span>') : '<span class="muted tiny">Нажмите «Комментарии», чтобы открыть обсуждение.</span>'}</div><form class="clip-comment-form" data-form="clip-comment" data-clip-id="${escapeHTML(clip.id)}"><input name="comment" placeholder="Написать комментарий..." maxlength="280" required aria-label="Комментарий к клипу"><button type="submit" aria-label="Отправить">${icon('send', 15)}</button></form></section></div>`;
  }

  function renderProfile() {
    const myPosts = posts.filter((post) => post.authorId === 'me');
    const query = normalized(state.globalSearch);
    const visiblePosts = myPosts.filter((post) => !query || normalized(post.text || '').includes(query));
    const trackCount = state.favoriteTracks.length;
    return `<div class="profile-page"><section class="glass-card profile-hero"><div class="profile-cover"><img src="assets/lake-sunset.svg" alt="Вечерний пейзаж на обложке"><span class="profile-cover-badge">${icon('image', 13)} Обложка профиля</span></div><div class="profile-main-info">${avatar(ME, 'xlarge', true)}<div class="profile-name-block"><h1>${escapeHTML(ME.name)}</h1><div class="profile-status"><i class="status-dot"></i>${escapeHTML(state.profile.status)}</div></div><div class="profile-actions"><button class="secondary-button" data-action="edit-status">${icon('edit', 14)} Изменить статус</button><button class="primary-button" data-action="profile-share">${icon('share', 14)} Поделиться</button></div></div><div class="profile-stats"><div class="profile-stat"><strong>${people.length}</strong>друзей</div><div class="profile-stat"><strong>24</strong>фото</div><div class="profile-stat"><strong>${trackCount}</strong>в избранном</div><div class="profile-stat"><strong>${myPosts.length + 8}</strong>записей</div></div></section>
      <div class="profile-layout"><aside class="profile-sidebar"><section class="glass-card profile-about"><div class="section-heading"><h2 class="section-title">О себе</h2>${icon('spark', 15)}</div><p>Собираю хорошие моменты, музыку в дорогу и людей, с которыми можно быть собой.</p><div class="profile-about-line">${icon('pin', 14)}${escapeHTML(state.profile.city)}</div><div class="profile-about-line">${icon('calendar', 14)}День рождения · ${escapeHTML(state.profile.birthday)}</div><div class="profile-about-line">${icon('music', 14)}Сейчас в наушниках · ${escapeHTML(trackById(state.player.trackId).artist)}</div></section>
        <section class="glass-card gallery-card"><div class="section-heading"><h2 class="section-title">Фотографии</h2><button class="text-button" data-action="show-toast" data-message="Открыта вся галерея">Все 24</button></div><div class="gallery-grid"><button class="gallery-tile" data-action="preview-photo" data-src="assets/lake-sunset.svg" aria-label="Открыть фото у озера"><img src="assets/lake-sunset.svg" alt="Озеро на закате" loading="lazy"></button><button class="gallery-tile" data-action="preview-photo" data-src="assets/city-evening.svg" aria-label="Открыть фото города"><img src="assets/city-evening.svg" alt="Вечерний город" loading="lazy"></button><button class="gallery-tile" data-action="preview-photo" data-src="assets/cafe-window.svg" aria-label="Открыть фото кафе"><img src="assets/cafe-window.svg" alt="Уютное кафе" loading="lazy"></button></div></section></aside>
        <section class="profile-wall"><div class="profile-wall-heading"><h2>Личная стена</h2><span class="muted tiny">Записи друзей и ваши моменты</span></div>${renderPostComposer()}${visiblePosts.map(renderPost).join('') || '<div class="empty-state">Пока нет ваших записей. Поделитесь чем-нибудь хорошим.</div>'}</section></div></div>`;
  }

  function renderWorkspace() {
    switch (state.tab) {
      case 'feed': return renderFeed();
      case 'friends': return renderFriends();
      case 'music': return renderMusic();
      case 'clips': return renderClips();
      case 'profile': return renderProfile();
      case 'chats': default: return renderChatView();
    }
  }

  function renderModal() {
    if (!state.modal) return '';
    const modal = state.modal;
    if (modal.type === 'call') {
      const person = personById(modal.personId) || people[0];
      return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-heading"><div><h2 id="modal-title">${modal.video ? 'Видеозвонок' : 'Голосовой вызов'}</h2><p>Демо-звонок · ${escapeHTML(person.name)}</p></div><button class="modal-close" data-action="end-call" aria-label="Закрыть">${icon('close', 16)}</button></div><div class="call-visual">${avatar(person, 'large', person.online)}<h3 style="margin:12px 0 4px;font-size:16px">${escapeHTML(person.name)}</h3><span class="call-status">${escapeHTML(state.callStatus || 'Вызов...')}</span><div class="call-wave">${Array.from({ length: 19 }, (_, i) => `<i style="--h:${8 + ((i * 7) % 28)}px"></i>`).join('')}</div><span class="muted tiny">В реальном приложении звонок подключается через WebRTC.</span><div class="call-actions"><button data-action="toggle-mute" aria-label="${modal.muted ? 'Включить микрофон' : 'Выключить микрофон'}">${icon(modal.muted ? 'volumeOff' : 'mic', 19)}</button>${modal.video ? `<button data-action="toggle-camera" aria-label="Камера">${icon('video', 19)}</button>` : ''}<button class="end-call" data-action="end-call" aria-label="Завершить звонок">${icon('phone', 20)}</button></div></div></section></div>`;
    }
    if (modal.type === 'new-chat') {
      const query = normalized(modal.query || '');
      const list = people.filter((person) => !query || normalized(person.name).includes(query));
      return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-heading"><div><h2 id="modal-title">Новый диалог</h2><p>Выберите друга, чтобы начать разговор</p></div><button class="modal-close" data-action="close-modal" aria-label="Закрыть">${icon('close', 16)}</button></div><label class="page-search" style="width:100%;margin-bottom:12px">${icon('search', 16)}<input type="search" placeholder="Имя друга..." value="${escapeHTML(modal.query || '')}" data-focus="modal-search"></label><div class="modal-contact-list">${list.map((person) => `<button class="modal-contact" data-action="start-chat" data-person-id="${person.id}">${avatar(person, 'small', person.online)}<span>${escapeHTML(person.name)}<small>${escapeHTML(person.status || (person.online ? 'в сети' : 'был(а) недавно'))}</small></span>${icon('chevronRight', 16)}</button>`).join('') || '<div class="empty-state">Друзья не найдены.</div>'}</div></section></div>`;
    }
    if (modal.type === 'select-track') {
      return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-heading"><div><h2 id="modal-title">Выберите трек</h2><p>${modal.destination === 'post' ? 'Добавим его к вашей записи' : 'Поделитесь песней в переписке'}</p></div><button class="modal-close" data-action="close-modal" aria-label="Закрыть">${icon('close', 16)}</button></div><div class="modal-contact-list">${TRACKS.map((track) => `<button class="modal-contact" data-action="select-track" data-track-id="${track.id}">${trackCover(track)}<span>${escapeHTML(track.title)}<small>${escapeHTML(track.artist)} · ${formatDuration(track.duration)}</small></span>${icon('chevronRight', 16)}</button>`).join('')}</div></section></div>`;
    }
    if (modal.type === 'share-post') {
      const post = posts.find((item) => item.id === modal.postId);
      return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-heading"><div><h2 id="modal-title">Поделиться с друзьями</h2><p>Отправим публикацию в выбранный диалог</p></div><button class="modal-close" data-action="close-modal" aria-label="Закрыть">${icon('close', 16)}</button></div><div class="share-list">${chats.map((chat) => `<button class="modal-contact" data-action="share-post-to-chat" data-chat-id="${escapeHTML(chat.id)}" data-post-id="${escapeHTML(post?.id || '')}">${avatar(chatPerson(chat), 'small', chat.kind === 'dm' && chatPerson(chat).online)}<span>${escapeHTML(chatTitle(chat))}<small>${escapeHTML(chat.preview || 'Начать разговор')}</small></span>${icon('send', 15)}</button>`).join('')}</div></section></div>`;
    }
    if (modal.type === 'edit-status') {
      return `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-heading"><div><h2 id="modal-title">Ваш статус</h2><p>Коротко расскажите друзьям, что у вас на душе</p></div><button class="modal-close" data-action="close-modal" aria-label="Закрыть">${icon('close', 16)}</button></div><form class="modal-form" data-form="edit-status"><label><span class="modal-label">Статус</span><input class="modal-input" name="status" value="${escapeHTML(state.profile.status)}" maxlength="80" data-focus="status-draft"></label><div class="modal-actions"><button class="secondary-button" type="button" data-action="close-modal">Отмена</button><button class="primary-button" type="submit">Сохранить</button></div></form></section></div>`;
    }
    if (modal.type === 'image') {
      return `<div class="modal-backdrop" data-action="close-modal"><section class="modal-card wide" role="dialog" aria-modal="true"><div class="modal-heading"><div><h2>Фото</h2><p>Момент, которым поделились близкие</p></div><button class="modal-close" data-action="close-modal" aria-label="Закрыть">${icon('close', 16)}</button></div><img src="${safeImage(modal.src)}" alt="Фото" style="width:100%;max-height:65vh;object-fit:contain;border-radius:12px"></section></div>`;
    }
    return '';
  }

  function renderApp(preserveFocus = false) {
    let focusKey = null, selection = null;
    if (preserveFocus && document.activeElement?.dataset?.focus) {
      focusKey = document.activeElement.dataset.focus;
      try { selection = [document.activeElement.selectionStart, document.activeElement.selectionEnd]; } catch { selection = null; }
    }
    root.innerHTML = renderHeader();
    if (focusKey) {
      const target = $(`[data-focus="${CSS.escape(focusKey)}"]`, root);
      if (target) {
        target.focus({ preventScroll: true });
        if (selection && typeof target.setSelectionRange === 'function') { try { target.setSelectionRange(...selection); } catch { /* input type search does not support selection */ } }
      }
    }
    if (state.tab === 'chats') requestAnimationFrame(scrollMessagesToBottom);
  }
  function renderWorkspaceOnly() {
    const workspace = $('#workspace', root);
    if (!workspace) return;
    workspace.innerHTML = renderWorkspace();
    if (state.tab === 'chats') requestAnimationFrame(scrollMessagesToBottom);
  }
  function scrollMessagesToBottom() {
    const messages = $('#messages', root);
    if (messages) messages.scrollTop = messages.scrollHeight;
  }

  let toastTimeout;
  function showToast(message) {
    const layer = $('#toast-layer', root);
    if (!layer) return;
    layer.innerHTML = `<div class="toast">${icon('check', 16)}<span>${escapeHTML(message)}</span></div>`;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { if (layer) layer.innerHTML = ''; }, 3000);
  }

  // Chat actions and bot replies.
  function updateChatPreview(chatId, message) {
    const chat = getChat(chatId);
    if (!chat) return;
    chat.preview = previewForMessage(message);
    chat.time = message.time || nowTime();
    if (chatId !== state.activeChat || state.tab !== 'chats') chat.unread = Math.min(99, (Number(chat.unread) || 0) + 1);
    else chat.unread = 0;
    saveChatMeta();
  }
  function addMessage(chatId, message, notify = false) {
    if (!Array.isArray(state.messagesByChat[chatId])) state.messagesByChat[chatId] = [];
    state.messagesByChat[chatId].push(message);
    updateChatPreview(chatId, message);
    persistMessages();
    if (notify && chatId !== state.activeChat) showToast(`Новое сообщение в диалоге «${chatTitle(getChat(chatId))}»`);
  }
  function sendMessage(text = '', extra = {}) {
    const chat = getChat();
    const message = { id: uid('msg'), from: 'me', senderId: 'me', type: extra.type || 'text', text: String(text || '').trim(), time: nowTime(), ...extra };
    if (message.type === 'text' && !message.text) return false;
    addMessage(chat.id, message);
    state.chatDraft = '';
    state.attachMenuOpen = false;
    state.emojiMenuOpen = false;
    renderApp(true);
    if (message.type === 'text' || message.type === 'image') scheduleBotReply(chat.id, message.text || '');
    return true;
  }
  function botReplyText(input = '') {
    const text = normalized(input);
    if (text.includes('красив') || text.includes('фото') || text.includes('мест')) return ['Да! Там особенно красиво ближе к закату 🌅', 'Я знал, что тебе понравится 🙂', 'Вживую ещё уютнее, обязательно съездим.'][Math.floor(Math.random() * 3)];
    if (text.includes('?') || text.includes('как дела')) return ['Всё хорошо, спасибо! А у тебя как? 🙂', 'Да, конечно! Сейчас всё расскажу.', 'Сейчас посмотрю и напишу чуть подробнее.'][Math.floor(Math.random() * 3)];
    if (text.includes('спасибо') || text.includes('благодар')) return ['Всегда пожалуйста 💛', 'Обращайся, для этого и нужны друзья!', 'Договорились, до встречи ✨'][Math.floor(Math.random() * 3)];
    return ['Звучит здорово! Давай так и сделаем 🙂', 'Точно, я тоже об этом думал.', 'Хорошо, договорились! Напишу чуть позже 💛', 'О, отличный план. Расскажу при встрече!', 'Да, я как раз собирался тебе написать 😊'][Math.floor(Math.random() * 5)];
  }
  function scheduleBotReply(chatId, input) {
    const chat = getChat(chatId);
    if (!chat) return;
    state.typingChatId = chatId;
    if (state.tab === 'chats' && state.activeChat === chatId) renderApp(true);
    const delay = 1250 + Math.floor(Math.random() * 1000);
    setTimeout(() => {
      const current = getChat(chatId);
      if (!current) return;
      const sender = current.kind === 'group' ? personById((current.members || ['katya'])[Math.floor(Math.random() * (current.members || ['katya']).length)]) : personById(current.personId);
      const response = { id: uid('reply'), from: 'them', senderId: sender.id, type: 'text', text: botReplyText(input), time: nowTime() };
      state.typingChatId = null;
      addMessage(chatId, response, true);
      if (state.tab === 'chats') renderApp(true);
      else showToast(`${sender.name.split(' ')[0]} ответил(а) вам`);
    }, delay);
  }

  function selectChat(chatId) {
    let chat = getChat(chatId);
    if (!chat) return;
    state.activeChat = chatId;
    state.tab = 'chats';
    state.mobileConversationOpen = true;
    state.chatDraft = '';
    chat.unread = 0;
    saveChatMeta(); saveSettings();
    renderApp();
  }
  function openChatWith(personId) {
    let chat = chats.find((item) => item.kind === 'dm' && item.personId === personId);
    const person = personById(personId);
    if (!person) return;
    if (!chat) {
      chat = { id: person.id, kind: 'dm', personId: person.id, preview: 'Новый диалог', time: 'сейчас', unread: 0 };
      chats.unshift(chat); state.messagesByChat[chat.id] = []; saveChatMeta(); persistMessages();
    }
    state.modal = null;
    selectChat(chat.id);
  }
  function setTab(tab) {
    state.tab = tab;
    state.notificationsOpen = false;
    state.modal = null;
    if (tab !== 'chats') state.mobileConversationOpen = false;
    saveSettings();
    renderApp();
  }
  function nextTrack(direction = 1) {
    const index = TRACKS.findIndex((item) => item.id === state.player.trackId);
    const next = TRACKS[(index + direction + TRACKS.length) % TRACKS.length];
    state.player.trackId = next.id;
    state.player.progress = 0;
    state.player.playing = true;
    saveJSON(LS.player, state.player);
    renderApp();
  }
  function playTrack(trackId) {
    const track = trackById(trackId);
    if (state.player.trackId === track.id) state.player.playing = !state.player.playing;
    else { state.player.trackId = track.id; state.player.progress = 0; state.player.playing = true; }
    saveJSON(LS.player, state.player);
    renderApp();
  }
  function togglePlay() {
    state.player.playing = !state.player.playing;
    if (state.player.progress >= trackById(state.player.trackId).duration) state.player.progress = 0;
    saveJSON(LS.player, state.player);
    renderApp();
  }
  function toggleFavorite(trackId) {
    state.favoriteTracks = state.favoriteTracks.includes(trackId) ? state.favoriteTracks.filter((id) => id !== trackId) : [trackId, ...state.favoriteTracks];
    state.favoriteTracks = [...new Set(state.favoriteTracks)];
    saveJSON(LS.favorites, state.favoriteTracks);
    renderApp(true);
  }
  function seekPlayer(clientX, element) {
    const rect = element.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    state.player.progress = Math.floor(trackById(state.player.trackId).duration * ratio);
    saveJSON(LS.player, state.player);
    updatePlayerUI();
  }
  function updatePlayerUI() {
    const track = trackById(state.player.trackId);
    const progress = Math.min(100, (state.player.progress / track.duration) * 100);
    $$('[data-player-progress]', root).forEach((element) => { element.style.width = `${progress}%`; });
    $$('[data-player-time="current"]', root).forEach((element) => { element.textContent = formatDuration(state.player.progress); });
    $$('[data-player-time="total"]', root).forEach((element) => { element.textContent = formatDuration(track.duration); });
    const wave = $('.music-wave-progress', root);
    if (wave) {
      const active = Math.floor((state.player.progress / track.duration) * 42);
      $$('i', wave).forEach((bar, index) => bar.classList.toggle('active', index <= active));
    }
  }
  let playerPersistCounter = 0;
  setInterval(() => {
    if (state.player.playing) {
      state.player.progress += 1;
      if (state.player.progress >= trackById(state.player.trackId).duration) nextTrack(1);
      else {
        updatePlayerUI();
        playerPersistCounter += 1;
        if (playerPersistCounter >= 8) { saveJSON(LS.player, state.player); playerPersistCounter = 0; }
      }
    }
    if (state.recording) {
      const timer = $('.recording-banner span', root);
      if (timer) timer.textContent = `Идёт запись · ${recordingTime()}`;
    }
  }, 1000);

  // Browser media: compressed image uploads and MediaRecorder with a local demo fallback.
  async function readDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  async function compressImage(file, maxEdge = 1280) {
    const original = await readDataURL(file);
    try {
      const image = new Image();
      image.src = original;
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
      const ratio = Math.min(1, maxEdge / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', .82);
    } catch { return original; }
  }
  async function onImageSelected(event, target) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const image = await compressImage(file);
      if (target === 'chat') sendMessage('', { type: 'image', image });
      else { state.postDraftImage = image; renderApp(true); }
    } catch { showToast('Не удалось прочитать это изображение. Попробуйте другой файл.'); }
  }

  async function startRecording() {
    if (state.recording) { stopRecording(); return; }
    const startSimulator = () => {
      state.recording = { mode: 'simulated', startedAt: Date.now() };
      renderApp(true);
      showToast('Идёт демо-запись — нажмите на микрофон, чтобы отправить');
    };
    if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        const chunks = [];
        const startedAt = Date.now();
        recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
        recorder.onstop = async () => {
          stream.getTracks().forEach((track) => track.stop());
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const audioData = await readDataURL(blob);
          const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          state.recording = null;
          sendMessage('', { type: 'voice', duration, audioData });
        };
        state.recording = { mode: 'media', startedAt, recorder, stream };
        recorder.start(); renderApp(true);
      } catch (error) {
        console.info('Микрофон недоступен; включён демо-режим.', error);
        startSimulator();
      }
    } else startSimulator();
  }
  function stopRecording() {
    if (!state.recording) return;
    if (state.recording.mode === 'media') {
      if (state.recording.recorder?.state !== 'inactive') state.recording.recorder.stop();
    } else {
      const duration = Math.max(1, Math.round((Date.now() - state.recording.startedAt) / 1000));
      state.recording = null;
      sendMessage('', { type: 'voice', duration, simulated: true });
    }
  }
  function playVoice(messageId) {
    const chat = getChat();
    const message = (state.messagesByChat[chat.id] || []).find((item) => item.id === messageId);
    if (!message) return;
    if (state.playingVoiceId === messageId) {
      if (state.audioElement) state.audioElement.pause();
      state.audioElement = null; state.playingVoiceId = null; clearTimeout(state.voiceTimer); renderApp(true); return;
    }
    if (state.audioElement) state.audioElement.pause();
    clearTimeout(state.voiceTimer);
    state.playingVoiceId = messageId;
    renderApp(true);
    if (message.audioData) {
      const audio = new Audio(message.audioData);
      state.audioElement = audio;
      audio.onended = () => { state.audioElement = null; state.playingVoiceId = null; renderApp(true); };
      audio.play().catch(() => showToast('Браузер не смог воспроизвести эту запись.'));
    } else {
      state.audioElement = null;
      const playbackSeconds = Math.min(Math.max(2, Number(message.duration) || 5), 8);
      state.voiceTimer = setTimeout(() => { state.playingVoiceId = null; renderApp(true); }, playbackSeconds * 1000);
    }
  }

  // Feed, friends, music, clips and profile state transitions.
  function publishPost() {
    const text = state.postDraft.trim();
    if (!text && !state.postDraftImage && !state.postDraftTrack) { showToast('Напишите пару слов или прикрепите момент'); return; }
    posts.unshift({ id: uid('post'), authorId: 'me', time: 'только что', text, image: state.postDraftImage || '', trackId: state.postDraftTrack || '', likes: 0, liked: false, comments: [] });
    savePosts();
    state.postDraft = ''; state.postDraftImage = ''; state.postDraftTrack = '';
    state.openCommentsId = null;
    showToast('Запись опубликована — друзья увидят её в ленте');
    renderApp();
  }
  function togglePostLike(postId) {
    const post = posts.find((item) => item.id === postId); if (!post) return;
    post.liked = !post.liked; post.likes = Math.max(0, Number(post.likes || 0) + (post.liked ? 1 : -1)); savePosts(); renderApp(true);
  }
  function addPostComment(postId, text) {
    const post = posts.find((item) => item.id === postId); if (!post || !text.trim()) return;
    post.comments = post.comments || []; post.comments.push({ authorId: 'me', text: text.trim() }); savePosts(); state.openCommentsId = postId; renderApp(true);
  }
  function sharePostToChat(postId, chatId) {
    const post = posts.find((item) => item.id === postId); if (!post) return;
    const chat = getChat(chatId); if (!chat) return;
    const author = personById(post.authorId);
    const image = post.image || '';
    const type = image ? 'image' : 'text';
    const text = `${author.name} поделился(ась) записью: ${post.text || 'Новый момент в Пульсе'}`;
    const message = { id: uid('share'), from: 'me', senderId: 'me', type, text, image: image || undefined, time: nowTime() };
    addMessage(chat.id, message);
    state.modal = null; state.tab = 'chats'; state.activeChat = chat.id; state.mobileConversationOpen = true; saveSettings(); renderApp();
    showToast('Публикация отправлена в диалог');
  }

  function toggleClipLike(clipId) {
    state.clips.liked[clipId] = !state.clips.liked[clipId]; saveClipState(); renderApp(true);
  }
  function addClipComment(clipId, text) {
    if (!text.trim()) return;
    const clip = allClips().find((item) => item.id === clipId); if (!clip) return;
    if (!state.clips.comments[clipId]) state.clips.comments[clipId] = clone(clip.comments || []);
    state.clips.comments[clipId].push({ authorId: 'me', text: text.trim() }); saveClipState(); state.clipCommentsOpen = true; renderApp(true);
  }
  function addFriend(personId) {
    const request = requests.find((person) => person.id === personId); if (!request) return;
    request.online = false; request.close = false; request.status = 'Новый друг в Пульсе';
    people.push(request); requests = requests.filter((person) => person.id !== personId); state.requests = requests; saveJSON(LS.requests, requests);
    showToast(`${request.name} теперь в вашем круге`); renderApp(true);
  }
  function openCall(personId, video = false) {
    const person = personById(personId) || people[0];
    state.modal = { type: 'call', personId: person.id, video, muted: false, camera: true };
    state.callStatus = 'Вызываем...';
    renderApp();
    clearTimeout(state.callTimer);
    state.callTimer = setTimeout(() => {
      if (state.modal?.type === 'call') { state.callStatus = person.online ? 'Соединение установлено · 00:01' : 'Абонент сейчас не в сети'; renderApp(); }
    }, 1800);
  }

  function handleAction(action, button, event) {
    const personId = button.dataset.personId;
    switch (action) {
      case 'focus-search': {
        const search = $('[data-focus="global-search"]', root);
        button.classList.add('search-open');
        search?.focus({ preventScroll: true });
        break;
      }
      case 'notifications': state.notificationsOpen = !state.notificationsOpen; renderApp(true); break;
      case 'mark-notifications': state.notificationsRead = true; saveJSON(LS.notifications, true); state.notificationsOpen = false; renderApp(true); showToast('Все уведомления отмечены'); break;
      case 'open-requests': state.notificationsOpen = false; state.friendsFilter = 'requests'; state.tab = 'friends'; renderApp(); break;
      case 'new-chat': state.modal = { type: 'new-chat', query: '' }; renderApp(); break;
      case 'start-chat': openChatWith(personId); break;
      case 'chat-filter': state.chatFilter = button.dataset.value; renderWorkspaceOnly(); break;
      case 'friend-filter': state.friendsFilter = button.dataset.value; renderWorkspaceOnly(); break;
      case 'write-friend': openChatWith(personId); break;
      case 'accept-request': addFriend(personId); break;
      case 'decline-request': requests = requests.filter((person) => person.id !== personId); saveJSON(LS.requests, requests); renderApp(true); showToast('Заявка убрана'); break;
      case 'toggle-play': togglePlay(); break;
      case 'play-track': if (button.dataset.trackId) playTrack(button.dataset.trackId); break;
      case 'previous-track': if (state.player.progress > 5) { state.player.progress = 0; state.player.playing = true; saveJSON(LS.player, state.player); updatePlayerUI(); } else nextTrack(-1); break;
      case 'next-track': nextTrack(1); break;
      case 'shuffle': { const choices = TRACKS.filter((item) => item.id !== state.player.trackId); playTrack(choices[Math.floor(Math.random() * choices.length)].id); break; }
      case 'favorite-track': event?.stopPropagation(); toggleFavorite(button.dataset.trackId); break;
      case 'volume': showToast('Громкость регулируется настройками устройства'); break;
      case 'toggle-attach': state.attachMenuOpen = !state.attachMenuOpen; state.emojiMenuOpen = false; renderApp(true); break;
      case 'attach-chat-photo': state.attachMenuOpen = false; renderApp(true); $('#chat-image-input', root)?.click(); break;
      case 'attach-chat-track': state.attachMenuOpen = false; state.modal = { type: 'select-track', destination: 'chat' }; renderApp(); break;
      case 'toggle-emoji': state.emojiMenuOpen = !state.emojiMenuOpen; state.attachMenuOpen = false; renderApp(true); break;
      case 'insert-emoji': state.chatDraft += button.dataset.emoji || ''; state.emojiMenuOpen = false; renderApp(true); break;
      case 'toggle-recording': startRecording(); break;
      case 'play-voice': playVoice(button.dataset.messageId); break;
      case 'call': openCall(personId, false); break;
      case 'video-call': openCall(personId, true); break;
      case 'more-chat': showToast('Участники и настройки диалога скоро здесь'); break;
      case 'back-to-chats': state.mobileConversationOpen = false; renderApp(); break;
      case 'attach-post-image': $('#post-image-input', root)?.click(); break;
      case 'attach-post-track': state.modal = { type: 'select-track', destination: 'post' }; renderApp(); break;
      case 'remove-post-image': state.postDraftImage = ''; renderApp(true); break;
      case 'remove-post-track': state.postDraftTrack = ''; renderApp(true); break;
      case 'publish-post': publishPost(); break;
      case 'like-post': togglePostLike(button.dataset.postId); break;
      case 'toggle-comments': state.openCommentsId = state.openCommentsId === button.dataset.postId ? null : button.dataset.postId; renderApp(true); break;
      case 'share-post': state.modal = { type: 'share-post', postId: button.dataset.postId }; renderApp(); break;
      case 'share-post-to-chat': sharePostToChat(button.dataset.postId, button.dataset.chatId); break;
      case 'post-more': showToast('Публикация доступна только вашему кругу'); break;
      case 'feed-filter': showToast('В ленте уже только ваши люди'); break;
      case 'select-track': {
        const trackId = button.dataset.trackId;
        if (state.modal?.destination === 'post') { state.postDraftTrack = trackId; state.modal = null; renderApp(true); }
        else { const track = trackById(trackId); state.modal = null; sendMessage('', { type: 'track', trackId: track.id }); }
        break;
      }
      case 'clip-play': state.clipPlaying = !state.clipPlaying; renderApp(true); break;
      case 'clip-next': state.currentClipIndex = (state.currentClipIndex + 1) % allClips().length; state.clipPlaying = false; renderApp(); break;
      case 'clip-prev': state.currentClipIndex = (state.currentClipIndex - 1 + allClips().length) % allClips().length; state.clipPlaying = false; renderApp(); break;
      case 'clip-index': state.currentClipIndex = Number(button.dataset.index) || 0; state.clipPlaying = false; renderApp(); break;
      case 'clip-like': toggleClipLike(button.dataset.clipId); break;
      case 'clip-comments': state.clipCommentsOpen = !state.clipCommentsOpen; renderWorkspaceOnly(); break;
      case 'share-clip': showToast('Ссылка на клип скопирована в буфер обмена'); break;
      case 'clip-more': showToast('Клип опубликован для друзей'); break;
      case 'upload-clip': $('#clip-video-input', root)?.click(); break;
      case 'edit-status': state.modal = { type: 'edit-status' }; renderApp(); break;
      case 'profile-share': showToast('Ссылка на профиль скопирована'); break;
      case 'preview-photo': state.modal = { type: 'image', src: button.dataset.src }; renderApp(); break;
      case 'close-modal': state.modal = null; renderApp(true); break;
      case 'end-call': state.modal = null; clearTimeout(state.callTimer); renderApp(true); break;
      case 'toggle-mute': if (state.modal) { state.modal.muted = !state.modal.muted; renderApp(true); } break;
      case 'toggle-camera': if (state.modal) { state.modal.camera = !state.modal.camera; showToast(state.modal.camera ? 'Камера включена' : 'Камера выключена'); renderApp(true); } break;
      case 'backdrop-close': if (event?.target === button) { state.modal = null; renderApp(true); } break;
      case 'show-toast': showToast(button.dataset.message || 'Готово'); break;
      default: break;
    }
  }

  // SPA event delegation: no full page navigations and no per-node listener churn.
  root.addEventListener('click', (event) => {
    const tabButton = event.target.closest('[data-tab]');
    if (tabButton) { event.preventDefault(); setTab(tabButton.dataset.tab); return; }
    const chatRow = event.target.closest('[data-chat]');
    if (chatRow) { selectChat(chatRow.dataset.chat); return; }
    const seek = event.target.closest('[data-seek]');
    if (seek && (seek.matches('.progress-line') || seek.matches('.music-wave-progress'))) { seekPlayer(event.clientX, seek); return; }
    const button = event.target.closest('[data-action]');
    if (button) { handleAction(button.dataset.action, button, event); return; }
  });
  root.addEventListener('submit', (event) => {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    switch (form.dataset.form) {
      case 'chat-message': {
        const text = state.chatDraft.trim();
        if (text) sendMessage(text);
        break;
      }
      case 'post-comment': addPostComment(form.dataset.postId, String(data.get('comment') || '')); break;
      case 'clip-comment': addClipComment(form.dataset.clipId, String(data.get('comment') || '')); break;
      case 'edit-status': state.profile.status = String(data.get('status') || '').trim() || 'На связи с близкими'; saveJSON(LS.profile, state.profile); state.modal = null; renderApp(); showToast('Статус обновлён'); break;
      default: break;
    }
  });
  root.addEventListener('input', (event) => {
    const input = event.target;
    const focus = input.dataset.focus;
    if (focus === 'global-search') { state.globalSearch = input.value; renderWorkspaceOnly(); }
    else if (focus === 'chat-search') { state.chatSearch = input.value; const list = $('#chat-list', root); if (list) list.innerHTML = renderChatList(); }
    else if (focus === 'friend-search') { state.friendSearch = input.value; const grid = $('#friends-grid', root); if (grid) grid.innerHTML = renderFriendsGrid(); }
    else if (focus === 'chat-draft') state.chatDraft = input.value;
    else if (focus === 'post-draft') state.postDraft = input.value;
    else if (focus === 'modal-search' && state.modal?.type === 'new-chat') { state.modal.query = input.value; const selection = input.selectionStart; const modal = $('#modal-layer', root); if (modal) { modal.innerHTML = renderModal(); const target = $('[data-focus="modal-search"]', root); target?.focus({ preventScroll: true }); if (target) target.setSelectionRange(selection, selection); } }
  });
  root.addEventListener('change', async (event) => {
    if (event.target.id === 'chat-image-input') await onImageSelected(event, 'chat');
    if (event.target.id === 'post-image-input') await onImageSelected(event, 'post');
    if (event.target.id === 'clip-video-input') {
      const file = event.target.files?.[0]; event.target.value = '';
      if (file) {
        if (!file.type.startsWith('video/')) { showToast('Выберите видеофайл'); return; }
        if (state.uploadedClip?.src?.startsWith('blob:')) URL.revokeObjectURL(state.uploadedClip.src);
        state.uploadedClip = { id: uid('my-clip'), title: file.name.replace(/\.[^.]+$/, '') || 'Мой клип', caption: 'Новый момент — только что добавлен в Пульс 🎬', authorId: 'me', src: URL.createObjectURL(file), tags: ['#мойклип', '#момент'], likes: 0, comments: [], duration: 'новый клип' };
        state.currentClipIndex = 0; state.tab = 'clips'; renderApp(); showToast('Ваш клип добавлен. Он доступен в этом сеансе.');
      }
    }
  });
  root.addEventListener('keydown', (event) => {
    if (event.target.matches('[data-focus="chat-draft"]') && event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.target.closest('form')?.requestSubmit(); }
    if (event.key === 'Escape' && state.modal) { state.modal = null; renderApp(true); }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('.global-search', root)?.classList.add('search-open'); $('[data-focus="global-search"]', root)?.focus(); }
  });

  async function boot() {
    try {
      await loadMessages();
      if (!getChat(state.activeChat)) state.activeChat = 'alex';
      if (!['feed', 'chats', 'friends', 'music', 'clips', 'profile'].includes(state.tab)) state.tab = 'chats';
      renderApp();
      if (state.cryptoError) showToast('Шифрование браузера недоступно: переписка останется только в текущем сеансе');
    } catch (error) {
      console.error('Не удалось запустить ПУЛЬС:', error);
      root.innerHTML = '<main role="alert" style="min-height:100vh;display:grid;place-content:center;padding:24px;text-align:center;color:#f3f6fb;font:14px Inter,system-ui,sans-serif;background:#0b0d11"><h1>Не удалось открыть ПУЛЬС</h1><p style="color:#9aa7bb">Обновите страницу или откройте index.html через локальный сервер.</p></main>';
    }
  }
  boot();
})();
