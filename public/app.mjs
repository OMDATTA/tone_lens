import {analyze,infer,tokens} from './engine.mjs';
import {parseCSV,csvCell} from './csv.mjs';
const $=id=>document.getElementById(id);
let models,domains,results=[];
const pct=x=>(100*x).toFixed(1)+'%';
const pages=document.querySelectorAll('section'),tabs=document.querySelectorAll('nav button');
function showPage(){
  const active=[...tabs].find(b=>b.dataset.page===location.hash.slice(1))||tabs[0];
  pages.forEach(p=>p.hidden=p.id!==active.dataset.page);
  for(const b of tabs){
    b.classList.toggle('active',b===active);
    if(b===active)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  }
  document.title='ToneLens | '+active.textContent;
  window.scrollTo(0,0);
}
tabs.forEach(b=>b.onclick=()=>{location.hash=b.dataset.page;showPage()});
window.addEventListener('hashchange',showPage);
showPage();

// A decorative line engraving, independent of the inference scores.
const svg=$('wave');
for(let i=0;i<49;i++){
  const u=i/48;
  const path=document.createElementNS(svg.namespaceURI,'path');
  const points=[];
  for(let x=0;x<=480;x+=2){
    const t=x/480, envelope=Math.sin(Math.PI*t)**1.6;
    const y=88+.78*envelope*(58*Math.sin(12*t+2.4*u-1.0)+28*Math.cos(17*t-2*u)+45*(u-.5));
    points.push((x?'L':'M')+x+' '+y.toFixed(1));
  }
  path.setAttribute('d',points.join(''));
  svg.append(path);
}
const examples={
  'Sarcasm':'Amazing, another meeting that could have been an email.',
  'Praise':'The support team was helpful and the service was excellent.',
  'Complaint':'I hate this terrible service. Worst experience ever.',
  'Food':'The coffee is rich and delicious, but the packaging was damaged.',
  'Film':'A brilliant performance trapped in a dull, predictable movie.'
};
function reset(){
  for(const b of $('examples').children)b.classList.toggle('selected',examples[b.textContent]===$('input').value);
  $('count').textContent=$('input').value.length+' / 1200';
  $('result').textContent='Analyze a message to see its scores.';
  $('evidence').hidden=true;$('insight').hidden=true;
}
function render(){
  reset();
  const text=$('input').value.trim();
  if(!text||!models)return;
  const {sentiment:s,sarcasm:a,reason}=analyze(models,text,$('domain').value);

  if(!s.known && !a.known){
    $('result').textContent='No recognized vocabulary. Try a longer English message.';
    return;
  }
  details(text);
  const colors=['negative','neutral','positive'];
  const shares=[2,1,0].map(i=>({name:models.sentiment.names[i],value:s.scores[i],cls:colors[i]}));
  const score=a.scores[1], cutoff=models.sarcasm.threshold;
  $('result').innerHTML=`
    <div class="row outcome"><div class="big">${s.label}</div>
    <span class="flag ${reason==='No flag'?'ok':''}">${reason==='No flag'?'No review flag':reason}</span></div>
    ${s.known?`<div class="stack" aria-hidden="true">${shares.map(v=>`<i class="${v.cls}" style="width:${v.value*100}%"></i>`).join('')}</div>
    <div class="legend">${shares.map(v=>`<span><i class="${v.cls}"></i>${v.name} <b>${pct(v.value)}</b></span>`).join('')}</div>`:''}
    <hr><div class="row"><h3>Sarcasm score</h3><b class="num">${a.known?pct(score):'Unavailable'}</b></div>
    ${a.known?`<div class="gauge"><i style="width:${100*score}%"></i><b style="left:${100*cutoff}%"></b></div>
    <div class="row scale"><span>0%</span><span>Review threshold · ${Math.round(100*cutoff)}%</span><span>100%</span></div>`:''}
    <p class="reading">${!a.known?'Too few recognized terms to check for sarcasm.':a.idx?'Check the context before relying on this label. Only 1 in 5 sarcasm flags was correct in testing.':'Below the review threshold. Context may still change the meaning.'} <a href="#model-report">See limitations</a></p>`;
  $('evidence').hidden=false;
  $('evidence').innerHTML='<div class="row"><h2>Word contributions</h2><div class="key"><span>Against</span><span>For</span></div></div><p>Each bar shows how a word or phrase shifts the model’s raw score for the named label.</p><div class="plots"></div>';
  const max=Math.max(.01,...[s,a].flatMap(v=>v.cues.map(c=>Math.abs(c.value))));
  for(const [name,v] of [[s.label+' sentiment',s],['Sarcasm',a]]){
    if(!v.known)continue;
    const plot=document.createElement('div');
    const title=document.createElement('h3');
    title.textContent=name;
    plot.append(title);
    if(!v.cues.length)plot.append('No whole words or phrases matched.');
    for(const c of v.cues){
      const bar=document.createElement('div');
      bar.className='term';
      bar.innerHTML='<span></span><div><i></i></div><b></b>';
      bar.firstChild.textContent=c.term;
      const fill=bar.querySelector('i');
      fill.style.width=(49*Math.abs(c.value)/max)+'%';
      if(c.value<0)fill.className='against';
      bar.lastChild.textContent=(c.value>=0?'+':'')+c.value.toFixed(2);
      plot.append(bar);
    }
    $('evidence').querySelector('.plots').append(plot);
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
  $('filter').hidden=true;$('flagged').checked=false;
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
  $('filter').hidden=false;
  $('download').disabled=false;
  drawRows();
};
$('flagged').onchange=drawRows;
function drawRows(){
  const list=$('flagged').checked?results.filter(r=>r[4]!=='No flag'):results;
  $('rows').replaceChildren();
  if(!list.length){$('rows').textContent='No messages need review.';return}
  const table=document.createElement('table');
  for(const row of [['Message','Sentiment','Score','Sarcasm','Review','Domain','Emotion','Mood'],...list]){
    const tr=table.insertRow();
    for(const v of row){const cell=document.createElement(tr.rowIndex?'td':'th');cell.textContent=v;tr.append(cell)}
  }
  $('rows').append(table);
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
    <div class="scroll"><table><tr><th>Label</th>${models[k].names.map(x=>'<th>'+x+'</th>').join('')}</tr>
    ${r.confusion.map((row,i)=>'<tr><th>'+models[k].names[i]+'</th>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</table></div>
    <p>Selected features · ${r.selected==='baseline'?'Words':'Words, phrases and subwords'}</p></article>`;
  }
}
async function load(name){
  const r=await fetch(name+'.json');if(!r.ok)throw Error(name);return r.json();
}
try{
  const [m,r,d]=await Promise.all([load('models'),load('report'),load('domains')]);models=m;domains=d;overview();
  metrics(r);$('status').textContent='Local models ready';$('run').disabled=$('scan').disabled=false;render();
}catch(e){
  $('status').textContent='Load failed';$('result').textContent='Serve this folder over HTTP and check the three JSON files.';console.error(e);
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
  panel.innerHTML=`<h2>Model comparison</h2><div class="cards">${cards.join('')}</div>
  <p>These are the top labels for each model. The two emotion models use different categories. Scores cannot be compared across models. The 13-label model is experimental and often misses the correct mood.</p>
  ${$('domain').value==='film'?'<p>Movie word average · '+(words.length?avg.toFixed(2)+' / 4 across '+words.length+' matched tokens':'No matches')+'. This simple baseline ignores word order and negation.</p>':''}`;
}
function overview(){
  const d=domains;
  $('compare').innerHTML=`<h2>Specialist models</h2><p>Test macro F1 averages the F1 scores of all classes equally. The social baseline scores the same reviews with the original sentiment model.</p>
  <div class="scroll"><table><tr><th>Model</th><th>Train</th><th>Test</th><th>Macro F1</th><th>Social baseline</th></tr>
  ${[['food','Food reviews'],['film','Movie reviews'],['emotion','6 emotions'],['mood','13 moods']].map(([k,n])=>{
    const v=d[k];return `<tr><td>${n}</td><td>${v.sizes[0]}</td><td>${v.sizes[1]}</td><td>${v.test['macro avg']['f1-score'].toFixed(3)}</td><td>${v.social_baseline_f1?.toFixed(3)||'—'}</td></tr>`;
  }).join('')}</table></div><p>Additional check · The six-emotion model matched ${pct(d.transfer.accuracy)} of ${d.transfer.rows} unique labels on a separate joy, anger and fear collection. Matching text was excluded from training. This narrow check does not cover all six emotions.</p>`;
  const u=d.uk,colors=['#c45945','#9caac0','#176e62'];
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
  $('day').value=days.at(-1);
  draw();
}
