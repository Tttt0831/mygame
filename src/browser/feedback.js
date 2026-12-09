(function () {
  'use strict';

  const dialog = document.getElementById('feedback');
  const form = document.getElementById('feedback-form');
  const status = document.getElementById('feedback-status');
  const submit = form.querySelector('[type="submit"]');
  const game = globalThis.lastStandGame;
  let submissionId;

  document.getElementById('open-feedback').addEventListener('click', () => {
    game.clearInput();
    if (game.state === 'playing' && !game.modal) game.openModal('pause');
    dialog.showModal();
  });
  document.getElementById('close-feedback').addEventListener('click', () => dialog.close());
  form.addEventListener('input', () => {
    if (!submit.disabled) {
      submissionId = undefined;
      status.textContent = '';
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const message = form.elements.message.value.trim();
    if (!message) {
      status.textContent = '请填写留言。';
      form.elements.message.focus();
      return;
    }
    if (!window.isSecureContext || location.protocol === 'file:') {
      status.textContent = '请打开在线试玩页面提交留言。';
      return;
    }
    submissionId ||= crypto.randomUUID();
    submit.disabled = true;
    form.elements.author.readOnly = form.elements.message.readOnly = true;
    status.textContent = '正在提交…';
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: submissionId, author: form.elements.author.value.trim(), message }),
        signal: AbortSignal.timeout(12000)
      });
      if (response.status !== 201) throw new Error('Feedback could not be accepted');
      form.reset();
      submissionId = undefined;
      status.textContent = '已送达开发者，谢谢试玩！';
    } catch (_) {
      status.textContent = '提交失败，留言仍在输入框中，可以重试。';
    } finally {
      submit.disabled = false;
      form.elements.author.readOnly = form.elements.message.readOnly = false;
    }
  });
})();
