import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {random, digest, lifetime, openStore} from './store.mjs';

const day = 86400000;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const label = value => typeof value === 'string' && value.trim().length && value.length <= 120;
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && value >= '1900-01-01' && value <= '2100-12-31' && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0,10) === value;

const colors = new Set(['hypothesis','research','analytics','design','technical','development','testing','launch','results']);
function separated(tasks) {
  const sorted = [...tasks].sort((a,b)=>a.start.localeCompare(b.start));
  return sorted.every((task,index)=>!index || sorted[index-1].end < task.start);
}

function validPlan(p) {
  return object(p) && Object.keys(p).every(k=>['name','description','initiatives','magnetic','directory'].includes(k))
    && (p.directory === undefined || (Array.isArray(p.directory) && p.directory.every(label)
      && new Set(p.directory).size === p.directory.length))
    && (p.magnetic === undefined || typeof p.magnetic === 'boolean')
    && label(p.name) && typeof p.description === 'string' && p.description.length <= 2000
    && Array.isArray(p.initiatives) && p.initiatives.length <= 200
    && p.initiatives.every(i => object(i) && label(i.name)
      && Object.keys(i).every(k=>['tasks','name','description'].includes(k))
      && (i.description === undefined || (typeof i.description === 'string' && i.description.length <= 2000))
      && Array.isArray(i.tasks) && i.tasks.length <= 200
      && i.tasks.every(t => object(t) && label(t.stage)
        && Object.keys(t).every(k=>['stage','start','end','owners','type','category','color'].includes(k))
        && (t.type === undefined || label(t.type))
        && (t.color === undefined || colors.has(t.color))
        && (t.category === undefined || ['Discovery','Delivery'].includes(t.category))
        && validDate(t.start) && validDate(t.end) && t.start <= t.end
        && Array.isArray(t.owners) && t.owners.length <= 30 && t.owners.every(label)
        && new Set(t.owners).size === t.owners.length)
      && (!p.magnetic || separated(i.tasks)));
}

function validPreferences(p) {
  return object(p) && Object.keys(p).length === 2 && ['initiatives','people'].includes(p.view)
    && Array.isArray(p.period) && p.period.length === 2 && p.period.every(Number.isInteger)
    && p.period[0] >= Date.parse('1900-01-01')/day && p.period[1] <= Date.parse('2100-12-31')/day
    && p.period[0] <= p.period[1] && p.period[1]-p.period[0] <= 3660;
}

async function identify(clientId, code, verifier, request) {
  const post = await request('https://oauth.yandex.ru/token', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
    body:new URLSearchParams({grant_type:'authorization_code',client_id:clientId,code,code_verifier:verifier})
  });
  if (!post.ok) throw Error();
  const {access_token:token} = await post.json();
  if (!token || typeof token !== 'string') throw Error();
  const info = await request('https://login.yandex.ru/info?format=json', {
    headers:{Authorization:'OAuth '+token}, redirect:'error',signal:AbortSignal.timeout(10000)
  });
  if (!info.ok) throw Error();
  const profile = await info.json();
  if (typeof profile.id !== 'string' || !/^\d{1,40}$/.test(profile.id)
      || (profile.client_id && profile.client_id !== clientId)) throw Error();
  return 'yandex:' + profile.id;
}

const files = new Set(['stages.css','stages.js','schedule.js','account.css','account.js','roadmap.js','period.js','roadmap.css','period.css',
  'fonts/inter-cyrillic-wght-normal.woff2','fonts/inter-latin-wght-normal.woff2']);
const read = file => readFileSync(new URL('../app/'+file,import.meta.url));
const types = {js:'text/javascript',css:'text/css',woff2:'font/woff2'};

export function createApp({origin, clientId, file, request = fetch}) {
  const url = new URL(origin);
  const secure = url.protocol === 'https:';
  if (origin !== url.origin || (!secure && !['http://localhost','http://127.0.0.1'].includes(url.protocol+'//'+url.hostname))) {
    throw Error('Use an HTTPS origin or HTTP on localhost without a trailing slash');
  }
  const store = openStore(file);
  const pending = new Map();
  const callback = origin+'/auth/yandex/callback';
  const prefix = secure ? '__Host-op-' : 'op-';
  const cookie = (key,value,age) => prefix+key+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':'');
  const server = createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
    const send = (status,data={}) => {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    const redirect = target => { res.writeHead(303,{Location:target}); res.end(); };
    try {
      if (req.headers.host !== url.host || !req.url.startsWith('/')) return send(400);
      const {pathname:path,searchParams:params} = new URL(req.url,origin);
      const get = req.method === 'GET';
      if (get && files.has(path.slice(1))) {
        res.setHeader('Content-Type',types[path.split('.').at(-1)]);
        return res.end(read(path.slice(1)));
      }
      const cookies = Object.fromEntries((req.headers.cookie || '').split(/;\s*/).map(s=>s.split('=')));
      const token = cookies[prefix+'session'] || '';
      if (get && path==='/auth/yandex') {
        if (!clientId) return redirect('/?error=config');
        for (const [k,v] of pending) if (v.until<=Date.now()) pending.delete(k);
        if (pending.size >= 1000) return send(429);
        const state = random(), verifier = random(), nonce = random();
        pending.set(state,{nonce,verifier,until:Date.now()+600000});
        res.setHeader('Set-Cookie',cookie('login',nonce,600));
        return redirect('https://oauth.yandex.ru/authorize?'+new URLSearchParams({
          response_type:'code',client_id:clientId,scope:'login:info',redirect_uri:callback,
          state,code_challenge:digest(verifier),code_challenge_method:'S256'
        }));
      }
      if (get && path==='/auth/yandex/callback') {
        const state=params.get('state'), attempt=pending.get(state), code=params.get('code');
        if (!attempt || attempt.nonce!==cookies[prefix+'login'] || attempt.until<=Date.now()) return redirect('/?error=state');
        pending.delete(state);
        res.setHeader('Set-Cookie',cookie('login','',0));
        if (!code || params.has('error')) return redirect('/?error=denied');
        let subject;
        try { subject = await identify(clientId,code,attempt.verifier,request); }
        catch { store.audit(null,'provider_error'); return redirect('/?error=login'); }
        const next=store.login(subject,token);
        res.setHeader('Set-Cookie',[cookie('login','',0),cookie('session',next,lifetime)]);
        return redirect('/');
      }
      const session = store.session(token);
      if (get && path==='/') {
        const current = session && store.read(session.user);
        const boot = {enabled:!!clientId,csrf:session?.csrf,...current};
        const html = read(current ? 'index.html' : 'account.html').toString()
          .replace('<script defer src="hypnotoad.js"></script>','')
          .replace('</head>',()=>'<link rel="stylesheet" href="account.css"><script id="boot" type="application/json">'+
            JSON.stringify(boot).replaceAll('<','\\u003c')+'</script><script defer src="account.js"></script></head>');
        res.setHeader('Content-Type','text/html; charset=utf-8');
        return res.end(html);
      }
      if (!path.startsWith('/api/')) return send(404);
      if (!session) return send(401);
      const {user,csrf}=session;
      if (get && path==='/api/plan') {
        const current=store.read(user);
        return current ? send(200,current) : send(404);
      }
      if (req.headers.origin!==origin || req.headers['x-csrf-token']!==csrf) return send(403);
      if (req.method==='POST' && path==='/api/logout') {
        store.logout(token,user);
        res.setHeader('Set-Cookie',cookie('session','',0));
        return send(200);
      }
      if (req.headers['content-type']?.split(';')[0]!=='application/json') return send(415);
      const parts=[];
      let size=0;
      for await (const chunk of req) {
        size+=chunk.length;
        if (size>512*1024) return send(413);
        parts.push(chunk);
      }
      let body;
      try {body=JSON.parse(Buffer.concat(parts).toString());} catch {return send(400);}
      // Recheck identity after awaiting the request body.
      if (store.session(token)?.user!==user) return send(401);
      if (req.method==='PUT' && path==='/api/preferences') {
        return send(validPreferences(body) ? store.preferences(user,body) : 422);
      }
      if (path!=='/api/plan') return send(404);
      if (!validPlan(body?.plan)) return send(422);
      if (req.method==='POST') return send(store.create(user,body.plan));
      if (req.method!=='PUT' || !Number.isSafeInteger(body.version)) return send(400);
      const status=store.save(user,body.version,body.plan);
      if (status===403) store.audit(user,'write_denied');
      return send(status,status===200 ? {version:body.version+1} : {});
    } catch { send(500); }
  });
  server.on('close',()=>store.close());
  return server;
}
