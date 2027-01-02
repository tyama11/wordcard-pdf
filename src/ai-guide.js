import jaMessages from './locales/ja.js';
import { t, onLocaleChange } from './i18n.js';

export const AI_CSV_PROMPT = jaMessages['ai.prompt'];

let revertTimer = null;

export function handleCopy() {
  const button = document.getElementById('ai-prompt-copy');
  const status = document.getElementById('ai-copy-status');
  const details = document.getElementById('ai-prompt-details');

  const showFailure = () => {
    if (status) {
      status.textContent = t('ai.copyFailed');
    }
    if (details) {
      details.open = true;
    }
  };

  if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
    showFailure();
    return;
  }

  navigator.clipboard.writeText(t('ai.prompt')).then(
    () => {
      if (status) {
        status.textContent = '';
      }
      if (button) {
        if (revertTimer) {
          clearTimeout(revertTimer);
        }
        button.textContent = t('ai.copied');
        revertTimer = setTimeout(() => {
          button.textContent = t('ai.copy');
          revertTimer = null;
        }, 2000);
      }
    },
    () => {
      showFailure();
    }
  );
}

export function renderAiGuide() {
  const pre = document.getElementById('ai-prompt-text');
  if (pre) {
    pre.textContent = t('ai.prompt');
  }

  const button = document.getElementById('ai-prompt-copy');
  if (button && !revertTimer) {
    button.textContent = t('ai.copy');
  }
}

export function initAiGuide() {
  renderAiGuide();

  const button = document.getElementById('ai-prompt-copy');
  if (button) {
    button.addEventListener('click', handleCopy);
  }

  onLocaleChange(() => {
    renderAiGuide();
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAiGuide);
  } else {
    initAiGuide();
  }
}
