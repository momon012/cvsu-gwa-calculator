const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const crypto = require("node:crypto").webcrypto;
function fixture(initial = {}) {
  const map = new Map(Object.entries(initial));
  const localStorage = {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value)
  };
  const ctx = vm.createContext({ localStorage, navigator: {}, crypto });
  ctx.window = ctx;
  for (const file of ["rules", "storage"]) vm.runInContext(fs.readFileSync("js/" + file + ".js", "utf8"), ctx);
  return { store: ctx.CVSU_STORAGE, map, localStorage };
}
const subject = { name: "Math", grade: "1.5", units: 0.5, countsTowardGWA: true };
const semester = id => ({ id, name: "Same name", subjects: [subject], date: "2024", extra: 42 });
const payload = semesters => JSON.stringify({ semesters, metadata: "keep" });
for (const [raw, state] of [
  [null, "missing"], ["{", "invalid"], ["[]", "structure"], ["{}", "structure"],
  ['{"version":2}', "future"], [payload([semester("x")]), "valid"],
  [payload([null]), "partial"], [payload([{name:"X"}]), "partial"],
  [payload([{...semester("x"),subjects:[null]}]), "partial"],
  ...["Infinity", "x", {}, true, 0].map(units => [payload([{...semester("x"),subjects:[{...subject,units}]}]), "partial"])
]) test("semester read " + state + " " + raw, async () => {
  const {store,map} = fixture(raw === null ? {} : {gwaData:raw});
  assert.equal(store.read(store.DATA).state,state);
  if (!["valid","missing"].includes(state)) {
    assert.equal(await store.changeSemester(semester("z"),false),state);
    assert.equal(map.get(store.DATA),raw);
  }
});
test("migration preserves original and metadata and remains stable", async () => {
  const original=payload(["original","original",undefined,42," "].map(semester));
  const {store,map}=fixture({gwaData:original});
  assert.equal(await store.migrate(),"valid");
  const after=map.get(store.DATA);
  assert.equal(map.get("gwaData.phase1.original"),original);
  const data=JSON.parse(after);
  assert.equal(data.metadata,"keep");
  assert.equal(data.semesters[0].id,"original");
  assert.equal(new Set(data.semesters.map(s=>s.id)).size,5);
  for(const row of data.semesters) assert.deepEqual(row,semester(row.id));
  await store.migrate();
  assert.equal(map.get(store.DATA),after);
});
for (const key of ["gwaData.phase1.original","gwaData"]) test("failed migration write "+key,async()=>{
  const original=payload([semester()]); const {store,map,localStorage}=fixture({gwaData:original});
  const set=localStorage.setItem;
  localStorage.setItem=(k,v)=>{if(k===key)throw new DOMException("full","QuotaExceededError");set(k,v);};
  assert.equal(await store.migrate(),"quota"); assert.equal(map.get(store.DATA),original);
});
for(const target of ["a","b","c"]) test("stable delete "+target,async()=>{
  const rows=["a","b","c"].map(semester);
  const {store,map}=fixture({gwaData:payload(rows)});
  const selected=store.read(store.DATA).value.semesters.find(s=>s.id===target);
  map.set(store.DATA,payload(rows.reverse()));
  assert.equal(await store.changeSemester(selected,true),"valid");
  assert.deepEqual(JSON.parse(map.get(store.DATA)).semesters,rows.filter(s=>s.id!==target));
  assert.equal(await store.changeSemester(selected,true),"removed");
});
test("changed record and failed deletion",async()=>{
  const {store,map,localStorage}=fixture({gwaData:payload([semester("a")])});
  const selected=store.read(store.DATA).value.semesters[0];
  map.set(store.DATA,payload([{...selected,name:"Edited"}]));
  assert.equal(await store.changeSemester(selected,true),"changed");
  localStorage.setItem=()=>{throw Error();};
  assert.equal(await store.changeSemester(store.read(store.DATA).value.semesters[0],true),"failed");
  assert.equal(JSON.parse(map.get(store.DATA)).semesters.length,1);
});
test("draft restoration, conflicts, partial data and temporary errors",async()=>{
  const {store,map,localStorage}=fixture();
  const draft={semesterName:"",subjects:[{name:"",units:"1.",grade:"",countsTowardGWA:true}]};
  const set=localStorage.setItem;
  localStorage.setItem=()=>{throw new DOMException("blocked","SecurityError");};
  assert.equal(await store.saveDraft(null,draft),"denied");
  localStorage.setItem=set;
  assert.equal(await store.saveDraft(null,draft),"valid");
  assert.equal(JSON.stringify(store.read(store.DRAFT).value),JSON.stringify(draft));
  assert.equal(await store.saveDraft(null,draft),"conflict");
  map.set(store.DRAFT,JSON.stringify({...draft,subjects:[null,...draft.subjects]}));
  const partial=store.read(store.DRAFT);
  assert.equal(partial.value.subjects.length,1);
  assert.equal(await store.saveDraft(partial.raw,draft),"partial");
  localStorage.getItem=()=>{throw Error();};
  assert.equal(store.read(store.DRAFT).state,"denied");
});
test("missing or unreadable history never permits stale deletion",async()=>{
  const selected=semester("a");
  const {store,map,localStorage}=fixture({gwaData:"{"});
  assert.equal(await store.changeSemester(selected,true),"invalid");
  assert.equal(map.get(store.DATA),"{");
  localStorage.getItem=()=>{throw Error("denied");};
  assert.equal(await store.changeSemester(selected,true),"denied");
});
test("a different retained backup blocks replacement",async()=>{
  const original=payload([semester()]);
  const {store,map}=fixture({gwaData:original,"gwaData.phase1.original":"older backup"});
  assert.equal(await store.migrate(),"backup");
  assert.equal(map.get(store.DATA),original);
  assert.equal(map.get("gwaData.phase1.original"),"older backup");
});
