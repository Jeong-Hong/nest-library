'use strict';
const crypto=require('node:crypto');const {checkedURL}=require('./capture.cjs');
async function captureWebPage(url,{BrowserWindow,session}){
 url=checkedURL(url);const partition='nest-capture-'+crypto.randomUUID(),captureSession=session.fromPartition(partition);
 captureSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));captureSession.on('will-download',event=>event.preventDefault());
 captureSession.webRequest.onBeforeRequest((details,callback)=>{let protocol;try{protocol=new URL(details.url).protocol;}catch{}callback({cancel:!['http:','https:','data:','blob:'].includes(protocol)});});
 const browser=new BrowserWindow({show:false,width:1280,height:900,webPreferences:{partition,contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false,disableDialogs:true}});
 browser.webContents.setWindowOpenHandler(()=>({action:'deny'}));browser.webContents.on('will-prevent-unload',event=>event.preventDefault());let timer;
 try{
  await Promise.race([browser.loadURL(url),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Web capture timeout: 20 seconds')),20000);})]);clearTimeout(timer);
  const height=await browser.webContents.executeJavaScript('Math.min(12000,Math.max(600,document.documentElement.scrollHeight,document.body?.scrollHeight||0))');browser.setContentSize(1280,Number.isFinite(height)?Math.round(height):900);
  await new Promise(resolve=>setTimeout(resolve,200));const image=await browser.webContents.capturePage();if(image.isEmpty())throw new Error('Page screenshot was empty');return {png:image.toPNG(),title:browser.webContents.getTitle()};
 }finally{clearTimeout(timer);if(!browser.isDestroyed())browser.destroy();await captureSession.clearStorageData().catch(()=>{});}
}
module.exports={captureWebPage};
