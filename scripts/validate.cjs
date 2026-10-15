'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),portableNode=path.join(root,'runtime/node-v24.21.0-win-x64/node.exe'),node=fs.existsSync(portableNode)?portableNode:process.execPath,out=path.join(root,'work/verification');fs.mkdirSync(out,{recursive:true});
const suites=[],unitFiles=['store','backup','thumb-cache','capture','browser-extension','plugins','folder-import','ai','ai-installer','app-paths','clipboard','sqlite-store','worker-pool','permanent-delete','capture-queue','marquee','professional-images'].map(x=>'test/'+x+'.test.cjs');
function run(name,args){const start=Date.now(),result=spawnSync(node,args,{cwd:root,encoding:'utf8',windowsHide:true,timeout:240000,maxBuffer:8*1024*1024});fs.writeFileSync(path.join(out,name+'-output.txt'),(result.stdout||'')+'\n'+(result.stderr||''));const tests=Number((result.stdout||'').match(/^# tests (\d+)$/m)?.[1]||0),skipped=Number((result.stdout||'').match(/^# skipped (\d+)$/m)?.[1]||0),entry={name,passed:result.status===0,exitCode:result.status,tests,skipped,elapsedMs:Date.now()-start};const report=path.join(out,name+'-results.json');if(fs.existsSync(report)){const data=JSON.parse(fs.readFileSync(report,'utf8'));entry.cases=data.results?.length||(data.records?1:0);entry.passed=entry.passed&&data.passed!==false;}suites.push(entry);console.log(JSON.stringify(entry));return entry.passed;}
run('unit',['--test','--test-reporter=tap',...unitFiles]);
run('performance',['--test','--test-reporter=tap','test/performance.test.cjs']);
for(const name of ['ui','media','extended-ui','search-ui','special-media','library-tools','large-ui','capture-ui','editing-ui','ai-ui','ai-setup-ui','ui-design','permanent-delete-ui','marquee-ui','professional-images-ui'])run(name,['test/'+name+'.test.cjs']);
const result={verifiedAt:new Date().toISOString(),passed:suites.every(x=>x.passed),unitTests:suites.find(x=>x.name==='unit').tests,performanceTests:suites.find(x=>x.name==='performance').tests,suites};
fs.writeFileSync(path.join(out,'final-validation.json'),JSON.stringify(result,null,2));if(!result.passed)process.exitCode=1;

