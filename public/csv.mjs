export function parseCSV(src){
  const rows=[];
  let row=[],field='',quoted=false;
  src=src.replace(/^\uFEFF/,'');
  for(let i=0;i<=src.length;i++){
    const c=src[i];
    if(c==='"'){
      if(quoted && src[i+1]==='"'){field+='"';i++;}
      else quoted=!quoted;
    }else if(!quoted && (c===','||c==='\n'||c==='\r'||c===undefined)){
      row.push(field);field='';
      if(c!==','){
        if(row.some(s=>s.trim()))rows.push(row);
        row=[];
      }
    }else field+=c;
  }
  if(quoted)throw Error('Unclosed CSV quote.');
  const idx=rows.shift()?.findIndex(s=>s.trim().toLowerCase()==='text');
  if(!(idx>=0))throw Error('A text column is required.');
  return rows.map(r=>(r[idx]||'').replace(/[\r\n]+/g,' ').trim()).filter(Boolean);
}
export function csvCell(value){
  let s=String(value);
  if(/^\s*[=+@-]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
