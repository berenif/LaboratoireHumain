// Both documents stay alive when switching rooms. Keep the choice in
// memory as well, so it travels with the visitor even if storage is denied.
function sharedChoice(id,setting,redraw){
  const key='laboratoire-humain/'+setting;
  const select=document.getElementById(id);
  const host=window.frameElement?.id==='adjacent-room'?parent:window;
  const valueOf=value=>[...select.options].some(o=>o.value===value)?value:select.options[0].value;
  const sync=value=>{
    const next=valueOf(value);
    if(next===select.value)return;
    select.value=next;
    redraw();
  };
  if(host!==window)select.value=host.document.getElementById(id).value;
  else try{select.value=valueOf(localStorage.getItem(key))}catch{}
  select.addEventListener('change',()=>{
    try{localStorage.setItem(key,select.value)}catch{}
    host.dispatchEvent(new CustomEvent(key,{detail:select.value}));
    redraw();
  });
  host.addEventListener(key,e=>sync(e.detail));
  window.addEventListener('storage',e=>{
    if(e.key===key||e.key===null)sync(e.newValue);
  });
  return select;
}

export function displayChoice(mobile,redraw){
  const select=sharedChoice('fur','pelage',redraw);
  const decor=sharedChoice('decor','decor',redraw);
  sharedChoice('mitten','main',redraw);
  document.getElementById('mitten-art').addEventListener('load',redraw,{once:true});
  const room=document.getElementById('playroom');
  room.addEventListener('load',redraw,{once:true});
  mobile.addEventListener('change',redraw);
  // The frame budget may vary the render resolution. Keep the same
  // strands through a recording, even if a slow frame changes the tier.
  return {
    detailedFur:()=>select.value==='fine'||select.value==='auto'&&!mobile.matches,
    illustration:()=>decor.value==='room'&&room.complete&&room.naturalWidth?room:null
  };
}
