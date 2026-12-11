/* GadgetUA — демо Telegram-бота + CRM. Спільний стан у localStorage. */
(() => {
'use strict';
const KEY = 'gadgetua_demo_v1';
const ME = 777000; // tg_id «вашого» акаунта в демо
const STATUS = {new:'Нове',confirmed:'Підтверджено',packed:'Упаковано',shipped:'Відправлено',delivered:'Доставлено',canceled:'Скасовано'};
const FLOW = ['new','confirmed','packed','shipped','delivered'];
const NEXT = {new:['confirmed','canceled'],confirmed:['packed','shipped','canceled'],packed:['shipped','canceled'],shipped:['delivered','canceled'],delivered:[],canceled:[]};
const ST_COLOR = {new:'#3ea6ff',confirmed:'#a98bff',packed:'#f5b941',shipped:'#36d3c8',delivered:'#3ccf7e',canceled:'#ff5d6c'};
const PAY = {cod:'Післяплата Нова Пошта',card:'Оплата на картку'};
const TAG = {new:'Новий',regular:'Постійний',vip:'VIP'};
const CITIES = ['Київ','Львів','Одеса','Дніпро','Харків','Вінниця','Запоріжжя','Івано-Франківськ','Полтава','Чернівці'];
const CARD = '4441 1111 2222 3333';
const LOW = 5;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = v => Math.round(v).toLocaleString('uk-UA').replace(/\u00a0/g,' ') + ' ₴';
const now = () => Date.now();
const hm = t => new Date(t).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'});
const dmy = t => new Date(t).toLocaleDateString('uk-UA',{day:'2-digit',month:'2-digit'});
const DAY = 864e5;

/* ---------------- Демо-дані ---------------- */
function seed() {
  const cats = [[1,'Павербанки','🔋'],[2,'Зарядки','⚡'],[3,'Навушники','🎧'],[4,'Кабелі','🔌'],[5,'Рюкзаки','🎒'],[6,'Аксесуари','📱']]
    .map(([id,name,emoji]) => ({id,name,emoji}));
  const P = [
    [1,'Павербанк Baseus 20000 mAh 65W','PB-BAS-20K',1899,14,'🔋','Заряджає ноутбук, смартфон і навушники одночасно. PD 65W, дисплей заряду.'],
    [1,'Павербанк Anker 10000 mAh MagSafe','PB-ANK-10K',1599,4,'🧲','Магнітний бездротовий павербанк 15W для iPhone, підставка в комплекті.'],
    [1,'Павербанк Xiaomi 30000 mAh 18W','PB-XMI-30K',1249,22,'🔋','Велика ємність на 6–7 зарядок смартфона. Три виходи.'],
    [2,'Зарядка GaN Ugreen Nexode 65W','CH-UGR-65',1349,18,'⚡','3 порти (2×USB-C + USB-A), компактна GaN-технологія, заряджає MacBook.'],
    [2,'Зарядка Baseus GaN 30W USB-C','CH-BAS-30',599,35,'🔌','Швидка зарядка PD 30W для смартфонів, крихітний розмір.'],
    [2,'Бездротова станція 3-в-1 15W','CH-WL-3IN1',1199,3,'🪫','Телефон, годинник і навушники на одній підставці.'],
    [3,'TWS-навушники Soundcore Liberty 4 NC','EB-SND-L4',2999,9,'🎧','Активне шумозаглушення до −98.5%, 50 годин роботи.'],
    [3,'TWS-навушники QCY T13 ANC','EB-QCY-T13',899,27,'🎵','ANC, 4 мікрофони, кодек AAC, доступна ціна.'],
    [3,'Навушники JBL Tune 520BT','EB-JBL-520',1799,6,'🎧','Накладні бездротові, 57 годин, JBL Pure Bass.'],
    [4,'Кабель USB-C → USB-C 100W 2 м','CB-CC-100',349,60,'🔌','Нейлонове обплетення, E-Marker, швидка зарядка ноутбуків.'],
    [4,'Кабель USB-C → Lightning 1 м (MFi)','CB-CL-1M',449,2,'🔗','Сертифікат MFi, швидка зарядка iPhone 20W+.'],
    [5,'Рюкзак міський Xiaomi Commuter 15.6"','BG-XMI-COM',1499,11,'🎒','Водовідштовхувальний, відділення для ноутбука 15.6".'],
    [5,'Рюкзак-антизлодій Bange USB 17"','BG-BNG-17',1899,7,'🎒','Прихована блискавка, USB-порт для павербанка, 30 л.'],
    [6,'Автотримач магнітний MagSafe 15W','AC-CAR-MS',799,15,'🚗','Бездротова зарядка в авто, кріплення на дефлектор.'],
    [6,'Розумний трекер AirTag-сумісний','AC-TAG-01',499,40,'📍','Працює з мережею «Локатор» Apple, батарея до 1 року.'],
  ];
  const products = P.map((p,i) => ({id:i+1,category_id:p[0],name:p[1],sku:p[2],price:p[3],stock:p[4],emoji:p[5],description:p[6],is_active:true}));
  const customers = [
    {id:1,tg_id:100001,username:'olena_k',full_name:'Олена Коваленко',phone:'+380671234567',tag:'vip',notes:'Купує подарунки для колег. Любить швидку доставку.'},
    {id:2,tg_id:100002,username:'andrii_dev',full_name:'Андрій Шевчук',phone:'+380931112233',tag:'regular',notes:''},
    {id:3,tg_id:100003,username:'mariia_lviv',full_name:'Марія Бондар',phone:'+380501234890',tag:'new',notes:'Просила дзвонити після 18:00.'},
    {id:4,tg_id:100004,username:'taras_ua',full_name:'Тарас Мельник',phone:'+380979876543',tag:'regular',notes:''},
  ].map(c => ({...c,created_at:now()-30*DAY}));
  const bySku = Object.fromEntries(products.map(p => [p.sku,p]));
  const O = [
    [1,[['PB-BAS-20K',1],['CB-CC-100',2]],'Київ','Відділення №12','card','delivered','20450912345678','',12],
    [1,[['EB-SND-L4',2]],'Київ','Поштомат №5531','card','delivered','20450923456789','VIP15',8],
    [1,[['BG-BNG-17',1],['CH-UGR-65',1],['AC-CAR-MS',1]],'Київ','Відділення №12','cod','shipped','20450934567890','',2],
    [2,[['CH-UGR-65',1]],'Львів','Відділення №3','cod','delivered','20450945678901','',9],
    [2,[['EB-QCY-T13',1],['CB-CC-100',1]],'Львів','Відділення №3','card','confirmed','','START10',1],
    [3,[['AC-TAG-01',2]],'Одеса','Поштомат №7720','cod','new','','',0],
    [4,[['PB-XMI-30K',1]],'Дніпро','Відділення №21','cod','delivered','20450956789012','',6],
    [4,[['EB-JBL-520',1]],'Дніпро','Відділення №21','cod','packed','','',1],
    [4,[['CH-BAS-30',1]],'Дніпро','Відділення №21','card','canceled','','',4],
    [2,[['PB-ANK-10K',1]],'Львів','Відділення №3','card','delivered','20450967890123','',5],
    [1,[['CH-WL-3IN1',1],['AC-TAG-01',2]],'Київ','Відділення №12','card','delivered','20450978901234','VIP15',3],
  ];
  const promoPct = {START10:10,VIP15:15};
  const orders = O.map(([cid,items,city,br,pay,st,ttn,promo,ago],i) => {
    const its = items.map(([sku,q]) => ({product_id:bySku[sku].id,name:bySku[sku].name,price:bySku[sku].price,qty:q}));
    const sub = its.reduce((a,b) => a+b.price*b.qty,0);
    const discount = Math.round(sub*(promoPct[promo]||0)/100);
    return {id:1001+i,customer_id:cid,items:its,city,np_branch:br,payment_method:pay,status:st,ttn,promo_code:promo,discount,total:sub-discount,
      payment_status:(pay==='card'||st==='delivered')?'paid':'unpaid',comment:'',created_at:now()-ago*DAY-3*36e5-i*6e5};
  }).sort((a,b) => a.created_at-b.created_at).map((o,i) => ({...o,id:1001+i}));
  return {
    v:1, categories:cats, products, customers, orders,
    promos:[{code:'START10',percent:10,is_active:true,uses:4},{code:'VIP15',percent:15,is_active:true,uses:2}],
    broadcasts:[], chat:[], cart:{}, promo:'', unread:0, crmUnread:0, lastOrderSeen:0,
    me:{full_name:'',phone:'',city:'Київ',branch:''},
  };
}

/* ---------------- Стан ---------------- */
let S;
function load() {
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || S.v !== 1) { S = seed(); welcome(); save(); }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
window.addEventListener('storage', e => { if (e.key === KEY) { load(); renderAll(); } }); // синхронізація між вкладками

const prod = id => S.products.find(p => p.id === id);
const cat = id => S.categories.find(c => c.id === id);
const cust = id => S.customers.find(c => c.id === id);
const meCust = () => S.customers.find(c => c.tg_id === ME);
const activeOrders = () => S.orders.filter(o => o.status !== 'canceled');
const ltv = c => S.orders.filter(o => o.customer_id === c.id && o.status !== 'canceled').reduce((a,o) => a+o.total,0);
const ordersCount = c => S.orders.filter(o => o.customer_id === c.id && o.status !== 'canceled').length;
function refreshTag(c) {
  const n = ordersCount(c), v = ltv(c);
  if (v >= 10000 || n >= 5) c.tag = 'vip'; else if (n >= 2) c.tag = 'regular'; else if (c.tag !== 'vip' && c.tag !== 'regular') c.tag = 'new';
}
function findPromo(code) { code = (code||'').trim().toUpperCase(); return S.promos.find(p => p.code === code && p.is_active); }
function cartCalc() {
  let sub = 0, count = 0;
  const lines = Object.entries(S.cart).map(([id,q]) => { const p = prod(+id); if (!p) return null; sub += p.price*q; count += q; return {p,q}; }).filter(Boolean);
  const pr = findPromo(S.promo);
  const disc = pr ? Math.round(sub*pr.percent/100) : 0;
  return {lines, sub, count, disc, total:sub-disc, promo:pr};
}

/* ---------------- Чат ---------------- */
function botSay(html, opt = {}) {
  S.chat.push({from:'bot', html, t:now(), kind:opt.kind||'', tag:opt.tag||'', kb:opt.kb||null});
  if (view !== 'bot' && !isDesktop()) S.unread++;
}
function userSay(text) { S.chat.push({from:'user', html:esc(text), t:now()}); }
function welcome() {
  S.chat.push({from:'bot',t:now(),html:'👋 Вітаємо в <b>GadgetUA</b>!\n\nГаджети та аксесуари з доставкою <b>Новою Поштою</b> по всій Україні.\nОплата: післяплата або на картку.\n\n🎟 Промокод на першу покупку: <code>START10</code> (−10%)',
    kb:[{t:'🛍 Відкрити магазин',a:'shop'}]});
}

function renderFeed() {
  const f = $('#feed');
  let html = '', lastDay = '';
  for (const m of S.chat) {
    const d = dmy(m.t);
    if (d !== lastDay) { html += `<div class="day">${d === dmy(now()) ? 'Сьогодні' : d}</div>`; lastDay = d; }
    const kb = (m.kb||[]).map(b => b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.t)}</a>` : `<button data-a="${esc(b.a)}">${esc(b.t)}</button>`).join('');
    html += `<div class="msg ${m.from==='bot'?'in':'out'}"><div class="bubble ${m.kind}">${m.tag?`<span class="tag">${esc(m.tag)}</span><br>`:''}${m.html.replace(/\n/g,'<br>')}${kb?`<div class="ikb">${kb}</div>`:''}<span class="meta">${hm(m.t)}${m.from==='user'?' ✓✓':''}</span></div></div>`;
  }
  f.innerHTML = html;
  f.scrollTop = f.scrollHeight;
}
$('#feed').addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'shop') openShop();
  else if (a === 'orders') myOrders();
  else if (a.startsWith('order:')) { openShop(); maGo('order', +a.split(':')[1]); }
});

function myOrders() {
  userSay('📦 Мої замовлення');
  const c = meCust();
  const os = c ? S.orders.filter(o => o.customer_id === c.id).sort((a,b) => b.id-a.id).slice(0,5) : [];
  if (!os.length) botSay('У вас ще немає замовлень. Час це виправити 🛍', {kb:[{t:'🛍 Відкрити магазин',a:'shop'}]});
  else botSay('📦 <b>Ваші останні замовлення:</b>\n\n' + os.map(o =>
    `🧾 <b>№${o.id}</b> — ${STATUS[o.status]}\n${money(o.total)} · ${esc(o.city)}, ${esc(o.np_branch)}${o.ttn?`\n📦 ТТН: <code>${o.ttn}</code>`:''}`).join('\n\n'));
  save(); renderFeed();
}
$('#kbOrders').onclick = myOrders;
$('#kbHelp').onclick = () => { userSay('💬 Підтримка'); botSay('💬 Напишіть своє питання сюди — менеджер відповість протягом 15 хвилин (9:00–21:00).\n📞 0 800 123 456'); save(); renderFeed(); };
$('#kbShop').onclick = () => openShop();
$('#openShopTop').onclick = () => openShop();
$('#composer').onsubmit = e => {
  e.preventDefault();
  const v = $('#msgInput').value.trim(); if (!v) return;
  $('#msgInput').value = '';
  userSay(v);
  const low = v.toLowerCase();
  if (/замовлен|статус|ттн/.test(low)) { save(); renderFeed(); return setTimeout(() => { S.chat.pop(); myOrders(); }, 0); }
  botSay(/прив|добр|hello|hi/.test(low) ? '👋 Привіт! Відкрийте магазин кнопкою нижче — там увесь каталог.' : '✅ Дякуємо! Менеджер отримав ваше повідомлення і скоро відповість.', {kb:[{t:'🛍 Відкрити магазин',a:'shop'}]});
  save(); renderFeed();
};

/* ---------------- Mini App магазин ---------------- */
let ma = {page:'home', cat:0, id:null, pay:'cod', err:''};
function openShop() { $('#miniapp').classList.add('open'); $('#miniapp').setAttribute('aria-hidden','false'); maGo('home'); }
function closeShop() { $('#miniapp').classList.remove('open'); $('#miniapp').setAttribute('aria-hidden','true'); }
function maGo(page, id) { ma.page = page; if (id !== undefined) ma.id = id; ma.err = ''; renderMA(); $('#maBody').scrollTop = 0; }
$('#maBack').onclick = () => { if (ma.page === 'home' || ma.page === 'done' || ma.page === 'order') closeShop(); else if (ma.page === 'checkout') maGo('cart'); else maGo('home'); };
$('#maCart').onclick = () => maGo('cart');
$('#cbGo').onclick = () => maGo('cart');

function stockLabel(p) {
  const inCart = S.cart[p.id]||0, left = p.stock - inCart;
  if (p.stock <= 0) return '<span class="stock out">❌ Немає в наявності</span>';
  if (p.stock <= LOW) return `<span class="stock low">⚠️ Залишилось ${p.stock} шт.</span>`;
  return `<span class="stock">✅ В наявності${left<p.stock?` · у кошику ${inCart}`:''}</span>`;
}
function renderMA() {
  const c = cartCalc();
  $('#maCartN').textContent = c.count;
  const showBar = c.count > 0 && (ma.page === 'home' || ma.page === 'product');
  $('#cartbar').classList.toggle('hidden', !showBar);
  $('#cbCount').textContent = `${c.count} товар(ів) у кошику`;
  $('#cbSum').textContent = money(c.total);
  $('#maBack').textContent = ma.page === 'home' || ma.page === 'done' || ma.page === 'order' ? '✕ Закрити' : '← Назад';
  const b = $('#maBody');
  if (ma.page === 'home') {
    $('#maTitle').textContent = 'GadgetUA · Магазин';
    const cats = S.categories.filter(k => S.products.some(p => p.category_id === k.id && p.is_active));
    const list = S.products.filter(p => p.is_active && (!ma.cat || p.category_id === ma.cat));
    b.innerHTML = `<div class="chips"><button class="chip ${!ma.cat?'on':''}" data-cat="0">Усі</button>${cats.map(k => `<button class="chip ${ma.cat===k.id?'on':''}" data-cat="${k.id}">${k.emoji} ${esc(k.name)}</button>`).join('')}</div>
    ${list.length ? `<div class="grid">${list.map(p => `<div class="card" data-open="${p.id}"><div class="pimg">${p.emoji||'📦'}</div><div class="pname">${esc(p.name)}</div><div class="price">${money(p.price)}</div>${stockLabel(p)}
      <button class="btn sm ${p.stock-(S.cart[p.id]||0)<=0?'ghost':''}" data-add="${p.id}" ${p.stock-(S.cart[p.id]||0)<=0?'disabled':''}>${S.cart[p.id]?`✓ У кошику (${S.cart[p.id]})`:'+ У кошик'}</button></div>`).join('')}</div>` : '<div class="empty"><div class="big">🗂</div>Тут поки порожньо</div>'}`;
  } else if (ma.page === 'product') {
    const p = prod(ma.id); if (!p) return maGo('home');
    $('#maTitle').textContent = cat(p.category_id)?.name || 'Товар';
    const q = S.cart[p.id]||0;
    b.innerHTML = `<div class="detail"><div class="pimg">${p.emoji||'📦'}</div><h2>${esc(p.name)}</h2><div class="row"><div class="price" style="font-size:22px">${money(p.price)}</div><div class="sp"></div>${stockLabel(p)}</div>
      <p>${esc(p.description)}</p><div class="hint">Артикул: ${esc(p.sku)} · Доставка Новою Поштою 1–2 дні</div><br>
      ${q ? `<div class="row"><div class="qty"><button data-dec="${p.id}">−</button><span>${q}</span><button data-inc="${p.id}">+</button></div><div class="sp"></div><button class="btn" data-go="cart">Оформити →</button></div>`
          : `<button class="btn full" data-add="${p.id}" ${p.stock<=0?'disabled':''}>${p.stock>0?'🛒 Додати в кошик':'Немає в наявності'}</button>`}</div>`;
  } else if (ma.page === 'cart') {
    $('#maTitle').textContent = 'Кошик';
    if (!c.lines.length) { b.innerHTML = '<div class="empty"><div class="big">🛒</div>Кошик порожній<br><br><button class="btn" data-go="home">До каталогу</button></div>'; return; }
    b.innerHTML = c.lines.map(({p,q}) => `<div class="line"><div class="em">${p.emoji||'📦'}</div><div class="info"><div>${esc(p.name)}</div><small>${money(p.price)} × ${q} = <b>${money(p.price*q)}</b></small></div>
      <div class="qty"><button data-dec="${p.id}">−</button><span>${q}</span><button data-inc="${p.id}">+</button></div></div>`).join('') +
      `<label class="f">Промокод</label><div class="promo"><input class="inp" id="promoInp" placeholder="START10" value="${esc(S.promo)}" maxlength="20"><button class="btn ghost" id="promoBtn">Застосувати</button></div>
      <div class="err" id="promoErr">${c.promo?`<span class="disc">✅ Промокод ${c.promo.code}: −${c.promo.percent}%</span>`:(ma.err||'')}</div>
      <div class="totals"><div class="row"><span>Товари (${c.count})</span><span class="sp"></span><span>${money(c.sub)}</span></div>
      ${c.disc?`<div class="row disc"><span>Знижка ${c.promo.code}</span><span class="sp"></span><span>−${money(c.disc)}</span></div>`:''}
      <div class="row"><span>Доставка</span><span class="sp"></span><span class="hint" style="margin:0">за тарифами НП</span></div>
      <div class="row grand"><span>Разом</span><span class="sp"></span><span>${money(c.total)}</span></div></div>
      <button class="btn full" data-go="checkout" id="toCheckout">Оформити замовлення →</button>`;
  } else if (ma.page === 'checkout') {
    $('#maTitle').textContent = 'Оформлення';
    const m = S.me;
    b.innerHTML = `<label class="f">👤 ПІБ отримувача</label><input class="inp" id="fName" placeholder="Шевченко Олена" value="${esc(m.full_name)}" autocomplete="name">
      <label class="f">📱 Телефон</label><div class="promo"><input class="inp" id="fPhone" type="tel" placeholder="+380 67 123 45 67" value="${esc(m.phone)}" style="text-transform:none" autocomplete="tel"><button class="btn ghost" id="sharePhone" title="Поділитися номером">📲</button></div>
      <div class="hint">У боті — кнопка «Поділитися номером» з Telegram</div>
      <label class="f">🏙 Місто</label><select class="inp" id="fCity">${CITIES.map(x => `<option ${x===m.city?'selected':''}>${x}</option>`).join('')}</select>
      <label class="f">📮 Відділення / поштомат Нової Пошти</label><input class="inp" id="fBranch" placeholder="Відділення №12 або Поштомат №5531" value="${esc(m.branch)}">
      <label class="f">💳 Оплата</label><div class="paysel">
        <button class="payopt ${ma.pay==='cod'?'on':''}" data-pay="cod"><span class="em">📦</span><span><b>Післяплата Нова Пошта</b><small>Оплата при отриманні у відділенні</small></span></button>
        <button class="payopt ${ma.pay==='card'?'on':''}" data-pay="card"><span class="em">💳</span><span><b>Оплата на картку</b><small>Реквізити надішле бот</small></span></button></div>
      <label class="f">💬 Коментар (необов'язково)</label><input class="inp" id="fComment" placeholder="Напр.: зателефонуйте перед відправкою" maxlength="200">
      <div class="totals"><div class="row grand"><span>До сплати</span><span class="sp"></span><span>${money(c.total)}</span></div>${c.disc?`<div class="row disc"><span>Зі знижкою ${c.promo.code}</span><span class="sp"></span><span>−${money(c.disc)}</span></div>`:''}</div>
      <div class="err" id="coErr">${esc(ma.err)}</div>
      <button class="btn full green" id="placeOrder">✅ Підтвердити замовлення</button>`;
  } else if (ma.page === 'done' || ma.page === 'order') {
    const o = S.orders.find(x => x.id === ma.id); if (!o) return maGo('home');
    $('#maTitle').textContent = `Замовлення №${o.id}`;
    b.innerHTML = `${ma.page==='done'?'<div class="empty" style="padding:16px 0 6px"><div class="big">🎉</div><h2 style="margin:6px 0">Дякуємо!</h2>Замовлення прийнято. Підтвердження — у чаті бота.</div>':''}
      <div class="totals"><div class="row"><b>№${o.id}</b><span class="sp"></span><span class="pill st-${o.status}">${STATUS[o.status]}</span></div>
      ${o.items.map(i => `<div class="row"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.name)} × ${i.qty}</span><span class="sp"></span><span>${money(i.price*i.qty)}</span></div>`).join('')}
      ${o.discount?`<div class="row disc"><span>Знижка ${o.promo_code}</span><span class="sp"></span><span>−${money(o.discount)}</span></div>`:''}
      <div class="row grand"><span>Разом</span><span class="sp"></span><span>${money(o.total)}</span></div></div>
      <div class="kv"><div>Доставка</div><div>Нова Пошта: ${esc(o.city)}, ${esc(o.np_branch)}</div><div>Оплата</div><div>${PAY[o.payment_method]}</div>${o.ttn?`<div>ТТН</div><div><code>${o.ttn}</code></div>`:''}</div>
      <button class="btn full" id="toChat">💬 Повернутися в чат</button><br><br>
      <div class="hint" style="text-align:center">💡 Перейдіть у <b>CRM-панель</b> зверху, змініть статус або додайте ТТН — бот одразу надішле вам повідомлення.</div>`;
  }
}
$('#maBody').addEventListener('click', e => {
  const t = e.target.closest('[data-cat],[data-add],[data-inc],[data-dec],[data-go],[data-open],[data-pay],#promoBtn,#placeOrder,#toChat,#sharePhone');
  if (!t) return;
  const d = t.dataset;
  if (d.cat !== undefined) { ma.cat = +d.cat; renderMA(); }
  else if (d.add) { e.stopPropagation(); addToCart(+d.add, 1); }
  else if (d.inc) addToCart(+d.inc, 1);
  else if (d.dec) addToCart(+d.dec, -1);
  else if (d.go) { if (d.go === 'checkout') { ma.pay = ma.pay||'cod'; } maGo(d.go); }
  else if (d.pay) { keepForm(); ma.pay = d.pay; renderMA(); }
  else if (d.open) maGo('product', +d.open);
  else if (t.id === 'promoBtn') applyPromo();
  else if (t.id === 'placeOrder') placeOrder();
  else if (t.id === 'toChat') closeShop();
  else if (t.id === 'sharePhone') { keepForm(); S.me.phone = '+380671112233'; save(); renderMA(); toast('📲 Номер з Telegram підставлено'); }
});
function keepForm() {
  if (ma.page !== 'checkout') return;
  S.me.full_name = $('#fName').value; S.me.phone = $('#fPhone').value; S.me.city = $('#fCity').value; S.me.branch = $('#fBranch').value;
}
function addToCart(id, d) {
  const p = prod(id); if (!p) return;
  const q = (S.cart[id]||0) + d;
  if (q > p.stock) return toast(`Більше немає на складі (є ${p.stock} шт.)`);
  if (q <= 0) delete S.cart[id]; else S.cart[id] = q;
  if (d > 0) toast('✅ Додано в кошик');
  save(); renderMA();
}
function applyPromo() {
  const code = $('#promoInp').value.trim().toUpperCase();
  if (!code) { S.promo = ''; ma.err = ''; }
  else if (findPromo(code)) { S.promo = code; ma.err = ''; toast(`🎟 Промокод ${code} застосовано`); }
  else { S.promo = ''; ma.err = '❌ Такого промокоду немає або він неактивний'; }
  save(); renderMA();
}
function placeOrder() {
  keepForm();
  const m = S.me, c = cartCalc();
  const phone = m.phone.replace(/[\s()-]/g,'');
  if (m.full_name.trim().split(/\s+/).length < 2) return showErr('Вкажіть прізвище та ім\'я отримувача');
  if (!/^\+?3?8?0\d{9}$/.test(phone)) return showErr('Невірний номер телефону. Приклад: +380671234567');
  if (!m.branch.trim()) return showErr('Вкажіть відділення або поштомат Нової Пошти');
  if (!c.lines.length) return showErr('Кошик порожній');
  for (const {p,q} of c.lines) if (!p.is_active || p.stock < q) return showErr(`Недостатньо на складі: ${p.name} (є ${p.stock} шт.)`);
  let me = meCust();
  if (!me) { me = {id:Math.max(0,...S.customers.map(x=>x.id))+1,tg_id:ME,username:'you',full_name:'',phone:'',tag:'new',notes:'Прийшов із демо 🙂',created_at:now()}; S.customers.push(me); }
  me.full_name = m.full_name.trim(); me.phone = '+380' + phone.slice(-9);
  const branch = /^\d+$/.test(m.branch.trim()) ? `Відділення №${m.branch.trim()}` : m.branch.trim();
  c.lines.forEach(({p,q}) => p.stock -= q);
  if (c.promo) c.promo.uses++;
  const o = {id:Math.max(1000,...S.orders.map(x=>x.id))+1,customer_id:me.id,items:c.lines.map(({p,q}) => ({product_id:p.id,name:p.name,price:p.price,qty:q})),
    city:m.city,np_branch:branch,payment_method:ma.pay,payment_status:'unpaid',status:'new',ttn:'',promo_code:c.promo?c.promo.code:'',discount:c.disc,total:c.total,comment:($('#fComment')?.value||'').trim(),created_at:now()};
  S.orders.push(o);
  refreshTag(me);
  S.cart = {}; S.promo = '';
  S.crmUnread++;
  let txt = `🎉 Дякуємо! Замовлення прийнято.\n\n🧾 <b>Замовлення №${o.id}</b> — ${STATUS.new}\n` + o.items.map(i => `• ${esc(i.name)} × ${i.qty} = ${money(i.price*i.qty)}`).join('\n') +
    (o.discount?`\n🎟 Промокод ${o.promo_code}: −${money(o.discount)}`:'') + `\n💰 Разом: <b>${money(o.total)}</b>\n🚚 Нова Пошта: ${esc(o.city)}, ${esc(o.np_branch)}\n💳 ${PAY[o.payment_method]}`;
  if (o.payment_method === 'card') txt += `\n\n💳 Сума до оплати: <b>${money(o.total)}</b>\nКартка: <code>${CARD}</code>\nПризначення: замовлення №${o.id}`;
  txt += '\n\nМенеджер підтвердить замовлення найближчим часом.';
  botSay(txt, {kb:[{t:'📦 Мої замовлення',a:'orders'}]});
  save(); maGo('done', o.id); renderFeed(); renderBadges(); if (view==='crm'||isDesktop()) renderCRM();
}
function showErr(t) { ma.err = t; const el = $('#coErr'); if (el) el.textContent = t; save(); }

/* ---------------- Сповіщення клієнту ---------------- */
function notifyCustomer(o) {
  const c = cust(o.customer_id);
  const base = {confirmed:`✅ Ваше замовлення №${o.id} підтверджено! Готуємо до відправки.`,packed:`📦 Замовлення №${o.id} упаковано і чекає на відправку.`,
    shipped:`🚚 Замовлення №${o.id} відправлено Новою Поштою!`,delivered:`🎉 Замовлення №${o.id} доставлено. Дякуємо за покупку! Будемо раді відгуку ⭐`,
    canceled:`❌ Замовлення №${o.id} скасовано. Якщо це помилка — напишіть нам.`,new:`🆕 Замовлення №${o.id} прийнято.`}[o.status];
  if (!c || c.tg_id !== ME) { toast(`📨 ${c?c.full_name:'Клієнта'} повідомлено в Telegram`); return; }
  let html = base;
  const kb = [];
  if (o.ttn && o.status === 'shipped') {
    html += `\n\n📦 ТТН: <code>${o.ttn}</code>\n🏤 ${esc(o.city)}, ${esc(o.np_branch)}`;
    kb.push({t:'🔎 Відстежити посилку',url:`https://novaposhta.ua/tracking/?cargo_number=${o.ttn}`});
  }
  botSay(html, {kind:'push', tag:'Оновлення замовлення', kb});
  toast('📨 Повідомлення надіслано клієнту в Telegram');
}

/* ---------------- CRM ---------------- */
let crmTab = 'dash', ordFilter = 'all', freshId = 0, prodSearch = '', custFilter = 'all', bcAud = 'all';
$('#crmTabs').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (!b) return; crmTab = b.dataset.t; renderCRM(); });

function renderCRM() {
  document.querySelectorAll('#crmTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === crmTab));
  const el = $('#crmBody');
  ({dash:crmDash, orders:crmOrders, products:crmProducts, customers:crmCustomers, broadcast:crmBroadcast})[crmTab](el);
}

function donut(br) {
  const total = Object.values(br).reduce((a,b) => a+b,0) || 1;
  const R = 52, C = 2*Math.PI*R; let off = 0;
  const segs = Object.entries(br).filter(([,v]) => v).map(([k,v]) => { const len = v/total*C; const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${ST_COLOR[k]}" stroke-width="20" stroke-dasharray="${len} ${C-len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; off += len; return s; }).join('');
  return `<svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="Статуси замовлень"><circle r="${R}" cx="70" cy="70" fill="none" stroke="#223244" stroke-width="20"/>${segs}<text x="70" y="66" text-anchor="middle" fill="#e9eef4" font-size="24" font-weight="800">${S.orders.length}</text><text x="70" y="86" text-anchor="middle" fill="#8a9bb0" font-size="11">замовлень</text></svg>`;
}
function bars() {
  const days = [...Array(7)].map((_,i) => { const d = new Date(now()-(6-i)*DAY); d.setHours(0,0,0,0); return d.getTime(); });
  const vals = days.map(d0 => activeOrders().filter(o => o.created_at >= d0 && o.created_at < d0+DAY).reduce((a,o) => a+o.total,0));
  const max = Math.max(...vals,1), W = 320, H = 130, bw = 30, gap = (W-7*bw)/6;
  return `<svg class="bars" viewBox="0 0 ${W} ${H+34}" role="img" aria-label="Виручка за 7 днів">${vals.map((v,i) => { const h = Math.max(3, v/max*H); const x = i*(bw+gap);
    return `<rect x="${x}" y="${H-h+14}" width="${bw}" height="${h}" rx="6" fill="${i===6?'#3ea6ff':'#2b4a6b'}"/><text x="${x+bw/2}" y="${H-h+9}" text-anchor="middle" fill="#8a9bb0" font-size="9.5">${v?Math.round(v/100)/10+'k':''}</text><text x="${x+bw/2}" y="${H+30}" text-anchor="middle" fill="#8a9bb0" font-size="10">${new Date(days[i]).toLocaleDateString('uk-UA',{weekday:'short'})}</text>`; }).join('')}</svg>`;
}
function crmDash(el) {
  const act = activeOrders(), rev = act.reduce((a,o) => a+o.total,0);
  const br = Object.fromEntries(Object.keys(STATUS).map(k => [k, S.orders.filter(o => o.status === k).length]));
  const low = S.products.filter(p => p.is_active && p.stock <= LOW).sort((a,b) => a.stock-b.stock);
  const today = act.filter(o => now()-o.created_at < DAY);
  const pending = S.orders.filter(o => o.status === 'new').length;
  el.innerHTML = `<div class="kpis">
    <div class="kpi"><small>💰 Виручка</small><div class="v">${money(rev)}</div><div class="d">+${money(today.reduce((a,o)=>a+o.total,0))} за добу</div></div>
    <div class="kpi"><small>🧾 Замовлень</small><div class="v">${S.orders.length}</div><div class="d" style="color:${pending?'#f5b941':''}">${pending} нових чекають</div></div>
    <div class="kpi"><small>🧮 Середній чек</small><div class="v">${money(act.length?rev/act.length:0)}</div><div class="d">без скасованих</div></div>
    <div class="kpi"><small>👥 Клієнтів</small><div class="v">${S.customers.length}</div><div class="d">${S.customers.filter(c=>c.tag==='vip').length} VIP</div></div></div>
    <div class="dash-cols"><div class="panel"><h3>Статуси замовлень</h3><div class="chartwrap">${donut(br)}<div class="legend">${Object.entries(br).map(([k,v]) => `<div class="row"><span class="dot" style="background:${ST_COLOR[k]}"></span>${STATUS[k]}<span class="sp"></span><b>${v}</b></div>`).join('')}</div></div></div>
    <div class="panel"><h3>Виручка за 7 днів</h3>${bars()}</div></div>
    <div class="panel"><h3>⚠️ Закінчуються на складі</h3>${low.length ? low.map(p => `<div class="alert"><span>${p.emoji||'📦'}</span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span><span class="n ${p.stock?'':'z'}">${p.stock} шт.</span></div>`).join('') : '<div class="hint">Усе в нормі 👌</div>'}</div>
    <div class="panel"><h3>🧾 Останні замовлення</h3><div class="list">${S.orders.slice().sort((a,b)=>b.id-a.id).slice(0,4).map(orderItem).join('')}</div></div>
    <p style="text-align:center;margin-top:18px"><button class="reset" id="resetBtn2">↺ Скинути демо</button></p>`;
}
function orderItem(o) {
  const c = cust(o.customer_id);
  return `<button class="item ${o.id===freshId?'fresh':''}" data-order="${o.id}"><div class="row"><span class="t">№${o.id} · ${esc(c?c.full_name:'—')}${c&&c.tg_id===ME?' (ви)':''}</span><span class="sp"></span><span class="pill st-${o.status}">${STATUS[o.status]}</span></div>
    <div class="row"><span class="s">${o.items.reduce((a,i)=>a+i.qty,0)} шт. · ${esc(o.city)} · ${o.payment_method==='cod'?'Післяплата':'Картка'}${o.ttn?' · ТТН ✓':''}</span><span class="sp"></span><b>${money(o.total)}</b></div></button>`;
}
function crmOrders(el) {
  const list = S.orders.filter(o => ordFilter === 'all' || o.status === ordFilter).sort((a,b) => b.id-a.id);
  el.innerHTML = `<div class="chips" style="margin:0 0 10px;padding:0">${[['all','Усі'],...Object.entries(STATUS)].map(([k,v]) => `<button class="chip ${ordFilter===k?'on':''}" data-f="${k}">${v} · ${k==='all'?S.orders.length:S.orders.filter(o=>o.status===k).length}</button>`).join('')}</div>
    <div class="list cols">${list.map(orderItem).join('') || '<div class="empty">Немає замовлень з таким статусом</div>'}</div>`;
}
function openOrder(id) {
  const o = S.orders.find(x => x.id === id); if (!o) return;
  const c = cust(o.customer_id);
  if (o.id === freshId) freshId = 0;
  const idx = FLOW.indexOf(o.status);
  sheet(`<h3>Замовлення №${o.id} <span class="pill st-${o.status}">${STATUS[o.status]}</span></h3><div class="hint">${new Date(o.created_at).toLocaleString('uk-UA',{dateStyle:'short',timeStyle:'short'})}</div>
    <div class="flow">${o.status==='canceled'?'<span class="cur" style="background:#d9455a">Скасовано</span>':FLOW.map((s,i) => `<span class="${i<idx?'done':i===idx?'cur':''}">${STATUS[s]}</span>`).join('')}</div>
    <div class="kv"><div>Клієнт</div><div>${esc(c?.full_name)} <span class="pill tag-${c?.tag}">${TAG[c?.tag]||''}</span></div><div>Телефон</div><div><a href="tel:${esc(c?.phone)}" style="color:#79c0ff">${esc(c?.phone)}</a></div>
    <div>Telegram</div><div>@${esc(c?.username||'—')}</div><div>Доставка</div><div>НП: ${esc(o.city)}, ${esc(o.np_branch)}</div><div>Оплата</div><div>${PAY[o.payment_method]} · ${o.payment_status==='paid'?'✅ оплачено':'⏳ не оплачено'}</div>
    ${o.comment?`<div>Коментар</div><div>${esc(o.comment)}</div>`:''}</div>
    <div class="totals" style="margin:8px 0">${o.items.map(i => `<div class="row"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.name)} × ${i.qty}</span><span class="sp"></span><span>${money(i.price*i.qty)}</span></div>`).join('')}
    ${o.discount?`<div class="row disc"><span>Промокод ${o.promo_code}</span><span class="sp"></span><span>−${money(o.discount)}</span></div>`:''}<div class="row grand"><span>Разом</span><span class="sp"></span><span>${money(o.total)}</span></div></div>
    ${NEXT[o.status].length?`<b style="font-size:13px;color:#8a9bb0">Змінити статус:</b><div class="actions">${NEXT[o.status].map(s => `<button class="btn ${s==='canceled'?'red':s==='delivered'?'green':''}" data-st="${s}">${{confirmed:'✅ Підтвердити',packed:'📦 Упакувати',shipped:'🚚 Відправити',delivered:'🎉 Доставлено',canceled:'❌ Скасувати'}[s]}</button>`).join('')}</div>`:''}
    ${o.payment_method==='card'&&o.payment_status!=='paid'&&o.status!=='canceled'?'<div class="actions" style="grid-template-columns:1fr"><button class="btn ghost" data-paid="1">💳 Позначити як оплачене</button></div>':''}
    ${o.status!=='canceled'&&o.status!=='delivered'?`<div class="ttnbox"><b>📦 ТТН Нової Пошти</b><div class="hint">14 цифр. Після надсилання статус стане «Відправлено».</div><div class="row" style="margin-top:8px"><input class="inp" id="ttnInp" inputmode="numeric" maxlength="20" placeholder="20450987654321" value="${esc(o.ttn)}"><button class="btn ghost sm" id="ttnGen" title="Згенерувати">🎲</button></div>
      <div class="err" id="ttnErr"></div><button class="btn full green" id="ttnSend">📨 Надіслати ТТН клієнту</button></div>`:o.ttn?`<div class="kv"><div>ТТН</div><div><code>${o.ttn}</code></div></div>`:''}
    <br><button class="btn full ghost" data-close="1">Закрити</button>`, root => {
      root.addEventListener('click', e => {
        const t = e.target.closest('[data-st],[data-paid],#ttnSend,#ttnGen'); if (!t) return;
        if (t.dataset.st) setStatus(o, t.dataset.st);
        else if (t.dataset.paid) { o.payment_status = 'paid'; save(); toast('💳 Оплату підтверджено'); openOrder(o.id); renderCRM(); }
        else if (t.id === 'ttnGen') $('#ttnInp').value = '2045' + String(Math.floor(Math.random()*1e10)).padStart(10,'0');
        else if (t.id === 'ttnSend') sendTTN(o);
      });
    });
}
function setStatus(o, s) {
  if (!NEXT[o.status].includes(s)) return toast('Такий перехід неможливий');
  if (s === 'canceled') o.items.forEach(i => { const p = prod(i.product_id); if (p) p.stock += i.qty; });
  if (s === 'delivered' && o.payment_method === 'cod') o.payment_status = 'paid';
  o.status = s;
  const c = cust(o.customer_id); if (c) refreshTag(c);
  notifyCustomer(o);
  save(); openOrder(o.id); renderCRM(); renderFeed(); renderBadges();
}
function sendTTN(o) {
  const v = ($('#ttnInp').value||'').replace(/\D/g,'');
  if (v.length !== 14) { $('#ttnErr').textContent = 'ТТН Нової Пошти має містити 14 цифр'; return; }
  o.ttn = v;
  if (['new','confirmed','packed'].includes(o.status)) o.status = 'shipped';
  notifyCustomer(o);
  save(); closeSheet(); renderCRM(); renderFeed(); renderBadges();
}

function crmProducts(el) {
  const q = prodSearch.toLowerCase();
  const list = S.products.filter(p => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  el.innerHTML = `<div class="toolbar"><input class="inp" id="pSearch" placeholder="🔍 Пошук за назвою або артикулом" value="${esc(prodSearch)}" style="flex:1;min-width:0"><button class="btn" id="pAdd">+ Товар</button></div>
    <div class="list cols">${list.map(p => `<div class="item ${p.is_active?'':'off'}" data-pid="${p.id}"><div class="prod-row"><div class="em">${p.emoji||'📦'}</div><div style="min-width:0"><div class="row"><span class="t">${esc(p.name)}</span></div>
      <div class="s">${esc(p.sku)} · ${esc(cat(p.category_id)?.name||'—')} · ${p.is_active?'активний':'приховано'}${p.stock<=LOW?` · <span style="color:#f5b941">мало</span>`:''}</div></div></div>
      <div class="prod-edit"><label>Ціна, ₴<input class="inp" type="number" min="0" inputmode="numeric" data-price value="${p.price}"></label><label>Залишок, шт.<input class="inp" type="number" min="0" inputmode="numeric" data-stock value="${p.stock}"></label>
      <button class="toggle ${p.is_active?'on':''}" data-toggle title="Показувати в боті" aria-label="Активний"></button></div></div>`).join('')}</div>`;
  $('#pSearch').oninput = e => { prodSearch = e.target.value; const pos = e.target.selectionStart; crmProducts(el); const i = $('#pSearch'); i.focus(); i.setSelectionRange(pos,pos); };
  $('#pAdd').onclick = addProductSheet;
  el.querySelectorAll('[data-pid]').forEach(row => {
    const p = prod(+row.dataset.pid);
    row.querySelector('[data-price]').onchange = e => { const v = Math.max(0, Math.round(+e.target.value||0)); p.price = v; save(); toast(`💾 Ціну оновлено: ${money(v)} — вже в боті`); renderMA(); };
    row.querySelector('[data-stock]').onchange = e => { const v = Math.max(0, Math.round(+e.target.value||0)); p.stock = v; save(); toast(`💾 Залишок: ${v} шт.`); renderMA(); };
    row.querySelector('[data-toggle]').onclick = () => { p.is_active = !p.is_active; if (!p.is_active) delete S.cart[p.id]; save(); crmProducts(el); renderMA(); toast(p.is_active?'👁 Товар показано в боті':'🙈 Товар приховано з бота'); };
  });
}
function addProductSheet() {
  sheet(`<h3>Новий товар</h3><label class="f">Назва</label><input class="inp" id="npName" placeholder="Напр.: Павербанк Ugreen 20000 mAh">
    <div class="kpis" style="margin-top:4px"><div><label class="f">Ціна, ₴</label><input class="inp" id="npPrice" type="number" min="0" inputmode="numeric" placeholder="999"></div><div><label class="f">Залишок, шт.</label><input class="inp" id="npStock" type="number" min="0" inputmode="numeric" placeholder="10"></div></div>
    <label class="f">Категорія</label><select class="inp" id="npCat">${S.categories.map(c => `<option value="${c.id}">${c.emoji} ${esc(c.name)}</option>`).join('')}</select>
    <label class="f">Опис</label><textarea class="inp" id="npDesc" placeholder="Коротко про переваги"></textarea>
    <div class="err" id="npErr"></div><button class="btn full green" id="npSave">💾 Додати в каталог</button><br><br><button class="btn full ghost" data-close="1">Скасувати</button>`, root => {
      root.querySelector('#npSave').onclick = () => {
        const name = $('#npName').value.trim(), price = Math.round(+$('#npPrice').value), stock = Math.round(+$('#npStock').value||0), cid = +$('#npCat').value;
        if (name.length < 3) return $('#npErr').textContent = 'Вкажіть назву товару';
        if (!(price > 0)) return $('#npErr').textContent = 'Вкажіть ціну';
        const id = Math.max(...S.products.map(p => p.id)) + 1;
        S.products.push({id,category_id:cid,name,sku:'NEW-'+String(id).padStart(3,'0'),price,stock:Math.max(0,stock),emoji:cat(cid)?.emoji||'📦',description:$('#npDesc').value.trim()||'Новинка в каталозі!',is_active:true});
        save(); closeSheet(); renderCRM(); renderMA(); toast('✅ Товар додано — він уже в каталозі бота');
      };
    });
}

function crmCustomers(el) {
  const list = S.customers.filter(c => custFilter === 'all' || c.tag === custFilter).map(c => ({c, n:ordersCount(c), v:ltv(c)})).sort((a,b) => b.v-a.v);
  el.innerHTML = `<div class="chips" style="margin:0 0 10px;padding:0">${[['all','Усі'],['vip','VIP'],['regular','Постійні'],['new','Нові']].map(([k,v]) => `<button class="chip ${custFilter===k?'on':''}" data-cf="${k}">${v} · ${k==='all'?S.customers.length:S.customers.filter(c=>c.tag===k).length}</button>`).join('')}</div>
    <div class="list cols">${list.map(({c,n,v}) => `<button class="item" data-cust="${c.id}"><div class="row"><span class="t">${esc(c.full_name||'Без імені')}${c.tg_id===ME?' (ви)':''}</span><span class="sp"></span><span class="pill tag-${c.tag}">${TAG[c.tag]}</span></div>
      <div class="row"><span class="s">@${esc(c.username||'—')} · ${esc(c.phone)}</span></div>
      <div class="row" style="margin-top:6px"><span class="s" style="margin:0">🧾 ${n} замовл.</span><span class="sp"></span><span style="font-size:12px;color:#8a9bb0">LTV&nbsp;</span><b>${money(v)}</b></div>
      ${c.notes?`<div class="s">📝 ${esc(c.notes)}</div>`:''}</button>`).join('') || '<div class="empty">Немає клієнтів</div>'}</div>`;
}
function openCustomer(id) {
  const c = cust(id); if (!c) return;
  const os = S.orders.filter(o => o.customer_id === c.id).sort((a,b) => b.id-a.id);
  sheet(`<h3>${esc(c.full_name)}</h3><div class="hint">@${esc(c.username||'—')} · ${esc(c.phone)}</div>
    <div class="kpis" style="margin:12px 0"><div class="kpi"><small>LTV</small><div class="v">${money(ltv(c))}</div></div><div class="kpi"><small>Замовлень</small><div class="v">${ordersCount(c)}</div></div></div>
    <label class="f">Тег</label><div class="seg" id="tagSeg">${Object.entries(TAG).map(([k,v]) => `<button class="${c.tag===k?'on':''}" data-tag="${k}">${v}</button>`).join('')}</div>
    <label class="f">Нотатки</label><textarea class="inp" id="cNotes" placeholder="Напр.: дзвонити після 18:00">${esc(c.notes)}</textarea>
    <button class="btn full" id="cSave" style="margin-top:8px">💾 Зберегти</button>
    <h3 style="margin-top:16px;font-size:15px">Історія замовлень</h3><div class="list">${os.map(orderItem).join('') || '<div class="hint">Ще немає</div>'}</div>
    <br><button class="btn full ghost" data-close="1">Закрити</button>`, root => {
      root.querySelector('#tagSeg').onclick = e => { const b = e.target.closest('[data-tag]'); if (!b) return; c.tag = b.dataset.tag; save(); root.querySelectorAll('[data-tag]').forEach(x => x.classList.toggle('on', x === b)); renderCRM(); };
      root.querySelector('#cSave').onclick = () => { c.notes = $('#cNotes').value.trim(); save(); closeSheet(); renderCRM(); toast('💾 Нотатку збережено'); };
      root.querySelector('.list').onclick = e => { const b = e.target.closest('[data-order]'); if (b) openOrder(+b.dataset.order); };
    });
}

function crmBroadcast(el) {
  const counts = {all:S.customers.length, vip:S.customers.filter(c=>c.tag==='vip').length, regular:S.customers.filter(c=>c.tag==='regular').length};
  el.innerHTML = `<div class="panel" style="margin-top:0"><h3>📣 Нова розсилка</h3>
    <label class="f">Аудиторія</label><div class="seg" id="audSeg">${[['all','Усі'],['vip','VIP'],['regular','Постійні']].map(([k,v]) => `<button class="${bcAud===k?'on':''}" data-aud="${k}">${v} · ${counts[k]}</button>`).join('')}</div>
    <label class="f">Текст повідомлення</label><textarea class="inp" id="bcText" maxlength="600" placeholder="🔥 Чорна п'ятниця: −20% на всі павербанки до неділі! Промокод START10 теж діє.">🔥 Тільки до неділі: −15% на навушники та павербанки! Встигніть замовити — доставка Новою Поштою 1–2 дні.</textarea>
    <div class="row" style="margin-top:6px"><span class="hint" style="margin:0">💡 У демо розсилка приходить і вам у вкладку бота</span></div>
    <button class="btn full" id="bcSend" style="margin-top:10px">🚀 Надіслати розсилку</button></div>
    <div class="panel"><h3>🎟 Промокоди</h3><div class="list">${S.promos.map((p,i) => `<div class="item"><div class="row"><span class="t">${esc(p.code)}</span><span class="pill tag-regular">−${p.percent}%</span><span class="sp"></span><span class="hint" style="margin:0">${p.uses} викор.</span><button class="toggle ${p.is_active?'on':''}" data-promo="${i}" aria-label="Активний"></button></div></div>`).join('')}</div>
      <div class="promo" style="margin-top:10px"><input class="inp" id="newPromo" placeholder="НОВИЙ КОД" maxlength="16"><input class="inp" id="newPct" type="number" min="1" max="90" placeholder="%" style="flex:0 0 70px;text-transform:none"><button class="btn ghost" id="addPromo">+</button></div></div>
    <div class="panel"><h3>🕓 Історія розсилок</h3>${S.broadcasts.length ? `<div class="list">${S.broadcasts.slice().reverse().map(b => `<div class="item"><div class="row"><span class="pill tag-${b.audience==='all'?'new':b.audience}">${{all:'Усі',vip:'VIP',regular:'Постійні'}[b.audience]}</span><span class="sp"></span><span class="hint" style="margin:0">${hm(b.t)} · ${b.sent} отримувачів</span></div><div class="s" style="white-space:normal">${esc(b.text)}</div></div>`).join('')}</div>` : '<div class="hint">Ще не було розсилок</div>'}</div>`;
  $('#audSeg').onclick = e => { const b = e.target.closest('[data-aud]'); if (!b) return; bcAud = b.dataset.aud; el.querySelectorAll('[data-aud]').forEach(x => x.classList.toggle('on', x === b)); };
  $('#bcSend').onclick = () => {
    const text = $('#bcText').value.trim(); if (!text) return toast('Напишіть текст розсилки');
    const sent = bcAud === 'all' ? counts.all : counts[bcAud];
    S.broadcasts.push({text, audience:bcAud, sent, t:now()});
    botSay(esc(text), {kind:'bc', tag:'📣 Розсилка', kb:[{t:'🛍 Відкрити магазин',a:'shop'}]});
    save(); renderCRM(); renderFeed(); renderBadges(); toast(`🚀 Розсилку надіслано: ${sent} отримувачів`);
  };
  el.querySelectorAll('[data-promo]').forEach(t => t.onclick = () => { const p = S.promos[+t.dataset.promo]; p.is_active = !p.is_active; save(); renderCRM(); toast(`${p.code}: ${p.is_active?'увімкнено':'вимкнено'}`); });
  $('#addPromo').onclick = () => {
    const code = $('#newPromo').value.trim().toUpperCase().replace(/[^A-Z0-9А-ЯІЇЄҐ_-]/g,''), pct = Math.round(+$('#newPct').value);
    if (code.length < 3 || !(pct >= 1 && pct <= 90)) return toast('Код від 3 символів і знижка 1–90%');
    if (S.promos.some(p => p.code === code)) return toast('Такий промокод уже є');
    S.promos.push({code, percent:pct, is_active:true, uses:0}); save(); renderCRM(); toast(`🎟 Промокод ${code} створено`);
  };
}
$('#crmBody').addEventListener('click', e => {
  const t = e.target.closest('[data-order],[data-f],[data-cust],[data-cf],#resetBtn2'); if (!t) return;
  if (t.dataset.order) openOrder(+t.dataset.order);
  else if (t.dataset.f) { ordFilter = t.dataset.f; renderCRM(); }
  else if (t.dataset.cust) openCustomer(+t.dataset.cust);
  else if (t.dataset.cf) { custFilter = t.dataset.cf; renderCRM(); }
  else if (t.id === 'resetBtn2') resetDemo();
});

/* ---------------- Шит, тост ---------------- */
function sheet(html, bind) {
  const r = $('#sheetRoot');
  r.innerHTML = `<div class="sheet-bg"><div class="sheet" role="dialog"><div class="grab"></div>${html}</div></div>`;
  const bg = r.firstChild;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) closeSheet(); });
  bind && bind(bg);
}
function closeSheet() { $('#sheetRoot').innerHTML = ''; }
let tt;
function toast(t) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d);
  clearTimeout(tt); tt = setTimeout(() => d.remove(), 2400);
}

/* ---------------- Перемикач ---------------- */
let view = 'bot';
const isDesktop = () => window.matchMedia('(min-width:1100px)').matches;
function setView(v) {
  view = v;
  $('#tabBot').classList.toggle('on', v === 'bot'); $('#tabCrm').classList.toggle('on', v === 'crm');
  $('#botView').classList.toggle('hidden', v !== 'bot'); $('#crmView').classList.toggle('hidden', v !== 'crm');
  if (v === 'bot') { S.unread = 0; renderFeed(); }
  if (v === 'crm') { if (S.crmUnread) { const last = S.orders.reduce((a,o) => o.id>a?o.id:a, 0); freshId = last; if (crmTab === 'dash') crmTab = 'orders'; ordFilter = 'all'; } S.crmUnread = 0; renderCRM(); }
  save(); renderBadges(); window.scrollTo(0,0);
}
function renderBadges() {
  const b = $('#botBadge'), c = $('#crmBadge');
  b.textContent = S.unread; b.classList.toggle('hidden', !S.unread || view === 'bot' || isDesktop());
  c.textContent = S.crmUnread; c.classList.toggle('hidden', !S.crmUnread || view === 'crm' || isDesktop());
}
$('#tabBot').onclick = () => setView('bot');
$('#tabCrm').onclick = () => setView('crm');
function resetDemo() {
  if (!confirm('Скинути демо до початкових даних?')) return;
  localStorage.removeItem(KEY); load(); closeSheet(); closeShop(); crmTab = 'dash'; ordFilter = 'all'; freshId = 0; setView('bot'); renderAll(); toast('↺ Демо скинуто');
}
$('#resetBtn').onclick = resetDemo;

function renderAll() { renderFeed(); renderMA(); renderCRM(); renderBadges(); }
load();
renderAll();
window.__demo = {get state(){return S;}, setView}; // для автотестів
})();
