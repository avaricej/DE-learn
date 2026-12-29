// The same worked example in the handbook and in Today. All data are plain text.
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

function pageNumbers(text){
  return text.split(' · ').map(n=>['313','314','315'].includes(n)
    ? '<mark>'+esc(n)+'</mark>' : '<span>'+esc(n)+'</span>').join(' ')
}

export function walkHTML(visual) {
  if (!visual?.lanes?.length) return ''
  const many = visual.lanes.length > 1
  const pages = visual.lanes.map((lane,i) => {
    const star=visual.star && i===0
    const rows = lane.steps.map((s,j) => {
      const tone = ['issue','result','action'].includes(s.kind) ? s.kind : 'data'
      const slots=visual.pages && i<2
      return '<div class="dw-row dw-'+tone+(star?' dw-arm-'+j:'')+'"><dt>'+esc(s.title)+'</dt>'+
        (slots?'<dd class="dw-slots">'+pageNumbers(s.value):'<dd>'+esc(s.value))+'</dd></div>'
    }).join('')
    return '<section class="dw-step"><h4>'+(many?(i+1)+' / '+visual.lanes.length+' · ':'')+
      esc(lane.label)+'</h4><dl'+(star?' class="dw-star"':'')+'>'+rows+'</dl>'+(lane.note?'<p>'+esc(lane.note)+'</p>':'')+'</section>'
  }).join('')
  return '<de-walk><figure class="dw-card"><figcaption>'+esc(visual.caption)+'</figcaption>'+
    '<div class="dw-pages" aria-live="polite" aria-atomic="true">'+pages+'</div></figure></de-walk>'
}

class Walk extends HTMLElement {
  connectedCallback(){
    if(this.querySelector('.dw-controls'))return
    const pages=[...this.querySelectorAll('.dw-step')]
    if(pages.length<2)return
    const controls=document.createElement('div')
    controls.className='dw-controls'
    const button=(name,action)=>{
      const b=document.createElement('button')
      b.type='button'
      b.textContent=name
      b.onclick=action
      controls.append(b)
      return b
    }
    let pos=0, all=false
    const prev=button('← Назад',()=>show(pos-1))
    const next=button('Дальше →',()=>show((pos+1)%pages.length))
    const toggle=button('Все шаги',()=>{all=!all;show(pos)})
    function show(i){
      pos=i
      pages.forEach((p,j)=>p.hidden=!all&&i!==j)
      prev.disabled=i===0
      prev.hidden=next.hidden=all
      next.textContent=i+1===pages.length?'Сначала ↺':'Следующий шаг →'
      toggle.textContent=all?'По одному шагу':'Все шаги'
      toggle.setAttribute('aria-pressed',String(all))
    }
    this.querySelector('figure').append(controls)
    show(0)
  }
}
customElements.define('de-walk',Walk)
