(() => {
  'use strict';

  let ready = false;
  const markReady = () => { ready = true; };
  window.addEventListener('pulse:ready', markReady, { once: true });

  function showBootError(title, message) {
    const mount = document.querySelector('#app');
    if (ready || !mount || !mount.querySelector('.boot-screen')) return;

    const shell = document.createElement('main');
    shell.className = 'auth-shell';
    const card = document.createElement('section');
    card.className = 'auth-card';
    const brand = document.createElement('div');
    brand.className = 'auth-brand';
    const wordmark = document.createElement('strong');
    wordmark.textContent = 'ПУЛЬС';
    brand.append(wordmark);
    const heading = document.createElement('h1');
    heading.className = 'auth-title';
    heading.textContent = title;
    const details = document.createElement('p');
    details.className = 'auth-subtitle';
    details.textContent = message;
    const reload = document.createElement('button');
    reload.className = 'primary-button auth-submit';
    reload.type = 'button';
    reload.textContent = 'Перезагрузить страницу';
    reload.addEventListener('click', () => window.location.reload());
    card.append(brand, heading, details, reload);
    shell.append(card);
    mount.replaceChildren(shell);
  }

  if (window.location.protocol === 'file:') {
    showBootError('Нужен локальный сервер', 'Не открывайте index.html двойным щелчком. В папке проекта выполните npm start, затем откройте http://localhost:3000.');
    ready = true;
    return;
  }

  window.addEventListener('error', (event) => {
    if (event.target !== window) {
      if (event.target?.tagName !== 'SCRIPT' || event.target.type !== 'module') return;
      showBootError('Не удалось загрузить приложение', 'Не загрузился клиентский модуль. Проверьте соединение и обновите страницу.');
      return;
    }
    showBootError('Не удалось запустить приложение', 'В браузере возникла ошибка при запуске. Обновите страницу; если это повторится, проверьте консоль разработчика.');
  }, true);

  window.addEventListener('unhandledrejection', () => {
    showBootError('Не удалось запустить приложение', 'Запуск прервался из-за ошибки. Обновите страницу; если это повторится, проверьте консоль разработчика.');
  });

  window.setTimeout(() => {
    showBootError('Сервер не ответил', 'ПУЛЬС не получил ответ API при запуске. Проверьте соединение с сервером и попробуйте снова.');
  }, 12_000);
})();
