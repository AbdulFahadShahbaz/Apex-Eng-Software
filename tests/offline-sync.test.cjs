const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

async function harness() {
  const { createEmptyERP, migrateERP } = await import('../lib/schema.js');
  let source = fs.readFileSync(path.join(__dirname, '../components/ERPContext.js'), 'utf8')
    .replace(/^import .*;$/gm, '').replace(/export /g, '')
    .replace(/return <ERPContext.Provider value=\{\{(.*?)\}\}>.*?<\/ERPContext.Provider>;/, 'return {$1};');
  source += '\nglobalThis.renderProvider=ERPProvider;';
  let index = 0, slots = [], stored = new Map(), server = { state: createEmptyERP(), version: 1 }, puts = 0;
  let fail = false, hold = null;
  const context = {
    createEmptyERP, migrateERP, structuredClone, JSON, AbortSignal,
    navigator: { onLine: true },
    localStorage: { getItem: k => stored.get(k) || null, setItem: (k,v) => stored.set(k,v), removeItem: k => stored.delete(k) },
    createContext: () => ({}), useContext: () => ({}), useEffect: () => {}, useCallback: f => f,
    useState: initial => { const i=index++; if (!(i in slots)) slots[i]=typeof initial==='function'?initial():initial; return [slots[i], value => {slots[i]=value;}]; },
    useRef: initial => { const i=index++; if (!(i in slots)) slots[i]={current:initial}; return slots[i]; },
    fetch: async (url, options={}) => {
      if (fail) throw new Error('Disconnected');
      if (url.includes('login')) return { ok: true, json: async () => ({user:{username:'admin',permissions:['all']}}) };
      if (options.method==='PUT') {
        puts++; const body=JSON.parse(options.body);
        if(hold) await hold;
        if(body.version!==server.version) return {ok:false,status:409,json:async()=>({conflict:true})};
        server={state:migrateERP(body.state),version:server.version+1}; server.state.users=[];
      }
      return {ok:true,status:200,json:async()=>structuredClone(server)};
    },
  };
  vm.createContext(context); vm.runInContext(source,context);
  const render = () => { index=0; return context.renderProvider({children:null}); };
  await render().login('admin','password');
  return { render, stored, context, remount:async()=>{slots=[];await render().login('admin','password');}, server:()=>server, puts:()=>puts, fail:v=>{fail=v;}, hold:v=>{hold=v;} };
}
const tick = () => new Promise(resolve=>setImmediate(resolve));

test('offline edits persist, survive render, and sync automatically on reconnect', async()=>{
  const h=await harness(); h.context.navigator.onLine=false;
  h.render().mutate(s=>{s.company.phone='123';});
  assert.equal(h.render().state.company.phone,'123');
  assert.equal(h.stored.size,1); assert.equal(h.puts(),0);
  await h.remount();
  assert.equal(h.render().state.company.phone,'123'); assert.equal(h.render().pendingSync,true);
  h.context.navigator.onLine=true; await h.render().checkConnectivity();
  assert.equal(h.server().state.company.phone,'123'); assert.equal(h.stored.size,0);
  assert.equal(h.render().pendingSync,false);
});
test('failed saves and polling never replace unsynced local data', async()=>{
  const h=await harness(); h.fail(true);
  h.render().mutate(s=>{s.company.phone='456';}); await tick();
  assert.equal(h.render().state.company.phone,'456'); assert.equal(h.stored.size,1);
  h.fail(false); h.server().version++;
  h.server().state.company.phone='remote';
  await h.render().checkConnectivity();
  assert.equal(h.render().state.company.phone,'456');
  assert.equal(h.server().state.company.phone,'remote'); assert.equal(h.stored.size,1);
  assert.match(h.render().syncError,/Sync paused/);
});
test('edits during a save remain queued and use the acknowledged version',async()=>{
  const h=await harness(); let release;
  h.hold(new Promise(resolve=>{release=resolve;}));
  h.render().mutate(s=>{s.company.phone='first';});
  h.render().mutate(s=>{s.company.phone='second';});
  release(); await tick(); h.hold(null);
  assert.equal(h.render().state.company.phone,'second'); assert.equal(h.stored.size,1);
  await h.render().checkConnectivity();
  assert.equal(h.server().state.company.phone,'second');assert.equal(h.stored.size,0);
});

test('storage failure prevents accepting an edit that could be lost',async()=>{
  const h=await harness(), before=h.render().state.company.phone;
  h.context.localStorage.setItem=()=>{throw new Error('Quota exceeded');};
  assert.throws(()=>h.render().mutate(s=>{s.company.phone='lost';}),/Free browser storage/);
  assert.equal(h.render().state.company.phone,before);assert.equal(h.puts(),0);
});
test('lost acknowledgement is recognized without duplicating a saved snapshot',async()=>{
  const h=await harness();h.context.navigator.onLine=false;
  h.render().mutate(s=>{s.company.phone='saved';});
  const snapshot=JSON.parse([...h.stored.values()][0]).state;snapshot.users=[];
  h.server().state=snapshot;h.server().version++;
  h.context.navigator.onLine=true;await h.render().checkConnectivity();
  assert.equal(h.stored.size,0);assert.equal(h.render().pendingSync,false);
  assert.equal(h.server().version,2);
});
