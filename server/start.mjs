import {mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createApp} from './app.mjs';

const port=Number(process.env.PORT || 3000);
const origin=process.env.APP_ORIGIN || 'http://127.0.0.1:'+port;
const clientId=process.env.YANDEX_CLIENT_ID?.trim();
const dir=process.env.ONLYPLANS_DATA || join(process.env.LOCALAPPDATA || homedir(), '.onlyplans');
process.umask(0o077);
mkdirSync(dir,{recursive:true,mode:0o700});
const server=createApp({origin,clientId,file:join(dir,'plans.sqlite')});
server.listen(port,'127.0.0.1',()=>{
  console.log('OnlyPlans',origin);
  console.log('Redirect URI',origin+'/auth/yandex/callback');
  if (!clientId) console.log('Set YANDEX_CLIENT_ID and restart to enable login.');
});
