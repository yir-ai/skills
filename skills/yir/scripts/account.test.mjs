import test from 'node:test';
import assert from 'node:assert/strict';
import {runAccount} from './account.mjs';
test('Account CLI fails closed on writes, unsupported routes and Gateway Keys',async()=>{
 let called=false;const opts={env:{YIR_ACCOUNT_API_KEY:'yir_ak_test'},fetch:async()=>{called=true;return Response.json({code:200,data:[]})}};
 await assert.rejects(runAccount(['routing','archive','--id','123'],opts),/write_flag/);
 await assert.rejects(runAccount(['admin','list'],opts),/unsupported/);
 await assert.rejects(runAccount(['routing','list'],{...opts,env:{YIR_ACCOUNT_API_KEY:'yir_sk_test'}}),/required/);
 assert.equal(called,false);
});
test('Account CLI uses separate API host and does not follow redirects',async()=>{
 const result=await runAccount(['analytics','get','--query','{"group_by":"model","core_model":["modelA","modelB"]}'],{env:{YIR_ACCOUNT_API_KEY:'yir_ak_test'},fetch:async(url,init)=>{
  assert.equal(url.searchParams.get('core_model'),'modelA,modelB');
  assert.equal(url.origin,'https://api.yir.ai');assert.equal(url.pathname,'/account/v1/analytics');assert.equal(init.redirect,'manual');return Response.json({code:200,data:{total:7}});
 }});assert.deepEqual(result,{total:7});
});
test('Account CLI sends the Account Key only over https, or plain http to localhost',async()=>{
 const sent=[];const fetch=async url=>{sent.push(url.href);return Response.json({code:200,data:{ok:true}})};
 for(const base of ['http://api.yir.ai/account/v1','http://example.invalid','http://10.0.0.5/account/v1','ftp://api.yir.ai/account/v1']){
  await assert.rejects(runAccount(['analytics','get'],{env:{YIR_ACCOUNT_API_KEY:'yir_ak_test',YIR_ACCOUNT_BASE_URL:base},fetch}),/YIR_ACCOUNT_BASE_URL_must_use_https_except_localhost/,base);
 }
 for(const base of ['not a url','https://user:pw@api.yir.ai/account/v1','https://api.yir.ai/account/v1?x=1','https://api.yir.ai/account/v1?','https://api.yir.ai/account/v1#']){
  await assert.rejects(runAccount(['analytics','get'],{env:{YIR_ACCOUNT_API_KEY:'yir_ak_test',YIR_ACCOUNT_BASE_URL:base},fetch}),/account_base_url_invalid/,base);
 }
 assert.deepEqual(sent,[]);
 for(const base of ['http://localhost:8787/account/v1','http://127.0.0.1:8787/account/v1','http://[::1]:8787/account/v1','https://staging.example.com/account/v1']){
  assert.deepEqual(await runAccount(['analytics','get'],{env:{YIR_ACCOUNT_API_KEY:'yir_ak_test',YIR_ACCOUNT_BASE_URL:base},fetch}),{ok:true});
 }
 assert.equal(sent.length,4);
});
test('Account CLI prints the https error as-is and exits 1',async()=>{
 const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');const {fileURLToPath}=await import('node:url');
 const r=await promisify(execFile)(process.execPath,[fileURLToPath(new URL('./account.mjs',import.meta.url)),'analytics','get'],{env:{...process.env,YIR_ACCOUNT_API_KEY:'yir_ak_test',YIR_ACCOUNT_BASE_URL:'http://example.invalid'}}).catch(e=>e);
 assert.equal(r.code,1);assert.equal(r.stderr.trim(),'YIR_ACCOUNT_BASE_URL_must_use_https_except_localhost');
});
