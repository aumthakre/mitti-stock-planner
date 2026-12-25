'use strict';
const key = 'mitti-stock-planner-v1';
const numeric = ['stock','incoming','weekly','lead','safety','review','pack','cost'];
const limits = {stock:[0,1000000,0], incoming:[0,1000000,0], weekly:[0,100000,2], lead:[0,365,0], safety:[0,365,0], review:[1,365,0], pack:[1,1000000,0], cost:[0,1000000,2]};
const $ = id => document.getElementById(id);
const form = $('item-form'), list = $('list'), status = $('status');
let items = [], results = null, editing = null, revision = 0, storageOK = true;
const sample = [
  {name:'Terracotta cup',sku:'CUP-01',stock:'12',incoming:'0',weekly:'14',lead:'7',safety:'3',review:'7',pack:'6',cost:'85.00'},
  {name:'Glazed bowl',sku:'BOWL-02',stock:'30',incoming:'6',weekly:'7',lead:'10',safety:'4',review:'7',pack:'4',cost:'140.00'},
  {name:'Bud vase',sku:'VASE-03',stock:'4',incoming:'0',weekly:'3.5',lead:'14',safety:'5',review:'7',pack:'2',cost:'210.00'}
];
function clean(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid item');
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const sku = typeof raw.sku === 'string' ? raw.sku.trim() : '';
  if (!name || name.length > 60 || !sku || sku.length > 30) throw new Error('Each item needs a name and SKU');
  const item = {name,sku};
  for (const field of numeric) {
    const value = String(raw[field] ?? '').trim();
    const [min,max,places] = limits[field];
    const pattern = places ? /^\d+(?:\.\d{1,2})?$/ : /^\d+$/;
    if (value.length > 30 || !pattern.test(value) || Number(value) < min || Number(value) > max) throw new Error(`Invalid ${field} for ${sku}`);
    item[field] = value;
  }
  return item;
}
function cleanSet(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.items) || data.items.length > 100) throw new Error('Invalid version or item list');
  const rows = data.items.map(clean), seen = new Set();
  for (const row of rows) { const sku = row.sku.toLocaleLowerCase(); if (seen.has(sku)) throw new Error('SKUs must be unique'); seen.add(sku); }
  return rows;
}
function message(text, error=false) { status.textContent = text; status.classList.toggle('error', error); }
function save() {
  if (!storageOK) return false;
  try { localStorage.setItem(key, JSON.stringify({version:1,items})); return true; }
  catch (_) { storageOK = false; return false; }
}
function changed() {
  revision++; results = null;
  const ok = save(); render();
  message(ok ? (items.length ? 'Saved in this browser · calculate to update the plan.' : 'Workspace is empty.') : 'Could not save in this browser. Export a backup; this session may be lost.', !ok);
}
function el(tag, cls, text) { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; }
function money(value) {
  let [whole, decimals='00'] = String(value).split('.');
  const last = whole.slice(-3), rest = whole.slice(0,-3);
  return '₹' + (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + last + '.' + decimals.padEnd(2,'0');
}
function resetForm() { editing = null; form.reset(); $('form-title').textContent = 'Add an item'; $('save-label').textContent = 'Add to workspace'; $('cancel-edit').hidden = true; }
function render() {
  $('count').textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  $('calculate').disabled = !items.length;
  $('summary').hidden = !results;
  list.replaceChildren();
  if (!items.length) { list.append(el('div','empty','Your workspace is clear. Add an item or load the example.')); return; }
  items.forEach((item,index) => {
    const card = el('article','item'), top = el('div','item-top'), title = el('div');
    title.append(el('h4','item-name',item.name),el('span','sku',item.sku));
    const actions = el('div','item-actions'), edit = el('button','', 'Edit'), remove = el('button','', 'Remove');
    edit.type = remove.type = 'button'; edit.setAttribute('aria-label',`Edit ${item.name}`); remove.setAttribute('aria-label',`Remove ${item.name}`);
    edit.onclick = () => { editing = index; for (const field of ['name','sku',...numeric]) form.elements[field].value = item[field]; $('form-title').textContent = 'Edit item'; $('save-label').textContent = 'Save changes'; $('cancel-edit').hidden = false; form.elements.name.focus(); };
    remove.onclick = () => { if (confirm(`Remove ${item.name} from this browser?`)) { items.splice(index,1); resetForm(); changed(); } };
    actions.append(edit,remove); top.append(title,actions); card.append(top);
    card.append(el('div','item-data',`On hand ${item.stock} · Incoming ${item.incoming} · Demand ${item.weekly} / week`));
    if (results) {
      const r = results.results[index], line = el('div','result');
      line.append(el('span','badge' + (r.order ? ' order' : ''),r.status), el('strong','',`Order ${r.order} units`), el('span','',`Reorder point ${r.reorder_point}`), el('span','',`Target ${r.target}`), el('span','',`Cover ${r.cover_days === null ? '—' : r.cover_days + ' days'}`), el('span','',`Lead gap ${r.lead_shortage}`), el('span','',money(r.cost)));
      card.append(line);
    }
    list.append(card);
  });
  if (results) { $('order-count').textContent = results.results.filter(r => r.order > 0).length; $('units').textContent = results.units; $('total').textContent = money(results.total_cost); }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const raw = {}; for (const field of ['name','sku',...numeric]) raw[field] = form.elements[field].value;
    const row = clean(raw);
    if (items.some((item,i) => i !== editing && item.sku.toLocaleLowerCase() === row.sku.toLocaleLowerCase())) throw new Error('SKU already exists');
    if (editing === null) { if (items.length >= 100) throw new Error('Maximum 100 items'); items.push(row); } else items[editing] = row;
    resetForm(); changed();
  } catch (err) { message(err.message, true); }
});
$('cancel-edit').onclick = resetForm;
$('calculate').onclick = async () => {
  if (!items.length) return;
  const current = revision, button = $('calculate'); button.disabled = true; message('Calculating…');
  try {
    const payload = {items:items.map(item => Object.fromEntries(numeric.map(field => [field,item[field]])))};
    const response = await fetch('/api/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Calculation failed');
    if (current !== revision) { message('Items changed during calculation. Calculate again.'); return; }
    results = data; render(); message('Plan calculated · review assumptions before ordering.');
  } catch (err) { if (current === revision) message(err.message || 'Could not reach the calculator.', true); }
  finally { button.disabled = !items.length; }
};
$('sample').onclick = () => { if (items.length && !confirm('Replace this workspace with the example? Export a backup first.')) return; items = sample.map(item => ({...item})); resetForm(); changed(); if (storageOK) message('Example loaded · calculate the plan or edit the items.'); };
$('export').onclick = () => { if (!items.length) { message('There is nothing to export.'); return; } const blob = new Blob([JSON.stringify({version:1,items},null,2)],{type:'application/json'}); const url = URL.createObjectURL(blob), a = el('a'); a.href = url; a.download = 'mitti-stock-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000); message('Backup downloaded. Store it somewhere safe.'); };
$('import').onchange = async event => {
  const input = event.target, file = input.files[0]; if (!file) return;
  try {
    if (file.size > 128000) throw new Error('Backup is too large');
    const rows = cleanSet(JSON.parse(await file.text()));
    if (items.length && !confirm('Replace the current workspace with this backup? Export it first.')) return;
    items = rows; resetForm(); changed(); if (storageOK) message('Backup imported · calculate to refresh the plan.');
  } catch (err) { message('Import failed: ' + err.message, true); }
  finally { input.value = ''; }
};
try { const saved = localStorage.getItem(key); if (saved) items = cleanSet(JSON.parse(saved)); }
catch (_) { storageOK = false; message('Could not read browser storage. Existing data was not replaced; export any new work.', true); }
render();
if (storageOK) message(items.length ? 'Workspace restored from this browser · calculate to refresh.' : 'Add an item or load the example.');
