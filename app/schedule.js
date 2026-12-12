// Inclusive, integer UTC days. Both preview and commit use the same pure operation.
const Schedule = (() => {
  const order = (a,b) => a.from - b.from;
  const shift = (task, days) => ({...task, from: task.from + days, to: task.to + days});
  const duration = task => task.to - task.from + 1;
  function overlap(projects) {
    return projects.find(project => [...project.tasks].sort(order)
      .some((task,i,list) => i > 0 && list[i-1].to >= task.from));
  }

  function cascade(next, end, reduction = 0) {
    return next.map(task => {
      const move = reduction || Math.max(0, end + 1 - task.from);
      const result = shift(task,move);
      end = result.to;
      return result;
    });
  }

  function snap(tasks, position) {
    const task = tasks.find(t => t.from <= position && position < t.to+1);
    if (!task) return Math.round(position);
    return position-task.from < task.to+1-position ? task.from : task.to+1;
  }

  function insert(tasks, sequence, magnetic) {
    const ordered = [...tasks].sort(order);
    if (!magnetic) return ordered.concat(sequence).sort(order);
    const first = sequence[0].from;
    const before = ordered.filter(task => task.from < first);
    if (before.at(-1)?.to >= first) throw Error('Choose a free date or the boundary between two stages.');
    const next = ordered.slice(before.length);
    return [...before, ...sequence, ...cascade(next,sequence.at(-1).to)];
  }

  function edit(tasks, index, changed, magnetic) {
    const current = tasks[index];
    const remaining = tasks.filter((_,i) => i !== index);
    if (!magnetic) return tasks.map((t,i)=>i===index?changed:t).sort(order);
    if (current.from !== changed.from) return insert(remaining,[changed],magnetic);
    const sorted = [...tasks].sort(order);
    const at = sorted.indexOf(current);
    const reduction = Math.min(0,changed.to-current.to);
    return [...sorted.slice(0,at),changed,...cascade(sorted.slice(at+1),changed.to,reduction)];
  }

  function validate(projects, magnetic) {
    if (magnetic) {
      const conflict = overlap(projects);
      if (conflict) throw Error('Resolve overlapping stages in “' + conflict.name + '” before enabling magnetic mode.');
    }
    for (const project of projects) {
      if (project.tasks.length > 200) throw Error('An initiative can have at most 200 stages.');
      for (const task of project.tasks) {
        if (!Number.isInteger(task.from) || !Number.isInteger(task.to) || task.from > task.to ||
          task.from < Date.UTC(1900,0,1)/86400000 || task.to > Date.UTC(2100,11,31)/86400000) {
          throw Error('Check the date range. Allowed years are 1900–2100.');
        }
      }
    }
  }
  // Inclusive intervals. Keep the input order for stages with the same start.
  function lanes(tasks,a,b) {
    const positions=new Map(), ends=[];
    for (const task of [...tasks].sort(order)) {
      if (task.to<a || task.from>b) continue;
      const free=ends.findIndex(end=>end<task.from);
      const lane=free<0?ends.length:free;
      positions.set(task,lane);
      ends[lane]=task.to;
    }
    return {positions,height:96+68*Math.max(0,ends.length-1)};
  }

  return {lanes,snap,insert,edit,overlap,validate,duration,shift};
})();
if (typeof module !== 'undefined') module.exports = Schedule;
