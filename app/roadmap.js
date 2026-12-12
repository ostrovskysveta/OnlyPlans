const rename = document.querySelector('#rename');
const title = document.querySelector('#name');
const editor = document.querySelector('form');
const input = editor.querySelector('input');
const save = document.querySelector('#save');
const hint = document.querySelector('#hint');
const account = JSON.parse(document.querySelector('#boot')?.textContent || 'null');
const demo = !account && new URLSearchParams(location.search).get('demo') === 'hypnotoad';
const prefix = demo ? 'onlyplans.hypnotoad.' : 'onlyplans.';
const example = demo ? 'Гипножаба · Q4' : 'Роадмап команды Дизайн';
const storageError = document.querySelector('#storage-error');
const unsaved = new Set();

function readSetting(key) {
  if (account) {
    if (key === 'roadmap.name') return account.plan.name;
    if (key === 'view') return account.preferences?.view;
    return JSON.stringify(account.preferences?.period ?? null);
  }
  try {
    return localStorage.getItem(prefix + key);
  } catch {
    storageError.textContent = 'Browser storage unavailable. Changes may be lost on reload.';
    return null;
  }
}

function saveSetting(key, value, label) {
  if (account) {
    if (key === 'roadmap.name') {
      account.plan.name = value;
      account.changed('plan');
    } else {
      if (key === 'view') account.preferences.view = value;
      else account.preferences.period = value ? JSON.parse(value) : account.defaultPeriod;
      account.changed('preferences');
    }
    return;
  }
  try {
    if (value === null) localStorage.removeItem(prefix + key);
    else localStorage.setItem(prefix + key, value);
    unsaved.delete(label);
  } catch {
    unsaved.add(label);
  }
  storageError.textContent = unsaved.size
    ? 'Could not save ' + [...unsaved].join(', ') + '. Changes apply to this session only.'
    : '';
}

title.textContent = readSetting('roadmap.name')?.trim() || (demo ? hypnotoad.name : title.textContent);
function updateEditor() {
  save.disabled = !input.value.trim();
  if (account) {
    hint.textContent = 'Enter — сохранить · Esc — отменить';
    return;
  }
  hint.textContent = save.disabled
    ? 'Click the field to preview typing · Esc to cancel'
    : 'Enter to save · Esc to cancel';
}

rename.addEventListener('click', () => {

  rename.parentElement.hidden = true;
  editor.hidden = false;
  input.value = title.textContent;
  input.focus();
  input.select();
  updateEditor();
  if (!account) hint.textContent = 'Backspace or click to clear · Esc to cancel';
});

function finish() {
  editor.hidden = true;
  rename.parentElement.hidden = false;
  rename.focus();
}

editor.addEventListener('submit', event => {
  event.preventDefault();
  const value = input.value.trim();
  if (!value) return;
  title.textContent = value;
  saveSetting('roadmap.name', value, 'roadmap name');
  finish();
});

document.querySelector('#cancel').addEventListener('click', finish);
input.addEventListener('input', updateEditor);

function preview() {
  input.value = example;
  input.setSelectionRange(example.length, example.length);
  updateEditor();
}

// Check the selection before the browser moves the caret on click.
input.addEventListener('mousedown', event => {
  if (account || event.button !== 0) return;
  if (!input.value) {
    event.preventDefault();
    input.focus();
    preview();
  } else if (input.value === title.textContent && input.selectionStart === 0 &&
             input.selectionEnd === input.value.length) {
    event.preventDefault();
    input.focus();
    input.value = '';
    updateEditor();
  }
});

editor.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Escape') finish();
});
