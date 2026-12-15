async function readResponse(response) {
  let payload = null;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok) {
    const error = new Error(payload?.error?.message || 'Не удалось выполнить запрос. Проверьте соединение и попробуйте ещё раз.');
    error.code = payload?.error?.code || '';
    error.status = response.status;
    throw error;
  }
  return payload || {};
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const init = { method: options.method || 'GET', credentials: 'same-origin', cache: 'no-store', headers };
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
    init.body = JSON.stringify(options.body);
  }

  const timeoutMs = Number.isFinite(options.timeout) ? options.timeout : 20_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  init.signal = controller.signal;
  try {
    const response = await fetch(path, init);
    return await readResponse(response);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`Сервер не ответил за ${Math.ceil(timeoutMs / 1000)} секунд. Проверьте подключение и повторите попытку.`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function uploadWithProgress(path, file, headers, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); xhr.open('POST', path); xhr.withCredentials = true; xhr.timeout = 5 * 60 * 1000;
    for (const [key, value] of new Headers(headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (event) => {
      if (typeof onProgress === 'function') onProgress(event.lengthComputable ? event.loaded / event.total * 100 : Math.min(99, event.loaded / file.size * 100), event.loaded, event.total || file.size);
    };
    xhr.onerror = () => reject(new Error('Не удалось загрузить файл. Проверьте соединение и повторите попытку.'));
    xhr.ontimeout = () => reject(new Error('Загрузка заняла слишком много времени. Попробуйте ещё раз.'));
    xhr.onabort = () => reject(new Error('Загрузка отменена.'));
    xhr.onload = () => {
      let payload = null; try { payload = JSON.parse(xhr.responseText); } catch { payload = null; }
      if (xhr.status < 200 || xhr.status >= 300) {
        const error = new Error(payload?.error?.message || 'Не удалось загрузить файл.'); error.code = payload?.error?.code || ''; error.status = xhr.status; reject(error); return;
      }
      if (typeof onProgress === 'function') onProgress(100, file.size, file.size);
      resolve(payload || {});
    };
    xhr.send(file);
  });
}

export async function uploadMedia(file, kind, encrypted = false, onProgress) {
  const path = encrypted ? '/api/media/encrypted' : '/api/media';
  const headers = new Headers({ 'Content-Type': 'application/octet-stream' });
  if (!encrypted) {
    headers.set('X-Media-Kind', kind);
    headers.set('X-File-Name', encodeURIComponent(file.name || 'media'));
  }
  return uploadWithProgress(path, file, headers, onProgress);
}

export async function uploadPostFile(file, onProgress) {
  const type = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(file.type || '') ? file.type : 'application/octet-stream';
  const headers = new Headers({
    'Content-Type': 'application/octet-stream',
    'X-File-Name': encodeURIComponent(file.name || 'Документ'),
    'X-File-Mime': type
  });
  return uploadWithProgress('/api/post-files', file, headers, onProgress);
}

export async function downloadMedia(mediaId) {
  const response = await fetch(`/api/media/${encodeURIComponent(mediaId)}`, { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) {
    let payload;
    try { payload = await response.json(); } catch { payload = null; }
    throw new Error(payload?.error?.message || 'Не удалось загрузить вложение.');
  }
  return response.arrayBuffer();
}

export function mediaUrl(url) {
  if (typeof url !== 'string' || !/^\/api\/media\/[a-f0-9-]{36}$/i.test(url)) return '';
  return url;
}
