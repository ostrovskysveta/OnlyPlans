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
  const today = day('2026-11-26');
  const initial = demo ? [day('2026-12-01'), day('2026-12-31')] : [day('2026-11-02'), day('2027-01-25')];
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
  const directory = demo ? hypnotoad.people : Object.fromEntries(
    Object.entries(roles).map(([name, [role]]) => [name, {name, role}])
  );
  const initiatives = demo ? hypnotoad.initiatives : sample.map(([name, color, stages]) => ({
    name, color,
    tasks: stages.map(([owner, from, until]) => ({
      owners: [owner], from: initial[0] + from, to: initial[0] + until - 1,
      stage: owner === 'Nikita' ? 'Testing' : roles[owner][0], color: roles[owner][1]
    }))
  }));
  const tasks = initiatives.flatMap(project => project.tasks.map(task => ({
    ...task, project,
    from: task.from ?? day(task.start), to: task.to ?? day(task.end)
  })));

  // Inclusive dates: an item ending today still occupies its lane today.
  function assignLanes(items) {
    const ends = [];
    items.sort((x, y) => x.from - y.from);
    for (const task of items) {
      const free = ends.findIndex(end => end < task.left);
      task.lane = free < 0 ? ends.length : free;
      ends[task.lane] = task.right;
    }
    return Math.max(1, ends.length);
  }

  // Count simultaneous initiatives, joining adjacent intervals with the same peak.
  function peakFor(items) {
    const changes = new Map();
    for (const {left, right} of items) {
      changes.set(left, (changes.get(left) || 0) + 1);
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
    timeline.classList.toggle('variable-rows', demo || people);
    const heading = element(labels, 'div', 'row-title', people ? 'PEOPLE' : 'INITIATIVES');
    if (!people) {
      element(heading, 'span', 'total', initiatives.length);
      element(labels, 'span', 'plus', '+');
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
      const height = people
        ? Math.max(peak.count > 1 ? 140 : 72, items.length * 40 + (items.length >= 6 ? 32 : 12))
        : 96 + 68 * (assignLanes(items) - 1);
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
        element(row, 'div', '', group.name);
      }
      items.forEach((task, lane) => {
        const owners = task.owners.map(id => directory[id].name).join(', ') || 'Unassigned';
        const label = task.id ? task.id + ' ' + task.stage : task.stage;
        const bar = people
          ? element(calendar, 'div', 'contribution ' + task.project.color, task.id ? task.id + ' · ' + task.project.name : task.project.name)
          : element(calendar, 'div', 'stage ' + task.color, label);
        if (!people) element(bar, 'div', '', owners);
        if (task.id) bar.dataset.work = task.id;
        bar.title = [task.project.name, label, owners, full(task.from) + ' – ' + full(task.to)].join(' · ');
        bar.setAttribute('aria-label', bar.title);
        bar.style.top = top + (people ? 13 + 40 * lane : 19 + 68 * task.lane) + 'px';
        place(bar, task, 4);
      });
      if (original && !people) {
        const add = element(calendar, 'div', 'add-stage', '+ Add');
        add.style.top = top + 31 + 'px';
        add.style.left = 'calc(' + scale(items.at(-1).right + 1) + ' + 8px)';
      }
      top += height;
    }
    if (demo && top > 63) {
      element(calendar, 'div', 'row-divider', '').style.top = top + 'px';
    }
    if (!visible.some(task => !people || task.owners.length)) element(calendar, 'div', 'empty', 'No tasks in this period');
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
    const original = !demo && a === initial[0] && b === initial[1];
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
    if (marker >= a && marker <= b) {
      const pin = element(calendar, 'div', 'pin', short(marker).split(' ').reverse().join(' '));
      pin.style.left = scale(marker + (daily ? 0.5 : 0));
    }
  }
  drawTimeline();
})();
