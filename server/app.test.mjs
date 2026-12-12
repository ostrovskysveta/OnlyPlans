import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from './app.mjs';
import {digest} from './store.mjs';

test('Yandex login, persistence, isolation, roles and logout',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'onlyplans-'));
  const file=join(dir,'db');
  const origin='http://127.0.0.1:38764';
  let challenge;
  async function request(url,options) {
    if(url==='https://oauth.yandex.ru/token') {
      assert.equal(digest(options.body.get('code_verifier')),challenge);
      assert.equal(options.body.get('client_id'),'test');
      return Response.json({access_token:options.body.get('code')});
    }
    assert.equal(url,'https://login.yandex.ru/info?format=json');
    const id=options.headers.Authorization.slice(6);
    return Response.json({id,client_id:id==='99'?'other':'test'});
  }
  let server;
  async function start() {
    server=createApp({origin,file,clientId:'test',request});
    server.listen(38764,'127.0.0.1');
    await once(server,'listening');
  }
  async function stop() {
    server.close();
    await once(server,'close');
  }
  await start();
  t.after(async()=>{ await stop(); rmSync(dir,{recursive:true}); });
  const call=(path,cookie='',options={})=>fetch(origin+path,{
    redirect:'manual',...options,headers:{cookie,connection:'close',...options.headers}
  });
  const write=(s,data,method='PUT',path='/api/plan')=>call(path,s.cookie,{
    method,headers:{origin,'X-CSRF-Token':s.csrf,'Content-Type':'application/json'},body:JSON.stringify(data)
  });
  async function login(id) {
    const res=await call('/auth/yandex');
    const url=new URL(res.headers.get('location'));
    assert.equal(url.origin,'https://oauth.yandex.ru');
    assert.equal(url.searchParams.get('redirect_uri'),origin+'/auth/yandex/callback');
    challenge=url.searchParams.get('code_challenge');
    const path='/auth/yandex/callback?code='+id+'&state='+url.searchParams.get('state');
    const nonce=res.headers.get('set-cookie').split(';')[0];
    assert.match((await call(path)).headers.get('location'),/error=state/);
    const callback=await call(path,nonce);
    assert.match((await call(path,nonce)).headers.get('location'),/error=state/);
    if(id==='99') return assert.match(callback.headers.get('location'),/error=login/);
    const header=callback.headers.getSetCookie().find(s=>s.startsWith('op-session='));
    assert.match(header,/HttpOnly; SameSite=Lax/);
    const cookie=header.split(';')[0];
    const page=await (await call('/',cookie)).text();
    const {csrf}=JSON.parse(page.match(/id="boot" type="application\/json">(.*?)<\/script>/s)[1]);
    return {csrf,cookie};
  }
  assert.equal((await call('/api/plan')).status,401);
  assert.equal((await call('/.env')).status,404);
  await login('99');
  const a=await login('1'), b=await login('2');
  const data={plan:{name:'A',description:'</script><script>alert(1)</script>',initiatives:[]}};
  assert.equal((await write({...a,csrf:b.csrf},data,'POST')).status,403);
  assert.equal((await write(a,data,'POST')).status,201);
  assert.equal((await write(a,data,'POST')).status,409);
  assert.equal((await call('/api/plan',b.cookie)).status,404);
  assert.equal((await write(b,{...data,version:1})).status,403);
  assert(!(await (await call('/',a.cookie)).text()).includes(data.plan.description));
  assert.equal((await write(a,{plan:{...data.plan,name:' '},version:1})).status,422);
  assert.equal((await write(a,{...data,version:1})).status,200);
  assert.equal((await write(a,{...data,version:1})).status,409);
  const db=new DatabaseSync(file);
  db.exec("INSERT INTO members(user,plan,role) VALUES(2,1,'reader')");
  assert.equal((await write(b,{...data,version:2})).status,403);
  db.exec("UPDATE members SET role='editor' WHERE user=2");
  assert.equal((await write(b,{...data,version:2})).status,200);
  db.exec("DELETE FROM members WHERE user=2");
  assert.equal((await call('/api/plan',b.cookie)).status,404);
  db.exec('UPDATE sessions SET expires=0 WHERE user=2');
  assert.equal((await call('/api/plan',b.cookie)).status,401);
  db.close();
  assert.equal((await write(a,{},'POST','/api/logout')).status,200);
  assert.equal((await call('/api/plan',a.cookie)).status,401);
  await stop();
  await start();
  const again=await login('1');
  const restored=await (await call('/api/plan',again.cookie)).json();
  assert.equal(restored.version,3);
  assert.deepEqual(restored.plan,data.plan);
});
