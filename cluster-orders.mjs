// One tiny order table. Slot numbers are a drawing aid, not stable row IDs.
const amounts = {312:'800', 313:'900', 314:'1 500', 315:'700'}
const scenes = [
  ['До индекса', [315,313,314],
    'Нужно найти сумму заказа № 314. Без указателя можно просмотреть строки по очереди. В нашем примере заказ попался третьим.'],
  ['Создали индекс', [315,313,314],
    'Появился указатель. В нём номера идут по возрастанию. У номера 314 стоит ссылка на место 3. Сам заказ остался там же.'],
  ['Выполнили CLUSTER', [313,314,315],
    'PostgreSQL переписал таблицу в порядке номеров из индекса. Заказ № 314 вместе с суммой переехал на место 2. Ссылка на него тоже обновилась.'],
  ['Добавили № 312', [313,314,315,312],
    'Вот один из возможных вариантов. Новая строка попала в конец таблицы, а в индексе № 312 стоит первым. CLUSTER сам повторно не запускается.']
]

class ClusterOrders extends HTMLElement {
  connectedCallback(){
    if (this.childElementCount) return
    this.innerHTML = `<figure class="pg-steps">
      <figcaption>Найди заказ №&nbsp;314 на&nbsp;1&nbsp;500&nbsp;₽</figcaption>
      <div class="pg-switch" role="group" aria-label="Что сделали с таблицей"></div>
      <div aria-live="polite" aria-atomic="true" class="pg-view"></div>
      <button type="button" class="pg-more"></button>
    </figure>`
    const bar = this.querySelector('.pg-switch')
    const panel = this.querySelector('.pg-view')
    const next = this.querySelector('.pg-more')
    const controls = scenes.map(([name], i) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = (i+1) + '. ' + name
      btn.onclick = () => choose(i)
      bar.append(btn)
      return btn
    })
    function choose(i){
      const [,rows,description] = scenes[i]
      const index = [...rows].sort((a,b)=>a-b)
      controls.forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
      const row = (id,value) => '<div class="pg-slot'+(id===314?' pg-target':id===312?' pg-new':'')+'">'+value+'</div>'
      const physical = rows.map((id,j)=>row(id,`<small>Место ${j+1}</small><b>№ ${id}</b><span>${amounts[id]} ₽</span>`)).join('')
      const pointers = index.map(id=>row(id,`<b>№ ${id}</b><span>↓</span><small>место ${rows.indexOf(id)+1}</small>`)).join('')
      panel.innerHTML = `<h4>Таблица · где лежат заказы</h4><div class="pg-slots">${physical}</div>
        <h4>Индекс · где искать каждый номер</h4>
        ${i?'<div class="pg-slots">'+pointers+'</div>':'<div class="pg-empty">Указателя пока нет</div>'}
        <p>${description}</p>`
      next.textContent = ['Создать индекс →','Выполнить CLUSTER →','Добавить № 312 →','Посмотреть сначала ↺'][i]
      next.onclick = () => choose((i+1)%scenes.length)
    }
    choose(0)
  }
}
customElements.define('cluster-orders', ClusterOrders)
