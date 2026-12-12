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
      created_at INTEGER NOT NULL,
      FOREIGN KEY(avatar_media_id) REFERENCES media(id) ON DELETE SET NULL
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
  `);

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
    ['profile_visibility', "TEXT NOT NULL DEFAULT 'public'"]
  ];
  for (const [column, definition] of migrations) {
    if (!userColumns.has(column)) db.exec(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
  }
  const messageColumns = new Set(db.prepare('PRAGMA table_info(messages)').all().map((column) => column.name));
  if (!messageColumns.has('client_message_id')) db.exec('ALTER TABLE messages ADD COLUMN client_message_id TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS messages_client_message_idx ON messages(sender_id,client_message_id) WHERE client_message_id IS NOT NULL');
  const legacyUsers = db.prepare(`SELECT id,full_name,username,bio,city,school,education,work,interests FROM users WHERE COALESCE(search_text,'') = ''`).all();
  if (legacyUsers.length) {
    const updateSearchText = db.prepare('UPDATE users SET search_text=? WHERE id=?');
    inTransaction(() => {
      for (const row of legacyUsers) updateSearchText.run(userSearchText(row), row.id);
    });
  }

  const selectUser = db.prepare('SELECT * FROM users WHERE id = ?');
  const selectProfile = db.prepare(`SELECT u.id,u.full_name,u.username,u.public_key,u.avatar_media_id,u.status,u.bio,u.city,u.birth_date,u.gender,u.school,u.education,u.work,u.interests,u.message_privacy,u.profile_visibility,u.created_at FROM users u WHERE u.id = ?`);
  const mediaUrl = (id) => id ? `/api/media/${encodeURIComponent(id)}` : null;
  function publicUser(row, isOnline = false) {
    if (!row) return null;
    let publicKey;
    try { publicKey = typeof row.public_key === 'string' ? JSON.parse(row.public_key) : row.public_key; } catch { publicKey = null; }
    return {
      id: row.id, fullName: row.full_name, username: row.username,
      publicKey, avatarUrl: mediaUrl(row.avatar_media_id), status: row.status || '',
      bio: row.bio || '', city: row.city || '', birthDate: row.birth_date || '',
      gender: row.gender || '', school: row.school || '', education: row.education || '',
      work: row.work || '', interests: row.interests || '',
      messagePrivacy: row.message_privacy || 'everyone', profileVisibility: row.profile_visibility || 'public',
      createdAt: row.created_at, online: Boolean(isOnline)
    };
  }
  function getProfile(id, isOnline = false) { return publicUser(selectProfile.get(id), isOnline); }
  function pairFor(userId, peerId) { return userId < peerId ? [userId, peerId] : [peerId, userId]; }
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
  function canMessage(senderId, recipientId) {
    if (!senderId || !recipientId || senderId === recipientId) return false;
    const recipient = db.prepare('SELECT message_privacy FROM users WHERE id=?').get(recipientId);
    if (!recipient) return false;
    if (recipient.message_privacy === 'everyone' || !recipient.message_privacy) return true;
    if (recipient.message_privacy === 'friends') return friendshipStatus(senderId, recipientId) === 'accepted';
    return false;
  }
  function userForViewer(row, viewerId, isOnline = false, { allowPrivateIdentity = false } = {}) {
    if (!row) return null;
    const relation = row.id === viewerId ? 'self' : friendshipStatus(viewerId, row.id);
    const isFriend = relation === 'accepted';
    const isVisible = row.id === viewerId || row.profile_visibility !== 'friends' || isFriend;
    if (!isVisible && !allowPrivateIdentity) return null;
    const user = publicUser(row, isOnline);
    if (row.id !== viewerId) {
      delete user.messagePrivacy;
      delete user.profileVisibility;
      user.friendshipStatus = relation;
      user.canMessage = canMessage(viewerId, row.id);
    }
    if (!isVisible) {
      Object.assign(user, {
        status: '', bio: '', city: '', birthDate: '', gender: '', school: '',
        education: '', work: '', interests: ''
      });
    }
    return user;
  }
  function getProfileForViewer(viewerId, targetId, isOnline = false, options) {
    return userForViewer(selectProfile.get(targetId), viewerId, isOnline, options);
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
        db.prepare(`INSERT INTO users(id,full_name,username,search_text,login,password_salt,password_hash,password_iterations,public_key,key_backup,bio,city,birth_date,gender,school,education,work,interests,message_privacy,profile_visibility,created_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
          id, account.fullName, account.username, userSearchText(account), account.login,
          account.passwordSalt, account.passwordHash, account.passwordIterations,
          account.publicKey, account.keyBackup, account.bio || '', account.city || '', account.birthDate || '',
          account.gender || '', account.school || '', account.education || '', account.work || '', account.interests || '',
          account.messagePrivacy || 'everyone', account.profileVisibility || 'public', createdAt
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
    searchUsers(criteria, exceptId, onlineSet) {
      const isGenericQuery = typeof criteria === 'string';
      const filters = isGenericQuery ? { q: criteria } : (criteria || {});
      const normalized = Object.fromEntries(Object.entries(filters).map(([key, value]) => [
        key, foldSearch(String(value || '').replace(/^@/, '').slice(0, 80))
      ]));
      const activeFilters = Object.entries(normalized).filter(([, value]) => value);
      const rows = db.prepare(`SELECT id,full_name,username,search_text,public_key,avatar_media_id,status,bio,city,birth_date,gender,school,education,work,interests,message_privacy,profile_visibility,created_at
        FROM users WHERE id<>? ORDER BY full_name COLLATE NOCASE`).all(exceptId)
        .filter((row) => row.profile_visibility !== 'friends' || friendshipStatus(exceptId, row.id) === 'accepted');
      const includes = (value, query) => foldSearch(value).includes(query);
      const genderNames = { female: 'женский', male: 'мужской', other: 'другое' };
      const matches = rows.filter((row) => activeFilters.every(([key, query]) => {
        if (key === 'q') return includes(row.search_text, query);
        if (key === 'firstName') return includes(row.full_name.trim().split(/\s+/)[0] || '', query);
        if (key === 'lastName') return includes(row.full_name.trim().split(/\s+/).at(-1) || '', query);
        if (key === 'username') return includes(row.username, query);
        if (key === 'city') {
          const city = foldSearch(row.city);
          return Boolean(city) && (city.includes(query) || query.includes(city));
        }
        if (key === 'gender') return includes(row.gender, query) || includes(genderNames[row.gender] || '', query);
        if (key === 'school') return includes(row.school, query);
        if (key === 'education') return includes(row.education, query);
        if (key === 'work') return includes(row.work, query);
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
      const userRows = db.prepare(`SELECT id,full_name,username,search_text,public_key,avatar_media_id,status,bio,city,birth_date,gender,school,education,work,interests,message_privacy,profile_visibility,created_at
        FROM users WHERE id<>? ORDER BY created_at DESC`).all(userId);
      return {
        friends: acceptedRows.map((row) => userForViewer(row, userId, onlineSet.has(row.id), { allowPrivateIdentity: true })),
        incomingRequests: incomingRows.map((row) => userForViewer(row, userId, onlineSet.has(row.id), { allowPrivateIdentity: true })),
        users: userRows.map((row) => userForViewer(row, userId, onlineSet.has(row.id))).filter(Boolean)
      };
    },
    requestFriend(userId, peerId) {
      if (!userId || !peerId || userId === peerId || !selectUser.get(peerId)) return 'invalid';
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
      if (!userId || !peerId || userId === peerId) return false;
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
        const row = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,created_at FROM messages
          WHERE (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?) ORDER BY created_at DESC,rowid DESC LIMIT 1`).get(userId, peerId, peerId, userId);
        return { peer, lastMessage: serializeMessage(row) };
      }).filter((chat) => chat.peer && chat.lastMessage);
    },
    listMessages(userId, peerId, limit = 100) {
      const rows = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,created_at FROM messages
        WHERE (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)
        ORDER BY created_at DESC,rowid DESC LIMIT ?`).all(userId, peerId, peerId, userId, limit);
      return rows.reverse().map(serializeMessage);
    },
    createMessage({ id, senderId, recipientId, iv, ciphertext, attachmentId, clientMessageId = null }) {
      if (clientMessageId) {
        const existing = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,created_at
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
      const message = db.prepare(`SELECT id,sender_id,recipient_id,iv,ciphertext,attachment_id,client_message_id,created_at FROM messages WHERE id=?`).get(id);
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
      return media;
    },
    createPost({ authorId, content, mediaId }) {
      const id = randomUUID();
      db.prepare('INSERT INTO posts(id,author_id,content,media_id,created_at) VALUES(?,?,?,?,?)').run(id, authorId, content, mediaId || null, Date.now());
      return methods.getPost(id, authorId);
    },
    getPost(postId, viewerId) {
      const row = db.prepare(`SELECT p.id,p.content,p.media_id,p.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,u.profile_visibility,
          (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
          EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
        FROM posts p JOIN users u ON u.id=p.author_id WHERE p.id=?`).get(viewerId, postId);
      if (!row) return null;
      if (row.profile_visibility === 'friends' && row.author_id !== viewerId
        && friendshipStatus(viewerId, row.author_id) !== 'accepted') return null;
      return postToJson(row, viewerId);
    },
    listPosts(viewerId, mineOnly = false) {
      const rows = mineOnly
        ? db.prepare(`SELECT p.id,p.content,p.media_id,p.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,
            (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
            EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
          FROM posts p JOIN users u ON u.id=p.author_id WHERE p.author_id=? ORDER BY p.created_at DESC LIMIT 100`).all(viewerId, viewerId)
        : db.prepare(`SELECT p.id,p.content,p.media_id,p.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status,
            (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
            EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
          FROM posts p JOIN users u ON u.id=p.author_id
          WHERE NOT EXISTS (SELECT 1 FROM hidden_posts h WHERE h.post_id=p.id AND h.user_id=?)
            AND (u.profile_visibility<>'friends' OR p.author_id=? OR EXISTS(
              SELECT 1 FROM friendships f WHERE f.status='accepted' AND (
                (f.user_a_id=? AND f.user_b_id=p.author_id) OR (f.user_a_id=p.author_id AND f.user_b_id=?)
              )
            ))
          ORDER BY p.created_at DESC LIMIT 100`).all(viewerId, viewerId, viewerId, viewerId, viewerId);
      return rows.map((row) => postToJson(row, viewerId));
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
        db.prepare('DELETE FROM posts WHERE id=? AND author_id=?').run(postId, authorId);
        if (post.media_id) {
          const references = db.prepare(`SELECT
            EXISTS(SELECT 1 FROM users WHERE avatar_media_id=?) AS avatar,
            EXISTS(SELECT 1 FROM posts WHERE media_id=?) AS post,
            EXISTS(SELECT 1 FROM tracks WHERE media_id=?) AS track,
            EXISTS(SELECT 1 FROM clips WHERE media_id=?) AS clip,
            EXISTS(SELECT 1 FROM messages WHERE attachment_id=?) AS message`).get(
            post.media_id, post.media_id, post.media_id, post.media_id, post.media_id
          );
          if (!Object.values(references).some(Boolean)) db.prepare('DELETE FROM media WHERE id=?').run(post.media_id);
        }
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
      return db.prepare(`SELECT c.id,c.content,c.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status
        FROM comments c JOIN users u ON u.id=c.user_id WHERE c.id=?`).get(id);
    },
    listComments(postId) {
      return db.prepare(`SELECT c.id,c.content,c.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status
        FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.created_at ASC LIMIT 100`).all(postId).map(commentToJson);
    },
    createTrack({ ownerId, title, artist, mediaId }) {
      const id = randomUUID();
      db.prepare('INSERT INTO tracks(id,owner_id,title,artist,media_id,created_at) VALUES(?,?,?,?,?,?)').run(id, ownerId, title, artist, mediaId, Date.now());
      return id;
    },
    listTracks(userId) {
      return db.prepare(`SELECT t.id,t.owner_id,t.title,t.artist,t.media_id,t.created_at,u.full_name AS owner_name,
        EXISTS(SELECT 1 FROM track_favorites f WHERE f.user_id=? AND f.track_id=t.id) AS favorite
        FROM tracks t JOIN users u ON u.id=t.owner_id ORDER BY t.created_at DESC LIMIT 100`).all(userId).map((row) => ({
          id: row.id, ownerId: row.owner_id, ownerName: row.owner_name, title: row.title, artist: row.artist,
          mediaUrl: mediaUrl(row.media_id), createdAt: row.created_at, favorite: Boolean(row.favorite)
        }));
    },
    toggleTrackFavorite(userId, trackId) {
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
      return db.prepare(`SELECT c.id,c.caption,c.media_id,c.created_at,u.id AS owner_id,u.full_name,u.username,u.avatar_media_id,u.status,
        (SELECT COUNT(*) FROM clip_likes l WHERE l.clip_id=c.id) AS like_count,
        EXISTS(SELECT 1 FROM clip_likes l WHERE l.clip_id=c.id AND l.user_id=?) AS liked
        FROM clips c JOIN users u ON u.id=c.owner_id ORDER BY c.created_at DESC LIMIT 100`).all(viewerId).map((row) => ({
          id: row.id, caption: row.caption, mediaUrl: mediaUrl(row.media_id), createdAt: row.created_at,
          likes: row.like_count, liked: Boolean(row.liked), comments: methods.listClipComments(row.id),
          author: { id: row.owner_id, fullName: row.full_name, username: row.username, avatarUrl: mediaUrl(row.avatar_media_id), status: row.status }
        }));
    },
    toggleClipLike(clipId, userId) {
      const exists = db.prepare('SELECT 1 FROM clip_likes WHERE clip_id=? AND user_id=?').get(clipId, userId);
      if (exists) db.prepare('DELETE FROM clip_likes WHERE clip_id=? AND user_id=?').run(clipId, userId);
      else db.prepare('INSERT INTO clip_likes(clip_id,user_id,created_at) VALUES(?,?,?)').run(clipId, userId, Date.now());
      return { liked: !exists, likes: db.prepare('SELECT COUNT(*) AS count FROM clip_likes WHERE clip_id=?').get(clipId).count };
    },
    addClipComment(clipId, userId, content) {
      const id = randomUUID();
      db.prepare('INSERT INTO clip_comments(id,clip_id,user_id,content,created_at) VALUES(?,?,?,?,?)').run(id, clipId, userId, content, Date.now());
      return db.prepare(`SELECT c.id,c.content,c.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status
        FROM clip_comments c JOIN users u ON u.id=c.user_id WHERE c.id=?`).get(id);
    },
    listClipComments(clipId) {
      return db.prepare(`SELECT c.id,c.content,c.created_at,u.id AS author_id,u.full_name,u.username,u.avatar_media_id,u.status
        FROM clip_comments c JOIN users u ON u.id=c.user_id WHERE c.clip_id=? ORDER BY c.created_at ASC LIMIT 100`).all(clipId).map(commentToJson);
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
    clientMessageId: row.client_message_id || null, createdAt: row.created_at
  };
}
function postToJson(row, viewerId) {
  const mediaUrl = row.media_id ? `/api/media/${encodeURIComponent(row.media_id)}` : null;
  const comments = [];
  return {
    id: row.id, content: row.content, mediaUrl, createdAt: row.created_at, likes: row.like_count,
    liked: Boolean(row.liked), author: { id: row.author_id, fullName: row.full_name, username: row.username, avatarUrl: row.avatar_media_id ? `/api/media/${encodeURIComponent(row.avatar_media_id)}` : null, status: row.status || '' },
    comments
  };
}
function commentToJson(row) {
  return {
    id: row.id, content: row.content, createdAt: row.created_at,
    author: { id: row.author_id, fullName: row.full_name, username: row.username, avatarUrl: row.avatar_media_id ? `/api/media/${encodeURIComponent(row.avatar_media_id)}` : null, status: row.status || '' }
  };
}

module.exports = { createStore };
