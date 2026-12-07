'use strict';
// Text parsing is separate from loading, quiz behavior and browser records.
window.BonjourWordbook = (() => {
 function parse(text) {
  if(typeof text!=='string' || text.length>2000000)throw new Error('词库文件过大或无法读取');
  const book=Object.create(null),units=[],lessons=[],words=[],genders=[],legacyIds=Object.create(null);
  const seen=new Set();let section='',lineNumber=0;
  const fail=message=>{throw new Error(`第 ${lineNumber} 行：${message}`);};
  const integer=(value,label)=>{if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<1)fail(`${label}应为正整数`);return Number(value);};
  const unique=(kind,id)=>{const key=kind+':'+id;if(seen.has(key))fail(`重复的${kind} ${id}`);seen.add(key);};
  for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
   lineNumber++;const line=raw.trim();if(!line||line.startsWith('#'))continue;
   if(/^\[.*\]$/.test(line)){section=line.slice(1,-1);if(!['book','units','lessons','words','legacy','genders'].includes(section))fail('未知的分区');continue;}
   const f=line.split('|').map(v=>v.trim());
   const fields=n=>{if(f.length!==n)fail(`此分区每行需要 ${n} 个字段，以 | 分隔`);};
   const nonempty=()=>{if(f.some(v=>!v))fail('字段不能为空');};
   if(section==='book'){fields(2);nonempty();if(!['id','title','source','pdfOffset'].includes(f[0]))fail('未知的教材字段');unique('教材字段',f[0]);book[f[0]]=f[1];}
   else if(section==='units'){fields(3);nonempty();const id=integer(f[0],'单元编号');unique('单元',id);units.push({id,fr:f[1],zh:f[2]});}
   else if(section==='lessons'){fields(5);nonempty();const id=integer(f[0],'课号');unique('课程',id);lessons.push({id,unit:integer(f[1],'单元编号'),fr:f[2],zh:f[3],page:integer(f[4],'印刷页')});}
   else if(section==='words'){
    fields(5);nonempty();if(!/^[A-Za-z0-9_-]+$/.test(f[0]))fail('词条 ID 只能包含英文字母、数字、横线和下划线');unique('词条',f[0]);
    const forms=f[3].split('/').map(v=>v.trim());if(forms.some(v=>!v))fail('法语词形不能为空');
    const courseIds=f[2].split(',').map(v=>integer(v.trim(),'所属课号'));
    words.push({id:f[0],page:integer(f[1],'PDF页'),lessons:[...new Set(courseIds)],forms:[...new Set(forms)],zh:f[4]});
   }else if(section==='genders'){fields(3);nonempty();unique('阴阳性标注',f[0]);genders.push({id:f[0],masculine:f[1].split('/').map(v=>v.trim()),feminine:f[2].split('/').map(v=>v.trim())});
   }else if(section==='legacy'){fields(2);if(!/^[A-Za-z0-9_-]+$/.test(f[0]))fail('旧版 ID 格式错误');unique('旧版词条',f[0]);legacyIds[f[0]]=f[1]?f[1].split(',').map(v=>v.trim()):[];}
   else fail('请先填写分区标题，例如 [book]');
  }
  if(!book.id||!/^[a-z0-9-]+$/.test(book.id)||!book.title||!book.source)throw new Error('词库缺少有效的教材 id、title 或 source');
  if(!units.length||!lessons.length||!words.length)throw new Error('词库必须包含单元、课程和单词');
  const unitIds=new Set(units.map(u=>u.id)),lessonIds=new Set(lessons.map(l=>l.id)),wordIds=new Set(words.map(w=>w.id));
  if(lessons.some(l=>!unitIds.has(l.unit)))throw new Error('课程对应的单元不存在');
  if(words.some(w=>w.lessons.some(id=>!lessonIds.has(id))))throw new Error('词条对应的课程不存在');
  if(lessons.some(l=>!words.some(w=>w.lessons.includes(l.id))))throw new Error('存在没有词条的课程');
  if(Object.values(legacyIds).some(ids=>ids.some(id=>!wordIds.has(id))))throw new Error('旧记录对应表包含不存在的词条');
  for(const entry of genders){
   const word=words.find(w=>w.id===entry.id);
   if(!word||[...entry.masculine,...entry.feminine].some(f=>!f||!word.forms.includes(f))||entry.masculine.some(f=>entry.feminine.includes(f)))throw new Error('阴阳性标注与词条不匹配：'+entry.id);
   word.genderForms={masculine:entry.masculine,feminine:entry.feminine};
  }
  const pdfOffset=book.pdfOffset===undefined?6:Number(book.pdfOffset);
  if(!/^\d+$/.test(String(pdfOffset))||!Number.isSafeInteger(pdfOffset)||words.some(w=>w.page<=pdfOffset))throw new Error('PDF 页码偏移无效');
  words.forEach(w=>{w.printedPage=w.page-pdfOffset;});
  return {version:2,pdfOffset,bookId:book.id,title:book.title,source:book.source,units,lessons,words,legacyIds};
 }
 return {parse};
})();
