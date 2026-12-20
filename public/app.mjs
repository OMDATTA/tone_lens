import {analyze,infer,tokens} from './engine.mjs';
import {parseCSV,csvCell} from './csv.mjs';
const $=id=>document.getElementById(id);
let models,domains,results=[];
const pct=x=>(100*x).toFixed(1)+'%';
const pages=document.querySelectorAll('section'),tabs=document.querySelectorAll('nav button');
tabs.forEach((b,i)=>b.onclick=()=>{$('domain').value=({Food:'food',Film:'film'})[name]||'sentiment';
  pages.forEach((p,j)=>p.hidden=i!==j);
  tabs.forEach(t=>t.classList.toggle('active',t===b));
});
const examples={
  'Sarcasm':'Amazing, another meeting that could have been an email.',
  'Praise':'The support team was helpful and the service was excellent.',
  'Complaint':'I hate this terrible service. Worst experience ever.',
  'Food':'The coffee is rich and delicious, but the packaging was damaged.',
  'Film':'A brilliant performance trapped in a dull, predictable movie.'
};
function reset(){
  $('count').textContent=$('input').value.length+' / 1200';
  $('result').textContent='Analyze a message to see its scores.';
  $('evidence').hidden=true;$('insight').hidden=true;
}
function render(){
  reset();
  const text=$('input').value.trim();
  if(!text||!models)return;
  const {sentiment:s,sarcasm:a,reason}=analyze(models,text,$('domain').value);
  details(text);
  if(!s.known && !a.known){
    $('result').textContent='No recognized vocabulary. Try a longer English message.';
    return;
  }
  const bars=models.sentiment.names.map((name,i)=>`<div class="line"><span>${name}</span><div class="track"><b style="width:${pct(s.scores[i])}"></b></div><span>${pct(s.scores[i])}</span></div>`).join('');
  $('result').innerHTML=`<div class="row"><small>SENTIMENT</small><span class="flag">${reason}</span></div>
    <div class="big">${s.label}</div><div>${s.known?bars:''}</div><hr>
    <div class="row"><h2>Sarcasm score</h2><h2>${a.known?pct(a.scores[1]):'Unavailable'}</h2></div>
    <p>Flag threshold ${pct(models.sarcasm.threshold)} · ${a.known&&a.idx?'Check the context before accepting the sentiment.':'Sarcasm can be missed without context.'} Sarcasm flags have low precision. Verify them manually.</p>`;
  $('evidence').hidden=false;
  $('evidence').innerHTML='<h2>What influenced the scores?</h2><p>Signed contributions to the selected sentiment and sarcasm logits. Positive values support the named class. Only the strongest recognized words and phrases are shown.</p>';
  for(const [name,v] of [[s.label,s],['Sarcasm',a]]){
    if(!v.known)continue;
    const line=document.createElement('div');
    line.className='chips';line.textContent=name;
    for(const c of v.cues){
      const span=document.createElement('span');
      span.className='chip'+(c.value<0?' minus':'');
      span.textContent=c.term+' '+(c.value>=0?'+':'')+c.value.toFixed(2);
      line.append(span);
    }
    $('evidence').append(line);
  }
}
$('input').oninput=reset;$('domain').onchange=render;$('batchDomain').onchange=clearRows;
$('input').onkeydown=e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey))render()};
$('clear').onclick=()=>{$('input').value='';reset();$('input').focus()};
$('run').onclick=render;
for(const [name,t] of Object.entries(examples)){
  const b=document.createElement('button');b.textContent=name;
  b.onclick=()=>{$('domain').value=({Food:'food',Film:'film'})[name]||'sentiment';$('input').value=t;render()};
  $('examples').append(b);
}
$('input').value=examples.Sarcasm;
function clearRows(){
  results=[];$('download').disabled=true;$('rows').replaceChildren();$('summary').textContent='';
}
$('batch').oninput=clearRows;
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  clearRows();$('batch').value='';
  try{
    if(file.size>3000000)throw Error('CSV exceeds 3 MB.');
    $('batch').value=parseCSV(await file.text()).join('\n');
    $('summary').textContent='File loaded. Select Analyze batch.';
  }catch(err){$('summary').textContent=err.message}
  e.target.value='';
};
const headings=['text','sentiment','top_score','sarcasm_score','review','domain','emotion_6','mood_13'];
$('scan').onclick=()=>{
  clearRows();
  const messages=$('batch').value.split('\n').map(x=>x.trim()).filter(Boolean);
  if(!messages.length||messages.length>1000||messages.some(t=>t.length>1200)){
    $('summary').textContent='Enter 1–1,000 messages, each up to 1,200 characters.';return;
  }
  const counts={};let flags=0;
  results=messages.map(t=>{
    const {sentiment:s,sarcasm:a,reason}=analyze(models,t,$('batchDomain').value);
    counts[s.label]=(counts[s.label]||0)+1;
    if(reason!=='No flag')flags++;
    return [t,s.label,s.known?pct(s.scores[s.idx]):'',a.known?pct(a.scores[1]):'',reason,$('batchDomain').value,infer(models.emotion,t).label,infer(models.mood,t).label];
  });
  $('summary').textContent=messages.length+' analyzed · '+flags+' to review · '+Object.entries(counts).map(([n,c])=>c+' '+n).join(' · ');
  const table=document.createElement('table');
  for(const row of [headings,...results]){
    const tr=table.insertRow();
    for(const v of row)tr.insertCell().textContent=v;
  }
  $('rows').append(table);$('download').disabled=false;
};
$('download').onclick=()=>{
  const csv=[headings,...results].map(r=>r.map(csvCell).join(',')).join('\r\n');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  link.download='tonelens-results.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
};
function metrics(report){
  for(const [k,title,source,metric] of [['sentiment','Sentiment','TweetEval','macro avg'],['sarcasm','Sarcasm','iSarcasmEval','Sarcastic']]){
    const r=report[k],v=r.test[metric];
    $('metrics').innerHTML+=`<article><small>${source} / ${title}</small><div class="big">${v['f1-score'].toFixed(3)} F1</div>
    <p>${metric==='macro avg'?'Macro average':'Sarcastic class'} · ${pct(v.precision)} precision · ${pct(v.recall)} recall</p>
    <p>Train / validation / test<br>${r.sizes.join(' / ')}</p>
    <h2>Confusion matrix</h2><p>Rows show true labels, columns show predictions.</p>
    <table><tr><th>Label</th>${models[k].names.map(x=>'<th>'+x+'</th>').join('')}</tr>
    ${r.confusion.map((row,i)=>'<tr><th>'+models[k].names[i]+'</th>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</table>
    <p>Selected features · ${r.selected==='baseline'?'Words':'Words, phrases and subwords'}</p></article>`;
  }
}
async function load(name){
  const r=await fetch(name+'.json');if(!r.ok)throw Error(name);return r.json();
}
try{
  const [m,r,d]=await Promise.all([load('models'),load('report'),load('domains')]);models=m;domains=d;overview();
  metrics(r);$('status').textContent='Models ready';$('run').disabled=$('scan').disabled=false;render();
}catch(e){
  $('status').textContent='Load failed';$('result').textContent='Serve this folder over HTTP and check the two JSON files.';console.error(e);
}
function details(text){
  const panel=$('insight');
  const tasks=[['sentiment','Social'],['food','Food'],['film','Film'],['emotion','Emotion · 6'],['mood','Mood · 13']];
  const cards=tasks.map(([k,title])=>{
    const result=infer(models[k],text);
    return `<div><small>${title}</small><b>${result.known?result.label:'—'}</b><span>${result.known?pct(result.scores[result.idx])+' score':'No match'}</span></div>`;
  });
  const words=tokens(text).filter(w=>Object.hasOwn(domains.lexicon,w));
  const avg=words.reduce((s,w)=>s+domains.lexicon[w],0)/words.length;
  panel.hidden=false;
  panel.innerHTML=`<h2>Same words, different models</h2><div class="cards">${cards.join('')}</div>
  <p>Each card shows the top label from a separate model. The two emotion models use different categories. Scores cannot be compared across models. The 13-label model is experimental and often misses the correct mood.</p>
  ${$('domain').value==='film'?'<p>Movie word average · '+(words.length?avg.toFixed(2)+' / 4 across '+words.length+' matched tokens':'No matches')+'. This simple baseline ignores word order and negation.</p>':''}`;
}
function overview(){
  const d=domains;
  $('compare').innerHTML=`<h2>Specialist models</h2><p>Test macro F1 averages the F1 scores of all classes equally. The social baseline scores the same reviews with the original sentiment model.</p>
  <div class="scroll"><table><tr><th>Model</th><th>Train</th><th>Test</th><th>Macro F1</th><th>Social baseline</th></tr>
  ${[['food','Food reviews'],['film','Movie reviews'],['emotion','6 emotions'],['mood','13 moods']].map(([k,n])=>{
    const v=d[k];return `<tr><td>${n}</td><td>${v.sizes[0]}</td><td>${v.sizes[1]}</td><td>${v.test['macro avg']['f1-score'].toFixed(3)}</td><td>${v.social_baseline_f1?.toFixed(3)||'—'}</td></tr>`;
  }).join('')}</table></div><p>Additional check · The six-emotion model matched ${pct(d.transfer.accuracy)} of ${d.transfer.rows} unique labels on a separate joy, anger and fear collection. Matching text was excluded from training. This narrow check does not cover all six emotions.</p>`;
  const u=d.uk,colors=['#df7057','#aebdba','#358466'];
  const days=[...new Set(u.hours.map(h=>h[0].slice(0,10)))];
  $('uk').innerHTML=`<h2>Hourly activity</h2><p>${u.rows.toLocaleString()} unique English posts after filtering ${u.raw.toLocaleString()} records. Only observed hours are shown. Each bar shows the number of posts, split by predicted sentiment.</p><div class="cards">${u.counts.map((x,i)=>`<div style="border-top:4px solid ${colors[i]}"><small>${models.sentiment.names[i]}</small><b>${x.toLocaleString()}</b><span>${pct(x/u.rows)} overall</span></div>`).join('')}</div>
  <label>Day in UTC<select id="day">${days.map(x=>'<option>'+x+'</option>').join('')}</select></label>
  <div id="chart"></div><p>Each day scales to its busiest observed hour. Sarcasm, quote tweets, nonrepresentative sampling and campaign slogans can distort these estimates. No personal profiles or individual posts are displayed.</p>`;
  function draw(){
    const rows=u.hours.filter(h=>h[0].startsWith($('day').value));
    const peak=Math.max(...rows.map(([,a,b,c])=>a+b+c));
    $('chart').innerHTML=rows.map(([stamp,...counts])=>`<div class="hour"><span>${stamp.slice(-5)}</span><div class="bar" title="${counts.map((v,i)=>models.sentiment.names[i]+' '+v).join(' / ')}">${counts.map((v,i)=>`<i style="width:${100*v/peak}%;background:${colors[i]}"></i>`).join('')}</div><span>${counts.reduce((a,b)=>a+b,0)}</span></div>`).join('');
  }
  $('day').onchange=draw;
  $('day').value=days.reduce((best,day)=>u.hours.filter(h=>h[0].startsWith(day)).length>u.hours.filter(h=>h[0].startsWith(best)).length?day:best);
  draw();
}
