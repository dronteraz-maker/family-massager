'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');
const { sha256, SESSION_TTL_MS } = require('./security');

function foldSearch(value) {
  return String(value || '').normalize('NFKC').toLocaleLowerCase('ru-RU').trim();
}
function userSearchText(user) {
  const username = user.username || '';
  return foldSearch([
    user.fullName ?? user.full_name, username, username ? `@${username}` : '', user.bio,
    user.city, user.school, user.education, user.work, user.interests
  ].filter(Boolean).join(' '));
}

function createStore(filename = path.join(__dirname, '..', 'data', 'pulse.sqlite')) {
  if (filename !== ':memory:') {
    fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
    fs.chmodSync(path.dirname(filename), 0o700);
  }
  const db = new DatabaseSync(filename);
  if (filename !== ':memory:') fs.chmodSync(filename, 0o600);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (filename !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');

  function inTransaction(callback) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = callback();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch { /* Keep the original transaction error. */ }
      throw error;
    }
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('image','audio','video','encrypted')),
      mime TEXT NOT NULL,
      original_name TEXT NOT NULL DEFAULT '',
      is_public INTEGER NOT NULL DEFAULT 0,
      is_encrypted INTEGER NOT NULL DEFAULT 0,
      data BLOB NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      search_text TEXT NOT NULL DEFAULT '',
      login TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_iterations INTEGER NOT NULL,
      public_key TEXT NOT NULL,
      key_backup TEXT NOT NULL,
      avatar_media_id TEXT,
      status TEXT NOT NULL DEFAULT '',
      pulse_verified INTEGER NOT NULL DEFAULT 0,
      bio TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      education TEXT NOT NULL DEFAULT '',
      school TEXT NOT NULL DEFAULT '',
      work TEXT NOT NULL DEFAULT '',
      interests TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      message_privacy TEXT NOT NULL DEFAULT 'everyone',
      profile_visibility TEXT NOT NULL DEFAULT 'public',
      deactivated_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(avatar_media_id) REFERENCES media(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS registration_counter (
      id INTEGER PRIMARY KEY CHECK(id=1),
      next_number INTEGER NOT NULL CHECK(next_number>=1)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS friendships (
      user_a_id TEXT NOT NULL,
      user_b_id TEXT NOT NULL,
      requested_by_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending','accepted')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(user_a_id,user_b_id),
      CHECK(user_a_id < user_b_id),
      CHECK(requested_by_id = user_a_id OR requested_by_id = user_b_id),
      FOREIGN KEY(user_a_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(user_b_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(requested_by_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      iv TEXT NOT NULL,
      ciphertext TEXT NOT NULL,
      attachment_id TEXT,
      client_message_id TEXT,
      delivered_at INTEGER,
      read_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(recipient_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(attachment_id) REFERENCES media(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages(sender_id, recipient_id, created_at);
    CREATE INDEX IF NOT EXISTS messages_recipient_idx ON messages(recipient_id, created_at);
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      content TEXT NOT NULL,
      media_id TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(author_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(media_id) REFERENCES media(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS post_likes (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(post_id, user_id),
      FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS hidden_posts (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(post_id, user_id),
      FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS post_reports (
      post_id TEXT NOT NULL,
      reporter_id TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      PRIMARY KEY(post_id, reporter_id),
      FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY(reporter_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS tracks (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      media_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(media_id) REFERENCES media(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS track_favorites (
      user_id TEXT NOT NULL,
      track_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, track_id),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(track_id) REFERENCES tracks(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS clips (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      media_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(media_id) REFERENCES media(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS clip_likes (
      clip_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(clip_id,user_id),
      FOREIGN KEY(clip_id) REFERENCES clips(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS clip_comments (
      id TEXT PRIMARY KEY,
      clip_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(clip_id) REFERENCES clips(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY,
      field_visibility TEXT NOT NULL DEFAULT '{}',
      hide_online INTEGER NOT NULL DEFAULT 0,
      preferences TEXT NOT NULL DEFAULT '{}',
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS blocked_users (
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(blocker_id,blocked_id),
      CHECK(blocker_id<>blocked_id),
      FOREIGN KEY(blocker_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(blocked_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS post_files (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      mime TEXT NOT NULL,
      data BLOB NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS post_attachments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('photo','music','video','clip','file')),
      media_id TEXT,
      file_id TEXT,
      track_id TEXT,
      label TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY(media_id) REFERENCES media(id) ON DELETE SET NULL,
      FOREIGN KEY(file_id) REFERENCES post_files(id) ON DELETE SET NULL,
      FOREIGN KEY(track_id) REFERENCES tracks(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS post_polls (
      post_id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      anonymous INTEGER NOT NULL DEFAULT 0,
      allow_multiple INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS poll_votes (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      option_indexes TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(post_id,user_id),
      FOREIGN KEY(post_id) REFERENCES post_polls(post_id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS posts_author_created_idx ON posts(author_id,created_at);
  `);
  for (const [column, definition] of [['location', "TEXT NOT NULL DEFAULT ''"], ['mood', "TEXT NOT NULL DEFAULT ''"]]) {
    const postColumns = new Set(db.prepare('PRAGMA table_info(posts)').all().map((item) => item.name));
    if (!postColumns.has(column)) db.exec(`ALTER TABLE posts ADD COLUMN ${column} ${definition}`);
  }

  const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map((column) => column.name));
  const migrations = [
    ['search_text', "TEXT NOT NULL DEFAULT ''"],
    ['bio', "TEXT NOT NULL DEFAULT ''"],
    ['city', "TEXT NOT NULL DEFAULT ''"],
    ['birth_date', "TEXT NOT NULL DEFAULT ''"],
    ['education', "TEXT NOT NULL DEFAULT ''"],
    ['school', "TEXT NOT NULL DEFAULT ''"],
    ['work', "TEXT NOT NULL DEFAULT ''"],
    ['interests', "TEXT NOT NULL DEFAULT ''"],
    ['gender', "TEXT NOT NULL DEFAULT ''"],
    ['message_privacy', "TEXT NOT NULL DEFAULT 'everyone'"],
    ['profile_visibility', "TEXT NOT NULL DEFAULT 'public'"],
    ['deactivated_at', 'INTEGER'],
    ['pulse_verified', 'INTEGER NOT NULL DEFAULT 0']
  ];
  for (const [column, definition] of migrations) {
    if (!userColumns.has(column)) db.exec(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
  }
  if (!db.prepare('SELECT next_number FROM registration_counter WHERE id=1').get()) {
    inTransaction(() => {
      const registrationCounter = db.prepare('SELECT next_number FROM registration_counter WHERE id=1').get();
      if (!registrationCounter) {
        const earliestUsers = db.prepare('SELECT id FROM users ORDER BY created_at ASC, rowid ASC LIMIT 100').all();
        const markVerified = db.prepare('UPDATE users SET pulse_verified=1 WHERE id=?');
        for (const row of earliestUsers) markVerified.run(row.id);
        db.prepare('INSERT INTO registration_counter(id,next_number) SELECT 1,COUNT(*)+1 FROM users').run();
      }
    });
  }
  const longStatuses = db.prepare("SELECT id,status FROM users WHERE status<>''").all().filter((row) => String(row.status || '').length > 50);
  if (longStatuses.length) {
    const trimStatus = db.prepare('UPDATE users SET status=? WHERE id=?');
    inTransaction(() => { for (const row of longStatuses) trimStatus.run(String(row.status || '').slice(0, 50), row.id); });
  }
  const messageColumns = new Set(db.prepare('PRAGMA table_info(messages)').all().map((column) => column.name));
  if (!messageColumns.has('client_message_id')) db.exec('ALTER TABLE messages ADD COLUMN client_message_id TEXT');
  if (!messageColumns.has('delivered_at')) db.exec('ALTER TABLE messages ADD COLUMN delivered_at INTEGER');
  if (!messageColumns.has('read_at')) db.exec('ALTER TABLE messages ADD COLUMN read_at INTEGER');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS messages_client_message_idx ON messages(sender_id,client_message_id) WHERE client_message_id IS NOT NULL');
  const legacyUsers = db.prepare(`SELECT id,full_name,username,bio,city,school,education,work,interests FROM users WHERE COALESCE(search_text,'') = ''`).all();
  if (legacyUsers.length) {
    const updateSearchText = db.prepare('UPDATE users SET search_text=? WHERE id=?');
    inTransaction(() => {
      for (const row of legacyUsers) updateSearchText.run(userSearchText(row), row.id);
    });
  }

  const selectUser = db.prepare('SELECT * FROM users WHERE id = ?');
  const selectProfile = db.prepare(`SELECT u.id,u.full_name,u.username,u.public_key,u.avatar_media_id,u.status,u.pulse_verified,u.bio,u.city,u.birth_date,u.gender,u.school,u.education,u.work,u.interests,u.message_privacy,u.profile_visibility,u.deactivated_at,u.created_at FROM users u WHERE u.id = ?`);
  const mediaUrl = (id) => id ? `/api/media/${encodeURIComponent(id)}` : null;
  function publicUser(row, isOnline = false) {
    if (!row) return null;
    let publicKey;
    try { publicKey = typeof row.public_key === 'string' ? JSON.parse(row.public_key) : row.public_key; } catch { publicKey = null; }
    return {
      id: row.id, fullName: row.full_name, username: row.username,
      publicKey, avatarUrl: mediaUrl(row.avatar_media_id), status: row.status || '', pulseVerified: Boolean(row.pulse_verified),
      bio: row.bio || '', city: row.city || '', birthDate: row.birth_date || '',
      gender: row.gender || '', school: row.school || '', education: row.education || '',
      work: row.work || '', interests: row.interests || '',
      messagePrivacy: row.message_privacy || 'everyone', profileVisibility: row.profile_visibility || 'public',
      createdAt: row.created_at, online: Boolean(isOnline), deactivated: Boolean(row.deactivated_at)
    };
  }
  function getProfile(id, isOnline = false) { return publicUser(selectProfile.get(id), isOnline); }
  function pairFor(userId, peerId) { return userId < peerId ? [userId, peerId] : [peerId, userId]; }
  function settingsFor(userId) {
    const row = db.prepare('SELECT field_visibility,hide_online,preferences FROM user_settings WHERE user_id=?').get(userId);
    let fieldVisibility = {}; let preferences = {};
    try { fieldVisibility = JSON.parse(row?.field_visibility || '{}'); } catch { fieldVisibility = {}; }
    try { preferences = JSON.parse(row?.preferences || '{}'); } catch { preferences = {}; }
    return { fieldVisibility, hideOnline: Boolean(row?.hide_online), preferences };
  }
  function isFieldVisibleTo(viewerId, targetId, field) {
    if (!viewerId || viewerId === targetId) return true;
    const rule = settingsFor(targetId).fieldVisibility?.[field] || 'everyone';
    return rule === 'everyone' || (rule === 'friends' && friendshipStatus(viewerId, targetId) === 'accepted');
  }
  function isBlocked(userId, peerId) {
    return Boolean(userId && peerId && userId !== peerId && db.prepare(`SELECT 1 FROM blocked_users
      WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1`).get(userId, peerId, peerId, userId));
  }
  function friendshipRow(userId, peerId) {
    if (!userId || !peerId || userId === peerId) return null;
    const [userA, userB] = pairFor(userId, peerId);
    return db.prepare('SELECT * FROM friendships WHERE user_a_id=? AND user_b_id=?').get(userA, userB) || null;
  }
  function friendshipStatus(userId, peerId) {
    const row = friendshipRow(userId, peerId);
    if (!row) return 'none';
    if (row.status === 'accepted') return 'accepted';
    return row.requested_by_id === userId ? 'pending-outgoing' : 'pending-incoming';
  }
  function canViewUserContent(viewerId, targetId) {
    const target = selectProfile.get(targetId);
    if (!target || (target.deactivated_at && targetId !== viewerId)) return false;
    if (targetId === viewerId) return true;
    if (isBlocked(viewerId, targetId)) return false;
    return target.profile_visibility === 'public'
      || (target.profile_visibility === 'friends' && friendshipStatus(viewerId, targetId) === 'accepted');
  }
  function canMessage(senderId, recipientId) {
    if (!senderId || !recipientId || senderId === recipientId || isBlocked(senderId, recipientId)) return false;
    const sender = db.prepare('SELECT deactivated_at FROM users WHERE id=?').get(senderId);
    const recipient = db.prepare('SELECT message_privacy,deactivated_at FROM users WHERE id=?').get(recipientId);
    if (!sender || sender.deactivated_at || !recipient || recipient.deactivated_at) return false;
    if (recipient.message_privacy === 'everyone' || !recipient.message_privacy) return true;
    if (recipient.message_privacy === 'friends') return friendshipStatus(senderId, recipientId) === 'accepted';
    return false;
  }
  function userForViewer(row, viewerId, isOnline = false, { allowPrivateIdentity = false } = {}) {
    if (!row || (row.deactivated_at && row.id !== viewerId)) return null;
    const relation = row.id === viewerId ? 'self' : friendshipStatus(viewerId, row.id);
    const isSelf = row.id === viewerId; const isFriend = relation === 'accepted';
    const visibility = row.profile_visibility || 'public';
    const isVisible = isSelf || visibility === 'public' || (visibility === 'friends' && isFriend);
    const blocked = !isSelf && isBlocked(viewerId, row.id);
    if (blocked || (!isVisible && !allowPrivateIdentity)) return null;
    const user = publicUser(row, isOnline);
    if (!isSelf) {
      delete user.messagePrivacy;
      delete user.profileVisibility;
      user.friendshipStatus = relation;
      user.canMessage = !blocked && canMessage(viewerId, row.id);
      const settings = settingsFor(row.id);
      const fieldNames = { birthDate: 'birthDate', city: 'city', gender: 'gender', school: 'school', education: 'education', work: 'work', interests: 'interests', bio: 'bio', status: 'status' };
      for (const [property, setting] of Object.entries(fieldNames)) {
        if (!isFieldVisibleTo(viewerId, row.id, setting)) user[property] = '';
      }
      if (settings.hideOnline) user.online = false;
    }
    if (!isVisible || blocked) {
      Object.assign(user, { status: '', bio: '', city: '', birthDate: '', gender: '', school: '', education: '', work: '', interests: '' });
      user.online = false; user.canMessage = false;
    }
    return user;
  }
  function getProfileForViewer(viewerId, targetId, isOnline = false, options) {
    return userForViewer(selectProfile.get(targetId), viewerId, isOnline, options);
  }
  function postAttachments(postId) {
    const rows = db.prepare(`SELECT a.id,a.kind,a.media_id,a.file_id,a.track_id,a.label,a.sort_order,
      m.mime AS media_mime,m.original_name AS media_name,length(m.data) AS media_size,
      f.name AS file_name,f.mime AS file_mime,length(f.data) AS file_size,
      t.title AS track_title,t.artist AS track_artist,t.media_id AS track_media_id
      FROM post_attachments a LEFT JOIN media m ON m.id=a.media_id
      LEFT JOIN post_files f ON f.id=a.file_id LEFT JOIN tracks t ON t.id=a.track_id
      WHERE a.post_id=? ORDER BY a.sort_order,a.id`).all(postId);
    return rows.map((row) => ({
      id: row.id, kind: row.kind, label: row.label || '',
      mediaUrl: row.media_id ? mediaUrl(row.media_id) : row.track_media_id ? mediaUrl(row.track_media_id) : null,
      mediaType: row.media_mime || (row.track_media_id ? 'audio' : ''),
      fileId: row.file_id || null, fileUrl: row.file_id ? `/api/post-files/${encodeURIComponent(row.file_id)}` : null,
      name: row.file_name || row.media_name || row.track_title || row.label || '',
      mime: row.file_mime || row.media_mime || '',
      size: row.file_size || row.media_size || 0,
      trackId: row.track_id || null, trackTitle: row.track_title || '', trackArtist: row.track_artist || ''
    }));
  }
  function pollForPost(postId, viewerId) {
    const row = db.prepare('SELECT question,options_json,anonymous,allow_multiple FROM post_polls WHERE post_id=?').get(postId);
    if (!row) return null;
    let options = []; try { options = JSON.parse(row.options_json); } catch { options = []; }
    const votes = db.prepare('SELECT user_id,option_indexes FROM poll_votes WHERE post_id=?').all(postId);
    const counts = options.map((_, index) => votes.reduce((sum, vote) => {
      try { return sum + (JSON.parse(vote.option_indexes).includes(index) ? 1 : 0); } catch { return sum; }
    }, 0));
    let myVotes = []; try { myVotes = JSON.parse(votes.find((vote) => vote.user_id === viewerId)?.option_indexes || '[]'); } catch { myVotes = []; }
    return { question: row.question, options: options.map((label, index) => ({ label, votes: counts[index] })), anonymous: Boolean(row.anonymous), multiple: Boolean(row.allow_multiple), totalVotes: votes.length, myVotes };
  }
  function serializePostRow(row, viewerId) {
    const post = postToJson(row, viewerId);
    if (!isFieldVisibleTo(viewerId, row.author_id, 'status')) post.author.status = '';
    post.location = row.location || ''; post.mood = row.mood || '';
    post.attachments = postAttachments(row.id);
    if (!post.mediaUrl) post.mediaUrl = post.attachments.find((attachment) => attachment.kind === 'photo')?.mediaUrl || null;
    post.poll = pollForPost(row.id, viewerId);
    return post;
  }

  const methods = {
    db,
    countUsers() { return db.prepare('SELECT COUNT(*) AS count FROM users').get().count; },
    findAccountByLogin(login) { return db.prepare('SELECT * FROM users WHERE login = ? COLLATE NOCASE OR username = ? COLLATE NOCASE').get(login, login) || null; },
    getAccount(id) { return selectUser.get(id) || null; },
    getProfile,
    createAccount(account) {
      const id = randomUUID();
      const createdAt = Date.now();
      inTransaction(() => {
        const collision = db.prepare('SELECT 1 FROM users WHERE username=? COLLATE NOCASE OR login=? COLLATE NOCASE LIMIT 1').get(account.login, account.username);
        if (collision) {
          const error = new Error('Этот никнейм или логин уже занят.'); error.code = 'ACCOUNT_IDENTIFIER_CONFLICT'; throw error;
        }
        const registrationNumber = db.prepare('SELECT next_number FROM registration_counter WHERE id=1').get().next_number;
        db.prepare('UPDATE registration_counter SET next_number=? WHERE id=1').run(registrationNumber + 1);
        db.prepare(`INSERT INTO users(id,full_name,username,search_text,login,password_salt,password_hash,password_iterations,public_key,key_backup,bio,city,birth_date,gender,school,education,work,interests,message_privacy,profile_visibility,created_at,pulse_verified)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
          id, account.fullName, account.username, userSearchText(account), account.login,
          account.passwordSalt, account.passwordHash, account.passwordIterations,
          account.publicKey, account.keyBackup, account.bio || '', account.city || '', account.birthDate || '',
          account.gender || '', account.school || '', account.education || '', account.work || '', account.interests || '',
          account.messagePrivacy || 'everyone', account.profileVisibility || 'public', createdAt, registrationNumber <= 100 ? 1 : 0
        );
        if (account.avatar) {
          const avatarId = randomUUID();
          db.prepare(`INSERT INTO media(id,owner_id,kind,mime,original_name,is_public,is_encrypted,data,created_at)
            VALUES(?,?,?,?,?,1,0,?,?)`).run(avatarId, id, 'image', account.avatar.mime, 'avatar', account.avatar.data, createdAt);
          db.prepare('UPDATE users SET avatar_media_id = ? WHERE id = ?').run(avatarId, id);
        }
      });
      return getProfile(id);
    },
    createSession(userId, token) {
      const now = Date.now();
      const expiresAt = now + SESSION_TTL_MS;
      db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)').run(sha256(token), userId, expiresAt, now);
      return expiresAt;
    },
    getSessionAccount(token) {
      if (!token) return null;
      const row = db.prepare(`SELECT u.*,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`).get(sha256(token), Date.now());
      return row || null;
    },
    deleteSession(token) { if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha256(token)); },
    deleteExpiredSessions() { db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now()); },
    listSessions(userId, currentToken) {
      const currentHash = currentToken ? sha256(currentToken) : '';
      return db.prepare('SELECT token_hash,created_at,expires_at FROM sessions WHERE user_id=? AND expires_at>? ORDER BY created_at DESC')
        .all(userId, Date.now()).map((row) => ({ id: row.token_hash, createdAt: row.created_at, expiresAt: row.expires_at, current: row.token_hash === currentHash }));
    },
    deleteSessionByHash(userId, tokenHash) {
      return db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash=?').run(userId, tokenHash).changes > 0;
    },
    updatePassword(userId, record, keyBackup) {
      return db.prepare('UPDATE users SET password_salt=?,password_hash=?,password_iterations=?,key_backup=? WHERE id=?')
        .run(record.salt, record.hash, record.iterations, keyBackup, userId).changes > 0;
    },
    updateKeyBackup(userId, keyBackup) {
      return db.prepare('UPDATE users SET key_backup=? WHERE id=?').run(keyBackup, userId).changes > 0;
    },
    getSettings(userId) {
      return settingsFor(userId);
    },
    isOnlineVisible(userId) {
      const account = db.prepare('SELECT deactivated_at FROM users WHERE id=?').get(userId);
      return Boolean(account && !account.deactivated_at && !settingsFor(userId).hideOnline);
    },
    updateSettings(userId, updates = {}) {
      const current = settingsFor(userId);
      const next = {
        fieldVisibility: updates.fieldVisibility ? { ...current.fieldVisibility, ...updates.fieldVisibility } : current.fieldVisibility,
        hideOnline: updates.hideOnline === undefined ? current.hideOnline : Boolean(updates.hideOnline),
        preferences: updates.preferences ? { ...current.preferences, ...updates.preferences } : current.preferences
      };
      db.prepare(`INSERT INTO user_settings(user_id,field_visibility,hide_online,preferences) VALUES(?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET field_visibility=excluded.field_visibility,hide_online=excluded.hide_online,preferences=excluded.preferences`)
        .run(userId, JSON.stringify(next.fieldVisibility), next.hideOnline ? 1 : 0, JSON.stringify(next.preferences));
      return next;
    },
    blockUser(userId, peerId) {
      if (!selectUser.get(peerId) || userId === peerId) return false;
      return inTransaction(() => {
        db.prepare('DELETE FROM friendships WHERE (user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?)').run(userId, peerId, peerId, userId);
        return db.prepare('INSERT OR IGNORE INTO blocked_users(blocker_id,blocked_id,created_at) VALUES(?,?,?)').run(userId, peerId, Date.now()).changes > 0;
      });
    },
    unblockUser(userId, peerId) {
      return db.prepare('DELETE FROM blocked_users WHERE blocker_id=? AND blocked_id=?').run(userId, peerId).changes > 0;
    },
    listBlockedUsers(userId) {
      return db.prepare(`SELECT u.id,u.full_name,u.username,u.avatar_media_id,u.pulse_verified,b.created_at FROM blocked_users b
        JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC`).all(userId).map((row) => ({
        id: row.id, fullName: row.full_name, username: row.username, avatarUrl: mediaUrl(row.avatar_media_id), pulseVerified: Boolean(row.pulse_verified), blockedAt: row.created_at
      }));
    },
    exportUserData(userId) {
      const account = selectUser.get(userId);
      if (!account) return null;
      const messages = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,delivered_at,read_at,created_at
        FROM messages WHERE sender_id=? OR recipient_id=? ORDER BY created_at`).all(userId, userId).map(serializeMessage);
      return {
        profile: getProfile(userId), settings: settingsFor(userId), friends: methods.listFriends(userId, { has: () => false }),
        posts: methods.listPosts(userId, true), tracks: methods.listTracks(userId).filter((track) => track.ownerId === userId),
        clips: methods.listClips(userId).filter((clip) => clip.author.id === userId), encryptedMessages: messages,
        keyBackup: (() => { try { return JSON.parse(account.key_backup); } catch { return null; } })(), exportedAt: Date.now()
      };
    },
    isBlocked,
    setDeactivated(userId, deactivated) {
      return db.prepare('UPDATE users SET deactivated_at=? WHERE id=?').run(deactivated ? Date.now() : null, userId).changes > 0;
    },
    deleteAccount(userId) {
      return inTransaction(() => db.prepare('DELETE FROM users WHERE id=?').run(userId).changes > 0);
    },
    addPostFile({ ownerId, name, mime, data }) {
      const id = randomUUID();
      db.prepare('INSERT INTO post_files(id,owner_id,name,mime,data,created_at) VALUES(?,?,?,?,?,?)').run(id, ownerId, String(name || 'Документ').slice(0, 180), String(mime || 'application/octet-stream').slice(0, 120), data, Date.now());
      return id;
    },
    userOwnsPostFile(userId, fileId) {
      return Boolean(db.prepare('SELECT 1 FROM post_files WHERE id=? AND owner_id=?').get(fileId, userId));
    },
    getPostFile(fileId, viewerId) {
      const row = db.prepare(`SELECT f.*,p.id AS post_id,p.author_id FROM post_files f JOIN post_attachments a ON a.file_id=f.id
        JOIN posts p ON p.id=a.post_id WHERE f.id=? LIMIT 1`).get(fileId);
      if (!row || !canViewUserContent(viewerId, row.author_id)) return null;
      if (row.author_id !== viewerId && db.prepare('SELECT 1 FROM hidden_posts WHERE post_id=? AND user_id=?').get(row.post_id, viewerId)) return null;
      return row;
    },
    updateProfile(userId, updates = {}) {
      const current = selectUser.get(userId);
      if (!current) return null;
      const columns = {
        status: 'status', avatarMediaId: 'avatar_media_id', bio: 'bio', city: 'city',
        birthDate: 'birth_date', gender: 'gender', school: 'school', education: 'education',
        work: 'work', interests: 'interests', messagePrivacy: 'message_privacy', profileVisibility: 'profile_visibility'
      };
      const assignments = [];
      const values = [];
      for (const [key, column] of Object.entries(columns)) {
        if (!Object.hasOwn(updates, key)) continue;
        assignments.push(`${column}=?`); values.push(updates[key]);
      }
      if (!assignments.length) return getProfile(userId);
      const searchableProfile = {
        full_name: current.full_name, username: current.username,
        bio: updates.bio ?? current.bio, city: updates.city ?? current.city,
        school: updates.school ?? current.school, education: updates.education ?? current.education, work: updates.work ?? current.work,
        interests: updates.interests ?? current.interests
      };
      assignments.push('search_text=?'); values.push(userSearchText(searchableProfile), userId);
      db.prepare(`UPDATE users SET ${assignments.join(',')} WHERE id=?`).run(...values);
      return getProfile(userId);
    },
    userOwnsMedia(userId, mediaId, kind, allowEncrypted = false) {
      const row = db.prepare('SELECT kind,is_encrypted FROM media WHERE id=? AND owner_id=?').get(mediaId, userId);
      return Boolean(row && row.kind === kind && (allowEncrypted || !row.is_encrypted));
    },
    canViewUserContent,
    searchUsers(criteria, exceptId, onlineSet) {
      const isGenericQuery = typeof criteria === 'string';
      const filters = isGenericQuery ? { q: criteria } : (criteria || {});
      const normalized = Object.fromEntries(Object.entries(filters).map(([key, value]) => [
        key, foldSearch(String(value || '').replace(/^@/, '').slice(0, 80))
      ]));
      const activeFilters = Object.entries(normalized).filter(([, value]) => value);
      const rows = db.prepare(`SELECT id,full_name,username,public_key,avatar_media_id,status,pulse_verified,bio,city,birth_date,gender,school,education,work,interests,message_privacy,profile_visibility,created_at
        FROM users WHERE id<>? AND deactivated_at IS NULL ORDER BY full_name COLLATE NOCASE`).all(exceptId)
        .filter((row) => !isBlocked(exceptId, row.id)
          && (row.profile_visibility === 'public' || (row.profile_visibility === 'friends' && friendshipStatus(exceptId, row.id) === 'accepted')));
      const includes = (value, query) => foldSearch(value).includes(query);
      const genderNames = { female: 'женский', male: 'мужской', other: 'другое' };
      const isFieldVisible = (row, field) => isFieldVisibleTo(exceptId, row.id, field);
      const visibleSearchText = (row) => userSearchText({
        fullName: row.full_name, username: row.username,
        bio: isFieldVisible(row, 'bio') ? row.bio : '', city: isFieldVisible(row, 'city') ? row.city : '',
        school: isFieldVisible(row, 'school') ? row.school : '', education: isFieldVisible(row, 'education') ? row.education : '',
        work: isFieldVisible(row, 'work') ? row.work : '', interests: isFieldVisible(row, 'interests') ? row.interests : ''
      });
      const matches = rows.filter((row) => activeFilters.every(([key, query]) => {
        if (key === 'q') return includes(visibleSearchText(row), query);
        if (key === 'firstName') return includes(row.full_name.trim().split(/\s+/)[0] || '', query);
        if (key === 'lastName') return includes(row.full_name.trim().split(/\s+/).at(-1) || '', query);
        if (key === 'username') return includes(row.username, query);
        if (key === 'city') {
          if (!isFieldVisible(row, 'city')) return false;
          const city = foldSearch(row.city);
          return Boolean(city) && (city.includes(query) || query.includes(city));
        }
        if (key === 'gender') return isFieldVisible(row, 'gender') && (includes(row.gender, query) || includes(genderNames[row.gender] || '', query));
        if (key === 'school') return isFieldVisible(row, 'school') && includes(row.school, query);
        if (key === 'education') return isFieldVisible(row, 'education') && includes(row.education, query);
        if (key === 'work') return isFieldVisible(row, 'work') && includes(row.work, query);
        return true;
      }));
      const limited = activeFilters.length ? matches.slice(0, 40) : matches.sort((a, b) => b.created_at - a.created_at).slice(0, 40);
      return limited.map((row) => userForViewer(row, exceptId, onlineSet.has(row.id)));
    },
    getProfileForViewer,
    getFriendshipStatus: friendshipStatus,
    canMessage,
    listFriends(userId, onlineSet) {
      const acceptedRows = db.prepare(`SELECT u.* FROM friendships f JOIN users u
        ON u.id=CASE WHEN f.user_a_id=? THEN f.user_b_id ELSE f.user_a_id END
        WHERE (f.user_a_id=? OR f.user_b_id=?) AND f.status='accepted' ORDER BY u.full_name COLLATE NOCASE`).all(userId, userId, userId);
      const incomingRows = db.prepare(`SELECT u.* FROM friendships f JOIN users u ON u.id=f.requested_by_id
        WHERE (f.user_a_id=? OR f.user_b_id=?) AND f.status='pending' AND f.requested_by_id<>?
        ORDER BY f.created_at ASC`).all(userId, userId, userId);
      const userRows = db.prepare(`SELECT id,full_name,username,search_text,public_key,avatar_media_id,status,pulse_verified,bio,city,birth_date,gender,school,education,work,interests,message_privacy,profile_visibility,created_at
        FROM users WHERE id<>? AND deactivated_at IS NULL ORDER BY created_at DESC`).all(userId);
      return {
        friends: acceptedRows.filter((row) => !row.deactivated_at && !isBlocked(userId, row.id)).map((row) => userForViewer(row, userId, onlineSet.has(row.id), { allowPrivateIdentity: true })),
        incomingRequests: incomingRows.filter((row) => !row.deactivated_at && !isBlocked(userId, row.id)).map((row) => userForViewer(row, userId, onlineSet.has(row.id), { allowPrivateIdentity: true })),
        users: userRows.map((row) => userForViewer(row, userId, onlineSet.has(row.id))).filter(Boolean)
      };
    },
    requestFriend(userId, peerId) {
      const peer = selectUser.get(peerId);
      if (!userId || !peerId || userId === peerId || !peer || peer.deactivated_at) return 'invalid';
      if (isBlocked(userId, peerId)) return 'blocked';
      const [userA, userB] = pairFor(userId, peerId);
      return inTransaction(() => {
        const row = db.prepare('SELECT * FROM friendships WHERE user_a_id=? AND user_b_id=?').get(userA, userB);
        const now = Date.now();
        if (!row) {
          db.prepare(`INSERT INTO friendships(user_a_id,user_b_id,requested_by_id,status,created_at,updated_at)
            VALUES(?,?,?,'pending',?,?)`).run(userA, userB, userId, now, now);
          return 'pending-outgoing';
        }
        if (row.status === 'accepted') return 'accepted';
        if (row.requested_by_id === userId) return 'pending-outgoing';
        db.prepare(`UPDATE friendships SET status='accepted',updated_at=? WHERE user_a_id=? AND user_b_id=?`).run(now, userA, userB);
        return 'accepted';
      });
    },
    acceptFriendRequest(userId, peerId) {
      const peer = selectUser.get(peerId);
      if (!userId || !peerId || userId === peerId || !peer || peer.deactivated_at || isBlocked(userId, peerId)) return false;
      const [userA, userB] = pairFor(userId, peerId);
      return db.prepare(`UPDATE friendships SET status='accepted',updated_at=?
        WHERE user_a_id=? AND user_b_id=? AND status='pending' AND requested_by_id=?`).run(Date.now(), userA, userB, peerId).changes > 0;
    },
    removeFriendship(userId, peerId) {
      if (!userId || !peerId || userId === peerId) return false;
      const [userA, userB] = pairFor(userId, peerId);
      return db.prepare('DELETE FROM friendships WHERE user_a_id=? AND user_b_id=?').run(userA, userB).changes > 0;
    },
    listChats(userId, onlineSet) {
      const peers = db.prepare(`SELECT CASE WHEN sender_id=? THEN recipient_id ELSE sender_id END AS peer_id, MAX(created_at) AS last_at
        FROM messages WHERE sender_id=? OR recipient_id=? GROUP BY peer_id ORDER BY last_at DESC`).all(userId, userId, userId);
      return peers.map(({ peer_id: peerId }) => {
        const peer = getProfileForViewer(userId, peerId, onlineSet.has(peerId), { allowPrivateIdentity: true });
        const row = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,delivered_at,read_at,created_at FROM messages
          WHERE (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?) ORDER BY created_at DESC,rowid DESC LIMIT 1`).get(userId, peerId, peerId, userId);
        return { peer, lastMessage: serializeMessage(row) };
      }).filter((chat) => chat.peer && chat.lastMessage);
    },
    listMessages(userId, peerId, limit = 100) {
      const rows = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,delivered_at,read_at,created_at FROM messages
        WHERE (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)
        ORDER BY created_at DESC,rowid DESC LIMIT ?`).all(userId, peerId, peerId, userId, limit);
      return rows.reverse().map(serializeMessage);
    },
    markMessagesDelivered(recipientId, senderId, messageIds = []) {
      const ids = [...new Set((Array.isArray(messageIds) ? messageIds : []).filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 100))].slice(0, 200);
      if (!ids.length) return { messageIds: [], deliveredAt: null };
      return inTransaction(() => {
        const placeholders = ids.map(() => '?').join(',');
        const rows = db.prepare(`SELECT id FROM messages WHERE sender_id=? AND recipient_id=? AND delivered_at IS NULL AND id IN (${placeholders})`)
          .all(senderId, recipientId, ...ids);
        if (!rows.length) return { messageIds: [], deliveredAt: null };
        const deliveredAt = Date.now();
        db.prepare(`UPDATE messages SET delivered_at=? WHERE sender_id=? AND recipient_id=? AND delivered_at IS NULL AND id IN (${placeholders})`)
          .run(deliveredAt, senderId, recipientId, ...ids);
        return { messageIds: rows.map((row) => row.id), deliveredAt };
      });
    },
    markMessagesRead(readerId, senderId, messageIds = []) {
      const ids = [...new Set((Array.isArray(messageIds) ? messageIds : []).filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 100))].slice(0, 200);
      if (!ids.length) return { messageIds: [], deliveredAt: null, readAt: null };
      return inTransaction(() => {
        const placeholders = ids.map(() => '?').join(',');
        const rows = db.prepare(`SELECT id FROM messages WHERE sender_id=? AND recipient_id=? AND read_at IS NULL AND id IN (${placeholders})`)
          .all(senderId, readerId, ...ids);
        if (!rows.length) return { messageIds: [], deliveredAt: null, readAt: null };
        const readAt = Date.now();
        db.prepare(`UPDATE messages SET delivered_at=COALESCE(delivered_at,?),read_at=? WHERE sender_id=? AND recipient_id=? AND read_at IS NULL AND id IN (${placeholders})`)
          .run(readAt, readAt, senderId, readerId, ...ids);
        return { messageIds: rows.map((row) => row.id), deliveredAt: readAt, readAt };
      });
    },
    createMessage({ id, senderId, recipientId, iv, ciphertext, attachmentId, clientMessageId = null }) {
      if (clientMessageId) {
        const existing = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,delivered_at,read_at,created_at
          FROM messages WHERE sender_id=? AND client_message_id=?`).get(senderId, clientMessageId);
        if (existing) {
          if (existing.recipient_id !== recipientId || existing.iv !== iv || existing.ciphertext !== ciphertext
            || (existing.attachment_id || null) !== (attachmentId || null)) throw new Error('Идентификатор уже использован для другого сообщения.');
          return { message: serializeMessage(existing), created: false };
        }
      }
      const createdAt = Date.now();
      db.prepare(`INSERT INTO messages(id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,created_at)
        VALUES(?,?,?,?,?,?,?,?)`).run(id, senderId, recipientId, iv, ciphertext, attachmentId || null, clientMessageId, createdAt);
      const message = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,delivered_at,read_at,created_at FROM messages WHERE id=?`).get(id);
      return { message: serializeMessage(message), created: true };
    },
    addMedia({ id = randomUUID(), ownerId, kind, mime, originalName, isPublic = false, encrypted = false, data }) {
      db.prepare(`INSERT INTO media(id,owner_id,kind,mime,original_name,is_public,is_encrypted,data,created_at)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(id, ownerId, kind, mime, String(originalName || '').slice(0, 180), isPublic ? 1 : 0, encrypted ? 1 : 0, data, Date.now());
      return id;
    },
    getMedia(mediaId, requesterId) {
      const media = db.prepare('SELECT * FROM media WHERE id=?').get(mediaId);
      if (!media) return null;
      if (!media.is_public && media.owner_id !== requesterId) {
        const allowed = db.prepare('SELECT 1 FROM messages WHERE attachment_id=? AND (sender_id=? OR recipient_id=?) LIMIT 1').get(mediaId, requesterId, requesterId);
        if (!allowed) return null;
      }
      if (media.is_public && media.owner_id !== requesterId) {
        if (!canViewUserContent(requesterId, media.owner_id)) return null;
        const linkedPosts = db.prepare(`SELECT p.id,p.author_id FROM posts p LEFT JOIN post_attachments a ON a.post_id=p.id
          WHERE p.media_id=? OR a.media_id=?`).all(mediaId, mediaId);
        if (linkedPosts.length && !linkedPosts.some((post) => canViewUserContent(requesterId, post.author_id)
          && !db.prepare('SELECT 1 FROM hidden_posts WHERE post_id=? AND user_id=?').get(post.id, requesterId))) return null;
      }
      return media;
    },
    createPost({ authorId, content, mediaId, attachments = [], poll = null, location = '', mood = '' }) {
      const id = randomUUID();
      inTransaction(() => {
        db.prepare('INSERT INTO posts(id,author_id,content,media_id,created_at,location,mood) VALUES(?,?,?,?,?,?,?)')
          .run(id, authorId, content, mediaId || null, Date.now(), location, mood);
        const list = [...attachments];
        if (mediaId && !list.some((item) => item.mediaId === mediaId)) list.unshift({ kind: 'photo', mediaId, label: '' });
        const insertAttachment = db.prepare(`INSERT INTO post_attachments(id,post_id,kind,media_id,file_id,track_id,label,sort_order)
          VALUES(?,?,?,?,?,?,?,?)`);
        list.forEach((item, index) => insertAttachment.run(randomUUID(), id, item.kind, item.mediaId || null, item.fileId || null, item.trackId || null, item.label || '', index));
        if (poll) db.prepare('INSERT INTO post_polls(post_id,question,options_json,anonymous,allow_multiple) VALUES(?,?,?,?,?)')
          .run(id, poll.question, JSON.stringify(poll.options), poll.anonymous ? 1 : 0, poll.multiple ? 1 : 0);
      });
      return methods.getPost(id, authorId);
    },
    getPost(postId, viewerId) {
      const row = db.prepare(`SELECT p.id,p.content,p.media_id,p.created_at,p.location,p.mood,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,u.pulse_verified AS author_pulse_verified,u.profile_visibility,u.deactivated_at,
          (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
          EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
        FROM posts p JOIN users u ON u.id=p.author_id WHERE p.id=?`).get(viewerId, postId);
      if (!row) return null;
      if (row.author_id !== viewerId && (row.deactivated_at || isBlocked(viewerId, row.author_id)
        || (row.profile_visibility === 'private')
        || (row.profile_visibility === 'friends' && friendshipStatus(viewerId, row.author_id) !== 'accepted'))) return null;
      return serializePostRow(row, viewerId);
    },
    listPosts(viewerId, mineOnly = false, feedFilter = 'all') {
      if (mineOnly) {
        const rows = db.prepare(`SELECT p.id,p.content,p.media_id,p.created_at,p.location,p.mood,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,u.pulse_verified AS author_pulse_verified,u.profile_visibility,u.city,u.interests,u.education,u.deactivated_at,
            (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
            EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
          FROM posts p JOIN users u ON u.id=p.author_id WHERE p.author_id=? ORDER BY p.created_at DESC LIMIT 100`).all(viewerId, viewerId);
        return rows.map((row) => serializePostRow(row, viewerId));
      }
      let visibleSql = `u.profile_visibility='public' OR p.author_id=? OR (u.profile_visibility='friends' AND EXISTS(
        SELECT 1 FROM friendships f WHERE f.status='accepted' AND ((f.user_a_id=? AND f.user_b_id=p.author_id) OR (f.user_a_id=p.author_id AND f.user_b_id=?))
      ))`;
      let visibleParams = [viewerId, viewerId, viewerId];
      if (feedFilter === 'friends') {
        visibleSql = `p.author_id=? OR (u.profile_visibility IN ('public','friends') AND EXISTS(SELECT 1 FROM friendships f WHERE f.status='accepted'
          AND ((f.user_a_id=? AND f.user_b_id=p.author_id) OR (f.user_a_id=p.author_id AND f.user_b_id=?))))`;
        visibleParams = [viewerId, viewerId, viewerId];
      } else if (feedFilter === 'recommendations') {
        visibleSql = `p.author_id<>? AND u.profile_visibility='public'`;
        visibleParams = [viewerId];
      }
      const rows = db.prepare(`SELECT p.id,p.content,p.media_id,p.created_at,p.location,p.mood,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,u.pulse_verified AS author_pulse_verified,u.profile_visibility,u.city,u.interests,u.education,u.deactivated_at,
          (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
          EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
        FROM posts p JOIN users u ON u.id=p.author_id
        WHERE NOT EXISTS (SELECT 1 FROM hidden_posts h WHERE h.post_id=p.id AND h.user_id=?)
          AND u.deactivated_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM blocked_users b WHERE (b.blocker_id=? AND b.blocked_id=p.author_id) OR (b.blocker_id=p.author_id AND b.blocked_id=?))
          AND (${visibleSql})
        ORDER BY p.created_at DESC LIMIT 200`).all(viewerId, viewerId, viewerId, viewerId, ...visibleParams);
      if (feedFilter === 'recommendations') {
        const me = db.prepare('SELECT city,interests,education FROM users WHERE id=?').get(viewerId) || {};
        const tokens = (value) => new Set(foldSearch(value).split(/[^\p{L}\p{N}]+/u).filter((part) => part.length > 2));
        const myInterests = tokens(me.interests);
        const candidateField = (row, field, value) => isFieldVisibleTo(viewerId, row.author_id, field) ? value : '';
        const score = (row) => {
          const city = candidateField(row, 'city', row.city); const education = candidateField(row, 'education', row.education); const interests = candidateField(row, 'interests', row.interests);
          let value = foldSearch(me.city) && foldSearch(me.city) === foldSearch(city) ? 4 : 0;
          if (foldSearch(me.education) && foldSearch(me.education) === foldSearch(education)) value += 2;
          for (const token of tokens(interests)) if (myInterests.has(token)) value += 1;
          value += Math.log1p(row.like_count || 0) * .35;
          value += Math.max(0, 3 - (Date.now() - row.created_at) / 86_400_000 / 7);
          return value;
        };
        rows.sort((a, b) => score(b) - score(a) || b.created_at - a.created_at);
      }
      return rows.slice(0, 100).map((row) => serializePostRow(row, viewerId));
    },
    getUserProfileContent(viewerId, targetId, onlineSet = { has: () => false }) {
      const user = getProfileForViewer(viewerId, targetId, onlineSet.has(targetId));
      if (!user || targetId === viewerId) return null;
      const posts = methods.listPosts(viewerId, false, 'all').filter((post) => post.author.id === targetId);
      const tracks = db.prepare(`SELECT t.id,t.owner_id,t.title,t.artist,t.media_id,t.created_at,u.full_name AS owner_name,u.pulse_verified AS owner_verified,
        EXISTS(SELECT 1 FROM track_favorites f WHERE f.user_id=? AND f.track_id=t.id) AS favorite
        FROM tracks t JOIN users u ON u.id=t.owner_id WHERE t.owner_id=? AND u.deactivated_at IS NULL ORDER BY t.created_at DESC LIMIT 100`)
        .all(viewerId, targetId).map((row) => ({ id: row.id, ownerId: row.owner_id, ownerName: row.owner_name, ownerVerified: Boolean(row.owner_verified), title: row.title, artist: row.artist, mediaUrl: mediaUrl(row.media_id), createdAt: row.created_at, favorite: Boolean(row.favorite) }));
      const clips = methods.listClips(viewerId).filter((clip) => clip.author.id === targetId);
      return { user, posts, tracks, clips };
    },
    updatePost(postId, authorId, content) {
      const post = db.prepare('SELECT id FROM posts WHERE id=? AND author_id=?').get(postId, authorId);
      if (!post) return null;
      db.prepare('UPDATE posts SET content=? WHERE id=? AND author_id=?').run(content, postId, authorId);
      return methods.getPost(postId, authorId);
    },
    deletePost(postId, authorId) {
      return inTransaction(() => {
        const post = db.prepare('SELECT media_id FROM posts WHERE id=? AND author_id=?').get(postId, authorId);
        if (!post) return false;
        const mediaIds = new Set([
          post.media_id,
          ...db.prepare('SELECT media_id FROM post_attachments WHERE post_id=? AND media_id IS NOT NULL').all(postId).map((row) => row.media_id)
        ].filter(Boolean));
        const fileIds = db.prepare('SELECT file_id FROM post_attachments WHERE post_id=? AND file_id IS NOT NULL').all(postId).map((row) => row.file_id);
        db.prepare('DELETE FROM posts WHERE id=? AND author_id=?').run(postId, authorId);
        for (const mediaId of mediaIds) {
          const references = db.prepare(`SELECT
            EXISTS(SELECT 1 FROM users WHERE avatar_media_id=?) AS avatar,
            EXISTS(SELECT 1 FROM posts WHERE media_id=?) AS post,
            EXISTS(SELECT 1 FROM post_attachments WHERE media_id=?) AS attachment,
            EXISTS(SELECT 1 FROM tracks WHERE media_id=?) AS track,
            EXISTS(SELECT 1 FROM clips WHERE media_id=?) AS clip,
            EXISTS(SELECT 1 FROM messages WHERE attachment_id=?) AS message`).get(
            mediaId, mediaId, mediaId, mediaId, mediaId, mediaId
          );
          if (!Object.values(references).some(Boolean)) db.prepare('DELETE FROM media WHERE id=?').run(mediaId);
        }
        const removeUnreferencedFile = db.prepare(`DELETE FROM post_files WHERE id=?
          AND NOT EXISTS(SELECT 1 FROM post_attachments WHERE file_id=?)`);
        for (const fileId of fileIds) removeUnreferencedFile.run(fileId, fileId);
        return true;
      });
    },
    hidePost(postId, userId) {
      return db.prepare('INSERT OR IGNORE INTO hidden_posts(post_id,user_id,created_at) VALUES(?,?,?)').run(postId, userId, Date.now()).changes > 0;
    },
    reportPost(postId, reporterId, reason) {
      return db.prepare('INSERT OR IGNORE INTO post_reports(post_id,reporter_id,reason,created_at) VALUES(?,?,?,?)').run(postId, reporterId, reason, Date.now()).changes > 0;
    },
    togglePostLike(postId, userId) {
      const exists = db.prepare('SELECT 1 FROM post_likes WHERE post_id=? AND user_id=?').get(postId, userId);
      if (exists) db.prepare('DELETE FROM post_likes WHERE post_id=? AND user_id=?').run(postId, userId);
      else db.prepare('INSERT INTO post_likes(post_id,user_id,created_at) VALUES(?,?,?)').run(postId, userId, Date.now());
      return { liked: !exists, likes: db.prepare('SELECT COUNT(*) AS count FROM post_likes WHERE post_id=?').get(postId).count };
    },
    addComment(postId, userId, content) {
      const id = randomUUID();
      db.prepare('INSERT INTO comments(id,post_id,user_id,content,created_at) VALUES(?,?,?,?,?)').run(id, postId, userId, content, Date.now());
      return db.prepare(`SELECT c.id,c.content,c.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,u.pulse_verified AS author_pulse_verified
        FROM comments c JOIN users u ON u.id=c.user_id WHERE c.id=?`).get(id);
    },
    listComments(postId, viewerId = null) {
      return db.prepare(`SELECT c.id,c.content,c.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,u.pulse_verified AS author_pulse_verified
        FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? AND u.deactivated_at IS NULL ORDER BY c.created_at ASC LIMIT 100`)
        .all(postId).filter((row) => !viewerId || !isBlocked(viewerId, row.author_id)).map((row) => {
          const comment = commentToJson(row);
          if (!isFieldVisibleTo(viewerId, row.author_id, 'status')) comment.author.status = '';
          return comment;
        });
    },
    voteOnPoll(postId, userId, optionIndexes) {
      const poll = db.prepare('SELECT options_json,allow_multiple FROM post_polls WHERE post_id=?').get(postId);
      if (!poll) return null;
      const options = JSON.parse(poll.options_json);
      if (!Array.isArray(optionIndexes) || !optionIndexes.length || optionIndexes.some((index) => !Number.isInteger(index) || index < 0 || index >= options.length)) return null;
      const normalized = [...new Set(optionIndexes)].sort((a, b) => a - b);
      if (!poll.allow_multiple && normalized.length > 1) return null;
      db.prepare(`INSERT INTO poll_votes(post_id,user_id,option_indexes,created_at) VALUES(?,?,?,?)
        ON CONFLICT(post_id,user_id) DO UPDATE SET option_indexes=excluded.option_indexes,created_at=excluded.created_at`)
        .run(postId, userId, JSON.stringify(normalized), Date.now());
      return pollForPost(postId, userId);
    },
    createTrack({ ownerId, title, artist, mediaId }) {
      const id = randomUUID();
      db.prepare('INSERT INTO tracks(id,owner_id,title,artist,media_id,created_at) VALUES(?,?,?,?,?,?)').run(id, ownerId, title, artist, mediaId, Date.now());
      return id;
    },
    getTrack(trackId) {
      const row = db.prepare('SELECT id,owner_id,title,artist,media_id FROM tracks WHERE id=?').get(trackId);
      return row ? { id: row.id, ownerId: row.owner_id, title: row.title, artist: row.artist, mediaId: row.media_id } : null;
    },
    listTracks(userId) {
      return db.prepare(`SELECT t.id,t.owner_id,t.title,t.artist,t.media_id,t.created_at,u.full_name AS owner_name,u.pulse_verified AS owner_verified,
        EXISTS(SELECT 1 FROM track_favorites f WHERE f.user_id=? AND f.track_id=t.id) AS favorite
        FROM tracks t JOIN users u ON u.id=t.owner_id WHERE u.deactivated_at IS NULL ORDER BY t.created_at DESC LIMIT 200`).all(userId)
        .filter((row) => canViewUserContent(userId, row.owner_id)).slice(0, 100).map((row) => ({
          id: row.id, ownerId: row.owner_id, ownerName: row.owner_name, ownerVerified: Boolean(row.owner_verified), title: row.title, artist: row.artist,
          mediaUrl: mediaUrl(row.media_id), createdAt: row.created_at, favorite: Boolean(row.favorite)
        }));
    },
    toggleTrackFavorite(userId, trackId) {
      const track = db.prepare('SELECT owner_id FROM tracks WHERE id=?').get(trackId);
      if (!track || !canViewUserContent(userId, track.owner_id)) throw new Error('TRACK_NOT_FOUND');
      const exists = db.prepare('SELECT 1 FROM track_favorites WHERE user_id=? AND track_id=?').get(userId, trackId);
      if (exists) db.prepare('DELETE FROM track_favorites WHERE user_id=? AND track_id=?').run(userId, trackId);
      else db.prepare('INSERT INTO track_favorites(user_id,track_id,created_at) VALUES(?,?,?)').run(userId, trackId, Date.now());
      return { favorite: !exists };
    },
    createClip({ ownerId, caption, mediaId }) {
      const id = randomUUID();
      db.prepare('INSERT INTO clips(id,owner_id,caption,media_id,created_at) VALUES(?,?,?,?,?)').run(id, ownerId, caption, mediaId, Date.now());
      return id;
    },
    listClips(viewerId) {
      return db.prepare(`SELECT c.id,c.caption,c.media_id,c.created_at,u.id AS owner_id,u.full_name,u.username,u.avatar_media_id,u.status,u.pulse_verified AS author_pulse_verified,
        (SELECT COUNT(*) FROM clip_likes l WHERE l.clip_id=c.id) AS like_count,
        EXISTS(SELECT 1 FROM clip_likes l WHERE l.clip_id=c.id AND l.user_id=?) AS liked
        FROM clips c JOIN users u ON u.id=c.owner_id WHERE u.deactivated_at IS NULL ORDER BY c.created_at DESC LIMIT 200`).all(viewerId)
        .filter((row) => canViewUserContent(viewerId, row.owner_id)).slice(0, 100).map((row) => {
          const author = getProfileForViewer(viewerId, row.owner_id, false);
          return {
            id: row.id, caption: row.caption, mediaUrl: mediaUrl(row.media_id), createdAt: row.created_at,
            likes: row.like_count, liked: Boolean(row.liked), comments: methods.listClipComments(row.id, viewerId),
            author: { id: row.owner_id, fullName: row.full_name, username: row.username, avatarUrl: mediaUrl(row.avatar_media_id), status: author?.status || '', pulseVerified: Boolean(row.author_pulse_verified) }
          };
        });
    },
    getClip(clipId, viewerId) {
      const row = db.prepare('SELECT id,owner_id FROM clips WHERE id=?').get(clipId);
      return row && canViewUserContent(viewerId, row.owner_id) ? row : null;
    },
    toggleClipLike(clipId, userId) {
      if (!methods.getClip(clipId, userId)) throw new Error('CLIP_NOT_FOUND');
      const exists = db.prepare('SELECT 1 FROM clip_likes WHERE clip_id=? AND user_id=?').get(clipId, userId);
      if (exists) db.prepare('DELETE FROM clip_likes WHERE clip_id=? AND user_id=?').run(clipId, userId);
      else db.prepare('INSERT INTO clip_likes(clip_id,user_id,created_at) VALUES(?,?,?)').run(clipId, userId, Date.now());
      return { liked: !exists, likes: db.prepare('SELECT COUNT(*) AS count FROM clip_likes WHERE clip_id=?').get(clipId).count };
    },
    addClipComment(clipId, userId, content) {
      const id = randomUUID();
      db.prepare('INSERT INTO clip_comments(id,clip_id,user_id,content,created_at) VALUES(?,?,?,?,?)').run(id, clipId, userId, content, Date.now());
      return db.prepare(`SELECT c.id,c.content,c.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,u.pulse_verified AS author_pulse_verified
        FROM clip_comments c JOIN users u ON u.id=c.user_id WHERE c.id=?`).get(id);
    },
    listClipComments(clipId, viewerId = null) {
      return db.prepare(`SELECT c.id,c.content,c.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,u.pulse_verified AS author_pulse_verified
        FROM clip_comments c JOIN users u ON u.id=c.user_id WHERE c.clip_id=? AND u.deactivated_at IS NULL ORDER BY c.created_at ASC LIMIT 100`)
        .all(clipId).filter((row) => !viewerId || !isBlocked(viewerId, row.author_id)).map((row) => {
          const comment = commentToJson(row);
          if (!isFieldVisibleTo(viewerId, row.author_id, 'status')) comment.author.status = '';
          return comment;
        });
    },
    close() { db.close(); }
  };
  return methods;
}

function serializeMessage(row) {
  if (!row) return null;
  return {
    id: row.id, senderId: row.sender_id, recipientId: row.recipient_id,
    iv: row.iv, ciphertext: row.ciphertext, attachmentId: row.attachment_id || null,
    clientMessageId: row.client_message_id || null, deliveredAt: row.delivered_at || null,
    readAt: row.read_at || null, createdAt: row.created_at
  };
}
function postToJson(row, viewerId) {
  const mediaUrl = row.media_id ? `/api/media/${encodeURIComponent(row.media_id)}` : null;
  const comments = [];
  return {
    id: row.id, content: row.content, mediaUrl, createdAt: row.created_at, likes: row.like_count,
    liked: Boolean(row.liked), author: { id: row.author_id, fullName: row.full_name, username: row.username, avatarUrl: row.avatar_media_id ? `/api/media/${encodeURIComponent(row.avatar_media_id)}` : null, status: row.status || '', pulseVerified: Boolean(row.author_pulse_verified) },
    comments
  };
}
function commentToJson(row) {
  return {
    id: row.id, content: row.content, createdAt: row.created_at,
    author: { id: row.author_id, fullName: row.full_name, username: row.username, avatarUrl: row.avatar_media_id ? `/api/media/${encodeURIComponent(row.avatar_media_id)}` : null, status: row.status || '', pulseVerified: Boolean(row.author_pulse_verified) }
  };
}

module.exports = { createStore };
