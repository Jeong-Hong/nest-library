'use strict';
// Poll from Node: Playwright 1.58's browser poller treats a returned Promise as
// truthy before it resolves. IPC checks must await the value on every attempt.
const assert=require('node:assert/strict');
async function waitFor(page,predicate,arg,{timeout=30000}={}){
 const deadline=Date.now()+timeout;
 while(Date.now()<deadline){const result=await page.evaluate(predicate,arg);if(result)return result;await new Promise(resolve=>setTimeout(resolve,25));}
 assert.fail('Timed out waiting for condition: '+predicate.toString().slice(0,350));
}
module.exports={waitFor};
