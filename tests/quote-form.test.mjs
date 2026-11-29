import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const code = await readFile(new URL('../assets/js/contact-form.js', import.meta.url), 'utf8');
function page(fetch) {
 const nodes = new Map();
 function node(id) {
  if (!nodes.has(id)) nodes.set(id, {value:'',textContent:'',hidden:['inquiryReceipt','quoteAttachment','quoteDraftError','receiptReferenceWrap'].includes(id),style:{},events:{},addEventListener(type,fn){this.events[type]=fn;},focus(){this.focused=true;},scrollIntoView(){}});
  return nodes.get(id);
 }
 const names=['name','email','topic','message','itinerary','travel_dates','travelers','budget','source','submission_id'];
 const fields=Object.fromEntries(names.map(name=>[name,node(name==='itinerary'?'attachedItinerary':name)]));
 const form=node('contactForm');
 form.elements={namedItem:name=>fields[name]}; form.reportValidity=()=>true;
 form.querySelector=()=>node('submit'); form.reset=()=>Object.values(fields).forEach(field=>field.value='');
 const history=[];
 const context=vm.createContext({URLSearchParams,Error,AbortController,Date,crypto:{randomUUID:()=> '12345678-1234-1234-1234-123456789abc'},
  document:{getElementById:node},location:{search:'?source=home-itinerary',hash:'#contactForm'},history:{replaceState:(_a,_b,url)=>history.push(url)},
  window:{},setTimeout:()=>1,clearTimeout(){},fetch,
  TripInquiry:{read:()=>null,clear(){}},FormData:class { [Symbol.iterator](){return Object.entries(fields).map(([key,item])=>[key,item.value])[Symbol.iterator]();} }
 });
 vm.runInContext(code,context);
 fields.name.value='Test Traveler';fields.email.value='test@example.com';fields.message.value='Please help with our trip.';fields.itinerary.value='Day 1 — Sigiriya';node('quoteAttachment').hidden=false;
 return {node,fields,history,submit:()=>form.events.submit({preventDefault(){}})};
}
test('failed submission retains inquiry and itinerary and never shows a receipt',async()=>{
 const ui=page(async()=>({ok:false,json:async()=>({error:'Storage unavailable'})}));
 const reference=ui.fields.submission_id.value;
 await ui.submit();
 assert.equal(ui.fields.name.value,'Test Traveler');assert.equal(ui.fields.itinerary.value,'Day 1 — Sigiriya');
 assert.equal(ui.fields.submission_id.value,reference);assert.equal(ui.node('inquiryReceipt').hidden,true);
 assert.equal(ui.node('contactForm').hidden,false);assert.equal(ui.node('submit').disabled,false);
 assert.equal(ui.node('formStatus').textContent,'Storage unavailable');assert.equal(ui.history.length,0);
});
test('successful save shows the server receipt and clears the submitted draft',async()=>{
 let payload;
 const id='8000000000000-12345678-1234-1234-1234-123456789abc';
 const ui=page(async(_url,options)=>{payload=JSON.parse(options.body);return {ok:true,json:async()=>({ok:true,id})};});
 await ui.submit();
 assert.equal(payload.itinerary,'Day 1 — Sigiriya');assert.equal(payload.name,'Test Traveler');
 assert.equal(ui.node('receiptReference').textContent,id);assert.equal(ui.node('inquiryReceipt').hidden,false);
 assert.equal(ui.node('inquiryReceipt').focused,true);assert.equal(ui.node('contactForm').hidden,true);
 assert.equal(ui.fields.itinerary.value,'');assert.ok(ui.history[0].includes('ref='+id));
 ui.node('newInquiry').events.click();
 assert.equal(ui.node('contactForm').hidden,false);assert.equal(ui.node('inquiryReceipt').hidden,true);
 assert.equal(ui.fields.source.value,'contact-page');
});
