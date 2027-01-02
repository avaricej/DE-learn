import {isRight,orderOf} from './engine.mjs?v=write1'

const normalize=s=>String(s).normalize('NFKC').toLowerCase().replace(/ё/g,'е').trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'')
const orderKey=s=>normalize(s).replace(/^№\s*/,'').replace(/(\d)\s+(?=\d{3}\b)/g,'$1').replace(/\s*₽$/,'')
  .replace(/^(?:scd\s*)?(?:type|тип)\s*[- ]?(\d)$/,'type $1')
const listKey=s=>orderKey(s).replace(/^[([]|[)\]]$/g,'').replace(/\s*(?:[,;|→]|\sи\s)\s*/g,',')
const masks={
  'oltp-olap':['Аббревиатура типа нагрузки','olap'],
  indexes:['Сколько товаров попадёт в самый узкий отбор?','25'],
  'clustered-vs-nonclustered':['Название возможной операции дочитывания по ключу','key lookup'],
  partitions:['Месяц, который можно убрать целиком','ноябрь','ноября'],
  'partitioned-index':['Какой из двух индексов допустим по одному order_id?','обычный','неуникальный','не уникальный'],
  replication:['Назови обе возможности через запятую','старый,новый','новый,старый','старый или новый','новый или старый'],
  'replication-lag':['С какого сервера читать покупателю сразу после оплаты?','a','а','сервер a','с a','с а'],
  'index-types':['Какой индекс подходит и для равенства, и для диапазона?','b-tree','btree','b tree'],
  acid:['Название свойства ACID','изоляция','isolation','изолированность','i'],
  'transaction-isolation':['Количество заказов','100'],
  cap:['Число, которое получит отчёт','3'],
  'postgresql-cap':['Буквы нарушенных гарантий через запятую','c,a','a,c','ca','ac','с,а','а,с'],
  wal:['Номер заказа','315'],
  'table-storage':['Имя столбца','amount'],
  'database-cluster':['Как называется ситуация с двумя независимыми основными узлами?','split-brain','split brain','splitbrain','раздвоение'],
  'cluster-pipeline':['Через какой адрес заново подключиться для проверки партии?','orders-write'],
  base:['Две суммы в рублях по порядку через запятую','10000,12000'],
  dwh:['По какому полю соединить строки перед подсчётом по бренду?','product_id'],
  'dwh-architecture':['Название таблицы с исходными данными','raw_returns'],
  normalization:['Имя таблицы, в которой нужно изменить строку','customers'],
  'normalization-1nf':['Номер заказа, позиция, товар и количество через запятую','102,2,печенье,3'],
  'normalization-2nf':['Имя таблицы','orders'],
  'normalization-3nf':['Имя таблицы','orders'],
  denormalization:['Фамилия в отчёте','петрова'],
  'star-schema':['Город для обоих заказов','казань','в казань'],
  'scd-type-0':['Название города','самара','самару','в самару'],
  'scd-type-1':['Исправленное название города','самара','самару','в самару'],
  'scd-type-2':['Название города','москва','москву','в москву'],
  'scd-type-3':['Два номера по порядку через запятую','20,30'],
  'scd-type-4':['Клиент, город, дата ГГГГ-ММ-ДД через запятую','7,30,2026-12-20'],
  'sql-aggregation':['Условие на группу, начиная с HAVING','having sum(amount) > 1000'],
  'sql-null':['Два числа по порядку через запятую','3,2'],
  'sql-set-operations':['Номер заказа','103'],
  'sql-subqueries-cte':['Клиент и сумма через запятую','7,1500'],
  'sql-window-basics':['Первый номер','1','с 1'],
  'sql-window-frames':['Сумма в рублях','140'],
  'sql-dates-strings':['Получившийся код без кавычек','msk 01','«msk 01»'],
  'sql-json':['Тип PostgreSQL','text'],
  'sql-transactions-locking':['Остаток числом','5'],
  'sql-functions-triggers':['Код в сохранённой строке','MSK-01'],
  'sql-partition-pruning':['День и месяц','1 декабря','01 декабря','01.12','2026-12-01'],
  'sql-time-series':['Значение в SQL','null'],
  'sql-cohorts':['Ответ числом','1'],
  'sql-analyst-case':['Сколько строк?','2','две'],
  'sql-interview-top':['Какое поле решает при равной сумме?','order_id','меньший order_id','order_id asc'],
  'sql-click-sessions':['Ответ числом','1'],
  'sql-monthly-running':['Какой функцией сложить продажи за месяц?','sum','sum()'],
  'sql-revenue-top':['Три числа по порядку через запятую','1,3,90'],
  'postgresql-cluster':['Фрагмент сортировки с ORDER BY','order by order_id','order by order_id asc'],
  'shard-key':['Имя поля','user_id','номер клиента'],
  'shard-key-hot-client':['Количество заказов','4','4 заказа'],
  'sql-recursive-cte':['Сколько строк вернёт следующий JOIN?','0','ноль'],
  'sql-joins':['Сколько строк даёт одна совпавшая пара?','1','одну','одна'],
  'sql-query-plans':['На маленькой таблице чтение целиком может быть дешевле? Напиши «да» или «нет»','да','yes'],
  'sql-delete-truncate':['Какая команда позволяет удалить только подходящие строки?','delete'],
  mvcc:['Сколько активных снимков могут по-прежнему нуждаться в старой версии перед её удалением?','0','ноль','ни одного'],
  backups:['Где восстанавливать копию на момент до удаления? Введи «отдельно» или «поверх»','отдельно'],
  'snowflake-schema':['Имя таблицы для JOIN с городами','city_dim'],
  'sql-join-algorithms':['Название алгоритма соединения','nested loop','nested loops','nested loop join']
}
for(const k of ['index-overhead','shards','shards-last-hour','shard-skew','replication-sync-async','single-vs-multi-primary','btree-index','greenplum-cap','sql-relations','sql-select']){
  masks[k]=['Напиши «да» или «нет»',...(k==='sql-relations'?['да','yes']:['нет','no'])]
}

// Only use a short key for the exact published question + answer it was written for.
// An older saved card or a later edit keeps its own options and answer key.
import {questionKeys} from './write-keys.mjs?v=1'
export function keyFor(q){
  if(!q.today||!masks[q.id])return
  const [question,answer]=questionKeys[q.id]||[]
  if(q.question===question&&q.today.options[q.today.correct]===answer)return masks[q.id]
}

const roles={
  kind:'roles',title:'Кто принимает SQL-запросы?',
  context:'Python загрузил 120 заказов в PostgreSQL. Скрипт завершился. Другой клиент в той же сети Docker Compose имеет право читать заказы.',
  question:'К какому сервису подключить клиента? Сможет ли он прочитать заказы, пока app остановлен?',
  labels:['Имя сервиса из схемы','Можно читать заказы? Напиши «да» или «нет»'],
  hint:'Посмотри, где хранятся строки и какой процесс продолжает работать после загрузки.',
  explain:'Клиент подключается к db. Python в app только отправлял запросы. После завершения скрипта PostgreSQL в db продолжает принимать подключения.',
  answer:'db · да'
}
const ready={
  kind:'ready',title:'Запусти базу и проверь готовность',
  context:'Нужно загрузить 120 очищенных заказов. Docker Desktop запущен. Ты в папке с compose.yaml. Контейнер db ещё не создан. Для db настроен healthcheck с проверкой готовности PostgreSQL.',
  question:'Напиши две команды Docker Compose и отдельно укажи признак готовности базы.',
  labels:['1. Создай и запусти только db в фоне','2. Покажи состояние контейнеров проекта или только db','3. Какое слово в скобках означает готовность db?'],
  hint:'Начни обе команды с docker compose. Первая должна вернуть управление терминалу. Вторая показывает состояние. Если видишь starting, проверь ещё раз через несколько секунд.',
  explain:'Команда up -d db создаёт и запускает контейнер в фоне. Команда ps показывает состояние на момент вызова. При starting повтори вторую команду позже. Когда проверка PostgreSQL прошла, в строке db появится healthy.',
  answer:'1. docker compose up -d db\n2. docker compose ps db\n3. Признак готовности — healthy'
}
export function dockerTask(q){
  if(q.kind==='roles'||q.id==='docker-write-roles')return roles
  if(q.kind==='ready'||q.id==='docker-write-ready')return ready
  if(/что именно запустил docker/i.test(q.title)||/какой сервис должен принимать sql-запросы/i.test(q.question))return roles
  if(/готова ли база данных/i.test(q.title)&&/docker|compose/i.test([q.context,q.question,...q.parts||[]].join(' '))||
    q.parts?.some(p=>/docker compose up -d db/i.test(p))&&q.parts.some(p=>/healthy/i.test(p)))return ready
}
export function dockerList(tasks){
  const all=[...tasks.values()]
  return [roles,ready].map(task=>({kind:'topic',title:task.title,
    id:all.find(q=>dockerTask(q)===task)?.id||'docker-write-'+task.kind}))
}
const yes=['да','yes','можно','да, можно','да можно','да, можно читать']
function dockerCheck(task,values){
  const [one,two,three]=values.map(s=>s.trim().replace(/\s+/g,' '))
  const bad=(field,message)=>({ok:false,field,message})
  if(task.kind==='roles'){
    if(one!=='db')return bad(0,one==='app'?'В app работал Python. Он уже завершился. Найди сервис, в котором работает сервер базы.':
      'Нужно имя сервиса из схемы. Это адрес внутри сети Compose, а не название программы или localhost.')
    if(!yes.includes(normalize(two)))return bad(1,'Остановился скрипт загрузки. Посмотри на состояние второго контейнера. Кто теперь отвечает на SELECT?')
  }else{
    if(!/^docker compose up (?:(?:-d|--detach|--wait) db|db (?:-d|--detach|--wait))$/.test(one)){
      if(/^docker compose ps/.test(one))return bad(0,'ps только показывает состояние. Контейнер db ещё не создан. Сначала запусти базу.')
      if(/^docker compose start/.test(one))return bad(0,'start запускает существующий контейнер. Здесь его ещё нужно создать.')
      if(/^docker compose up\b/.test(one)){
        if(!/\bdb\b/.test(one)||/\bapp\b/.test(one))return bad(0,'Укажи только сервис базы. Без имени сервиса могут запуститься и другие контейнеры.')
        return bad(0,'Команда должна запускать db в фоне. Проверь флаг запуска и убери лишние аргументы.')
      }
      return bad(0,'Нужна одна команда Docker Compose для создания и запуска сервиса db в фоне.')
    }
    if(!/^docker compose ps(?: (?:-a|--all))?(?: db)?$/.test(two))
      return bad(1,/^docker compose up/.test(two)?'База уже запущена. Теперь посмотри состояние, повторный запуск не нужен.':'Нужна команда списка контейнеров именно этого Compose-проекта. Введи её отдельно от статуса.')
    if(!/^(?:healthy|\(healthy\))$/i.test(three))return bad(2,/^starting$/i.test(three)?'starting означает, что проверка ещё идёт. Повтори вторую команду чуть позже.':
      /unhealthy/i.test(three)?'unhealthy означает, что проверка не проходит. Проверь журнал и настройки db.':
      'Up говорит, что процесс запущен. Какое слово в скобках показывает успешный результат healthcheck?')
  }
  return {ok:true}
}

// For an interview response in prose, test a named gap instead of judging a paraphrase.
export function recallTask(card){
  const words=[...card.answer.matchAll(/[\p{L}\p{N}_]+(?:[-.][\p{L}\p{N}_]+)*/gu)]
  const priority=w=>/^(?:SQL|NULL|JOIN|COUNT|WHERE|HAVING|COMMIT|ROLLBACK|UNION|DISTINCT|VACUUM|WAL|ACID|SELECT|UPDATE|DELETE|INSERT|OVER|GROUP|ORDER|LIMIT|FROM|OFFSET|INDEX|B-tree|HASH|CTE|MVCC|DWH|OLAP|OLTP|ETL|ELT|SCD|[0-9]+)$/i.test(w)?100:/[a-z_]/i.test(w)?60:Math.min(w.length,30)
  const contains=(hay,word)=>normalize(hay).split(/[^\p{L}\p{N}_-]+/u).includes(normalize(word))
  const rank=w=>priority(w)-(contains(card.question,w)?35:0)
  const pick=words.sort((a,b)=>rank(b[0])-rank(a[0]))[0]
  const answer=pick?.[0]||card.answer, start=pick?.index||0
  const sentence=card.answer.slice(0,start)+' ___ '+card.answer.slice(start+answer.length)
  return {kind:'recall',title:card.question,context:card.example,question:sentence,
    labels:['Впиши пропущенное слово или число из разбора'],answer,miss:card.miss,
    hint:answer.length<3?'Перечитай пример и восстанови короткий ответ.':'Первая буква «'+answer[0]+'». В пропуске '+answer.length+' знаков.',
    explain:card.miss+'\n'+card.answer}
}

export function describe(q){
  const special=dockerTask(q)
  if(special)return special
  if(q.kind==='recall')return q
  const common={...q,explain:q.today?q.answer:q.explain,hint:q.hint||q.takeaway||'Сверь условие с исходными строками. Что изменилось?'}
  if(q.parts)return {...common,kind:'parts',labels:['Напиши решение по шагам. Каждую часть начни с новой строки.'],answer:q.parts.join('\n')}
  const options=q.today?.options||q.options
  if(options){
    const key=keyFor(q),correct=q.today?.correct??q.correct
    const types=options.every(x=>/^type \d$/.test(orderKey(x)))
    return {...common,kind:'options',options,correct,answer:options[correct],key,types,
      labels:[key?.[0]||(types?'Номер типа SCD':'Введи ответ. Если нужна точная формулировка, открой варианты.')]}
  }
  return {...common,kind:'number',labels:['Ответ числом']}
}

const token=s=>String(s).trim().replace(/;\s*$/,'').match(/'(?:''|[^'])*'|"(?:[^"]|"")*"|[<>!=]=|<>|::|->>|->|[\p{L}\p{N}_]+|[^\s]/gu)||[]
function sameCode(a,b){
  const left=token(a),right=token(b)
  return left.length===right.length&&right.every((v,i)=>v===left[i]||(/^[a-z]+$/i.test(v)&&v.toUpperCase()===left[i].toUpperCase()))
}
export function evaluate(task,values,pick){
  const s=values[0]||''
  const empty=task.labels.findIndex((_,i)=>!values[i]?.trim())
  if(empty>=0&&pick==null)return {pending:true,field:empty,message:'Заполни это поле, затем нажми «Проверить».'}
  if(task.kind==='roles'||task.kind==='ready')return dockerCheck(task,values)
  if(task.kind==='number'){
    if(!/^-?\d+(?:[.,]\d+)?$/.test(s.replace(/\s/g,'')))return {pending:true,message:'Введи только число, без единиц измерения.'}
    const high=Number(s.replace(/\s/g,'').replace(',','.'))>Number(task.answer)
    return {ok:isRight(task,s),value:s,message:(high?'Получилось больше, чем нужно. ':'Получилось меньше, чем нужно. ')+task.hint}
  }
  if(task.kind==='recall')return {ok:normalize(s)===normalize(task.answer),message:'В разборе на этом месте другое слово или число. '+task.miss}
  if(task.kind==='parts'){
    const lines=s.trim().split(/\r?\n/).filter(x=>x.trim())
    const bad=task.parts.findIndex((p,i)=>!sameCode(p,lines[i]||''))
    const ok=sameCode(s,task.answer)
    return {ok,message:'Проверь '+(bad<0?'лишние строки':'шаг '+(bad+1))+'. '+task.hint}
  }
  if(pick==null&&task.key&&['sql-dates-strings','sql-functions-triggers'].includes(task.id)){
    const value=s.trim().replace(/^[«'"]|[»'"]$/g,'')
    return {ok:value===task.key[1]||s.trim()===task.answer,message:'Сверь регистр букв и пробелы внутри кода. '+task.hint}
  }
  const raw=orderKey(s),matches=task.options.map((x,i)=>[orderKey(x),i]).filter(([x])=>x===raw)
  const value=pick??(matches.length===1?matches[0][1]:undefined)
  if(value!=null)return {ok:value===task.correct,value,message:'Вариант «'+task.options[value]+'» не подходит. '+task.hint}
  if(task.types&&/^(?:scd\s*)?\d$/.test(raw))return {ok:orderKey(task.answer)==='type '+raw.at(-1),message:'У этого типа другой способ хранения. '+task.hint}
  if(task.options.every(x=>/^-?\d+$/.test(orderKey(x)))&&/^-?\d+$/.test(raw))return {ok:false,message:'Сверь вычисление. '+task.hint}
  if(task.key){
    const ok=task.key.slice(1).some(x=>listKey(x)===listKey(s)||/^(?:having |order by )/i.test(x)&&sameCode(x,s))
    if(!ok&&s.trim().split(/\s+/).length>=5)return {pending:true,options:true,message:'Здесь проверяется короткий ответ. Сократи его по подписи поля или выбери вариант. Баллы пока не менялись.'}
    return {ok,message:'Проверь короткий ответ. '+task.hint}
  }
  return {pending:true,options:true,message:'Не удалось точно сопоставить эту формулировку. Выбери ближайший вариант ниже. Попытка пока не засчитана.'}
}
export function ordered(task,round){
  return orderOf(task,round)
}
