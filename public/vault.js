const DB_NAME = 'pulse-device-vault';
const DB_VERSION = 1;
let connection;

function openVault() {
  if (!('indexedDB' in globalThis)) return Promise.reject(new Error('IndexedDB недоступен. Нужен браузер с поддержкой локального хранилища ключей.'));
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('keys')) db.createObjectStore('keys');
      if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Не удалось открыть хранилище устройства.'));
    request.onblocked = () => reject(new Error('Закройте другие вкладки Пульса и повторите попытку.'));
  });
  return connection;
}

function write(storeName, key, value) {
  return openVault().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Не удалось записать данные на устройстве.'));
    transaction.onabort = () => reject(transaction.error || new Error('Запись в локальное хранилище отменена.'));
  }));
}
function read(storeName, key) {
  return openVault().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(key);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('Не удалось прочитать данные устройства.'));
  }));
}
function remove(storeName, key) {
  return openVault().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Не удалось удалить данные устройства.'));
  }));
}

export const savePrivateKey = (userId, key) => write('keys', userId, key);
export const loadPrivateKey = (userId) => read('keys', userId);
export const removePrivateKey = (userId) => remove('keys', userId);
export const saveDraftBlob = (draftId, blob) => write('drafts', draftId, blob);
export const loadDraftBlob = (draftId) => read('drafts', draftId);
export const removeDraftBlob = (draftId) => remove('drafts', draftId);
