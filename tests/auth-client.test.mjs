import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../web/auth-client.js',import.meta.url),'utf8');
function client(){
 const nodes={},calls=[],widgets=[],scripts=[];let now=1000000,reply=()=>Response.json({status:true});
 const node=id=>nodes[id]??=( {id,hidden:false,disabled:false,textContent:'',clientWidth:260,listeners:{},classList:{toggle(){}},addEventListener(event,fn){this.listeners[event]=fn},remove(){}} );
 const form=node('auth-form');form.elements={name:{value:'A'},email:{value:'a@example.com'},password:{value:'long-password-test'}};
 const ctx={URL,URLSearchParams,Date:class extends Date{static now(){return now}},setInterval:()=>1,clearInterval(){},location:{pathname:'/login',origin:'https://expensehub.example',search:'',assign(){},replace(){}},document:{getElementById:node,querySelector:()=>({content:'mock-sitekey'}),createElement:()=>node('script'+scripts.length),head:{append(s){scripts.push(s)}}},window:{turnstile:{render(box,opts){widgets.push(opts);return widgets.length},remove(){}}},fetch:async(url,init)=>{calls.push([url,JSON.parse(init.body)]);return reply()}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const click=id=>node(id).listeners.click();
 return {node,click,calls,widgets,scripts,submit:()=>form.listeners.submit({preventDefault(){}}),reply:f=>reply=f,advance:s=>{now+=s*1000;vm.runInContext('updateSubmit()',ctx)}};
}
test('forgot password disables submit until verification, can retry, and ignores callbacks from old widgets',async()=>{
 const c=client();c.click('forgot');assert.equal(c.node('submit-auth').disabled,true);c.scripts[0].onload();
 const first=c.widgets[0];assert.equal(first.size,'compact');first['error-callback']();assert.equal(c.node('retry-verification').hidden,false);await c.submit();assert.equal(c.calls.length,0);
 c.click('retry-verification');first.callback('stale-token');assert.equal(c.node('submit-auth').disabled,true);
 c.widgets[1].callback('fresh-token');assert.equal(c.node('submit-auth').disabled,false);await c.submit();assert.equal(c.calls.length,1);assert.equal(c.calls[0][1].turnstileToken,'fresh-token');assert.match(c.node('auth-status').textContent,/If an account exists/);
 assert.equal(c.node('submit-auth').disabled,true);assert.match(c.node('submit-auth').textContent,/60s/);c.widgets[2].callback('next-token');await c.submit();assert.equal(c.calls.length,1);
 c.advance(60);assert.equal(c.node('submit-auth').disabled,false);
});
test('429 countdown uses Better Auth retry header and does not send duplicate email requests',async()=>{
 const c=client();c.click('forgot');c.scripts[0].onload();c.widgets[0].callback('token');
 c.reply(()=>Response.json({message:'Too many requests'},{status:429,headers:{'X-Retry-After':'23'}}));await c.submit();
 assert.equal(c.node('submit-auth').textContent,'Try again in 23s');assert.match(c.node('auth-status').textContent,/countdown/);
 c.widgets[1].callback('new-token');c.advance(22);await c.submit();assert.equal(c.calls.length,1);assert.equal(c.node('submit-auth').disabled,true);
 c.advance(1);assert.equal(c.node('submit-auth').disabled,false);
});
