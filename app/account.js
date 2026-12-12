(() => {
  const state = JSON.parse(document.querySelector('#boot').textContent);
  const select = selector => document.querySelector(selector);
  const messages = {
    400:'Проверьте данные.', 401:'Сессия истекла. Войдите снова.',
    403:'Нет доступа или сменилась учётная запись. Обновите страницу.',
    409:'В другой вкладке сохранена новая версия. Скопируйте свои изменения перед обновлением страницы.',
    413:'Слишком большой план.', 422:'Проверьте названия, даты и список исполнителей.'
  };
  async function send(endpoint,method,body) {
    const response = await fetch('/api/'+endpoint,{
      method,headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},
      body:JSON.stringify(body)
    });
    if (!response.ok) throw new Error(messages[response.status] || 'Не удалось сохранить данные.');
    return response.json();
  }
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  async function logout() {
    try {
      await send('logout','POST');
      location.replace('/');
    } catch { alert('Не удалось подтвердить выход. Обновите страницу и повторите попытку.'); }
  }
  if (!state.plan) {
    const notice = select('#notice');
    if (!state.csrf) {
      select('#login').hidden = false;
      select('.provider').hidden = !state.enabled;
      select('#setup').hidden = state.enabled;
      select('code').textContent = location.origin+'/auth/yandex/callback';
      if (new URLSearchParams(location.search).has('error')) {
        notice.textContent = 'Не удалось войти через Яндекс. Повторите вход.';
      }
      return;
    }
    select('#first').hidden = false;
    select('#leave').onclick = logout;
    select('form').onsubmit = async event => {
      event.preventDefault();
      const form = event.target;
      const fields = new FormData(form);
      form.querySelector('button').disabled = true;
      try {
        await send('plan','POST',{plan:{name:fields.get('name').trim(),
          description:fields.get('description').trim(),initiatives:[]}});
        location.replace('/');
      } catch (error) {
        notice.textContent = error.message;
        form.querySelector('button').disabled = false;
      }
    };
    return;
  }

  document.body.classList.add('personal');
  document.title = 'OnlyPlans · Мой роадмап';
  const reader = account.role === 'reader';
  select('#period').addEventListener('beforetoggle', event=>{
    if (event.newState !== 'open') return;
    const bottom = select('.dates').getBoundingClientRect().bottom;
    const panel = event.target;
    if (innerHeight <= 540) {
      panel.style.top = '8px';
      panel.style.maxHeight = 'calc(100dvh - 16px)';
    } else {
      panel.style.top = bottom + scrollY + 8 + 'px';
      panel.style.maxHeight = Math.max(270, innerHeight - bottom - 20) + 'px';
    }
  });
  select('.workspace').textContent = {owner:'Владелец',editor:'Редактор',reader:'Читатель'}[account.role];
  select('.profile').outerHTML = '<button id="leave">Выйти</button>';
  select('#rename').disabled = reader;
  select('#rename').title = reader ? 'Только просмотр' : 'Изменить название';
  select('.heading input').maxLength = 120;
  select('.heading').insertAdjacentHTML('afterend',`
    <div class="actions">
      <button id="details">Описание</button>
      <button id="add-stage" class="primary">+ Этап</button>
      <span role="status" id="sync"></span>
      <button id="retry" hidden>Повторить</button>
      <button id="export" hidden>Скачать копию</button>
    </div>
    <dialog aria-labelledby="modal-heading">
      <form class="details">
        <h2 id="modal-heading"></h2>
        <label>Описание<textarea name="description" rows="4" maxlength="2000"></textarea></label>
        <div role="alert"></div>
        <button class="primary">Подтвердить</button>
        <button type="button">Закрыть</button>
      </form>
    </dialog>`);
  const sync = select('#sync');
  const pending = new Set();
  let saving = false;
  function dirty() { return saving || pending.size > 0; }
  window.addEventListener('beforeunload',event=>{
    if (dirty()) { event.preventDefault(); event.returnValue = true; }
  });
  select('#leave').onclick = () => {
    if (saving) return alert('Дождитесь окончания сохранения.');
    if (dirty() && !confirm('Несохранённые изменения будут потеряны. Выйти без сохранения?')) return;
    pending.clear();
    logout();
  };
  select('#export').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(account.plan,null,2)],{type:'application/json'}));
    link.download = 'onlyplans.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
  async function flush() {
    if (saving) return;
    saving = true;
    select('#retry').hidden = true;
    sync.textContent = 'Сохраняем…';
    while (pending.size) {
      const field = pending.values().next().value;
      pending.delete(field);
      try {
        if (field==='plan') {
          const result = await send('plan','PUT',{plan:account.plan,version:account.version});
          account.version = result.version;
        } else await send('preferences','PUT',account.preferences);
      } catch(error) {
        pending.add(field);
        storageError.textContent = 'Изменения не сохранены. '+error.message;
        sync.textContent = '';
        select('#retry').hidden = select('#export').hidden = false;
        saving = false;
        return;
      }
    }
    saving = false;
    storageError.textContent = '';
    select('#export').hidden = true;
    sync.textContent = 'Сохранено';
  }
  select('#retry').onclick = flush;
  account.changed = field => { pending.add(field); flush(); };

  const modal = select('dialog');
  const form = select('dialog form');
  const fields = form.elements;
  const stageButton = select('#add-stage');
  stageButton.hidden = reader;
  stageButton.disabled = !account.plan.initiatives.length;
  select('dialog [type=button]').onclick = () => modal.close();
  function show(heading, names, apply) {
    form.reset();
    select('#modal-heading').textContent = heading;
    select('dialog [role=alert]').textContent = '';
    for (const field of form.querySelectorAll('input,textarea,select')) {
      field.disabled = field.parentElement.hidden = !names.includes(field.name);
    }
    select('dialog .primary').hidden = reader;
    form.onsubmit = event => {
      event.preventDefault();
      if (reader) return;
      const message = apply();
      if (message) {
        select('dialog [role=alert]').textContent = message;
        return;
      }
      modal.close();
      account.render();
      account.changed('plan');
    };
    modal.showModal();
  }
  select('#details').onclick = () => {
    show('Описание роадмапа',['description'],()=>{
      account.plan.description = fields.description.value.trim();
    });
    fields.description.readOnly = reader;
    fields.description.value = account.plan.description;
  };
  stageButton.onclick = () => account.stageTools.library();
})();
