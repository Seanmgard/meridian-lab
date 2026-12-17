// Static reader for an encrypted Meridian edition. The share value only comes from
// the address fragment. No password service, telemetry, client key persistence or CDN.
(() => {
'use strict';
const files = {"tour":"d8b4b947862f7fd1fc6cba61a039.bin","models":"f3736dae6619e90b03531aafbcf3.bin","profiles":"9c13e981ae2115a5776edf3833ad.bin","evidence":"f8e5e3b29e616c32f73ed8f8ac23.bin","sources":"d8b36ddf49f9bd8a8cea1e0c9ee2.bin","visual":"04bfbbd79d8a24244e7ef08dffce.bin","sheets":"3e18d3e6e3d6b51eb077fc2036ae.bin","catalog":"53d88385b1bf5fdfa3bbb4b2e376.bin","measures":"00c2409e50158f9c466fa1de511c.bin","ranking":"c403d79f09e60a4b2c5fd05cf0e0.bin","research":"a14740dd5e5e14ed2fc38ca6d970.bin","register":"969eeb426be656bc1eb5bfdecdff.bin","followup":"ddc23483bd6d0b24b19fa2b026a6.bin"};
const requested = new URL(location.href).searchParams.get('view') || 'tour';
const id = Object.hasOwn(files,requested) ? requested : 'tour';
const base = new URL('./',location.href);
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const $ = s=>document.querySelector(s);
const parsed = () => {
  const f=location.hash.slice(1), i=f.indexOf('?');
  const [value,anchor='']=(i<0?f:f.slice(0,i)).split('/');
  return {value,hash:anchor?'#'+anchor:'',search:i<0?'':f.slice(i)}
};
const initial = parsed();

function showError(title,note,retry=false) {
  const intro=$('#landing');
  if(!intro) { document.body.className='launch';
    document.body.innerHTML='<div class="lobby"><main id="landing"><section class="intro"><div class="kicker">MERIDIAN BIOLOGICS</div><h1 id="title"></h1><p id="detail"></p><button id="retry">Try again</button></section></main></div>';
  }
  $('#title').textContent=title;
  $('#detail').textContent=note;
  const track=$('#progress');
  if(track)track.hidden=true;
  const button=$('#retry');
  button.hidden=!retry;
  button.onclick=()=>location.reload();
}
function incomplete(wrong) {
  showError(wrong?'Check your link':'Open the shared link',
    wrong?'This link could not open the tour. Ask the sender for the complete link and try again.':
    'Use the complete link you received, including everything after the # sign.');
}
async function readFile(kind,decryptionKey) {
  const response=await fetch(new URL('files/'+files[kind],base),{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  if(!response.ok)throw Error('load');
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.length<29)throw Error('load');
  const params={name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:encoder.encode('meridian/window/v1/'+kind),tagLength:128};
  const data=await crypto.subtle.decrypt(params,decryptionKey,bytes.subarray(12));
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
function address(view,hash='',search=''){
  const target=new URL(base);
  if(view!=='tour')target.searchParams.set('view',view);
  target.hash=initial.value+(hash && hash!=='#'?'/'+hash.replace(/^#/,''):'')+search;
  return target.href;
}
// A page of the reference library is a separate document. Internal links
// preserve the address fragment, including when right-clicked or opened in a new tab.
function configureLinks(info) {
  const context=new URL(info.source,'https://meridian.invalid/');
  function target(raw) {
    if(!raw||/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(raw))return null;
    const u=new URL(raw,context);
    const view=info.routes[decodeURIComponent(u.pathname).slice(1)];
    if(!view||!Object.hasOwn(files,view))return null;
    return {view,address:address(view,u.hash,u.search)}
  }
  const windowLinks={
    get hash(){return parsed().hash},
    set hash(h){location.hash=new URL(address(id,h,parsed().search)).hash},
    get search(){return parsed().search},
    set href(url){const t=target(url);if(t)location.assign(t.address)},
    url(url){return target(url)?.address||url}
  };
  Object.defineProperty(window,'MeridianPage',{value:Object.freeze(windowLinks)});
  function rewrite(a) {
    const raw=a.getAttribute('href');
    const t=target(raw);
    if(!t)return;
    a.href=t.address;
    if(info.downloads.includes(t.view)) {
      a.removeAttribute('download');
      a.dataset.meridianFile=t.view;
    }
  }
  function wire(node){
    if(node.nodeType!==1)return;
    if(node.matches('a[href]'))rewrite(node);
    for(const a of node.querySelectorAll('a[href]')) rewrite(a)
  }
  wire(document.body);
  // Only inspect anchors that the app has added. The 3D view also updates labels.
  const observer=new MutationObserver(changes=>{
    for(const change of changes){
      if(change.type==='attributes')rewrite(change.target);
      else for(const n of change.addedNodes)if(n.nodeType===1 && !n.closest('#pins,#stems'))wire(n);
    }
  });
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['href'],childList:true});
  const jump=()=>{if(MeridianPage.hash==='#directory')document.getElementById('directory')?.scrollIntoView()};
  addEventListener('hashchange',jump);
  return jump
}
async function run(code) {
  const tag=document.createElement('script');
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  tag.src=url;
  try {
    await new Promise((ok,fail)=>{tag.onload=ok;tag.onerror=()=>fail(Error('script'));document.head.appendChild(tag)})
  }finally{URL.revokeObjectURL(url);tag.remove()}
}
function save(blob,name) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function toFile(data) {
  const bytes=new Uint8Array(data);
  const offset=new DataView(data).getUint32(0);
  if(offset<2||offset>2048||offset+4>=bytes.length)throw Error('format');
  const {name,type}=JSON.parse(decoder.decode(bytes.subarray(4,4+offset)));
  return {name,type,body:new Blob([bytes.subarray(4+offset)],{type})}
}
function openFile(data){
  const file=toFile(data);
  const url=URL.createObjectURL(file.body);
  document.title=file.name+' · Meridian';
  document.body.className='launch paper';
  document.body.innerHTML='<div class="nav"><a class="back">← Tour</a><b></b><a class="save">Download</a></div>';
  $('.back').href=address('tour');
  $('.nav b').textContent=file.name;
  const saveLink=$('.save');saveLink.href=url;saveLink.download=file.name;
  if(file.type==='application/pdf'){
    const frame=document.createElement('iframe');frame.title=file.name;
    frame.src=url+(/^#page=\d+$/.test(initial.hash)?initial.hash:'');
    document.body.appendChild(frame);
  }else{
    const msg=document.createElement('p');msg.style.margin='32px';msg.textContent='If the file has not downloaded, select Download above.';
    document.body.appendChild(msg);saveLink.click()
  }
}
async function showApp(bytes,key) {
  const app=JSON.parse(decoder.decode(bytes));
  let failed=false;
  const catchScript=e=>{if(e.message)failed=true};
  addEventListener('error',catchScript);
  document.title=app.title;
  const css=document.createElement('style');css.textContent=app.css;document.head.appendChild(css);
  document.body.className='';
  document.body.innerHTML=app.body;
  const jump=configureLinks(app);
  document.addEventListener('click',async e=>{
    const a=e.target.closest?.('[data-meridian-file]');
    if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
    e.preventDefault();
    if(a.hasAttribute('aria-busy'))return;
    a.setAttribute('aria-busy','true');
    try{
      const {body,name}=toFile(await readFile(a.dataset.meridianFile,key));
      save(body,name)
    }catch{location.assign(a.href)}
    finally{a.removeAttribute('aria-busy')}
  });
  for(const script of app.scripts){
    await run(script);
    if(failed){
      if(document.querySelector('#sheet:not([hidden])')?.textContent.includes('3D is unavailable'))break;
      throw Error('script')
    }
  }
  removeEventListener('error',catchScript);
  jump();
  document.documentElement.dataset.loaded='true'
}
async function begin(){
  // Never pass a fragment to a network endpoint. No online check is needed for an absent link.
  if(!/^[\w-]{43}$/.test(initial.value)){incomplete(initial.value!=='');return}
  if(!isSecureContext||!window.crypto?.subtle||typeof DecompressionStream==='undefined'){
    showError('Open in a current browser','Use a current version of Chrome, Edge, Firefox or Safari over HTTPS.');return
  }
  try {
    const raw=Uint8Array.from(atob(initial.value.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
    if(btoa(String.fromCharCode(...raw)).replace(/\+/g,'-').replace(/\//g,'_').slice(0,-1)!==initial.value){incomplete(true);return}
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    raw.fill(0);
    const file=await readFile(id,key);
    if(new Uint8Array(file)[0]===123)await showApp(file,key);
    else openFile(file);
  }catch(err){
    if(err.name==='OperationError'||err.name==='InvalidCharacterError'){incomplete(true);return}
    showError('Unable to open Meridian','Check your connection and try again. If you are using an in-app browser, open the complete link in a separate browser window.',true)
  }
}
addEventListener('hashchange',()=>{if(parsed().value!==initial.value)location.reload()});
addEventListener('pageshow',e=>{if(e.persisted&&parsed().value!==initial.value)location.reload()});
begin()
})();
