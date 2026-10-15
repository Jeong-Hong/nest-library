'use strict';
// Explicit opt-in integration: isolated runtime, official downloads, own inputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{AIInstaller}=require('../src/ai-installer.cjs'),{EmbeddingWorker}=require('../src/ai.cjs');
const root=path.resolve(__dirname,'..'),run='native-ai-'+Date.now(),data=path.join(root,'work/ai-install-native',run),out=path.join(root,'work/verification'),platform=process.platform,arch=process.arch;
fs.mkdirSync(path.join(data,'ai/inputs'),{recursive:true});fs.mkdirSync(out,{recursive:true});
let config={pythonPath:'',modelPath:'',ollamaURL:'http://127.0.0.1:11434',visionModel:'gemma4:e4b'};const ai={root:path.join(data,'ai'),settings:()=>({...config}),busy:()=>false,saveConfig:patch=>(config={...config,...patch})};
const installer=new AIInstaller(data,ai),results=[];let worker;
async function check(name,fn){await fn();results.push({name,passed:true});console.log('PASS '+name);}
(async()=>{try{
 installer.ensureOwned();let uv,runtime;
 await check('official uv download checksum, extraction and native execution',async()=>{uv=await installer.unpack(installer.assets.uv);const version=await installer.run(uv,['--version']);assert.match(version,/uv 0\.13\.1/);});
 if(process.argv.includes('--full-runtime')){
  await check('fresh isolated Python and pinned package environment passes dependency checks',async()=>{runtime=await installer.prepareRuntime(new AbortController().signal);assert.ok(fs.existsSync(runtime.pythonPath));});
  await check('pinned EmbeddingGemma 2 model downloads and verifies every file',async()=>{await installer.prepareEmbedding(runtime,new AbortController().signal);});
 }else{
  runtime={pythonPath:process.env.NEST_VERIFY_PYTHON,modelPath:process.env.NEST_VERIFY_MODEL};if(!runtime.pythonPath||!runtime.modelPath)throw Error('Set explicit read-only verification runtime/model paths, or use --full-runtime.');
 }
 await check('CPU FP32 produces finite normalized text and image vectors from own inputs',async()=>{const original=process.env.CUDA_VISIBLE_DEVICES;process.env.CUDA_VISIBLE_DEVICES='-1';try{worker=new EmbeddingWorker({...config,...runtime},path.join(data,'ai/inputs'));const image=path.join(data,'ai/inputs/owned.png');fs.writeFileSync(image,await require('sharp')({create:{width:64,height:64,channels:3,background:'#d44b3d'}}).png().toBuffer());const query=await worker.encode('query','빨간색 네모'),picture=await worker.encode('image',image);assert.equal(worker.info.device,'cpu');assert.equal(worker.info.dtype,'torch.float32');for(const vector of [query,picture]){assert.equal(vector.length,768);assert.ok([...vector].every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...vector)-1)<.01);}}finally{worker?.stop();if(original===undefined)delete process.env.CUDA_VISIBLE_DEVICES;else process.env.CUDA_VISIBLE_DEVICES=original;}});
 if(process.argv.includes('--full-runtime'))await check('official Ollama standalone binary starts an app-owned loopback service',async()=>{const executable=await installer.unpack(installer.assets.ollama);const url=await installer.serve(executable);assert.match(url,/^http:\/\/127\.0\.0\.1:/);assert.equal(await installer.checkOllama(url),true);});
 fs.writeFileSync(path.join(out,'ai-install-native-results.json'),JSON.stringify({passed:true,platform,arch,fullRuntime:process.argv.includes('--full-runtime'),visionWeightsDownloaded:false,visionGenerationTested:false,results,userLibraryUsed:false},null,2));
}catch(error){console.error(error);fs.writeFileSync(path.join(out,'ai-install-native-results.json'),JSON.stringify({passed:false,platform,arch,results,error:error.message,userLibraryUsed:false},null,2));process.exitCode=1;}finally{worker?.stop();installer.close();}})();
