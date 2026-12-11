/* CRM веб-інтерфейс: працює з REST API FastAPI. */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = v => Math.round(v).toLocaleString('uk-UA').replace(/\u00a0/g,' ') + ' ₴';
const STATUS = {new:'Нове',confirmed:'Підтверджено',packed:'Упаковано',shipped:'Відправлено',delivered:'Доставлено',canceled:'Скасовано'};
const NEXT = {new:['confirmed','canceled'],confirmed:['packed','shipped','canceled'],packed:['shipped','canceled'],shipped:['delivered','canceled'],delivered:[],canceled:[]};
const ACT = {confirmed:'✅ Підтвердити',packed:'📦 Упакувати',shipped:'🚚 Відправити',delivered:'🎉 Доставлено',canceled:'❌ Скасувати'};
const COLORS = {new:'#3ea6ff',confirmed:'#a98bff',packed:'#f5b941',shipped:'#36d3c8',delivered:'#3ccf7e',canceled:'#ff5d6c'};
const TAG = {new:'Новий',regular:'Постійний',vip:'VIP'};
let token = localStorage.getItem('crm_token') || '';
let tab = 'dash', filter = '', custTag = '', aud = 'all';

async function api(path, opt = {}) {
  const r = await fetch('/api' + path, {...opt, headers:{'Content-Type':'application/json', ...(token?{Authorization:'Bearer '+token}:{})}, body: opt.body ? JSON.stringify(opt.body) : undefined});
  if (r.status === 401) { showLogin(); throw new Error('auth'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { toast('⚠️ ' + (data.detail?.[0]?.msg || data.detail || 'Помилка')); throw new Error('api'); }
  return data;
}
function showLogin() { $('#loginView').classList.remove('hidden'); $('#app').classList.add('hidden'); }
$('#loginBtn').onclick = async () => {
  const pw = $('#pwd').value;
  const r = await fetch('/api/login', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({password:pw})});
  if (!r.ok) return $('#loginErr').textContent = 'Невірний пароль';
  token = pw; localStorage.setItem('crm_token', pw); $('#loginView').classList.add('hidden'); start();
};
$('#logout').onclick = () => { token = ''; localStorage.removeItem('crm_token'); location.reload(); };

function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2500); }
function sheet(html, bind) {
  $('#sheetRoot').innerHTML = `<div class="sheet-bg"><div class="sheet"><div class="grab"></div>${html}</div></div>`;
  const bg = $('#sheetRoot').firstChild;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) closeSheet(); });
  bind && bind(bg);
}
const closeSheet = () => $('#sheetRoot').innerHTML = '';

$('#crmTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; render(); } };
async function render() {
  document.querySelectorAll('#crmTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const el = $('#crmBody');
  try { await ({dash, orders, products, customers, broadcast})[tab](el); } catch (e) { if (e.message !== 'auth' && e.message !== 'api') console.warn(e); }
}

function donut(br, n) {
  const tot = Object.values(br).reduce((a,b) => a+b,0) || 1, R = 52, C = 2*Math.PI*R; let off = 0;
  return `<svg width="140" height="140" viewBox="0 0 140 140"><circle r="${R}" cx="70" cy="70" fill="none" stroke="#223244" stroke-width="20"/>${Object.entries(br).filter(([,v])=>v).map(([k,v]) => { const l = v/tot*C; const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${COLORS[k]}" stroke-width="20" stroke-dasharray="${l} ${C-l}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; off += l; return s; }).join('')}<text x="70" y="66" text-anchor="middle" fill="#e9eef4" font-size="24" font-weight="800">${n}</text><text x="70" y="86" text-anchor="middle" fill="#8a9bb0" font-size="11">замовлень</text></svg>`;
}
const orderItem = o => `<button class="item" data-order="${o.id}"><div class="row"><span class="t">№${o.id} · ${esc(o.customer?.full_name)}</span><span class="sp"></span><span class="pill st-${o.status}">${o.status_ua}</span></div>
  <div class="row"><span class="s">${o.items.reduce((a,i)=>a+i.qty,0)} шт. · ${esc(o.city)} · ${o.payment_method==='cod'?'Післяплата':'Картка'}${o.ttn?' · ТТН ✓':''}</span><span class="sp"></span><b>${money(o.total)}</b></div></button>`;

async function dash(el) {
  const [d, os] = await Promise.all([api('/dashboard'), api('/orders')]);
  const days = Object.entries(d.revenue_by_day).slice(-7), max = Math.max(1, ...days.map(x => x[1]));
  el.innerHTML = `<div class="kpis"><div class="kpi"><small>💰 Виручка</small><div class="v">${money(d.revenue)}</div></div><div class="kpi"><small>🧾 Замовлень</small><div class="v">${d.orders_count}</div><div class="d">${d.status_breakdown.new} нових</div></div>
    <div class="kpi"><small>🧮 Середній чек</small><div class="v">${money(d.avg_check)}</div></div><div class="kpi"><small>👥 Клієнтів</small><div class="v">${d.customers_count}</div></div></div>
    <div class="dash-cols"><div class="panel"><h3>Статуси замовлень</h3><div class="chartwrap">${donut(d.status_breakdown, d.orders_count)}<div class="legend">${Object.entries(d.status_breakdown).map(([k,v]) => `<div class="row"><span class="dot" style="background:${COLORS[k]}"></span>${STATUS[k]}<span class="sp"></span><b>${v}</b></div>`).join('')}</div></div></div>
    <div class="panel"><h3>Виручка по днях</h3><svg class="bars" viewBox="0 0 320 160">${days.map(([day,v],i) => { const h = Math.max(3, v/max*120), x = i*46; return `<rect x="${x}" y="${134-h}" width="30" height="${h}" rx="6" fill="#3ea6ff"/><text x="${x+15}" y="154" text-anchor="middle" fill="#8a9bb0" font-size="10">${day.slice(8)}.${day.slice(5,7)}</text>`; }).join('')}</svg></div></div>
    <div class="panel"><h3>⚠️ Закінчуються на складі</h3>${d.low_stock.map(p => `<div class="alert"><span>${esc(p.name)}</span><span class="n ${p.stock?'':'z'}">${p.stock} шт.</span></div>`).join('') || '<div class="hint">Усе в нормі 👌</div>'}</div>
    <div class="panel"><h3>Останні замовлення</h3><div class="list">${os.slice(0,5).map(orderItem).join('')}</div></div>`;
}
async function orders(el) {
  const os = await api('/orders' + (filter ? `?status=${filter}` : ''));
  el.innerHTML = `<div class="chips" style="margin:0 0 10px;padding:0">${[['','Усі'],...Object.entries(STATUS)].map(([k,v]) => `<button class="chip ${filter===k?'on':''}" data-f="${k}">${v}</button>`).join('')}</div><div class="list cols">${os.map(orderItem).join('') || '<div class="empty">Немає замовлень</div>'}</div>`;
}
async function openOrder(id) {
  const o = await api('/orders/' + id);
  sheet(`<h3>Замовлення №${o.id} <span class="pill st-${o.status}">${o.status_ua}</span></h3><div class="hint">${o.created_at.replace('T',' ')}</div>
    <div class="kv"><div>Клієнт</div><div>${esc(o.customer?.full_name)}</div><div>Телефон</div><div><a style="color:#79c0ff" href="tel:${esc(o.customer?.phone)}">${esc(o.customer?.phone)}</a></div><div>Telegram</div><div>@${esc(o.customer?.username||'—')}</div>
    <div>Доставка</div><div>НП: ${esc(o.city)}, ${esc(o.np_branch)}</div><div>Оплата</div><div>${o.payment_ua} · ${o.payment_status==='paid'?'✅ оплачено':'⏳ не оплачено'}</div>${o.comment?`<div>Коментар</div><div>${esc(o.comment)}</div>`:''}</div>
    <div class="totals">${o.items.map(i => `<div class="row"><span>${esc(i.name)} × ${i.qty}</span><span class="sp"></span><span>${money(i.price*i.qty)}</span></div>`).join('')}${o.discount?`<div class="row disc"><span>Промокод ${esc(o.promo_code)}</span><span class="sp"></span><span>−${money(o.discount)}</span></div>`:''}<div class="row grand"><span>Разом</span><span class="sp"></span><span>${money(o.total)}</span></div></div>
    ${NEXT[o.status].length?`<div class="actions">${NEXT[o.status].map(s => `<button class="btn ${s==='canceled'?'red':s==='delivered'?'green':''}" data-st="${s}">${ACT[s]}</button>`).join('')}</div>`:''}
    ${!['canceled','delivered'].includes(o.status)?`<div class="ttnbox"><b>📦 ТТН Нової Пошти</b><div class="row" style="margin-top:8px"><input class="inp" id="ttnInp" inputmode="numeric" maxlength="20" placeholder="20450987654321" value="${esc(o.ttn)}"></div><br><button class="btn full green" id="ttnSend">📨 Надіслати ТТН клієнту</button></div>`:o.ttn?`<div class="kv"><div>ТТН</div><div><code>${o.ttn}</code></div></div>`:''}
    <br><button class="btn full ghost" data-close="1">Закрити</button>`, root => root.addEventListener('click', async e => {
      const t = e.target.closest('[data-st],#ttnSend'); if (!t) return;
      try {
        if (t.dataset.st) { await api(`/orders/${id}/status`, {method:'POST', body:{status:t.dataset.st}}); toast('✅ Статус змінено, клієнта повідомлено'); }
        else { await api(`/orders/${id}/ttn`, {method:'POST', body:{ttn:$('#ttnInp').value}}); toast('📨 ТТН надіслано клієнту'); }
        closeSheet(); render();
      } catch {}
    }));
}
async function products(el) {
  const [ps, cats] = await Promise.all([api('/products'), api('/categories')]);
  el.innerHTML = `<div class="toolbar"><span class="hint" style="margin:0">${ps.length} товарів</span><span class="sp"></span><button class="btn" id="pAdd">+ Товар</button></div>
    <div class="list cols">${ps.map(p => `<div class="item ${p.is_active?'':'off'}" data-pid="${p.id}"><div class="t">${esc(p.name)}</div><div class="s">${esc(p.sku)} · ${esc(p.category||'—')}${p.stock<=5?' · <span style="color:#f5b941">мало</span>':''}</div>
      <div class="prod-edit"><label>Ціна, ₴<input class="inp" type="number" min="0" data-k="price" value="${p.price}"></label><label>Залишок<input class="inp" type="number" min="0" data-k="stock" value="${p.stock}"></label><button class="toggle ${p.is_active?'on':''}" data-toggle></button></div></div>`).join('')}</div>`;
  el.querySelectorAll('[data-pid]').forEach(row => {
    const id = row.dataset.pid;
    row.querySelectorAll('[data-k]').forEach(i => i.onchange = async () => { try { await api('/products/' + id, {method:'PATCH', body:{[i.dataset.k]: +i.value}}); toast('💾 Збережено'); } catch {} });
    row.querySelector('[data-toggle]').onclick = async e => { const on = !e.target.classList.contains('on'); try { await api('/products/' + id, {method:'PATCH', body:{is_active:on}}); render(); } catch {} };
  });
  $('#pAdd').onclick = () => sheet(`<h3>Новий товар</h3><label class="f">Назва</label><input class="inp" id="nName"><label class="f">Артикул</label><input class="inp" id="nSku" placeholder="PB-NEW-01">
    <label class="f">Ціна, ₴</label><input class="inp" id="nPrice" type="number"><label class="f">Залишок</label><input class="inp" id="nStock" type="number" value="10">
    <label class="f">Категорія</label><select class="inp" id="nCat">${cats.map(c => `<option value="${c.id}">${c.emoji} ${esc(c.name)}</option>`).join('')}</select><label class="f">Опис</label><textarea class="inp" id="nDesc"></textarea><br>
    <button class="btn full green" id="nSave">💾 Додати</button>`, root => root.querySelector('#nSave').onclick = async () => {
      try { await api('/products', {method:'POST', body:{name:$('#nName').value, sku:$('#nSku').value, price:+$('#nPrice').value, stock:+$('#nStock').value, category_id:+$('#nCat').value, description:$('#nDesc').value}}); closeSheet(); toast('✅ Товар додано'); render(); } catch {}
    });
}
async function customers(el) {
  const cs = await api('/customers' + (custTag ? `?tag=${custTag}` : ''));
  el.innerHTML = `<div class="chips" style="margin:0 0 10px;padding:0">${[['','Усі'],['vip','VIP'],['regular','Постійні'],['new','Нові']].map(([k,v]) => `<button class="chip ${custTag===k?'on':''}" data-ct="${k}">${v}</button>`).join('')}</div>
    <div class="list cols">${cs.map(c => `<div class="item" data-cid="${c.id}"><div class="row"><span class="t">${esc(c.full_name)}</span><span class="sp"></span><span class="pill tag-${c.tag}">${c.tag_ua}</span></div>
      <div class="s">@${esc(c.username||'—')} · ${esc(c.phone)}</div><div class="row" style="margin-top:6px"><span class="s" style="margin:0">🧾 ${c.orders_count} замовл.</span><span class="sp"></span><span class="hint" style="margin:0">LTV&nbsp;</span><b>${money(c.ltv)}</b></div>
      <div class="seg" style="margin-top:8px">${Object.entries(TAG).map(([k,v]) => `<button class="${c.tag===k?'on':''}" data-tag="${k}">${v}</button>`).join('')}</div>
      <textarea class="inp" data-notes placeholder="Нотатки" style="margin-top:8px;min-height:50px">${esc(c.notes)}</textarea></div>`).join('')}</div>`;
  el.querySelectorAll('[data-cid]').forEach(row => {
    const id = row.dataset.cid;
    row.querySelectorAll('[data-tag]').forEach(b => b.onclick = async () => { try { await api('/customers/' + id, {method:'PATCH', body:{tag:b.dataset.tag}}); render(); } catch {} });
    row.querySelector('[data-notes]').onchange = async e => { try { await api('/customers/' + id, {method:'PATCH', body:{notes:e.target.value}}); toast('💾 Нотатку збережено'); } catch {} };
  });
}
async function broadcast(el) {
  const [bs, promos] = await Promise.all([api('/broadcasts'), api('/promos')]);
  el.innerHTML = `<div class="panel" style="margin-top:0"><h3>📣 Нова розсилка</h3><div class="seg" id="aud">${[['all','Усі'],['vip','VIP'],['regular','Постійні']].map(([k,v]) => `<button class="${aud===k?'on':''}" data-aud="${k}">${v}</button>`).join('')}</div>
    <textarea class="inp" id="bcText" style="margin-top:10px" placeholder="Текст розсилки"></textarea><br><br><button class="btn full" id="bcSend">🚀 Надіслати</button></div>
    <div class="panel"><h3>🎟 Промокоди</h3><div class="list">${promos.map(p => `<div class="item"><div class="row"><span class="t">${esc(p.code)}</span><span class="pill tag-regular">−${p.percent}%</span><span class="sp"></span><span class="hint" style="margin:0">${p.uses} викор.</span><button class="toggle ${p.is_active?'on':''}" data-promo="${p.id}"></button></div></div>`).join('')}</div>
    <div class="promo" style="margin-top:10px"><input class="inp" id="pCode" placeholder="КОД"><input class="inp" id="pPct" type="number" placeholder="%" style="flex:0 0 70px"><button class="btn ghost" id="pAddPromo">+</button></div></div>
    <div class="panel"><h3>🕓 Історія</h3>${bs.map(b => `<div class="item" style="margin-bottom:8px"><div class="hint" style="margin:0">${b.created_at.replace('T',' ')} · ${b.audience} · надіслано ${b.sent_count}</div><div class="s" style="white-space:normal">${esc(b.text)}</div></div>`).join('') || '<div class="hint">Ще не було</div>'}</div>`;
  $('#aud').onclick = e => { const b = e.target.closest('[data-aud]'); if (b) { aud = b.dataset.aud; el.querySelectorAll('[data-aud]').forEach(x => x.classList.toggle('on', x === b)); } };
  $('#bcSend').onclick = async () => { try { const r = await api('/broadcasts', {method:'POST', body:{text:$('#bcText').value, audience:aud}}); toast(`🚀 Надіслано: ${r.sent_count} з ${r.recipients}`); render(); } catch {} };
  el.querySelectorAll('[data-promo]').forEach(t => t.onclick = async () => { try { await api('/promos/' + t.dataset.promo, {method:'PATCH', body:{is_active:!t.classList.contains('on')}}); render(); } catch {} });
  $('#pAddPromo').onclick = async () => { try { await api('/promos', {method:'POST', body:{code:$('#pCode').value, percent:+$('#pPct').value}}); render(); } catch {} };
}
$('#crmBody').addEventListener('click', e => {
  const t = e.target.closest('[data-order],[data-f],[data-ct]'); if (!t) return;
  if (t.dataset.order) openOrder(t.dataset.order);
  else if (t.dataset.f !== undefined) { filter = t.dataset.f; render(); }
  else if (t.dataset.ct !== undefined) { custTag = t.dataset.ct; render(); }
});

async function start() {
  const h = await (await fetch('/api/health')).json();
  $('#shopName').textContent = h.shop + ' · CRM';
  $('#botStatus').textContent = h.bot ? '🟢 бот підключено' : '⚪ бот вимкнено';
  if (h.auth_required && !token) return showLogin();
  $('#app').classList.remove('hidden');
  render();
}
start();
setInterval(() => { if (!$('#sheetRoot').innerHTML && tab !== 'products' && tab !== 'customers' && tab !== 'broadcast' && !$('#app').classList.contains('hidden')) render(); }, 15000);
})();
