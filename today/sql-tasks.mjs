// Выполняем каждый запрос на одних и тех же таблицах с разными строками.
// Первую выборку показываем заранее. Ожидания заданы независимо от образца.
const task = (title, question, hint, schema, output, solution, tests, mode='select', ordered=false) => ({
  title, question, hint, output:output.split(' '), solution, tests, mode, ordered,
  tables:Object.entries(schema).map(([name,columns])=>({
    name, columns:columns.split(', ').map(pair=>pair.split(' '))
  }))
})
const sample=(data,want,label='Исходные строки',hint='')=>({data,want,label,hint})
const orderDates={orders:'order_id int, customer_id int, order_date date'}
const salesDays={daily:'day date, revenue int'}
const dec=n=>'2026-12-'+String(n).padStart(2,'0')
const events=(...sessions)=>sessions.flatMap(([user,id,hour,start,n])=>
  Array.from({length:n},(_,i)=>[user,id,'2026-12-14 '+hour+':'+String(i+start).padStart(2,'0')+':00']))
const tasks={
  relations:task('Заказы клиента № 8',
    'Магазин открывает историю покупок клиента № 8. Верни номера всех его заказов.',
    'В каждой строке один заказ. Найди столбец с номером клиента.',
    {orders:'order_id int, customer_id int'},'order_id',
    'SELECT order_id FROM orders WHERE customer_id = 8;',[
      sample([[[101,7],[102,7],[103,8]]],[[103]]),
      sample([[[105,8],[103,7],[106,8]]],[[105],[106]],'У клиента два заказа','Проверь, что вернулись оба заказа клиента № 8.'),
      sample([[[108,9]]],[],'У клиента нет заказов')]),
  select:task('Самый дешёвый оплаченный заказ',
    'Найди один самый дешёвый заказ со статусом paid. Если суммы равны, выбери меньший номер. Верни номер заказа и сумму в рублях.',
    'Сначала оставь оплаченные заказы. Затем сравни суммы. Чем разрешить ничью?',
    {orders:'order_id int, status text, amount int'},'order_id amount',
    "SELECT order_id, amount FROM orders\nWHERE status = 'paid'\nORDER BY amount, order_id LIMIT 1;",[
      sample([[[101,'paid',900],[102,'paid',1500],[103,'created',2000]]],[[101,900]]),
      sample([[[101,'paid',900],[102,'paid',1500],[103,'created',500]]],[[101,900]],'Неоплаченный заказ дешевле','У № 103 сумма 500 ₽, но статус created. Проверь, какие строки участвуют в выборе.'),
      sample([[[102,'paid',900],[101,'paid',900],[103,'paid',1200]]],[[101,900]],'Две одинаковые суммы','У № 102 и № 101 по 900 ₽. Как выбрать меньший номер независимо от порядка строк?'),
      sample([[[101,'paid',900],[102,'paid',600]]],[[102,600]],'Цена заказа № 102 снизилась','Нужен минимум суммы среди оплаченных, номер решает только при равенстве.'),
      sample([[[104,'created',80],[105,'cancelled',200]]],[],'Ни один заказ не оплачен')]),
  aggregation:task('Города с двумя и более заказами',
    'Каждая строка — заказ. Выведи город и число заказов только для городов с двумя заказами или больше.',
    'Сгруппируй заказы по городу. Условие на число строк относится к группе.',
    {orders:'city text, amount int'},'city orders_count',
    'SELECT city, COUNT(*) AS orders_count FROM orders\nGROUP BY city HAVING COUNT(*) >= 2;',[
      sample([[['Казань',600],['Казань',900],['Тверь',700]]],[['Казань',2]]),
      sample([[['Казань',600],['Уфа',200],['Уфа',200],['Тверь',10],['Тверь',20],['Тверь',30]]],[['Тверь',3],['Уфа',2]],'Два и три заказа','Две одинаковые суммы относятся к разным заказам.'),
      sample([[['Уфа',200]]],[],'Нет подходящих городов')]),
  null:task('Скидка пока неизвестна',
    'Найди номера всех заказов, для которых скидку ещё не указали. Нулевая скидка уже известна.',
    'В SQL неизвестное значение обозначают NULL. Для него есть специальная проверка.',
    {orders:'order_id int, discount int'},'order_id',
    'SELECT order_id FROM orders WHERE discount IS NULL;',[
      sample([[[101,0],[102,100],[103,null]]],[[103]]),
      sample([[[101,null],[102,null],[103,0]]],[[101],[102]],'Две неизвестные скидки'),
      sample([[[104,0]]],[],'Скидка равна нулю')]),
  'set-operations':task('Какие заказы есть только в списке B?',
    'Сравни две выгрузки. Верни каждый номер из b, которого нет в a, ровно один раз.',
    'Начни со списка b. Удали из него номера, которые попали в a.',
    {a:'order_id int',b:'order_id int'},'order_id',
    'SELECT order_id FROM b\nEXCEPT\nSELECT order_id FROM a;',[
      sample([[[101],[102]],[[102],[103]]],[[103]]),
      sample([[[105]],[[106],[106],[107]]],[[106],[107]],'Повтор номера в списке B','Каждый номер нужен один раз.'),
      sample([[[103],[108]],[[103]]],[],'Весь список B уже есть в A')]),
  joins:task('Сколько заказов у каждого клиента?',
    'Для каждого клиента выведи имя и число заказов. Покажи и тех, у кого 0 заказов. У разных клиентов могут совпасть имена.',
    'Сохрани всех клиентов. Если заказов нет, у строки справа номер заказа будет NULL.',
    {customers:'customer_id int, name text',orders:'order_id int, customer_id int'},'name orders_count',
    'SELECT c.name, COUNT(o.order_id) AS orders_count\nFROM customers c LEFT JOIN orders o USING (customer_id)\nGROUP BY c.customer_id, c.name;',[
      sample([[[7,'Анна'],[8,'Олег']],[[101,7],[102,7]]],[['Анна',2],['Олег',0]]),
      sample([[[7,'Анна'],[9,'Анна']],[[103,9]]],[['Анна',0],['Анна',1]],'У двух клиентов одно имя','Различить клиентов можно по customer_id.'),
      sample([[[8,'Олег']],[]],[['Олег',0]],'Заказов пока нет')]),
  'subqueries-cte':task('Клиенты с покупками меньше 1 000 ₽',
    'Посчитай в CTE сумму заказов каждого клиента. Выведи номер клиента и сумму, если она строго меньше 1 000 ₽.',
    'Внутри WITH собери итог на каждого клиента. Сравни с порогом уже готовую сумму.',
    {orders:'customer_id int, amount int'},'customer_id total',
    'WITH totals AS (\n  SELECT customer_id, SUM(amount) AS total\n  FROM orders GROUP BY customer_id\n)\nSELECT customer_id, total FROM totals WHERE total < 1000;',[
      sample([[[7,600],[7,900],[8,700]]],[[8,700]]),
      sample([[[8,700],[8,300],[9,400],[9,599]]],[[9,999]],'Ровно 1 000 ₽','Клиент с суммой 1 000 ₽ не проходит.'),
      sample([[[7,100],[8,1500],[9,700]]],[[7,100],[9,700]],'Два подходящих клиента')],'cte'),
  'window-basics':task('Первый заказ каждого клиента',
    'Верни по одному номеру заказа на клиента. Выбирай самую раннюю дату, а в один день — меньший номер заказа.',
    'Начни нумерацию заново для каждого клиента. Для одинаковых дат нужна ещё одна сортировка.',
    orderDates,'order_id',
    'WITH ranked AS (\n  SELECT order_id, ROW_NUMBER() OVER (\n    PARTITION BY customer_id ORDER BY order_date, order_id\n  ) AS rn FROM orders\n)\nSELECT order_id FROM ranked WHERE rn = 1;',[
      sample([[[101,7,dec(1)],[102,7,dec(2)],[103,8,dec(2)]]],[[101],[103]]),
      sample([[[109,8,dec(3)],[104,8,dec(3)],[102,7,dec(3)],[103,7,dec(1)]]],[[104],[103]],'Два заказа в один день','При равенстве дат нужен меньший номер, в остальные дни решает дата.'),
      sample([[[201,8,dec(3)],[203,8,dec(1)]]],[[203]],'Самый ранний заказ с большим номером')]),
  'window-frames':task('Средняя выручка за два дня',
    'В daily нет пропущенных дней. Для каждой даты выведи среднюю выручку за этот и предыдущий день. Для первой даты возьми только её выручку. Выведи по возрастанию даты.',
    'В окне достаточно текущей и одной предыдущей строки.',
    salesDays,'day moving_avg',
    'SELECT day, AVG(revenue) OVER (\n  ORDER BY day ROWS BETWEEN 1 PRECEDING AND CURRENT ROW\n) AS moving_avg FROM daily ORDER BY day;',[
      sample([[[dec(1),100],[dec(2),40],[dec(3),60]]],[[dec(1),100],[dec(2),70],[dec(3),50]]),
      sample([[[dec(3),2],[dec(2),1],[dec(1),8]]],[[dec(1),8],[dec(2),4.5],[dec(3),1.5]],'Строки не по порядку и дробное среднее','Проверь порядок дат и точность деления.'),
      sample([[[dec(5),7]]],[[dec(5),7]],'Только один день')],'select',true),
  'query-plans':task('План поиска заказа № 101',
    'Покажи план SELECT для заказа № 101 из sqlka_plan_orders. Включи фактическое выполнение и статистику буферов. Внутренний запрос должен вернуть только order_id.',
    'В параметрах EXPLAIN включи ANALYZE и BUFFERS. Время выполнения может различаться.',
    {sqlka_plan_orders:'order_id int'},'order_id',
    'EXPLAIN (ANALYZE, BUFFERS)\nSELECT order_id FROM sqlka_plan_orders WHERE order_id = 101;',[
      sample([[[101],[102]]],[[101]]),
      sample([[[99],[101],[105]]],[[101]],'Заказы с обеих сторон от № 101'),
      sample([[[202],[203]]],[],'Заказа № 101 нет')],'plan'),
  'dates-strings':task('Дата заказа и код без пробелов',
    'Верни дату заказа без времени (тип date) и код в верхнем регистре. Убери пробелы по краям и сохрани пробелы внутри кода.',
    'Поле ordered_at можно привести к date. Для краёв строки есть TRIM.',
    {orders:'ordered_at timestamp, code text'},'day_start clean_code',
    'SELECT ordered_at::date AS day_start,\n       UPPER(TRIM(code)) AS clean_code FROM orders;',[
      sample([[['2026-12-12 14:30:00',' msk-01 ']]],[['2026-12-12','MSK-01']]),
      sample([[['2027-01-01 00:00:00','  sp b-02'],['2026-12-31 23:59:59','ab  ']]],[['2027-01-01','SP B-02'],['2026-12-31','AB']],'Новый год и пробел внутри кода')]),
  json:task('Сколько денег во всех событиях?',
    'Каждая строка events содержит объект JSONB. Верни одну сумму всех целых значений поля amount.',
    'Оператор ->> достаёт текст. Перед суммированием приведи его к числу.',
    {events:'payload jsonb'},'total',
    "SELECT SUM((payload ->> 'amount')::integer) AS total\nFROM events;",[
      sample([[[{city:'Казань',amount:900}],[{city:'Тверь',amount:300}]]],[[1200]]),
      sample([[[{amount:18,fee:300}],[{amount:18}],[{amount:0}]]],[[36]],'Одинаковые суммы в разных событиях'),
      sample([[[{amount:12}]]],[[12]],'Одно событие')]),
  'recursive-cte':task('Корень категории «Чай»',
    'Путь chain уже собран рекурсивным запросом. Одна строка — категория на пути вверх от «Чая». Верни только имя корневой категории, у которой нет родителя.',
    'У первой строки пути глубина 0. У корня значение parent_id неизвестно.',
    {chain:'id int, parent_id int, name text, depth int'},'name',
    'SELECT name FROM chain WHERE parent_id IS NULL;',[
      sample([[[3,2,'Чай',0],[2,1,'Напитки',1],[1,null,'Каталог',2]]],[['Каталог']]),
      sample([[[3,10,'Чай',0],[10,null,'Магазин',1]]],[['Магазин']],'Короткий путь до другого корня'),
      sample([[[5,null,'Товары',3],[2,1,'Напитки',1],[3,2,'Чай',0],[1,5,'Каталог',2]]],[['Товары']],'У «Каталога» появился родитель')]),
  'transactions-locking':task('Списать две единицы товара № 42',
    'В одной явной транзакции уменьши stock товара № 42 на 2 и зафиксируй изменение. После фиксации выведи одним SELECT только новый остаток этого товара. Сохрани остальные товары.',
    'Нужны начало транзакции, UPDATE с условием, фиксация и отдельное чтение. Вычитай из текущего остатка.',
    {sqlka_stock:'product_id int, stock int'},'stock',
    'BEGIN;\nUPDATE sqlka_stock SET stock = stock - 2 WHERE product_id = 42;\nCOMMIT;\nSELECT stock FROM sqlka_stock WHERE product_id = 42;',[
      sample([[[42,5]]],[[3]]),
      sample([[[50,5],[42,12]]],[[10]],'У № 42 другой остаток, рядом товар № 50','Вычти 2 только у товара № 42.'),
      sample([[[42,2],[43,8]]],[[0]],'Списан весь остаток')],'stock'),
  'functions-triggers':task('Какой код сохранил триггер?',
    'Вставь в sqlka_trigger_orders одну строку с исходным кодом « tver-02 » с одним пробелом с каждой стороны. Получи сохранённый code в том же INSERT. Триггер BEFORE INSERT сам убирает пробелы по краям и переводит буквы в верхний регистр.',
    'Используй RETURNING, чтобы увидеть значение после работы триггера.',
    {sqlka_trigger_orders:'code text'},'code',
    "INSERT INTO sqlka_trigger_orders (code)\nVALUES (' tver-02 ') RETURNING code;",[
      sample([[]],[['TVER-02']]),
      sample([[['MSK-01'],['TVER-02']]],[['TVER-02']],'В таблице уже есть другие заказы')],'trigger'),
  'partition-pruning':task('Из какого раздела пришёл заказ?',
    'Найди в sqlka_part_orders заказы за ноябрь 2026 года. Задай нижнюю и верхнюю границы даты. Выведи номер заказа и имя физической таблицы через tableoid::regclass.',
    'Ноябрь начинается 1 ноября и заканчивается перед 1 декабря. Разделы создаются автоматически.',
    {sqlka_part_orders:'order_id int, order_date date'},'order_id source',
    "SELECT order_id, tableoid::regclass AS source\nFROM sqlka_part_orders\nWHERE order_date >= DATE '2026-11-01' AND order_date < DATE '2026-12-01';",[
      sample([[[101,'2026-11-30'],[102,dec(1)]]],[[101,'sqlka_part_nov']]),
      sample([[[103,'2026-10-31'],[104,'2026-11-01'],[105,'2026-11-13'],[106,dec(2)]]],[[104,'sqlka_part_nov'],[105,'sqlka_part_nov']],'Начало месяца и 31 октября','1 ноября входит в диапазон. 31 октября и 1 декабря остаются за его пределами.'),
      sample([[[110,'2025-11-01'],[111,dec(1)]]],[],'Ноябрь другого года')],'partition'),
  'time-series':task('Выручка за каждый день с 1 по 4 декабря',
    'Данные за 1–4 декабря 2026 года полные. В daily строки есть только за дни с продажами. Покажи дату и выручку за каждый из четырёх дней по порядку. Если продаж не было, укажи 0.',
    'Создай список всех четырёх дат и сохрани его при соединении с daily.',
    salesDays,'day revenue',
    "SELECT g.day::date, COALESCE(d.revenue, 0) AS revenue\nFROM generate_series(TIMESTAMP '2026-12-01', TIMESTAMP '2026-12-04', INTERVAL '1 day') AS g(day)\nLEFT JOIN daily d ON d.day = g.day::date ORDER BY g.day;",[
      sample([[[dec(1),100],[dec(3),60]]],[[dec(1),100],[dec(2),0],[dec(3),60],[dec(4),0]]),
      sample([[[dec(4),70],[dec(2),20],[dec(5),8]]],[[dec(1),0],[dec(2),20],[dec(3),0],[dec(4),70]],'Продажи в другие дни','Период остаётся с 1 по 4 декабря включительно.'),
      sample([[]],[[dec(1),0],[dec(2),0],[dec(3),0],[dec(4),0]],'Нет продаж за весь период')],'select',true),
  cohorts:task('Кто из декабрьской группы вернулся в январе?',
    'В december_users собраны участники декабрьской группы. Верни одно число — сколько разных участников этой группы совершили хотя бы одно событие в январе 2027 года.',
    'Сначала ограничь события январём и участниками группы. Один человек может вернуться несколько раз.',
    {december_users:'user_id int',events:'user_id int, event_date date'},'returned',
    "SELECT COUNT(DISTINCT u.user_id) AS returned\nFROM december_users u JOIN events e USING (user_id)\nWHERE e.event_date >= DATE '2027-01-01' AND e.event_date < DATE '2027-02-01';",[
      sample([[[7],[8]],[[7,'2027-01-05'],[7,'2027-01-10'],[8,'2027-02-01']]],[[1]]),
      sample([[[7],[8],[9]],[[7,'2027-01-01'],[8,'2027-01-31'],[10,'2027-01-02'],[9,dec(31)]]],[[2]],'Границы января и человек вне группы'),
      sample([[[7]],[[7,'2026-01-15']]],[[0]],'Январь предыдущего года')]),
  'analyst-case':task('Сколько осталось после возвратов?',
    'В orders одна строка на заказ. В refunds_by_order уже собраны суммы возвратов по заказам. Посчитай общую выручку за вычетом возвратов. Учти полную сумму заказа, если возвратов нет.',
    'Не потеряй заказы без пары. Подумай, каким числом заменить отсутствующий возврат.',
    {orders:'order_id int, amount int',refunds_by_order:'order_id int, total_refunded int'},'net_revenue',
    'SELECT SUM(o.amount - COALESCE(r.total_refunded, 0)) AS net_revenue\nFROM orders o LEFT JOIN refunds_by_order r USING (order_id);',[
      sample([[[101,1000],[102,600]],[[101,300]]],[[1300]]),
      sample([[[101,90],[102,90]],[]],[[180]],'Ни одного возврата'),
      sample([[[103,100],[104,200]],[[103,100],[104,30]]],[[170]],'Полный и частичный возвраты')]),
  'interview-top':task('Два самых высоких уровня суммы в каждом городе',
    'В каждом городе возьми две наибольшие разные суммы. Сохрани все заказы с этими суммами. Выведи город и номер заказа. Отсортируй по городу, затем по убыванию суммы и по возрастанию номера.',
    'Равным суммам нужен одинаковый ранг без пропуска следующего. Номер заказа пригодится только для итоговой сортировки.',
    {orders:'order_id int, city text, amount int'},'city order_id',
    'SELECT city, order_id FROM (\n  SELECT *, DENSE_RANK() OVER (PARTITION BY city ORDER BY amount DESC) AS rn\n  FROM orders\n) ranked WHERE rn <= 2 ORDER BY city, rn, order_id;',[
      sample([[[101,'Казань',900],[102,'Казань',1200],[103,'Казань',900],[104,'Тверь',600]]],[['Казань',102],['Казань',101],['Казань',103],['Тверь',104]]),
      sample([[[7,'Уфа',40],[6,'Уфа',90],[5,'Уфа',90],[4,'Уфа',30],[3,'Тверь',10]]],[['Тверь',3],['Уфа',5],['Уфа',6],['Уфа',7]],'Две одинаковые максимальные суммы','В Уфе нужны оба заказа на 90 и заказ на 40. Сумма 30 уже третья.'),
      sample([[[1,'Омск',10],[2,'Омск',20],[3,'Омск',30]]],[['Омск',3],['Омск',2]],'Три разные суммы')],'select',true),
  'click-sessions':task('Сессии с более чем 10 кликами',
    'В numbered одна строка на клик. Номер сессии уникален только внутри пользователя. Для каждой сессии с более чем 10 кликами выведи пользователя, номер сессии, время первого и последнего клика и число кликов.',
    'Собери группу по пользователю и сессии. Отбери группы после подсчёта.',
    {numbered:'user_id int, session_id int, click_time timestamp'},'user_id session_id first_click last_click clicks',
    'SELECT user_id, session_id, MIN(click_time), MAX(click_time), COUNT(*)\nFROM numbered GROUP BY user_id, session_id HAVING COUNT(*) > 10;',[
      sample([events([7,1,10,0,10],[7,2,11,1,11])],[[7,2,'2026-12-14 11:01:00','2026-12-14 11:11:00',11]]),
      sample([events([9,1,12,1,12],[7,1,11,0,4]).reverse()],[[9,1,'2026-12-14 12:01:00','2026-12-14 12:12:00',12]],'Сессии № 1 у разных людей'),
      sample([events([9,1,10,0,10])],[],'Ровно десять кликов')]),
  'monthly-running':task('Накопительная выручка каждого магазина',
    'В monthly одна строка на магазин и месяц. Покажи магазин, месяц и сумму выручки с первого месяца этого магазина по текущий включительно. Выведи по магазину и дате по возрастанию.',
    'В окне PARTITION BY отделяет магазины, а ORDER BY задаёт порядок месяцев.',
    {monthly:'shop_id int, month_start date, revenue int'},'shop_id month_start running_total',
    'SELECT shop_id, month_start, SUM(revenue) OVER (\n  PARTITION BY shop_id ORDER BY month_start\n  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW\n) AS running_total FROM monthly ORDER BY shop_id, month_start;',[
      sample([[[1,dec(1),10],[1,'2027-01-01',20],[2,'2027-01-01',5]]],[[1,dec(1),10],[1,'2027-01-01',30],[2,'2027-01-01',5]]),
      sample([[[2,'2027-02-01',9],[1,dec(1),30],[2,dec(1),7],[1,'2027-02-01',5]]],[[1,dec(1),30],[1,'2027-02-01',35],[2,dec(1),7],[2,'2027-02-01',16]],'Месяц пропущен, строки перемешаны'),
      sample([[[2,dec(1),10],[2,'2027-01-01',10]]],[[2,dec(1),10],[2,'2027-01-01',20]],'Выручка повторяется')],'select',true),
  'revenue-top':task('Три товара с наибольшей выручкой',
    'В sales каждая строка — продажа, quantity — число штук, price — цена за штуку. Посчитай в CTE выручку каждого товара. Верни до трёх товаров по убыванию выручки. При равенстве первым идёт меньший product_id.',
    'Перемножь количество и цену в каждой продаже. Сложи результаты по товару до сортировки.',
    {sales:'product_id text, quantity int, price int'},'product_id revenue',
    'WITH totals AS (\n  SELECT product_id, SUM(quantity * price) AS revenue\n  FROM sales GROUP BY product_id\n)\nSELECT product_id, revenue FROM totals\nORDER BY revenue DESC, product_id LIMIT 3;',[
      sample([[['A',1,10],['A',1,10],['B',3,30],['C',1,60],['D',2,20]]],[['B',90],['C',60],['D',40]]),
      sample([[['D',2,20],['C',1,40],['B',3,20],['A',1,40],['A',1,30]]],[['A',70],['B',60],['C',40]],'Равенство на третьем месте','У C и D по 40. Учитывай номер товара после выручки.'),
      sample([[['B',1,90],['A',2,45]]],[['A',90],['B',90]],'Всего два товара с равной выручкой')],'cte',true)
}
export const sqlTasks=new Map(Object.entries(tasks).map(([key,t])=>['sql-'+key,t]))
