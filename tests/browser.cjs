const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const {spawn, execFileSync} = require("node:child_process");
const assert = require("node:assert/strict");
const root = process.cwd();
const profile = fs.mkdtempSync(path.join(root, ".browser-profile-"));
const browser = spawn(process.env.BROWSER_EXE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ["--headless=new","--disable-gpu","--disable-background-timer-throttling","--disable-renderer-backgrounding","--disable-backgrounding-occluded-windows","--disable-extensions","--no-first-run","--remote-debugging-port=0","--user-data-dir="+profile],
  {stdio:["ignore","ignore","ignore"],windowsHide:true});
const pending=new Map(), errors=[];
let next=0, socket;
async function connect(){
  const file=path.join(profile,"DevToolsActivePort");
  for(let i=0;!fs.existsSync(file)&&i<150;i++) await delay(100);
  const [port,route]=fs.readFileSync(file,"utf8").trim().split(/\r?\n/);
  socket=new WebSocket("ws://127.0.0.1:"+port+route);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage=event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.text);
    if(pending.has(msg.id)){
      const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);
      if(msg.error) reject(Error(msg.error.message));else resolve(msg.result);
    }
  };
}
function send(method,params={},sessionId){
  const id=++next;
  return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject});
    socket.send(JSON.stringify({id,method,params,sessionId}));
  });
}
browser.once("exit",()=>{for(const entry of pending.values())entry.reject(Error("Browser exited"));});
const baselineFiles = new Map();
const server=http.createServer((req,res)=>{
  const match=/^\/(before|after)\/((?:js\/|css\/|images\/)?[\w.-]+)$/.exec(req.url);
  if(!match){res.writeHead(404).end();return;}
  try{
    if(match[1]==="before" && !baselineFiles.has(match[2])) baselineFiles.set(match[2],execFileSync("git",["show","09ec542:"+match[2]]));
    const bytes=match[1]==="before"?baselineFiles.get(match[2]):fs.readFileSync(match[2]);
    const mime={".html":"text/html",".css":"text/css",".js":"application/javascript",".png":"image/png"};
    res.setHeader("Content-Type",mime[path.extname(match[2])]);res.end(bytes);
  }catch{res.writeHead(404).end();}
});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
  await connect();
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+server.address().port;
  async function tab(){
    const {targetId}=await send("Target.createTarget",{url:"about:blank"});
    const {sessionId}=await send("Target.attachToTarget",{targetId,flatten:true});
    await send("Runtime.enable",{},sessionId);
    const call=(method,params)=>send(method,params,sessionId);
    async function evaluate(expression){
      const response=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
      if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||expression);
      return response.result.value;
    }
    async function go(route){
      await call("Page.navigate",{url:origin+route});
      for(let i=0;i<100;i++){
        if(await evaluate('location.pathname === '+JSON.stringify(route)+' && document.readyState === "complete"'))return;
        await delay(30);
      }throw Error("Page timeout "+route);
    }
    return {call,evaluate,go};
  }
  const a=await tab(),b=await tab();
  fs.mkdirSync("tests/screenshots",{recursive:true});
  await a.call("Page.bringToFront");
  let identical=0;
  for(const width of [360,390,768,1024,1440]){
    console.log("Checking viewport",width);
    await a.call("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
    for(const page of ["index","history","planner","honors"]){
      let baseline;
      for(const version of ["before","after"]){
        await a.go("/"+version+"/"+page+".html");
        await delay(70);
        assert.equal(await a.evaluate("document.documentElement.scrollWidth <= innerWidth"),true,page+" overflow "+width);
        const {data}=await a.call("Page.captureScreenshot",{format:"png"});
        fs.writeFileSync("tests/screenshots/"+version+"-"+page+"-"+width+".png",Buffer.from(data,"base64"));
        if(version==="before")baseline=data;else if(data===baseline)identical++;
      }
    }
  }
  console.log("Exact screenshot matches",identical,"of 20");
  await a.go("/after/index.html");
  await a.evaluate(`(() => {
    document.querySelector('#add-row').click();
    document.querySelector('.remove-row').click();
    for (const [key,v] of Object.entries({name:"Math",units:"3",grade:"1.5"})){
      const el=document.querySelector('[data-field="'+key+'"]');el.value=v;el.dispatchEvent(new Event('input'));
    }
    document.querySelector('#semester-name').value='Term';
    document.querySelector('#save-semester-form').requestSubmit();
  })()`);
  await delay(200);
  assert.equal(await a.evaluate("document.querySelector('#save-status').textContent"),"Semester saved.");
  await a.go("/after/planner.html");
  await a.evaluate("document.querySelector('#fill-saved').click()");
  assert.equal(await a.evaluate("document.querySelector('#current-gwa').value"),"1.50");
  await a.go("/after/honors.html");
  await a.evaluate("document.querySelector('#use-saved-gwa').click()");
  assert.equal(await a.evaluate("document.querySelector('#manual-gwa').value"),"1.50");
  await a.go("/after/history.html");
  assert.equal(await a.evaluate("document.querySelector('#cumulative-gwa').textContent"),"1.50");
  await a.evaluate("document.querySelector('.delete-semester').click();document.querySelectorAll('.delete-confirmation button')[1].click()");
  assert.equal(await a.evaluate("document.querySelectorAll('#history-body tr').length"),1);
  await b.go("/after/history.html");
  await b.evaluate("CVSU_STORAGE.changeSemester({name:'Second',subjects:[]},false)");
  await delay(100);
  await a.evaluate("document.querySelectorAll('.delete-semester')[1].click()");
  await b.evaluate("CVSU_STORAGE.changeSemester(CVSU_STORAGE.read('gwaData').value.semesters[0],true)");
  await delay(100);
  assert.equal(await a.evaluate("document.activeElement.textContent"),"Confirm delete");
  await a.evaluate("document.activeElement.click()");
  await delay(100);
  assert.equal(await a.evaluate("JSON.parse(localStorage.gwaData).semesters.length"),0);
  await a.go("/after/index.html");
  const typeName = value => a.evaluate("(() => { const el=document.querySelector('[data-field=name]'); el.value="+JSON.stringify(value)+"; el.dispatchEvent(new Event('input')); })()");
  await typeName("Unfinished");
  await delay(100);
  await a.go("/after/index.html");
  assert.equal(await a.evaluate("document.querySelector('[data-field=name]').value"),"Unfinished");
  await a.evaluate("window.originalWrite=Storage.prototype.setItem; Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')}");
  await typeName("Unsaved");
  await delay(100);
  assert.equal(await a.evaluate("document.querySelector('#gwaDraft-notice').dataset.state"),"quota");
  assert.equal(await a.evaluate("document.querySelector('[data-field=name]').value"),"Unsaved");
  await a.evaluate("Storage.prototype.setItem=window.originalWrite");
  await typeName("Recovered");
  await delay(100);
  assert.equal(await a.evaluate("JSON.parse(localStorage.gwaDraft).subjects[0].name"),"Recovered");
  assert.equal(await a.evaluate("document.querySelector('#gwaDraft-notice').textContent"),"");
  await b.evaluate("localStorage.gwaDraft=JSON.stringify({semesterName:'External',subjects:[]})");
  await delay(100);
  await typeName("Local conflict");
  await delay(100);
  assert.equal(await a.evaluate("document.querySelector('#gwaDraft-notice').dataset.state"),"conflict");
  assert.equal(await a.evaluate("JSON.parse(localStorage.gwaDraft).semesterName"),"External");
  await b.evaluate("localStorage.gwaData='{';localStorage.gwaDraft=JSON.stringify({subjects:[null,{name:'ok'}]})");
  for(const page of ["index","history","planner","honors"]){
    await b.go("/after/"+page+".html");
    assert.equal(await b.evaluate("document.querySelector('#gwaData-notice').dataset.state"),"invalid");
    assert.equal(await b.evaluate("localStorage.gwaData"),"{");
    assert.equal(await b.evaluate("document.documentElement.scrollWidth <= innerWidth"),true);
  }
  await b.go("/after/index.html");
  for(const page of ["planner","honors","history","index"]){
    await b.evaluate("document.querySelector('nav a[href="+JSON.stringify(page+".html")+"]').click()");
    for(let i=0;i<50;i++){
      if(await b.evaluate("document.readyState==='complete' && location.pathname.endsWith("+JSON.stringify("/"+page+".html")+")"))break;
      await delay(20);
    }
    assert.equal(await b.evaluate("location.pathname"),"/after/"+page+".html");
  }
  await b.call("Page.bringToFront");
  await b.evaluate("document.activeElement.blur()");
  await b.call("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
  await b.call("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
  assert.equal(await b.evaluate("document.activeElement.matches('a,button,input')"),true);
  assert.deepEqual(errors,[]);
  console.log("Browser workflow and cross-tab confirmation passed.");
}
const watchdog=setTimeout(()=>{console.error("Browser timed out");browser.kill();process.exitCode=1;server.close();},360000);
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  clearTimeout(watchdog);socket?.close();browser.kill();server.close();await delay(600);
  try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250});}catch{}
});
