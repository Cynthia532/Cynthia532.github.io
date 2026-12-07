'use strict';
window.BonjourApp = {start(data) {
const $ = id => document.getElementById(id);
const {words, lessons, legacyIds, units, bookId} = data;
const lessonIds=new Set(lessons.map(l=>l.id));
const KEY = bookId==='bonjour-a1-original'?'bonjour-vocab-v2':`bonjour-record-${bookId}`;
const LEGACY_KEY = bookId==='bonjour-a1-original'?'bonjour-vocab-v1':null;
const names = {fr:'法译中',zh:'中译法',spell:'拼写练习'};
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize = value => String(value).normalize('NFC').toLocaleLowerCase('fr').replace(/[’‘ʼ]/g,"'").replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim().replace(/[.!?…]+$/u,'').trim();
const withoutAccents = value => normalize(value).normalize('NFD').replace(/\p{M}/gu,'');
const onlyLetters = value => [...value.normalize('NFC')].filter(c => /\p{L}/u.test(c)).join('');
const shuffle = items => {const a=[...items]; for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const emptyRecord = () => ({version:3,bookId,answered:0,correct:0,wrong:[],selected:[lessons[0].id],modes:['fr','zh'],limit:20});
function validateRecord(value) {
 if(!value || ![1,2,3].includes(value.version) || !Number.isSafeInteger(value.answered) || value.answered<0 || !Number.isSafeInteger(value.correct) || value.correct<0 || value.correct>value.answered || !Array.isArray(value.wrong)) throw new Error('记录格式不正确');
 if(value.version===3?value.bookId!==bookId:bookId!=='bonjour-a1-original')throw new Error('这份记录属于其他教材，请先加载对应词库');
 const ids = new Set(words.map(w=>w.id));
 if(value.wrong.some(id=>typeof id!=='string'||(value.version===1?!Object.hasOwn(legacyIds,id):!ids.has(id)))) throw new Error('记录含有无法识别的词条');
 const wrong=value.version===1?value.wrong.flatMap(id=>legacyIds[id]):value.wrong;
 return {version:3,bookId,answered:value.answered,correct:value.correct,wrong:[...new Set(wrong)],selected:Array.isArray(value.selected)?[...new Set(value.selected.filter(n=>lessonIds.has(n)))]:[lessons[0].id],modes:Array.isArray(value.modes)?[...new Set(value.modes.filter(m=>Object.hasOwn(names,m)))]:['fr','zh'],limit:[0,10,20,50].includes(value.limit)?value.limit:20};
}
let record=emptyRecord(), loadError=false, migrated=false;
try {
 const raw=localStorage.getItem(KEY);
 if(raw)record=validateRecord(JSON.parse(raw));
 else {const previous=LEGACY_KEY?localStorage.getItem(LEGACY_KEY):null;if(previous){record=validateRecord(JSON.parse(previous));migrated=true;}}
}catch{loadError=true;}
let selected=new Set(record.selected), queue=[], answers=[], cursor=0, locked=false, retryQueue=[], choiceOptions=[], noticeTimer, spellingCheckTimer=null, autoAdvanceTimer=null;
let roundTotal=0,mastered=new Set(),accentPositions=new Set();
function notice(message){$('notice').textContent=message;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,6000);}
function save(){try{localStorage.setItem(KEY,JSON.stringify(record));}catch{notice('浏览器未能保存记录，请使用“导出记录”备份。');}}
function modes(){return [...document.querySelectorAll('input[name=mode]:checked')].map(i=>i.value);}
function persistSettings(){record.selected=[...selected];record.modes=modes();record.limit=Number($('limit').value);save();}
function scope(){return words.filter(w=>w.lessons.some(n=>selected.has(n))&&(!$('wrongOnly').checked||record.wrong.includes(w.id)));}
function stats(){$('wrongStat').textContent=record.wrong.length;}
function selectionChanged(){const count=scope().length,total=count*modes().length,limit=Number($('limit').value);$('selectionSummary').textContent=`已选 ${selected.size} 课 · ${count} 个词条 · 本轮 ${limit?Math.min(limit,total):total} 题`;$('start').disabled=!total;$('viewVocabulary').disabled=!selected.size;$('vocabularyStart').disabled=!total;document.querySelectorAll('.unit').forEach(d=>{const id=Number(d.dataset.unit);const n=lessons.filter(l=>l.unit===id&&selected.has(l.id)).length;d.querySelector('.unit-count').textContent=`已选 ${n} / ${lessons.filter(l=>l.unit===id).length} 课`;});}
function renderCourses(){const query=normalize($('search').value);$('courses').innerHTML=units.map(unit=>{const ls=lessons.filter(l=>l.unit===unit.id&&(!query||normalize(`${l.id} ${l.fr} ${l.zh} ${unit.zh}`).includes(query)));if(!ls.length)return '';return `<details class="unit" data-unit="${unit.id}" ${query||ls.some(l=>selected.has(l.id))?'open':''}><summary><span class="unit-title">Unité ${unit.id} · ${esc(unit.zh)}</span><span class="unit-count"></span></summary><div class="unit-toolbar"><button type="button" data-toggle-unit="${unit.id}">选择 / 取消整个单元</button></div>${ls.map(l=>`<label class="lesson"><input type="checkbox" data-lesson="${l.id}" ${selected.has(l.id)?'checked':''}><span class="number">${String(l.id).padStart(2,'0')}</span><span class="lesson-text"><strong lang="fr">${esc(l.fr)}</strong><small>${esc(l.zh)} · p. ${l.page}</small></span><span class="word-count">${words.filter(w=>w.lessons.includes(l.id)).length} 词</span></label>`).join('')}</details>`;}).join('')||'<p class="muted">没有找到课程，试试其他关键词。</p>';selectionChanged();}
function clearPracticeTimers(){clearTimeout(spellingCheckTimer);clearTimeout(autoAdvanceTimer);spellingCheckTimer=null;autoAdvanceTimer=null;}
function show(view){if(view!=='practice')clearPracticeTimers();for(const id of ['home','practice','results','vocabulary'])$(id).hidden=id!==view;window.scrollTo({top:0,behavior:'auto'});}
function matchingForms(word){return [...new Set(words.filter(w=>w.zh===word.zh).flatMap(w=>w.forms))];}
function overlap(a,b){return a.forms.some(x=>b.forms.some(y=>normalize(x)===normalize(y)));}
function buildOptions(word,type){const field=w=>type==='fr'?w.zh:w.forms.join(' / ');const used=new Set([normalize(field(word))]);const candidates=shuffle([...scope(),...words]);const result=[word];for(const w of candidates){const key=normalize(field(w));if(w.zh===word.zh||overlap(word,w)||used.has(key)||result.some(r=>overlap(r,w)))continue;used.add(key);result.push(w);if(result.length===4)break;}return shuffle(result);}
function prepareQuestion(item){
 if(item.type!=='spell'||item.targetForms)return item;
 if(item.word.genderForms){const gender=Math.random()<.5?'masculine':'feminine';return {...item,gender,targetForms:item.word.genderForms[gender]};}
 return {...item,targetForms:matchingForms(item.word)};
}
function start(items){queue=items.map(prepareQuestion);roundTotal=queue.length;mastered=new Set();cursor=0;answers=[];locked=false;show('practice');renderQuestion();}
function renderQuestion(){clearPracticeTimers();locked=false;const {word,type}=queue[cursor];$('progressBar').max=roundTotal;$('progressBar').value=mastered.size;$('modeLabel').textContent=names[type]+(queue[cursor].gender?(queue[cursor].gender==='feminine'?' · 阴性':' · 阳性'):'');$('lessonLabel').textContent=`第 ${word.lessons.join('、')} 课`;$('prompt').textContent=type==='fr'?word.forms.join(' / '):word.zh;$('prompt').lang=type==='fr'?'fr':'zh-CN';$('feedback').textContent='';$('feedback').className='';$('next').hidden=true;$('skip').hidden=false;$('options').hidden=type==='spell';$('spellForm').hidden=type!=='spell';$('spelling').value='';$('spelling').disabled=false;$('clearSpelling').hidden=true;$('practice').classList.toggle('spelling-mode',type==='spell');$('spellingArea').removeAttribute('data-result');$('spellingVariant').disabled=false;
 if(type==='spell'){prepareSpelling(word);$('spelling').focus();}else{choiceOptions=buildOptions(word,type);$('options').innerHTML=choiceOptions.map((w,i)=>`<button class="option" type="button" data-choice="${i}"><span>${String.fromCharCode(65+i)}</span><span ${type==='zh'?'lang="fr"':''}>${esc(type==='fr'?w.zh:w.forms.join(' / '))}</span></button>`).join('');$('prompt').focus();}}
function submit(answer,chosenId=null,skipped=false){if(locked)return;clearPracticeTimers();const {word,type}=queue[cursor];if(type==='spell'&&!skipped&&!answer.trim()){notice('先输入你的答案，或选择“不会，查看答案”。');return;}locked=true;const question=queue[cursor];const accepted=type==='spell'?question.targetForms:word.forms;const matched=type==='spell'?accepted.find(f=>withoutAccents(f)===withoutAccents(answer)):null;const correct=!skipped&&(type==='spell'?Boolean(matched):chosenId===word.id);accentPositions=new Set();if(correct&&matched){const expected=[...onlyLetters(normalize(matched))];[...onlyLetters(normalize(answer))].forEach((c,i)=>{if(c!==expected[i])accentPositions.add(i);});}if(correct)mastered.add(question);else queue.push(question);answers.push({word,type,answer:skipped?'未作答':answer,correct});record.answered++;if(correct){record.correct++;record.wrong=record.wrong.filter(id=>id!==word.id);}else if(!record.wrong.includes(word.id))record.wrong.push(word.id);save();stats();$('progressBar').value=mastered.size;
 document.querySelectorAll('.option').forEach((b,i)=>{b.disabled=true;if(choiceOptions[i].id===word.id)b.classList.add('correct');else if(choiceOptions[i].id===chosenId)b.classList.add('incorrect');});$('spelling').disabled=true;$('clearSpelling').hidden=true;$('spellingVariant').disabled=true;$('spellingArea').dataset.result=correct?(accentPositions.size?'accent':'correct'):skipped?'skipped':'incorrect';renderSpellingSlots();
 $('feedback').className=correct?'good':'bad';const forms=matched?[matched]:accepted;$('feedback').innerHTML=`<strong>${correct?'答对了':skipped?'正确答案':'再记一次'}</strong><p lang="fr">${esc(forms.join(' / '))}</p><p>${esc(word.zh)}</p>`;$('skip').hidden=true;$('next').hidden=false;$('next').textContent=cursor===queue.length-1?'查看本轮结果':'下一题';$('next').focus();
 if(correct&&accentPositions.size===0){
  const question=queue[cursor];
  autoAdvanceTimer=setTimeout(()=>{autoAdvanceTimer=null;if(!$('practice').hidden&&locked&&queue[cursor]===question)advanceQuestion();},2000);
 }}
function advanceQuestion(){if(!locked||$('practice').hidden)return;clearPracticeTimers();cursor++;cursor<queue.length?renderQuestion():finish();}
function finish(){show('results');retryQueue=[...new Set(queue.filter(q=>!mastered.has(q)))];$('resultSummary').textContent=mastered.size===roundTotal?'本轮完成':'本轮已结束';$('retry').disabled=!retryQueue.length;$('review').innerHTML=answers.length?answers.map(a=>`<div class="review-row"><span class="review-status ${a.correct?'':'bad'}">${a.correct?'正确':'待巩固'}</span><strong lang="fr">${esc(a.word.forms.join(' / '))}</strong><p>${esc(a.word.zh)}</p><p>${names[a.type]} · 你的答案：${esc(a.answer)}</p><p>第 ${a.word.lessons.join('、')} 课 · Vocabulaire p. ${a.word.printedPage}</p></div>`).join(''):'<p class="muted">本轮还没有作答。</p>';}
$('courses').addEventListener('change',e=>{const id=Number(e.target.dataset.lesson);if(!id)return;e.target.checked?selected.add(id):selected.delete(id);persistSettings();selectionChanged();});
$('courses').addEventListener('click',e=>{const button=e.target.closest('[data-toggle-unit]');if(!button)return;const unit=Number(button.dataset.toggleUnit),ids=lessons.filter(l=>l.unit===unit).map(l=>l.id),all=ids.every(id=>selected.has(id));ids.forEach(id=>all?selected.delete(id):selected.add(id));persistSettings();renderCourses();const d=document.querySelector(`[data-unit="${unit}"]`);if(d)d.open=true;});
$('selectAll').onclick=()=>{selected=new Set(lessons.map(l=>l.id));persistSettings();renderCourses();};$('clearAll').onclick=()=>{selected.clear();persistSettings();renderCourses();};$('search').oninput=renderCourses;
for(const el of document.querySelectorAll('input[name=mode],#limit,#wrongOnly'))el.addEventListener('change',()=>{persistSettings();selectionChanged();});
function startSelected(){const items=shuffle(scope().flatMap(word=>modes().map(type=>({word,type}))));const limit=Number($('limit').value);if(items.length)start(limit?items.slice(0,limit):items);}
$('start').onclick=startSelected;
// Vocabulary browsing always includes the entire lesson, independent of quiz filters.
function renderVocabulary(){
 const lesson=lessons.find(l=>l.id===Number($('vocabularyLesson').value));
 if(!lesson)return;
 const entries=words.filter(w=>w.lessons.includes(lesson.id));
 $('vocabularyTitle').textContent=`Leçon ${lesson.id} · ${lesson.fr}`;
 $('vocabularySubtitle').textContent=`${lesson.zh} · ${entries.length} 条词汇与短语`;
 $('vocabularyRows').innerHTML=entries.map(w=>`<tr><th scope="row" lang="fr">${esc(w.forms.join(' / '))}</th><td>${esc(w.zh)}</td></tr>`).join('');
}
$('viewVocabulary').onclick=()=>{
 const chosen=lessons.filter(l=>selected.has(l.id));
 if(!chosen.length)return;
 const previous=Number($('vocabularyLesson').value);
 $('vocabularyLesson').innerHTML=chosen.map(l=>`<option value="${l.id}">${esc(`第 ${l.id} 课 · ${l.fr} · ${l.zh}`)}</option>`).join('');
 if(selected.has(previous))$('vocabularyLesson').value=String(previous);
 renderVocabulary();show('vocabulary');$('vocabularyTitle').focus();
};
$('vocabularyLesson').onchange=renderVocabulary;
$('vocabularyBack').onclick=()=>{show('home');$('viewVocabulary').focus();};
$('vocabularyStart').onclick=startSelected;
$('options').onclick=e=>{const b=e.target.closest('[data-choice]');if(!b||locked)return;const w=choiceOptions[Number(b.dataset.choice)];submit(queue[cursor].type==='fr'?w.zh:w.forms.join(' / '),w.id);};
let spellingTemplates=[],spellingTemplate='',composing=false,lastSpelling='',lastSlotState='';
const templateShape = form => [...form.normalize('NFC')].map(c=>/\p{L}/u.test(c)?'_':c).join('');
function prepareSpelling(word){
 composing=false;accentPositions=new Set();lastSpelling='';lastSlotState='';const seen=new Set();spellingTemplates=[];
 for(const form of queue[cursor].targetForms){const shape=templateShape(form);if(!seen.has(shape)){seen.add(shape);spellingTemplates.push(form.normalize('NFC'));}}
 spellingTemplate=spellingTemplates[0];
 $('spellingVariantWrap').hidden=spellingTemplates.length<2;
 $('spellingVariant').innerHTML=spellingTemplates.map((_,i)=>`<option value="${i}">词形 ${i+1}</option>`).join('');
 renderSpellingSlots();
}
function renderSpellingSlots(){
 const input=$('spelling'),chars=[...input.value.normalize('NFC')];
 const begin=[...input.value.slice(0,input.selectionStart||0).normalize('NFC')].length;
 const end=[...input.value.slice(0,input.selectionEnd||0).normalize('NFC')].length;
 
 $('clearSpelling').hidden=locked||!input.value;
 const state=JSON.stringify([input.value,begin,end,spellingTemplate,locked]);
 if(state===lastSlotState)return;lastSlotState=state;
 const previous=[...lastSpelling],changed=input.value!==lastSpelling;
 let index=0,html='<span class="spelling-word">';
 function slot(char){const i=index++;return `<span data-slot="${i}" class="spelling-slot ${char?'filled':'empty'} ${!locked&&i===begin?'current':''} ${i>=begin&&i<end?'selected':''} ${accentPositions.has(i)?'accent-error':''} ${changed&&char&&char!==previous[i]?'just-typed':''}">${char?esc(char):''}</span>`;}
 for(const c of spellingTemplate){
  if(/\p{L}/u.test(c))html+=slot(chars[index]);
  else if(/\s/u.test(c))html+='</span><span class="spelling-word">';
  else html+=`<span class="spelling-separator">${esc(c)}</span>`;
 }
 while(index<chars.length)html+=slot(chars[index]);
 // Keep an end caret inside the last tile, without adding a phantom letter slot.
 if(begin===index&&!locked)html+='<span class="spelling-end-caret"></span>';
 $('spellingSlots').innerHTML=html+'</span>';
 lastSpelling=input.value;
 
 $('clearSpelling').hidden=locked||!input.value;

}
function cleanSpelling(){
 if(locked)return;
 const input=$('spelling'),start=onlyLetters(input.value.slice(0,input.selectionStart)).length,end=onlyLetters(input.value.slice(0,input.selectionEnd)).length;
 const clean=onlyLetters(input.value);
 if(clean!==input.value){input.value=clean;input.setSelectionRange(start,end);}
 renderSpellingSlots();scheduleSpellingCheck();
}
function scheduleSpellingCheck(){
 clearTimeout(spellingCheckTimer);spellingCheckTimer=null;
 if(locked||composing||$('practice').hidden||queue[cursor]?.type!=='spell')return;
 const count=[...onlyLetters($('spelling').value)].length,required=[...onlyLetters(spellingTemplate)].length;
 if(!required||count<required)return;
 const question=queue[cursor],value=$('spelling').value,template=spellingTemplate;
 // Wait briefly for IME composition/final input events to settle before judging.
 spellingCheckTimer=setTimeout(()=>{
  spellingCheckTimer=null;
  if(!locked&&!composing&&!$('practice').hidden&&queue[cursor]===question&&$('spelling').value===value&&spellingTemplate===template)submit(spellingAnswer());
 },180);
}
function spellingAnswer(){
 const chars=[...onlyLetters($('spelling').value)];if(!chars.length)return '';
 let index=0;const answer=[...spellingTemplate].map(c=>/\p{L}/u.test(c)?(chars[index++]||''):c).join('');
 return answer+chars.slice(index).join('');
}
$('spelling').addEventListener('compositionstart',()=>{composing=true;clearTimeout(spellingCheckTimer);spellingCheckTimer=null;});
$('spelling').addEventListener('compositionend',()=>{composing=false;cleanSpelling();});
$('spelling').addEventListener('input',e=>{if(!composing&&!e.isComposing)cleanSpelling();});
for(const event of ['keyup','select','focus','blur'])$('spelling').addEventListener(event,()=>{if(!composing)renderSpellingSlots();});
$('spellingArea').onclick=e=>{
 if(locked)return;const input=$('spelling'),slot=e.target.closest('[data-slot]');input.focus();
 const chars=[...input.value],index=slot?Math.min(Number(slot.dataset.slot),chars.length):chars.length;
 const position=chars.slice(0,index).join('').length,end=slot&&index<chars.length?position+chars[index].length:position;
 input.setSelectionRange(position,end);renderSpellingSlots();
};
$('spellingVariant').onchange=()=>{if(locked)return;clearTimeout(spellingCheckTimer);spellingCheckTimer=null;$('spelling').value='';spellingTemplate=spellingTemplates[Number($('spellingVariant').value)];renderSpellingSlots();$('spelling').focus();};
$('spellForm').onsubmit=e=>{e.preventDefault();};
$('spelling').addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();if(e.key==='Dead'||e.isComposing){clearTimeout(spellingCheckTimer);spellingCheckTimer=null;}});
$('clearSpelling').onclick=()=>{if(locked)return;clearTimeout(spellingCheckTimer);spellingCheckTimer=null;$('spelling').value='';$('spelling').focus();renderSpellingSlots();};
$('next').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.repeat)e.preventDefault();});
$('skip').onclick=()=>submit('',null,true);$('next').onclick=advanceQuestion;
$('exit').onclick=()=>{if(confirm('结束本轮练习？已作答的记录会保留，未答题不计入成绩。'))finish();};
$('retry').onclick=()=>{if(retryQueue.length)start(shuffle(retryQueue));};$('back').onclick=()=>{show('home');stats();selectionChanged();};
$('export').onclick=()=>{persistSettings();const blob=new Blob([JSON.stringify({...record,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='bonjour-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('import').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>2000000)throw new Error('文件过大');const data=validateRecord(JSON.parse(await file.text()));if(!confirm(`导入将替换当前记录：包含 ${data.wrong.length} 个错词及选课设置。建议先导出当前记录。是否继续？`))return;record=data;selected=new Set(record.selected);applySettings();save();renderCourses();stats();notice('学习记录已导入；旧版错词按新版词库对应。');}catch(err){notice('导入失败：'+err.message+'。当前记录未修改。');}finally{e.target.value='';}};
function applySettings(){document.querySelectorAll('input[name=mode]').forEach(el=>el.checked=record.modes.includes(el.value));$('limit').value=record.limit;}
window.addEventListener('beforeunload',e=>{if(!$('practice').hidden){e.preventDefault();e.returnValue='';}});
$('totals').textContent=`${lessons.length} 课 · ${words.length} 条词汇与短语`;
$('sourceDescription').textContent=data.source;
applySettings();renderCourses();stats();if(migrated){save();notice('已更新词库并迁移学习记录；旧版原始记录仍保留。');}if(loadError)notice('未能读取旧记录，已使用默认设置。请检查备份或浏览器存储权限。');
}};
