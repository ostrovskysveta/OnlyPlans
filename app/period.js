(() => {
  const panel = document.querySelector('#period');
  const trigger = document.querySelector('.dates');
  const calendar = document.querySelector('.calendar');
  const find = selector => panel.querySelector(selector);
  const dayMs = 86400000;
  const day = iso => Date.parse(iso) / dayMs;
  const date = n => new Date(n * dayMs);
  const monthOf = n => date(n).getUTCFullYear() * 12 + date(n).getUTCMonth();
  const firstDay = month => Date.UTC(Math.floor(month / 12), month % 12, 1) / dayMs;
  const format = (n, options) => date(n).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
  const short = n => format(n, { month: 'short', day: '2-digit' });
  const full = n => format(n, { month: 'short', day: '2-digit', year: 'numeric' });
  const monthName = m => format(firstDay(m), { month: 'long', year: 'numeric' });
  const now = new Date();
  const today = account ? Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / dayMs : day('2026-11-26');
  const initial = account ? [today, today + 27] : demo ? [day('2026-12-01'), day('2026-12-31')] : [day('2026-11-02'), day('2027-01-25')];
  if (account) {
    account.defaultPeriod = initial;
    account.preferences ??= {view:'initiatives', period:initial};
    find('.period-top span').textContent = 'Today · ' + full(today);
  }
  const storageKey = 'roadmap.period';
  let applied = initial;
  try {
    const saved = JSON.parse(readSetting(storageKey));
    if (Array.isArray(saved) && saved.length === 2 && saved.every(Number.isInteger) &&
        saved[0] <= saved[1] && saved[0] >= day('1900-01-01') && saved[1] <= day('2100-12-31')) {
      applied = saved;
    }
  } catch {
    // Local file storage can be unavailable.
  }

  let start, end, month;
  function element(parent, tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    parent.append(el);
    return el;
  }

  function buildMonths() {
    panel.querySelectorAll('.month').forEach((box, index) => {
      const m = month + index;
      box.replaceChildren();
      element(box, 'h3', '', monthName(m));
      const weekdays = element(box, 'div', 'weekdays', '');
      for (const label of ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']) {
        element(weekdays, 'span', '', label);
      }
      const grid = element(box, 'div', 'days', '');
      const first = firstDay(m);
      for (let n = first; n < firstDay(m + 1); n++) {
        const button = element(grid, 'button', '', n - first + 1);
        button.dataset.day = n;
        button.setAttribute('aria-label', full(n));
        if (n === first) button.style.gridColumnStart = (date(n).getUTCDay() + 6) % 7 + 1;
        if ([0, 6].includes(date(n).getUTCDay())) button.classList.add('weekend');
        if (n === today) button.setAttribute('aria-current', 'date');
      }
    });
    find('#prev').disabled = month <= 1900 * 12;
    find('#next').disabled = month >= 2100 * 12 + 10;
    paintSelection();
  }

  function paintSelection() {
    const pending = end == null;
    const count = pending ? 0 : end - start + 1;
    find('#start').textContent = full(start);
    find('#end').textContent = pending ? 'Choose end date' : full(end);
    find('#end').classList.toggle('pending', pending);
    find('#prompt').textContent = pending ? 'Now choose the end date.' : 'Choose a start date, then an end date.';
    find('#apply').disabled = pending;
    find('#count').textContent = pending ? 'Select an end date' : count + (count === 1 ? ' day selected' : ' days selected');
    let note = 'Apply to confirm this period, or cancel to keep the current one.';
    if (pending) note = 'Choose an end date. Your current roadmap period is unchanged.';
    else if (start === applied[0] && end === applied[1]) note = 'The current period continues through ' + full(end) + '.';
    find('#note').textContent = note;
    for (const button of panel.querySelectorAll('[data-day]')) {
      const n = Number(button.dataset.day);
      const edge = n === start || n === end;
      button.classList.toggle('edge', edge);
      button.classList.toggle('inside', !pending && n > start && n < end);
      button.setAttribute('aria-pressed', edge || (!pending && n > start && n < end));
    }
  }

  function showMonth(m) {
    month = Math.min(2100 * 12 + 10, Math.max(1900 * 12, m));
    buildMonths();
  }
  panel.addEventListener('beforetoggle', event => {
    if (event.newState !== 'open') return;
    [start, end] = applied;
    showMonth(monthOf(start));
    panel.scrollTop = 0;
  });
  find('#prev').onclick = () => showMonth(month - 1);
  find('#next').onclick = () => showMonth(month + 1);
  find('#start').onclick = () => {
    [start, end] = applied;
    showMonth(monthOf(start));
  };
  find('#end').onclick = () => {
    const target = end ?? start;
    end = null;
    if (monthOf(target) < month || monthOf(target) > month + 1) showMonth(monthOf(target) - 1);
    else paintSelection();
  };
  panel.addEventListener('click', event => {
    if (!event.target.matches('[data-day]')) return;
    const n = Number(event.target.dataset.day);
    if (end != null || n < start) {
      start = n;
      end = null;
    } else end = n;
    paintSelection();
  });
  find('#apply').onclick = () => {
    if (end == null) return;
    if (account && end - start > 3660) {
      find('#note').textContent = 'Выберите период не более 3661 дня.';
      return;
    }
    applied = [start, end];
    saveSetting(storageKey, JSON.stringify(applied), 'period');
    drawTimeline();
    panel.hidePopover();
    trigger.focus();
  };

  const timeline = calendar.closest('.timeline');
  timeline.classList.toggle('demo', demo);
  const labels = timeline.querySelector('.labels');
  const views = document.querySelectorAll('[data-view]');
  let people = readSetting('view') === 'people';

  // Offsets are measured in days from Nov 2, with an exclusive end.
  const roles = {
    Alex: ['Development', 'development'],
    Nikita: ['QA', 'testing'],
    Lena: ['Launch', 'launch'],
    Katya: ['Results evaluation', 'results'],
    Sveta: ['User research', 'research'],
    Dasha: ['UX/UI design', 'design'],
    Misha: ['Analytics', 'analytics'],
    Ilya: ['Technical analysis', 'technical'],
    Anna: ['Hypothesis', 'hypothesis']
  };
  const sample = [
    ['Redesign onboarding experience', 'research', [
      ['Sveta', 0, 14], ['Dasha', 14, 28], ['Alex', 28, 56], ['Nikita', 56, 70], ['Lena', 70, 80]
    ]],
    ['Launch subscription model', 'development', [
      ['Misha', 7, 21], ['Ilya', 21, 35], ['Alex', 35, 63], ['Nikita', 63, 77]
    ]],
    ['Improve payment conversion', 'design', [
      ['Misha', 0, 14], ['Dasha', 14, 28], ['Alex', 28, 49], ['Katya', 49, 63]
    ]],
    ['Introduce personalized recommendations', 'launch', [
      ['Sveta', 21, 35], ['Dasha', 35, 49], ['Alex', 49, 77]
    ]],
    ['Expand reporting capabilities', 'technical', [
      ['Ilya', 14, 28], ['Dasha', 28, 42], ['Alex', 42, 70], ['Nikita', 70, 80]
    ]],
    ['Improve customer retention', 'testing', [
      ['Sveta', 7, 21], ['Anna', 21, 35], ['Dasha', 35, 49], ['Alex', 49, 70], ['Katya', 70, 80]
    ]]
  ];
  const directory = Object.assign(Object.create(null), account ? {} : demo ? hypnotoad.people : Object.fromEntries(
    Object.entries(roles).map(([name, [role]]) => [name, {name, role}])
  ));
  const initiatives = account ? [] : demo ? structuredClone(hypnotoad.initiatives) : sample.map(([name, color, stages]) => ({
    name, color,
    tasks: stages.map(([owner, from, until]) => ({
      owners: [owner], from: initial[0] + from, to: initial[0] + until - 1,
      stage: owner === 'Nikita' ? 'Testing' : roles[owner][0], color: roles[owner][1]
    }))
  }));
  const canCreate = !account || account.role !== 'reader';
  const extra = [];
  if (!account) {
    try {
      const saved = JSON.parse(readSetting('initiatives'));
      if (Array.isArray(saved)) {
        for (const item of saved) {
          if (typeof item?.name !== 'string' || !item.name.trim() || typeof item.description !== 'string') continue;
          extra.push({name:item.name, description:item.description});
          initiatives.push({...item, tasks:[]});
        }
      }
    } catch {
      storageError.textContent = 'Не удалось прочитать локальные инициативы.';
    }
  }
  const palette = ['research','development','testing','launch','design','technical'];
  const normalize = task => ({...task, from: task.from ?? day(task.start), to: task.to ?? day(task.end)});
  let local = {};
  if (!account) {
    try { local = JSON.parse(readSetting('schedule')) || {}; } catch { local = {}; }
    initiatives.forEach((project, i) => {
      project.tasks = (local.rows?.[i] ?? project.tasks).map(normalize);
      project.color ??= palette[i % palette.length];
    });
    for (const [id, person] of Object.entries(local.directory || {})) directory[id] = person;
  }
  let tasks = [];
  function refresh() {
    if (account) {
      for (const id of Object.keys(directory)) delete directory[id];
      for (const name of account.plan.directory ?? []) directory[name]={name,role:''};
      initiatives.length = 0;
      for (const project of account.plan.initiatives) {
        const color = palette[initiatives.length % palette.length];
        for (const task of project.tasks) {
          for (const person of task.owners) directory[person] = {name:person,role:''};
        }
        initiatives.push({...project,color,tasks:project.tasks.map(t=>normalize({color,...t}))});
      }
    }
    tasks = initiatives.flatMap(project => project.tasks.map((task,slot) => ({...task,slot,project})));
    drawTimeline();
  }
  if (account) account.render = refresh;

  function commit(projects, magnetic) {
    const x = calendar.parentElement.scrollLeft, y = timeline.scrollTop;
    if (account) {
      account.plan.initiatives = projects.map(({name,description,tasks})=>({
        name,description,tasks:tasks.map(({stage,from,to,owners,type,category,color})=>({
          stage,owners,type,category,color,
          start:date(from).toISOString().slice(0,10), end:date(to).toISOString().slice(0,10)
        }))
      }));
      account.plan.directory = Object.keys(directory);
      account.plan.magnetic = magnetic;
      account.changed('plan');
    } else {
      projects.forEach((project,i)=>{ initiatives[i].tasks = project.tasks; });
      saveSetting('schedule',JSON.stringify({magnetic,rows:projects.map(p=>p.tasks),directory}),'stages');
    }
    refresh();
    calendar.parentElement.scrollLeft = x;
    timeline.scrollTop = y;
  }

  const dialog = document.querySelector('#initiative-dialog');
  const form = dialog.querySelector('form');
  const {initiativeName, summary} = form.elements;
  const submit = form.querySelector('[type=submit]');
  const warning = form.querySelector('[role=alert]');
  const info = document.querySelector('#initiative-info');
  info.querySelector('button').onclick = () => info.close();

  function openInitiative() {
    if (!canCreate) return;
    form.reset();
    warning.textContent = '';
    submit.disabled = true;
    dialog.showModal();
  }
  initiativeName.oninput = () => { submit.disabled = !initiativeName.value.trim(); };
  form.querySelector('[type=button]').onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    const name = initiativeName.value.trim();
    if (!dialog.open || !canCreate || !name) return;
    if (initiatives.length >= 200) {
      warning.textContent = 'В плане уже 200 инициатив.';
      return;
    }
    const project = {name, description:summary.value.trim()};
    dialog.close();
    if (account) {
      account.plan.initiatives.push({...project, tasks:[]});
      document.querySelector('#add-stage').disabled = false;
      account.render();
      account.changed('plan');
    } else {
      extra.push(project);
      initiatives.push({...project, color:palette[initiatives.length % palette.length],tasks:[]});
      saveSetting('initiatives', JSON.stringify(extra), 'initiatives');
      drawTimeline();
    }
    const row = labels.lastElementChild;
    row.classList.add('just-added');
    row.querySelector('.initiative-name').focus({preventScroll:true});
    row.scrollIntoView({block:'nearest'});
  };

  // Count simultaneous initiatives, joining adjacent intervals with the same peak.
  function peakFor(items) {
    const changes = new Map();
    // Merge overlapping contributions within each initiative before counting.
    const ends = new Map();
    for (const {project,left,right} of [...items].sort((a,b)=>a.left-b.left)) {
      const previous = ends.get(project);
      if (previous >= right) continue;
      ends.set(project,right);
      const start = previous >= left ? previous+1 : left;
      changes.set(start, (changes.get(start) || 0) + 1);
      changes.set(right + 1, (changes.get(right + 1) || 0) - 1);
    }
    let peak = {count: 0};
    let active = 0;
    const days = [...changes.keys()].sort((a, b) => a - b);
    for (let i = 0; i < days.length - 1; i++) {
      const left = days[i], right = days[i+1] - 1;
      active += changes.get(left);
      if (active > peak.count) peak = {count: active, left, right};
      else if (active === peak.count && left === peak.right + 1) peak.right = right;
    }
    return peak;
  }

  function drawRows(a, b, scale, original) {
    const visible = tasks.filter(task => task.from <= b && task.to >= a)
      .map(task => ({...task, left: Math.max(a, task.from), right: Math.min(b, task.to)}));
    const groups = people ? Object.keys(directory) : initiatives;
    timeline.classList.toggle('variable-rows', !!account || demo || people);
    const heading = element(labels, 'div', 'row-title', people ? 'PEOPLE' : 'INITIATIVES');
    if (!people) {
      element(heading, 'span', 'total', initiatives.length);
      if (canCreate) {
        const add = element(labels, 'button', 'plus', '+');
        add.id = 'add-project';
        add.title = 'Добавить инициативу';
        add.setAttribute('aria-label', add.title);
        add.setAttribute('aria-haspopup', 'dialog');
        add.onclick = openInitiative;
      }
    }
    let top = 63;
    function place(el, range, gap) {
      el.style.left = 'calc(' + scale(range.left) + ' + ' + gap + 'px)';
      el.style.right = 'calc(100% - ' + scale(range.right + 1) + ' + ' + gap + 'px)';
    }
    for (const [index, group] of groups.entries()) {
      const items = visible.filter(task => people ? task.owners.includes(group) : task.project === group);
      if (people && !items.length) continue;
      const peak = people && peakFor(items);
      const layout = !people && Schedule.lanes(items,a,b);
      const height = people
        ? Math.max(peak.count > 1 ? 140 : 72, items.length * 40 + (items.length >= 6 ? 32 : 12))
        : layout.height;
      const row = element(labels, 'div', people ? 'person' : 'initiative', '');
      row.style.height = height + 'px';
      const line = element(calendar, 'div', 'row-divider', '');
      line.style.top = top + 'px';
      if (people) {
        element(row, 'strong', '', directory[group].name);
        element(row, 'div', 'role', directory[group].role);
        if (peak.count > 1) {
          element(row, 'div', 'overlap', peak.count + ' parallel initiatives');
          element(row, 'div', 'peak-dates', short(peak.left) + '–' + short(peak.right));
          if (peak.count >= 3) {
            const highlight = element(calendar, 'div', 'peak', '');
            place(highlight, peak, 0);
            highlight.style.top = (top + 1) + 'px';
            highlight.style.height = height - 1 + 'px';
          }
        }
      } else {
        element(row, 'span', 'number', String(index + 1).padStart(2, '0'));
        const name = element(row, 'button', 'initiative-name', group.name);
        name.title = group.name;
        name.setAttribute('aria-haspopup', 'dialog');
        name.onclick = () => {
          info.querySelector('h2').textContent = group.name;
          info.querySelector('p').textContent = group.description || 'Описание не добавлено.';
          info.showModal();
        };
      }
      items.forEach((task, lane) => {
        const owners = task.owners.map(id => directory[id]?.name || id).join(', ') || 'Unassigned';
        const label = task.id ? task.id + ' ' + task.stage : task.stage;
        const bar = people
          ? element(calendar, 'div', 'contribution ' + task.project.color, task.id ? task.id + ' · ' + task.project.name : task.project.name)
          : element(calendar, 'div', 'stage ' + task.color, label);
        if (!people) element(bar, 'div', '', owners);
        tools.bind(bar, initiatives.indexOf(task.project), task.slot, task.to <= b);
        if (task.id) bar.dataset.work = task.id;
        bar.title = [task.project.name, label, owners, full(task.from) + ' – ' + full(task.to)].join(' · ');
        bar.setAttribute('aria-label', bar.title);
        bar.style.top = top + (people ? 13 + 40 * lane : 19 + 68 * layout.positions.get(task)) + 'px';
        place(bar, task, 4);
      });
      if (canCreate && !people) {
        const plus = element(row,'button','row-add','+');
        plus.title = 'Add stage to ' + group.name;
        plus.setAttribute('aria-label',plus.title);
        plus.onclick = () => tools.library(index);
        if (!group.tasks.length || (original && items.length && Math.max(...items.map(t=>t.right)) <= b-5)) {
          const add = element(calendar,'button','add-stage', account ? '+ Этап' : '+ Add');
          add.style.top = top + 31 + 'px';
          add.style.left = !items.length ? '12px' : 'calc(' + scale(Math.max(...items.map(t=>t.right))+1) + ' + 8px)';
          add.onclick = () => tools.library(index);
        }
      }
      top += height;
    }
    if ((account || demo) && top > 63) {
      element(calendar, 'div', 'row-divider', '').style.top = top + 'px';
    }
    if (!visible.some(task => !people || task.owners.length)) {
      if (!people && !initiatives.length && canCreate) {
        element(calendar, 'button', 'empty first-initiative', '+ Добавить инициативу').onclick = openInitiative;
      } else if (people || !canCreate || initiatives.some(i=>i.tasks.length)) {
        const empty = element(calendar, 'div', 'empty', 'No tasks in this period');
        if (account && !people && canCreate) empty.style.left = '125px';
      }
    }
    timeline.style.setProperty('--content-height', Math.max(top + 1, 641) + 'px');
  }

  for (const button of views) {
    button.onclick = () => {
      const scroll = calendar.parentElement.scrollLeft;
      people = button.dataset.view === 'people';
      saveSetting('view', button.dataset.view, 'view');
      drawTimeline();
      calendar.parentElement.scrollLeft = scroll;
    };
  }
  document.querySelector('#reset-period').onclick = () => {
    applied = initial;
    saveSetting(storageKey, null, 'period');
    drawTimeline();
  };

  function weekLabel(a, b) {
    const label = n => short(n).split(' ').reverse().join(' ');
    if (a === b) return label(a);
    return (monthOf(a) === monthOf(b) ? label(a).slice(0, 2) : label(a)) + '–' + label(b);
  }

  function drawTimeline() {
    const [a, b] = applied;
    const length = b - a + 1;
    const daily = length <= 31;
    const original = !account && !demo && a === initial[0] && b === initial[1];
    const marker = original ? day('2026-11-18') : today;
    const scale = n => (n - a) * 100 / length + '%';
    trigger.querySelector('span').textContent = short(a) + ' – ' + short(b);
    timeline.classList.toggle("people", people);
    timeline.scrollTop = 0;
    document.querySelector(".legend").hidden = !people;
    document.querySelector(".view-tools").hidden = !people;
    views.forEach(button => button.setAttribute("aria-pressed", (button.dataset.view === "people") === people));
    labels.replaceChildren();
    calendar.replaceChildren();
    calendar.classList.toggle('original', original);
    calendar.parentElement.scrollLeft = 0;
    calendar.closest('.timeline').classList.toggle('daily', daily);
    calendar.style.minWidth = length * (daily ? (demo ? 84 : 68) : 14) + 'px';
    calendar.style.width = original ? '1190px' : '100%';
    for (let m = monthOf(a); m <= monthOf(b); m++) {
      const from = Math.max(a, firstDay(m));
      const until = Math.min(b + 1, firstDay(m + 1));
      const label = element(calendar, 'div', 'month-label', '');
      element(label, 'span', '', daily ? monthName(m) : format(from, {month:'long'}));
      label.style.left = scale(from);
      label.style.width = scale(a + until - from);
      label.title = monthName(m);
    }
    const step = daily ? 1 : 7;
    for (let n = a; n <= b; n += step) {
      if (original && n === b) break;
      const text = daily ? date(n).getUTCDate() + ' ' + format(n, {weekday:'short'}) : weekLabel(n, Math.min(b, n + 6));
      const tick = element(calendar, 'div', 'tick', n === marker && daily ? '' : text);
      tick.style.left = scale(n);
      tick.style.width = scale(a + Math.min(step, b - n + 1));
    }
    drawRows(a, b, scale, original);
    tools.sync(people);
    if (marker >= a && marker <= b) {
      const pin = element(calendar, 'div', 'pin', short(marker).split(' ').reverse().join(' '));
      pin.style.left = scale(marker + (daily ? 0.5 : 0));
    }
  }
  const tools = installStageTools({
    initiatives, directory, calendar, labels, canCreate, openInitiative, commit,
    range:()=>applied, savedMagnet:account ? account.plan.magnetic : local.magnetic
  });
  if (account) account.stageTools = tools;
  refresh();
})();
