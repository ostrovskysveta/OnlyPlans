const rename = document.querySelector('#rename');
const title = document.querySelector('#name');
const editor = document.querySelector('form');
const input = editor.querySelector('input');
const save = document.querySelector('#save');
const hint = document.querySelector('#hint');
const statusMessage = document.querySelector('[role=status]');
const key = 'onlyplans.roadmap.name';
const example = 'Роадмап команды Дизайн';

try {
  title.textContent = localStorage.getItem(key)?.trim() || title.textContent;
} catch {
  // Storage may be disabled for local files.
}

function updateEditor() {
  save.disabled = !input.value.trim();
  hint.textContent = save.disabled
    ? 'Press R or click the field to preview typing · Esc to cancel'
    : 'Enter to save · Esc to cancel';
}

rename.addEventListener('click', () => {
  statusMessage.textContent = '';
  rename.parentElement.hidden = true;
  editor.hidden = false;
  input.value = title.textContent;
  input.focus();
  input.select();
  updateEditor();
  hint.textContent = 'Backspace or click to clear · Esc to cancel';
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
  try {
    localStorage.setItem(key, value);
  } catch {
    statusMessage.textContent = 'Browser storage unavailable. Name changed for this session only.';
  }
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
  if (event.button !== 0) return;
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
  if (event.target === input && !input.value && event.key.toLowerCase() === 'r' &&
      !event.ctrlKey && !event.altKey && !event.metaKey) {
    event.preventDefault();
    preview();
    input.select();
  }
});
