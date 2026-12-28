// Original tasks retain their indices in lessons.dat and in old progress files.
// Only the missing introductory steps use the textual SQLka step IDs.
const introduction=[
  ['contract:step-1','Подготовить папку проекта',
    'В SQLka скачай стартовый проект и распакуй архив. Открой терминал в папке с runtime.py. Если уже распаковал, просто проверь файлы.',
    'В папке есть runtime.py, compose.yaml и папка src.','ls'],
  ['contract:step-2','Проверить версию Python',
    'Проверь Python в том терминале, где будешь работать с заказами.',
    'Версия Python 3.11 или новее.','python3 --version'],
  ['contract:step-3','Создать данные и открыть CSV',
    'Выполняй команды по одной. Если .env уже есть, пропусти setup. Если набор small/base уже создан, сразу открой work/input/orders.csv в редакторе.',
    'В первой строке названия полей, во второй — заказ № 1 из Казани на 10 100 копеек.',
    'python3 runtime.py setup\npython3 runtime.py generate --size small --scenario base'],
  ['contract:step-4','Прочитать CSV через Python',
    'Рядом с runtime.py создай inspect_source.py. Возьми из шага SQLka код чтения CSV, запусти его, затем добавь сравнение двух версий заказа № 1.',
    'В файле 124 записи. У заказа № 1 две версии — от 2 и 5 января.','python3 inspect_source.py'],
  ['contract:step-5','Описать поля и правила проверки',
    'Открой docs/source-contract.md. Запиши, как узнать заказ, в чём указана сумма и какую дату брать при выборе версии.',
    'В файле описаны ключ, сумма, даты, допустимые статусы и правило выбора одной версии заказа.'],
  ['clean:step-1','Найти функцию очистки',
    'Открой src/pipeline.py и найди transform_orders. Посмотри, что она принимает и какие два списка должна вернуть.',
    'Можешь объяснить, куда попадут корректные заказы и куда — ошибки.'],
  ['clean:step-2','Разобрать дату обновления',
    'Создай inspect_date.py по примеру из SQLka. Сравни строку даты из CSV и время после преобразования.',
    'В выводе видно время с часовым поясом.','python3 inspect_date.py'],
  ['clean:step-3','Проверить строки и убрать дубли',
    'В src/pipeline.py заполни transform_orders по шагу SQLka. Сначала проверь поля, затем выбери одну версию каждого заказа.',
    'Для каждой отбракованной строки записана причина. Для заказа № 1 остаётся последняя корректная версия.']
]

// Length, display name and outcome of a session, in project order.
const outlines=[
  [
    [5,'Заказы из файла','Прочитать CSV через Python и объяснить, что означают поля заказа № 1.'],
    [4,'Очистка заказов','Получить 120 заказов без дублей и отдельно сохранить три ошибочные записи с причинами.'],
    [4,'Загрузка в PostgreSQL','Загрузить очищенные заказы одной транзакцией и проверить результат в таблицах базы.'],
    [4,'Витрина выручки','Сверить расчёт выручки в SQL с заказами и проверить результат на небольшом примере.'],
    [5,'Повторный запуск','Убедиться, что повторная загрузка не удваивает выручку, и проверить позднее исправление.']
  ],[
    [4,'Источник событий','Прочитать события, описать их поля и определить, как отличить одно событие от другого.'],
    [3,'Первые преобразования','Запустить обработку на небольшой выборке и посмотреть, какие строки попали в DataFrame.'],
    [3,'Проверка версий','Проверить преобразование данных и выбор версии события по ключу и дате обновления.'],
    [4,'Запись результата','Сохранить результат обработки и убедиться, что данные соседней даты остались прежними.'],
    [5,'Исправления и скорость','Проследить за поздним исправлением, проверить данные в Parquet и записать результаты замеров.']
  ],[
    [4,'Путь данных о продажах','Сопоставить два файла и описать, как заказы и оплаты попадут в итоговый отчёт.'],
    [3,'Очистка данных','Проверить очистку заказов на отдельном запуске до загрузки результата.'],
    [3,'Публикация данных','Вручную запустить обработку и проверить, что нужный раздел данных сохранён.'],
    [4,'Запуск в Airflow','Проверить, что Airflow видит задачи, и проследить за первым запуском.'],
    [3,'Восстановление после сбоя','Воспроизвести учебный сбой и проверить, что повторная загрузка восстанавливает результат.'],
    [3,'Итоговая проверка','Провести исправление через Airflow и сохранить подтверждение результата.']
  ]
]

export function projectPlan(tasks){
  const groups=new Map()
  tasks.forEach((task,index)=>{
    if(!groups.has(task.group))groups.set(task.group,[])
    groups.get(task.group).push({...task,key:index})
  })
  const sessions=[]
  for(const [n,rows] of [...groups.values()].entries()){
    const first=rows[0]
    if(n===0){
      rows.unshift(...introduction.map(([step,title,task,check,command])=>({
        group:first.group,project:first.project,link:first.link,step,key:step,title,task,check,command
      })))
    }
    let pos=0,stage=0
    while(pos<rows.length){
      const [size,name,goal]=outlines[n]?.[stage]||[4,'Практика','Выполнить шаги проекта и сверить результат с образцом в SQLka.']
      const steps=rows.slice(pos,pos+size)
      sessions.push({name,goal,steps,stage:++stage,project:first.project,group:first.group})
      pos+=size
    }
  }
  return {sessions,steps:sessions.flatMap(s=>s.steps),total:tasks.length}
}

export function isChecked(ws,step){
  return typeof step.key==='number'?ws.pcDone.includes(step.key):!!ws.pcIntro?.done.includes(step.key)
}

export function projectPosition(state,plan){
  const ws=state.workspace
  const fresh=!ws.pcIntro&&state.pc===0&&!ws.pcDone.length
  const key=fresh?plan.steps[0]?.key:ws.pcIntro?.at??state.pc
  const current=plan.steps.find(s=>s.key===key)??plan.steps.find(s=>!isChecked(ws,s))
  const session=plan.sessions.find(s=>s.steps.includes(current))
  const done=plan.steps.filter(s=>isChecked(ws,s)).length
  if(!session)return {done}
  const remaining=session.steps.filter(s=>!isChecked(ws,s))
  const end=plan.steps.indexOf(session.steps.at(-1))+1
  const next=remaining[0]||plan.steps.slice(end).find(s=>!isChecked(ws,s))||plan.steps.find(s=>!isChecked(ws,s))
  return {session,current,done,remaining,next}
}

export function selectProjectStep(state,step,plan){
  const intro=state.workspace.pcIntro??={done:[]}
  if(typeof step?.key==='string')intro.at=step.key
  else{
    delete intro.at
    state.pc=step?.key??plan.total
  }
}

export function toggleProjectStep(state,plan,step){
  const ws=state.workspace
  const {current,session}=projectPosition(state,plan)
  if(!ws.pcIntro)selectProjectStep(state,current,plan)
  const done=typeof step.key==='number'?ws.pcDone:ws.pcIntro.done
  const index=done.indexOf(step.key)
  if(index!==-1){
    done.splice(index,1)
    selectProjectStep(state,step,plan)
    return
  }
  done.push(step.key)
  if(isChecked(ws,current)){
    const pos=session.steps.indexOf(current)
    const next=session.steps.slice(pos+1).find(s=>!isChecked(ws,s))||session.steps.find(s=>!isChecked(ws,s))
    // Remain on this session's summary until the learner chooses to continue or stop.
    selectProjectStep(state,next||current,plan)
  }
}

export function projectAddress(step,links){
  try{
    const url=new URL(step.link)
    const params=new URLSearchParams(url.hash.slice(1))
    const action=step.step||params.get('step')
    if(!action)return step.link
    const target=links[step.group]||params.get('project')
    if(!/^\d+$/.test(target))return url.origin+url.pathname
    url.hash=new URLSearchParams({project:target,mode:'guided',step:action}).toString()
    return url.href
  }catch{return ''}
}

export function projectInstructions(step,powershell){
  const raw=String(step.command||'').trim().replace(/\r\n/g,'\n')
  const task=String(step.task||'')
  // Change only the interpreter of plain Python commands. Leave other shell syntax intact.
  const python=raw&&raw.split('\n').every(line=>/^(python3|py -3) [\w .\/-]+$/.test(line))
  if(!python)return {task,command:raw}
  const terminal=powershell?'PowerShell':'Ubuntu / WSL'
  const command=raw.replace(/^(python3|py -3) /gm,powershell?'py -3 ':'python3 ')
  return {terminal,task:powershell?task:task.replace(/([Вв]) PowerShell/g,'$1 Ubuntu / WSL'),command}
}
