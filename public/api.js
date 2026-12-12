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

export async function uploadMedia(file, kind, encrypted = false) {
  const path = encrypted ? '/api/media/encrypted' : '/api/media';
  const headers = new Headers({ 'Content-Type': 'application/octet-stream' });
  if (!encrypted) {
    headers.set('X-Media-Kind', kind);
    headers.set('X-File-Name', encodeURIComponent(file.name || 'media'));
  }
  const response = await fetch(path, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers, body: file });
  return readResponse(response);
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
