'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),sourcePackage=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')),version=sourcePackage.version;
if(!/^\d+\.\d+\.\d+$/.test(version))throw new Error('Invalid package version');
const dest=path.join(root,'desktop-v'+version),appRoot=path.join(dest,'resources/app');
const identity=JSON.parse(fs.readFileSync(path.join(root,'.project-identity.json'),'utf8'));if(identity.id!=='nest-library-independent-project')throw new Error('Wrong project identity');
function ordinary(target){let current=path.parse(path.resolve(target)).root;for(const part of path.resolve(target).slice(current.length).split(path.sep).filter(Boolean)){current=path.join(current,part);if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())throw new Error('Linked path: '+current);}}
function copy(source,target){ordinary(source);ordinary(target);const stat=fs.lstatSync(source);if(stat.isDirectory()){fs.mkdirSync(target,{recursive:true});for(const entry of fs.readdirSync(source))copy(path.join(source,entry),path.join(target,entry));}else if(stat.isFile()){if(stat.nlink!==1)throw new Error('Hard-linked source: '+source);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(source,target);}else throw new Error('Unsupported source entry');}
ordinary(root);ordinary(dest);if(path.dirname(dest)!==root)throw new Error('Build target must stay inside the project');
if(fs.existsSync(dest)){
 const marker=path.join(dest,'.nest-desktop-build.json');if(!fs.existsSync(marker))throw new Error('Refusing unrelated package directory');
 const prior=JSON.parse(fs.readFileSync(marker,'utf8'));if(prior.application!==identity.id||prior.version!==version)throw new Error('Build identity mismatch');
 function verifyTree(folder){for(const name of fs.readdirSync(folder)){const file=path.join(folder,name),stat=fs.lstatSync(file);if(stat.isSymbolicLink()||(!stat.isDirectory()&&(!stat.isFile()||stat.nlink!==1)))throw new Error('Unexpected build entry: '+file);if(stat.isDirectory())verifyTree(file);}}
 verifyTree(dest);fs.rmSync(dest,{recursive:true});
}
fs.mkdirSync(dest,{recursive:true});
fs.writeFileSync(path.join(dest,'.nest-desktop-build.json'),JSON.stringify({application:identity.id,version,createdAt:new Date().toISOString()}));
copy(path.join(root,'node_modules/electron/dist'),dest);copy(path.join(root,'src'),path.join(appRoot,'src'));copy(path.join(root,'ui'),path.join(appRoot,'ui'));
const packageJSON={...sourcePackage};delete packageJSON.devDependencies;delete packageJSON.scripts;
fs.mkdirSync(appRoot,{recursive:true});fs.writeFileSync(path.join(appRoot,'package.json'),JSON.stringify(packageJSON,null,2));fs.writeFileSync(path.join(appRoot,'.project-identity.json'),JSON.stringify({...identity,projectRelative:'../../..'}));
const native=path.join(root,'runtime/image-tools');if(fs.existsSync(native)){const marker=JSON.parse(fs.readFileSync(path.join(native,'.nest-image-tools.json'),'utf8'));if(marker.application!=='nest-library-image-tools')throw Error('Wrong image tools identity');const target=path.join(appRoot,'image-tools');for(const name of fs.readdirSync(path.join(native,'imagemagick')))if(name==='magick.exe'||/\.(xml|icc|txt)$/i.test(name))copy(path.join(native,'imagemagick',name),path.join(target,'imagemagick',name));for(const name of ['gswin64c.exe','gsdll64.dll'])copy(path.join(native,'ghostscript/bin',name),path.join(target,'ghostscript/bin',name));for(const name of ['Resource','lib','iccprofiles','COPYING'])copy(path.join(native,'ghostscript',name),path.join(target,'ghostscript',name));copy(path.join(native,'.nest-image-tools.json'),path.join(target,'.nest-image-tools.json'));copy(path.join(root,'src/image-policy.xml'),path.join(target,'policy/policy.xml'));}
const versions={};function dependency(name){if(versions[name])return;const moduleRoot=path.join(root,'node_modules',name),manifest=JSON.parse(fs.readFileSync(path.join(moduleRoot,'package.json'),'utf8'));versions[name]=manifest.version;copy(moduleRoot,path.join(appRoot,'node_modules',name));for(const child of Object.keys(manifest.dependencies||{}))dependency(child);for(const child of Object.keys(manifest.optionalDependencies||{}))if(fs.existsSync(path.join(root,'node_modules',child)))dependency(child);}
for(const name of Object.keys(packageJSON.dependencies||{}))dependency(name);
const electron=path.join(dest,'electron.exe'),executable=path.join(dest,'NestLibrary.exe');if(fs.existsSync(executable)){const stat=fs.lstatSync(executable);if(stat.isSymbolicLink()||!stat.isFile()||stat.nlink!==1)throw new Error('Invalid prior executable');fs.unlinkSync(executable);}fs.renameSync(electron,executable);
fs.writeFileSync(path.join(dest,'BUILD.json'),JSON.stringify({application:'Nest Library',version:packageJSON.version,dependencies:versions,electron:'44.7.0',storage:'../data',source:'../src',executableSHA256:crypto.createHash('sha256').update(fs.readFileSync(executable)).digest('hex'),builtAt:new Date().toISOString()},null,2));
fs.writeFileSync(path.join(root,'start-packaged.cmd'),'@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\nset "TEMP=%~dp0work\\tmp"\r\nset "TMP=%~dp0work\\tmp"\r\nset "ELECTRON_RUN_AS_NODE="\r\nset "NEST_TEST_MODE="\r\nset "NEST_TEST_RUN="\r\n"%~dp0desktop-v'+version+'\\NestLibrary.exe" %*\r\nif errorlevel 1 pause\r\n');
console.log(JSON.stringify({package:dest,executable,dependencies:versions}));

