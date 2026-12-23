// Both documents stay alive when switching rooms. Keep the choice in
// memory as well, so it travels with the visitor even if storage is denied.
export function furChoice(mobile,redraw){
  const key='laboratoire-humain/pelage';
  const select=document.getElementById('fur');
  const host=window.frameElement?.id==='adjacent-room'?parent:window;
  const valueOf=value=>['light','fine'].includes(value)?value:'auto';
  const sync=value=>{
    const next=valueOf(value);
    if(next===select.value)return;
    select.value=next;
    redraw();
  };
  if(host!==window)select.value=host.document.getElementById('fur').value;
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
  mobile.addEventListener('change',redraw);
  // The frame budget may vary the render resolution. Keep the same
  // strands through a recording, even if a slow frame changes the tier.
  return ()=>select.value==='fine'||select.value==='auto'&&!mobile.matches;
}
