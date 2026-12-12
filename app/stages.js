function installStageTools({initiatives, directory, calendar, labels, canCreate,
  openInitiative, commit, range, savedMagnet}) {
  const $ = id => document.getElementById(id);
  const panel = $('stage-panel'), form = $('stage-form'), fields = form.elements;
  const cards = $('cards'), query = $('stage-search'), note = $('stage-message');
  const presets = [
    ['Hypothesis formulation',5,'hypothesis'], ['User research',10,'research'],
    ['Analytics',7,'analytics'], ['UX/UI design',10,'design'], ['Technical analysis',5,'technical'],
    ['Development',20,'development'], ['Testing',7,'testing'], ['Launch',3,'launch'],
    ['Results evaluation',7,'results']
  ].map(([stage,days,color],i)=>({stage,type:stage,days,color,category:i<5?'Discovery':'Delivery'}));
  const templates = [
    ['Product Discovery',[1,3,4]], ['Feature Delivery',[5,6,7]],
    ['A/B Experiment',[0,5,8]], ['Full Product Development Cycle',[0,1,3,4,5,6,7,8]]
  ].map(([name,ids])=>{
    const steps = ids.map(id=>({...presets[id]}));
    if (steps.length===8) steps[4].days = 25;
    return {name,steps,days:steps.reduce((n,t)=>n+t.days,0)};
  });
  const iso = n => new Date(n*86400000).toISOString().slice(0,10);
  const short = n => new Date(n*86400000).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
  const sign = n => (n>0?'+':'')+n;
  const duration = Schedule.duration;
  const options = (field, values) => field.replaceChildren(...values.map(([text,value])=>new Option(text,value)));
  const make = (parent,tag,cls,text='') => {
    const node=document.createElement(tag);
    node.className=cls;
    node.textContent=text;
    parent.append(node);
    return node;
  };
  let magnetic = savedMagnet;
  let target=0, byPeople=false, templateTab=false, timer, dragging, selected;
  function message(text, error=false) {
    clearTimeout(timer);
    note.hidden=false;
    note.classList.toggle('problem',error);
    note.textContent=text;
    timer=setTimeout(()=>note.hidden=true,5500);
  }
  function sync(people) {
    byPeople=people;
    magnetic ??= !Schedule.overlap(initiatives);
    $('magnet').setAttribute('aria-pressed',String(magnetic));
    $('magnet').textContent = 'Magnetic timeline · '+(magnetic?'On':'Off');
    $('magnet').disabled=!canCreate;
    $('range-label').textContent=range().map(n=>new Date(n*86400000)
      .toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'})).join(' — ');
    $('new-initiative').hidden=people || !canCreate;
    $('open-library').hidden=$('library').hidden=!canCreate;
    document.querySelector('.stage-tools').hidden=people;
  }

  function close() {
    panel.hidden=true;
    selected=null;
    calendar.querySelectorAll('.chosen').forEach(el=>el.classList.remove('chosen'));
  }
  function show(title,subtitle,details=false) {
    $('panel-title').textContent=title;
    $('panel-subtitle').textContent=subtitle;
    $('panel-subtitle').className=details?'badge':'';
    $('catalog').hidden=details;
    form.hidden=!details;
    panel.hidden=false;
    panel.scrollTop=0;
  }
  $('close-panel').onclick=close;
  $('new-initiative').onclick=()=>{ close();openInitiative(); };
  $('magnet').onclick=()=>{
    if (!canCreate) return;
    try {
      Schedule.validate(initiatives,!magnetic);
      magnetic=!magnetic;
      close();
      commit(initiatives,magnetic);
    } catch (error) { message(error.message,true); }
  };

  function library(index=0) {
    if (!canCreate) return;
    if (!initiatives.length) { openInitiative(); return; }
    close();
    target=index;
    query.value='';
    show('Stage & template library','Build on the initiatives already in your roadmap.');
    list(false);
  }
  $('library').onclick=$('open-library').onclick=()=>library();
  $('presets').onclick=()=>list(false);
  $('templates').onclick=()=>list(true);
  $('custom-stage').onclick=()=>details({stage:'',type:'Custom',category:'Discovery',color:'research',days:1});
  query.oninput=()=>list(false);

  function list(templatesOnly) {
    templateTab=templatesOnly;
    $('presets').setAttribute('aria-pressed',String(!templateTab));
    $('templates').setAttribute('aria-pressed',String(templateTab));
    $('panel-subtitle').textContent=templateTab?'Start with a sequence, then tailor every stage.':'Build on the initiatives already in your roadmap.';
    query.hidden=templateTab;
    panel.querySelector('.drag-help').hidden=templateTab || byPeople;
    $('custom-stage').hidden=templateTab;
    cards.replaceChildren();
    function attach(button,item) {
      button.onclick=()=>details(item);
      button.onpointerdown=e=>begin(e,{item});
    }
    if (templateTab) {
      for (const item of templates) {
        const card=make(cards,'button','workflow');
        make(card,'b','',item.name);
        make(card,'span','',item.steps.length+' stages · '+item.days+' days');
        const colors=make(card,'div','bands');
        item.steps.forEach(step=>make(colors,'i',step.color));
        make(card,'span','',item.steps.length===8?'From first hypothesis to results':item.steps.map(t=>t.stage).join(' → '));
        attach(card,item);
      }
    } else {
      for (const category of ['Discovery','Delivery']) {
        const items=presets.filter(t=>t.category===category && t.stage.toLowerCase().includes(query.value.toLowerCase().trim()));
        if (items.length) make(cards,'h3','',category);
        for (const item of items) {
          const card=make(cards,'button','preset '+item.color,item.stage);
          make(card,'span','',item.days+' days');
          attach(card,item);
        }
      }
      if (!cards.children.length) make(cards,'p','','No matching presets');
    }
  }

  function details(item,index=target,slot=null) {
    const project=initiatives[index];
    if (!project) return;
    close();
    selected={item,index,slot};
    const editing=slot!==null;
    const template=!!item.steps;
    const type=item.type || presets.find(p=>p.color===item.color)?.type || 'Custom';
    const category=item.category || presets.find(p=>p.type===type)?.category || 'Discovery';
    const start=editing?item.from:Math.max(range()[0],...project.tasks.map(t=>t.to+1));
    show(template?item.name:'Stage details',template?item.days+' days':category,true);
    form.reset();
    fields.label.value=item.stage || '';
    options(fields.project,initiatives.map((p,i)=>[p.name,i]));
    fields.project.value=index;
    fields.project.disabled=editing && byPeople;
    options(fields.type,[...presets.map(p=>[p.type,p.type]),['Custom','Custom']]);
    fields.type.value=type;
    fields.category.value=category;
    fields.start.value=iso(start);
    fields.end.value=iso(editing?item.to:start+item.days-1);
    fields.end.readOnly=template;
    fields.owners.value=(item.owners || []).map(id=>directory[id]?.name || id).join(', ');
    $('owner-names').replaceChildren(...Object.values(directory).map(p=>new Option(p.name,p.name)));
    for (const field of [fields.label,fields.type,fields.category,fields.owners]) {
      field.disabled=field.parentElement.hidden=template;
    }
    fields.magnet.checked=magnetic;
    fields.magnet.disabled=!canCreate;
    form.querySelector('fieldset').disabled=!canCreate;
    const submit=form.querySelector('[type=submit]');
    submit.hidden=!canCreate;
    submit.textContent=template?'Insert template':editing?'Save changes':'Add stage';
    $('stage-error').textContent='';
    $('sequence').replaceChildren();
    if (template) for (const step of item.steps) make($('sequence'),'div',step.color,step.stage+' · '+step.days+' days');
    fields.project.onchange=()=>{
      if (editing) return;
      const tasks=initiatives[Number(fields.project.value)].tasks;
      fields.start.value=iso(Math.max(range()[0],...tasks.map(t=>t.to+1)));
      fields.start.oninput();
    };
    fields.start.oninput=()=>{
      if (!editing && fields.start.value) fields.end.value=iso(fields.start.valueAsNumber/86400000+item.days-1);
    };
    fields.type.onchange=()=>{
      const preset=presets.find(p=>p.type===fields.type.value);
      if (preset) {fields.category.value=preset.category;fields.category.onchange();}
    };
    fields.category.onchange=()=>{ $('panel-subtitle').textContent=fields.category.value; };
    if (editing) calendar.querySelectorAll('[data-project="'+index+'"][data-slot="'+slot+'"]').forEach(el=>el.classList.add('chosen'));
    if (!editing && !template) fields.label.focus({preventScroll:true});
  }
  function sequence(item,start) {
    return (item.steps || [item]).map(({stage,type,days,color,category})=>{
      const from=start;
      start+=days;
      return {stage,type,color,category,from,to:start-1,owners:[]};
    });
  }
  function change(index, replacement) {
    return initiatives.map((p,i)=>i===index?{...p,tasks:replacement}:p);
  }
  function apply(projects, mode) {
    Schedule.validate(projects,mode);
    const [a,b]=range();
    const outside=projects.flatMap((p,i)=>p.tasks.filter(t=>
      (t.from<a || t.to>b) && !initiatives[i].tasks.some(old=>old.from===t.from && old.to===t.to)));
    magnetic=mode;
    close();
    commit(projects,magnetic);
    if (outside.length) {
      const first=Math.min(...outside.map(t=>t.from)), last=Math.max(...outside.map(t=>t.to));
      message('Some dates fall outside the displayed period. Expand it to see '+iso(first)+' – '+iso(last)+'.');
    }
  }
  form.onsubmit=event=>{
    event.preventDefault();
    if (!canCreate || !selected) return;
    const {item,index,slot}=selected;
    const dest=Number(fields.project.value), mode=fields.magnet.checked;
    const from=fields.start.valueAsNumber/86400000, to=fields.end.valueAsNumber/86400000;
    try {
      const tasks=initiatives[dest].tasks;
      let projects;
      const owners=[];
      const additions=[];
      if (item.steps) {
        projects=change(dest,Schedule.insert(tasks,sequence(item,from),mode));
      } else {
        const stage=fields.label.value.trim();
        if (!stage || to<from) throw Error('Check the stage name and dates.');
        const names=[...new Set(fields.owners.value.split(',').map(s=>s.trim()).filter(Boolean))];
        if (names.length>30 || names.some(n=>n.length>120)) throw Error('Use up to 30 names of at most 120 characters each.');
        for (const name of names) {
          const known=Object.keys(directory).find(id=>directory[id].name===name);
          const id=known ?? (account?name:crypto.randomUUID());
          owners.push(id);
          if (!known) additions.push([id,{name,role:''}]);
        }
        const type=fields.type.value;
        const color=presets.find(p=>p.type===type)?.color || item.color;
        const task={stage,owners,from,to,type,color,category:fields.category.value};
        if (item.id) task.id=item.id;
        if (slot!==null && index===dest) projects=change(dest,Schedule.edit(tasks,slot,task,mode));
        else {
          projects=change(dest,Schedule.insert(tasks,[task],mode));
          if (slot!==null) {
            projects[index]={...initiatives[index],tasks:initiatives[index].tasks.filter((_,i)=>i!==slot)};
          }
        }
      }
      Schedule.validate(projects,mode);
      for (const [id,person] of additions) directory[id]=person;
      apply(projects,mode);
    } catch (error) { $('stage-error').textContent=error.message; }
  };

  function bind(bar,index,slot,canResize) {
    bar.dataset.project=index;
    bar.dataset.slot=slot;
    bar.tabIndex=0;
    bar.setAttribute('role','button');
    bar.onclick=()=>details(initiatives[index].tasks[slot],index,slot);
    bar.onkeydown=e=>{
      if (e.key==='Enter'||e.key===' ') {e.preventDefault();bar.click();}
    };
    if (canCreate && canResize) {
      const handle=make(bar,'i','resize-grip');
      handle.title='Drag to change duration';
      handle.onpointerdown=e=>begin(e,{index,slot});
    }
  }

  function begin(e,params) {
    if (!canCreate || e.button!==0 || !e.isPrimary || dragging) return;
    if (params.item && byPeople) return; // People insertions need an explicit initiative.
    const element=e.currentTarget;
    element.setPointerCapture(e.pointerId);
    dragging={...params,element,x:e.clientX,y:e.clientY,id:e.pointerId};
    element.onlostpointercapture=()=>stop(false);
  }

  let restoreRow;
  function previewHeight(row,height) {
    const delta=height-row.offsetHeight;
    if (!delta) return;
    const bottom=row.offsetTop+row.offsetHeight;
    const following=[...calendar.querySelectorAll('.stage,.row-divider,.add-stage')]
      .filter(el=>el.offsetTop>=bottom);
    const timeline=calendar.closest('.timeline');
    const oldHeight=row.style.height;
    const content=timeline.style.getPropertyValue('--content-height');
    const total=[...labels.querySelectorAll('.initiative')].reduce((n,r)=>n+r.offsetHeight,64);
    row.style.height=height+'px';
    timeline.style.setProperty('--content-height',Math.max(641,total+delta)+'px');
    for (const el of following) el.style.translate='0 '+delta+'px';
    restoreRow=()=>{
      row.style.height=oldHeight;
      timeline.style.setProperty('--content-height',content);
      for (const el of following) el.style.translate='';
    };
  }
  function resetPreview() {
    restoreRow?.();
    restoreRow=null;
    calendar.querySelectorAll('.ghosted').forEach(el=>el.classList.remove('ghosted'));
    calendar.querySelectorAll('.projection,.insert-line').forEach(el=>el.remove());
    $('drag-label').hidden=true;
    note.hidden=true;
  }
  function preview(e) {
    const d=dragging;
    resetPreview();
    d.result=null;
    const rect=calendar.getBoundingClientRect();
    const [a,b]=range(), unit=rect.width/(b-a+1);
    const x=(e.clientX-rect.left)/unit;
    let index=d.index, added, changed, top, caption;
    if (d.item) {
      const rows=[...labels.querySelectorAll('.initiative')];
      const viewport=calendar.parentElement.getBoundingClientRect();
      index=rows.findIndex(row=>{
        const r=row.getBoundingClientRect();
        return e.clientY>=r.top && e.clientY<r.bottom;
      });
      if (index<0 || e.clientX<viewport.left || e.clientX>=Math.min(viewport.right,rect.right)
          || panel.contains(document.elementFromPoint(e.clientX,e.clientY))) return;
      const tasks=initiatives[index].tasks;
      const start=magnetic?Schedule.snap(tasks,a+x):a+Math.floor(x);
      added=sequence(d.item,start);
      changed=Schedule.insert(tasks,added,magnetic);

      caption='Insert '+(d.item.name || d.item.stage)+' · '+short(start)+' – '+short(added.at(-1).to)+' · +'+d.item.days+' days';
    } else {
      const tasks=initiatives[index].tasks;
      const current=tasks[d.slot];
      const to=Math.max(current.from,current.to+Math.round((e.clientX-d.x)/unit));
      changed=Schedule.edit(tasks,d.slot,{...current,to},magnetic);
      caption=current.stage+' · '+duration(current)+' → '+(to-current.from+1)+' days / '+sign(to-current.to);
    }
    const projects=change(index,changed);
    Schedule.validate(projects,magnetic);
    const layout=!byPeople && Schedule.lanes(changed,a,b);
    if (layout) {
      const row=labels.querySelectorAll('.initiative')[index];
      top=row.offsetTop+19;
      previewHeight(row,layout.height);
    }
    const laneTop=task=>top+68*(layout.positions.get(task)??0);
    d.result=projects;
    const original=initiatives[index].tasks;
    const ordered=original.map((t,i)=>({t,i})).sort((l,r)=>l.t.from-r.t.from);
    const updated=added?changed.filter(t=>!added.includes(t)):changed;
    const draw=(task,y,height,text,cls,owner)=>{
      if (task.to<a || task.from>b) return;
      const el=make(calendar,'div','projection '+cls,text);
      el.style.top=y+'px';
      el.style.left=(Math.max(a,task.from)-a)*unit+4+'px';
      el.style.width=Math.max(2,(Math.min(b,task.to)-Math.max(a,task.from)+1)*unit-8)+'px';
      el.style.height=height+'px';
      if (owner) make(el,'div','',owner);
    };
    let moved=0;
    ordered.forEach(({t,i},k)=>{
      const next=updated[k];

      if (t.from!==next.from) moved++;
      const bars=calendar.querySelectorAll('[data-project="'+index+'"][data-slot="'+i+'"]');
      for (const bar of bars) {
        const y=byPeople?bar.offsetTop:laneTop(next);
        if (t.from===next.from && t.to===next.to && i!==d.slot && y===bar.offsetTop) continue;
        bar.classList.add('ghosted');
        draw(next,y,bar.offsetHeight,bar.firstChild.textContent,
          (byPeople?'contribution '+initiatives[index].color:'stage '+next.color)+(i===d.slot?' selected':''),bar.querySelector('div')?.textContent);
      }
    });
    if (added) {
      const line=make(calendar,'div','insert-line');
      line.style.left=(added[0].from-a)*unit+'px';
      line.style.top=(laneTop(added[0])-12)+'px';
      const workflow=added.length>1 && added.every(task=>laneTop(task)===laneTop(added[0]));
      if (workflow) draw({from:added[0].from,to:added.at(-1).to},laneTop(added[0])-10,76,
        d.item.name+' · release to insert','sequence-preview');
      for (const task of added) draw(task,laneTop(task)+(workflow?17:0),workflow?36:60,task.stage,
        'stage '+task.color+' selected'+(workflow?' compact':''),workflow?'':'Unassigned');
    }
    const tip=$('drag-label');
    tip.textContent=caption;
    tip.hidden=false;
    tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-5,e.clientX-100))+'px';
    tip.style.top=Math.max(4,e.clientY-80)+'px';
    note.hidden=false;
    note.classList.remove('problem');
    note.textContent=moved+' following stages shift · Only “'+initiatives[index].name+'” is affected. Release to apply · Esc to cancel';
  }

  document.addEventListener('pointermove',e=>{
    const d=dragging;
    if (!d || e.pointerId!==d.id) return;
    if (!d.active && Math.hypot(e.clientX-d.x,e.clientY-d.y)<5) return;
    if (!d.active) {
      d.active=true;
      clearTimeout(timer);
      document.body.classList.add('dragging-stage');
      if (d.item) panel.classList.add('drag-source');
    }
    try { preview(e); } catch(error) { d.result=null; message(error.message,true); }
  });
  function stop(confirm) {
    const d=dragging;
    if (!d) return;
    dragging=null;
    d.element.onlostpointercapture=null;
    if (d.element.hasPointerCapture(d.id)) d.element.releasePointerCapture(d.id);
    if (!d.active) return;
    document.body.classList.remove('dragging-stage');
    panel.classList.remove('drag-source');
    resetPreview();
    const suppress=e=>{e.preventDefault();e.stopImmediatePropagation();};
    document.addEventListener('click',suppress,{once:true,capture:true});
    setTimeout(()=>document.removeEventListener('click',suppress,true),0);
    if (confirm && d.result) apply(d.result,magnetic);
  }
  document.addEventListener('pointerup',e=>{ if (dragging?.id===e.pointerId) stop(true); });
  document.addEventListener('pointercancel',()=>stop(false));
  window.addEventListener('blur',()=>stop(false));
  document.addEventListener('keydown',e=>{
    if (e.key!=='Escape') return;
    if (dragging) stop(false);
    else if (!document.querySelector('dialog[open]')) close();
  });
  return {sync,bind,library};
}
