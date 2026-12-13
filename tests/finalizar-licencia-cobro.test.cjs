const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(process.env.BBN_GESTION_HTML || path.join(__dirname,'..','Bigboy_Nautica_Gestion_v4.12_SUPABASE.html'),'utf8');
const code=source.slice(source.indexOf('function licenseStudentPrice'),source.indexOf('function renderAccounting'));
function fixture(finished,linkedPaid,amount,price=0,fee=140){
 const context=vm.createContext({students:[{id:1,course:'LN',name:'Prueba',paid:amount,price}],
   licenses:[{finished,price:fee,date:'2027-01-01',students:[{id:1,paid:linkedPaid}]}]});
 vm.runInContext(code,context);
 return context;
}
test('uses the session fee and records the balance in one accounting row',()=>{
 const f=fixture(true,true,140);
 const [row]=f.accountingRows();
 assert.equal(row.price,140); assert.equal(row.paid,140);
 assert.equal(f.accountingPending(row),0);
});
test('preserves a specific agreed price and does not add the amount twice',()=>{
 const f=fixture(true,true,150,150);
 const [row]=f.accountingRows();
 assert.equal(f.accountingRows().length,1);
 assert.equal(row.price,150); assert.equal(row.paid,150);
});
test('reopening does not remove a confirmed payment',()=>{
 assert.equal(fixture(false,true,140).accountingRows()[0].paid,140);
 assert.equal(fixture(false,false,0).accountingRows().length,0);
});
test('does not infer payment for older sessions without a confirmed payment',()=>{
 const f=fixture(true,false,40);
 assert.equal(f.accountingPending(f.accountingRows()[0]),100);
});
test('all inline scripts parse',()=>{
 for(const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(match[1]);
});
