// Money is represented exclusively by integer minor units. Allocation uses exact BigInt arithmetic.
export const currencies = ['INR','USD','EUR','GBP','AED','SGD','AUD','CAD','JPY','KWD','THB','IDR','MYR','CHF','NZD','SAR','QAR','HKD','KRW','VND','BHD','OMR','NPR','LKR','PHP','ZAR','MXN','BRL','CNY','SEK','NOK','DKK','PLN','TRY'];
export const categories = ['Food & drinks','Transport','Accommodation','Groceries','Entertainment','Shopping','Utilities','Tickets & activities','Health','Other'];
export const methods = ['equal','exact','percent','shares','adjust','itemized'];
export const uid = () => crypto.randomUUID();
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
export function digits(currency) { return new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits; }
export function money(n,currency='INR') { return new Intl.NumberFormat('en-IN',{style:'currency',currency,maximumFractionDigits:digits(currency)}).format(n/10**digits(currency)); }
export function decimal(n,currency='INR') { return (n/10**digits(currency)).toFixed(digits(currency)); }
export function parseUnits(value, precision=2) {
  const s=String(value??'').trim(); if(s.length>32||!/^\d+(?:\.\d+)?$/.test(s)) throw Error('Enter a valid non-negative number.');
  const [a,b='']=s.split('.'); if(b.length>precision) throw Error(`Use at most ${precision} decimal places.`);
  const n=Number(BigInt(a)*10n**BigInt(precision)+BigInt((b+'0'.repeat(precision)).slice(0,precision)||'0'));
  if(!Number.isSafeInteger(n)||n>1e12) throw Error('Amount is too large.'); return n;
}
export const parseMoney=(v,c)=>parseUnits(v,digits(c));
const IS_AMOUNT=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
export const sum=m=>Object.values(m).reduce((s,n)=>s+n,0);
export function allocate(total,weights) {
  if(!IS_AMOUNT(total)) throw Error('Invalid amount.');
  const entries=Object.entries(weights); if(!entries.length||entries.some(([,v])=>!IS_AMOUNT(v))) throw Error('Invalid split weights.');
  const denominator=entries.reduce((s,[,v])=>s+BigInt(v),0n); if(!denominator) throw Error('At least one participant must have a positive share.');
  const result={}, remainders=[]; let assigned=0;
  for(const [id,weight] of entries){ const p=BigInt(total)*BigInt(weight); const n=Number(p/denominator); result[id]=n;assigned+=n;remainders.push([id,p%denominator]); }
  remainders.sort((a,b)=>a[1]===b[1]?a[0].localeCompare(b[0]):a[1]>b[1]?-1:1);
  for(let i=0;i<total-assigned;i++) result[remainders[i][0]]++;
  return result;
}
export function split(total,method,values,items=[]) {
  if(!IS_AMOUNT(total)||!total)throw Error('Amount must be greater than zero.');
  const keys=Object.keys(values); if(!keys.length)throw Error('Select at least one participant.');
  if(Object.values(values).some(v=>!IS_AMOUNT(v)))throw Error('Invalid share.');
  if(method==='equal')return allocate(total,Object.fromEntries(keys.map(k=>[k,1])));
  if(method==='exact'){if(sum(values)!==total)throw Error('Exact amounts must add up to the bill total.');return {...values};}
  if(method==='percent'){if(sum(values)!==10000)throw Error('Percentages must total 100%.');return allocate(total,values);}
  if(method==='shares')return allocate(total,values);
  if(method==='adjust'){const extra=sum(values);if(extra>total)throw Error('Adjustments exceed the total.');const rest=allocate(total-extra,Object.fromEntries(keys.map(k=>[k,1])));return Object.fromEntries(keys.map(k=>[k,rest[k]+values[k]]));}
  if(method==='itemized'){
    const itemTotals=Object.fromEntries(keys.map(k=>[k,0]));if(!items.length)throw Error('Add at least one bill item.');
    for(const item of items){if(!IS_AMOUNT(item.amount)||!item.amount||!item.name?.trim()||!Array.isArray(item.people)||!item.people.length||new Set(item.people).size!==item.people.length||item.people.some(k=>!keys.includes(k)))throw Error('Every bill item needs a name, positive amount and participants.');const portions=allocate(item.amount,Object.fromEntries(item.people.map(k=>[k,1])));for(const [k,v]of Object.entries(portions))itemTotals[k]+=v;}
    // Proportionally spread the difference (tax/tip/discount) over item shares.
    return allocate(total,itemTotals);
  }
  throw Error('Unknown split method.');
}
export function convert(amount,from,to,rate){
  if(from===to)return amount;
  const r=parseUnits(rate,8);if(!r)throw Error('Enter a positive conversion rate.');
  const numerator=BigInt(amount)*BigInt(r)*10n**BigInt(digits(to));const denominator=10n**BigInt(8+digits(from));const result=Number((numerator+denominator/2n)/denominator);
  if(!IS_AMOUNT(result)||!result)throw Error('Converted bill is zero or too large.');return result;
}
export function expenseParts(e,base){
  const paid=e.payers; if(!paid||Object.values(paid).some(x=>!IS_AMOUNT(x))||sum(paid)!==e.amount)throw Error('Payments must add up to the bill total.');
  const owed=split(e.amount,e.method,e.values,e.items);const amount=convert(e.amount,e.currency,base,e.rate);
  return {amount,paid:allocate(amount,paid),owed:allocate(amount,owed)};
}
export function balances(group){
  const result=Object.fromEntries(group.members.map(m=>[m.id,0]));
  for(const e of group.expenses){const {paid,owed}=expenseParts(e,group.currency);const sign=e.kind==='refund'?-1:1;for(const [k,v]of Object.entries(paid))result[k]+=sign*v;for(const [k,v]of Object.entries(owed))result[k]-=sign*v;}
  for(const s of group.settlements){result[s.from]+=s.amount;result[s.to]-=s.amount;}
  return result;
}
export function settlePlan(group){
  const b=balances(group);const debt=Object.entries(b).filter(([,v])=>v<0).map(([id,v])=>({id,n:-v})).sort((a,b)=>b.n-a.n||a.id.localeCompare(b.id));const credit=Object.entries(b).filter(([,v])=>v>0).map(([id,n])=>({id,n})).sort((a,b)=>b.n-a.n||a.id.localeCompare(b.id));const out=[];let i=0,j=0;
  while(i<debt.length&&j<credit.length){const amount=Math.min(debt[i].n,credit[j].n);out.push({from:debt[i].id,to:credit[j].id,amount});debt[i].n-=amount;credit[j].n-=amount;if(!debt[i].n)i++;if(!credit[j].n)j++;}return out;
}
export function spent(group){return group.expenses.reduce((s,e)=>s+(e.kind==='refund'?-1:1)*expenseParts(e,group.currency).amount,0);}
export function personalSpent(group,member){return group.expenses.reduce((s,e)=>s+(e.kind==='refund'?-1:1)*(expenseParts(e,group.currency).owed[member]||0),0);}
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s)&&!['__proto__','constructor','prototype'].includes(s);
const labelOK=(s,n=120)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
export function validateGroup(g){
  if(!g||!idOK(g.id)||!labelOK(g.name)||!currencies.includes(g.currency)||!Array.isArray(g.members)||g.members.length<1||g.members.length>100||!Array.isArray(g.expenses)||g.expenses.length>5000||!Array.isArray(g.settlements)||g.settlements.length>5000)throw Error('Invalid group.');
  if(g.budget!=null&&!IS_AMOUNT(g.budget))throw Error('Invalid budget.');
  const ids=new Set();for(const m of g.members){if(!idOK(m.id)||ids.has(m.id)||!labelOK(m.name,80))throw Error('Invalid or duplicate member.');ids.add(m.id);}
  const records=new Set();
  for(const e of g.expenses){if(!e||!idOK(e.id)||records.has(e.id)||!labelOK(e.title)||!dateOK(e.date)||!currencies.includes(e.currency)||!['expense','refund'].includes(e.kind)||!methods.includes(e.method)||!categories.includes(e.category)||!IS_AMOUNT(e.amount)||!e.amount||!e.payers||!e.values||Object.keys(e.payers).some(k=>!ids.has(k))||Object.keys(e.values).some(k=>!ids.has(k)))throw Error('Invalid expense.'); if(e.recurring!=null&&!['none','weekly','monthly','yearly'].includes(e.recurring))throw Error('Invalid recurrence.');if(e.seriesId!=null&&!idOK(e.seriesId))throw Error('Invalid recurring series.');if(e.note!=null&&(typeof e.note!=='string'||e.note.length>2000))throw Error('Note too long.');if(e.receipt!=null&&(typeof e.receipt!=='string'||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(e.receipt)||e.receipt.length>600000))throw Error('Receipt is invalid or too large.');expenseParts(e,g.currency);records.add(e.id);}
  for(const s of g.settlements){if(!s||!idOK(s.id)||records.has(s.id)||!ids.has(s.from)||!ids.has(s.to)||s.from===s.to||!IS_AMOUNT(s.amount)||!s.amount||!dateOK(s.date)||!labelOK(s.method,80)||(s.note!=null&&(typeof s.note!=='string'||s.note.length>2000)))throw Error('Invalid settlement.');records.add(s.id);}
  return g;
}
export function nextRecurringDate(date, frequency){
  if(!dateOK(date)||!['weekly','monthly','yearly'].includes(frequency))throw Error('Invalid recurrence.');
  const [year,month,day]=date.split('-').map(Number); if(frequency==='weekly'){const d=new Date(Date.UTC(year,month-1,day+7));return d.toISOString().slice(0,10);}
  const target=new Date(Date.UTC(year+(frequency==='yearly'?1:0),month-1+(frequency==='monthly'?1:0),1));const end=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();target.setUTCDate(Math.min(day,end));return target.toISOString().slice(0,10);
}
export function recurringDue(group,asOf=today()){const series=new Map();for(const e of group.expenses){if(!e.seriesId&&(!e.recurring||e.recurring==='none'))continue;const key=e.seriesId||e.id;const current=series.get(key);if(!current||e.date>current.date)series.set(key,e);}return [...series.entries()].filter(([,e])=>e.recurring&&e.recurring!=='none').map(([id,e])=>({id,expense:e,date:nextRecurringDate(e.date,e.recurring)})).filter(x=>x.date<=asOf).sort((a,b)=>a.date.localeCompare(b.date));}
export function makeGroup(name,currency,people,type='Trip',budget=0){return validateGroup({id:uid(),name,currency,type,budget,archived:false,members:people.map(p=>({id:uid(),name:p})),expenses:[],settlements:[]});}
export function csv(g){const ids=g.members.map(m=>m.id);const rows=[['Date','Description','Type','Category','Original currency','Original amount',`Total (${g.currency})`,...g.members.map(m=>`Paid by ${m.name}`),...g.members.map(m=>`Share of ${m.name}`),'Notes']];for(const e of g.expenses){const p=expenseParts(e,g.currency),s=e.kind==='refund'?-1:1;rows.push([e.date,e.title,e.kind,e.category,e.currency,decimal(e.amount*s,e.currency),decimal(p.amount*s,g.currency),...ids.map(k=>decimal((p.paid[k]||0)*s,g.currency)),...ids.map(k=>decimal((p.owed[k]||0)*s,g.currency)),e.note||'']);}for(const s of g.settlements)rows.push([s.date,`${g.members.find(m=>m.id===s.from).name} → ${g.members.find(m=>m.id===s.to).name}`,'settlement',s.method,g.currency,decimal(s.amount,g.currency),decimal(s.amount,g.currency),...ids.map(k=>decimal(k===s.from?s.amount:0,g.currency)),...ids.map(k=>decimal(k===s.to?s.amount:0,g.currency)),s.note||'']);return rows.map(r=>r.map(x=>{let t=String(x);if(/^[=+@\t\r\n-]/.test(t)&&!/^-[0-9]+(?:\.[0-9]+)?$/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';}).join(',')).join('\r\n');}
