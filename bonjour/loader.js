'use strict';
(() => {
 const CACHE='bonjour-wordbook-cache-v1';
 const panel=document.getElementById('libraryPanel'), status=document.getElementById('libraryStatus'), input=document.getElementById('libraryFile');
 const choose=document.getElementById('chooseLibrary'), retry=document.getElementById('retryLibrary'), cancel=document.getElementById('cancelLibrary');
 let started=false,busy=false;
 function message(text){status.textContent=text;}
 function readCache(){try{const value=JSON.parse(localStorage.getItem(CACHE));return value&&typeof value.text==='string'?value:null;}catch{return null;}}
 function storeCache(text,custom){try{localStorage.setItem(CACHE,JSON.stringify({text,custom}));return true;}catch{return false;}}
 function launch(data){window.BonjourApp.start(data);started=true;panel.hidden=true;document.getElementById('home').hidden=false;document.getElementById('activeLibrary').textContent=data.title;}
 function showPanel(){panel.hidden=false;cancel.hidden=!started;message('选择网页文件夹中的 vocabulary.txt。修改词库后，再次选择文件即可更新。');choose.focus();}
 choose.onclick=()=>input.click();
 cancel.onclick=()=>{panel.hidden=true;document.getElementById('changeLibrary').focus();};
 document.getElementById('changeLibrary').onclick=showPanel;
 input.onchange=async()=>{
  const file=input.files[0];if(!file||busy)return;
  busy=true;choose.disabled=true;
  try{
   if(file.size>2000000)throw new Error('词库文件不能超过 2 MB');
   const text=await file.text(),data=window.BonjourWordbook.parse(text);
   // Validate before replacing a cached library or touching the current record.
   const saved=storeCache(text,true);
   if(started){if(!saved)throw new Error('浏览器无法保存新词库。当前词库仍可使用，请检查浏览器存储空间');location.reload();}
   else {launch(data);if(!saved){panel.hidden=false;cancel.hidden=false;message('词库已加载，但浏览器未能记住它；下次打开需重新选择文件。');}}
  }catch(error){message('加载失败：'+error.message+'。请检查文件后重试。');}
  finally{busy=false;choose.disabled=false;input.value='';}
 };
 async function loadDefault(){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
  try{const response=await fetch('vocabulary.txt',{cache:'no-store',signal:controller.signal});if(!response.ok)throw new Error('未找到 vocabulary.txt');const text=await response.text();const data=window.BonjourWordbook.parse(text);const saved=storeCache(text,false);if(started){if(!saved)throw new Error('浏览器无法保存词库，当前词库未修改');location.reload();}else launch(data);}
  finally{clearTimeout(timer);}
 }
 async function boot(){
  const cached=readCache(),local=location.protocol==='file:';
  retry.hidden=local;
  if(cached&&(local||cached.custom)){
   try{launch(window.BonjourWordbook.parse(cached.text));return;}catch{message('保存的词库无法读取，请重新选择词库文件。');}
  }
  if(!local){
   message('正在读取 vocabulary.txt…');
   try{await loadDefault();return;}catch(error){
    if(cached){try{launch(window.BonjourWordbook.parse(cached.text));return;}catch{}}
    message('未能自动读取词库，可重试，或选择本地 vocabulary.txt 文件。');
   }
  }else message('首次打开，请选择同一文件夹中的 vocabulary.txt；浏览器会记住词库。');
 }
 retry.onclick=async()=>{if(busy)return;busy=true;retry.disabled=true;try{await loadDefault();}catch(error){message('读取失败，请选择 vocabulary.txt：'+error.message);}finally{busy=false;retry.disabled=false;}};
 busy=true;choose.disabled=true;
 boot().finally(()=>{busy=false;choose.disabled=false;});
})();
