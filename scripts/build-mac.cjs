'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),pkg=require('../package.json'),version=pkg.version;
if(process.platform!=='darwin'||process.arch!=='arm64')throw Error('Build on an Apple Silicon Mac or macOS arm64 runner.');
const dest=path.join(root,'desktop-mac-arm64-v'+version),bundle=path.join(dest,'Nest Library.app'),appRoot=path.join(bundle,'Contents/Resources/app');
const identity=JSON.parse(fs.readFileSync(path.join(root,'.project-identity.json'),'utf8'));
if(identity.id!=='nest-library-independent-project'||path.dirname(dest)!==root)throw Error('Wrong build root');
if(fs.existsSync(dest))throw Error('Build output already exists; preserve it and use a fresh checkout for another build.');
const electronBundle=path.resolve(path.dirname(require('electron')),'../..');
if(!electronBundle.endsWith('.app')||!fs.existsSync(electronBundle))throw Error('Electron macOS application bundle is unavailable.');
fs.mkdirSync(dest,{recursive:true});fs.writeFileSync(path.join(dest,'.nest-desktop-build.json'),JSON.stringify({application:identity.id,version,platform:'darwin',arch:'arm64'}));
cp.execFileSync('/usr/bin/ditto',[electronBundle,bundle]);
for(const name of ['src','ui'])fs.cpSync(path.join(root,name),path.join(appRoot,name),{recursive:true});
const manifest={...pkg};delete manifest.scripts;delete manifest.devDependencies;fs.writeFileSync(path.join(appRoot,'package.json'),JSON.stringify(manifest,null,2));
fs.writeFileSync(path.join(appRoot,'.project-identity.json'),JSON.stringify({id:identity.id,version:1,storageMode:'userData'}));
const versions={};function dependency(name){if(versions[name])return;const source=path.join(root,'node_modules',name),metadata=JSON.parse(fs.readFileSync(path.join(source,'package.json')));const accepts=(values,current)=>!values||(!values.includes('!'+current)&&(!values.some(value=>!value.startsWith('!'))||values.includes(current)||values.includes('any')));if(!accepts(metadata.os,'darwin')||!accepts(metadata.cpu,'arm64'))return;versions[name]=metadata.version;fs.cpSync(source,path.join(appRoot,'node_modules',name),{recursive:true,verbatimSymlinks:true});for(const child of Object.keys(metadata.dependencies||{}))dependency(child);for(const child of Object.keys(metadata.optionalDependencies||{}))if(fs.existsSync(path.join(root,'node_modules',child)))dependency(child);}
for(const name of Object.keys(pkg.dependencies||{}))dependency(name);
const executable=path.join(bundle,'Contents/MacOS/NestLibrary');fs.renameSync(path.join(bundle,'Contents/MacOS/Electron'),executable);
const plist=path.join(bundle,'Contents/Info.plist');for(const [key,value]of Object.entries({CFBundleExecutable:'NestLibrary',CFBundleName:'Nest Library',CFBundleDisplayName:'Nest Library',CFBundleIdentifier:'dev.nestlibrary.desktop',CFBundleShortVersionString:version,CFBundleVersion:version,LSMinimumSystemVersion:'14.0'}))cp.execFileSync('/usr/libexec/PlistBuddy',['-c','Set :'+key+' '+value,plist]);
const defaultApp=path.join(bundle,'Contents/Resources/default_app.asar');if(fs.existsSync(defaultApp))fs.unlinkSync(defaultApp);
for(const name of ['LICENSE','LICENSES.chromium.html']){const file=path.join(path.dirname(electronBundle),name);if(fs.existsSync(file))fs.copyFileSync(file,path.join(dest,name));}
const signed=new Set();function signNative(folder){for(const name of fs.readdirSync(folder)){const file=path.join(folder,name),stat=fs.lstatSync(file);if(stat.isDirectory())signNative(file);else if(stat.isFile()&&/\.(node|dylib)$/.test(name)){const real=fs.realpathSync(file);if(!signed.has(real)){cp.execFileSync('/usr/bin/codesign',['--force','--sign','-',file]);signed.add(real);}}}}
signNative(path.join(appRoot,'node_modules'));
cp.execFileSync('/usr/bin/codesign',['--deep','--force','--sign','-','--entitlements',path.join(root,'scripts/mac-entitlements.plist'),bundle]);
cp.execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',bundle]);
const architecture=cp.execFileSync('/usr/bin/lipo',['-archs',executable],{encoding:'utf8'}).trim();if(!architecture.split(/\s+/).includes('arm64'))throw Error('Wrong executable architecture');
fs.writeFileSync(path.join(dest,'BUILD.json'),JSON.stringify({application:'Nest Library',version,platform:'darwin',architecture,dependencies:versions,storage:'~/Library/Application Support/Nest Library/data',signature:'ad-hoc; not Developer ID signed or notarized',imageConverters:'Windows-only external converters excluded',executableSHA256:crypto.createHash('sha256').update(fs.readFileSync(executable)).digest('hex'),builtAt:new Date().toISOString()},null,2));
fs.writeFileSync(path.join(dest,'시작하기.txt'),'Nest Library '+version+' — Apple Silicon / macOS 14 이상\n\nNest Library.app을 응용 프로그램 폴더로 복사하고 실행하세요.\n이 개인 배포본은 Apple Developer ID 서명·공증을 하지 않았습니다. 출처를 확인한 후 macOS의 개인정보 보호 및 보안에서 최초 실행을 허용해야 할 수 있습니다.\n\nAI 검색 · 태깅 → AI 모델 설치 → AI 두 모델 설치를 누르면 실행 환경·두 모델을 다운로드하고 설정합니다. 인터넷과 25GB 이상의 여유 공간이 필요하며 30GB 이상·메모리 16GB 이상을 권장합니다.\n\n자료와 모델은 ~/Library/Application Support/Nest Library에 보관합니다. 앱을 업데이트할 때 이 폴더를 삭제하지 마세요.\n\nWindows 전용 전문 이미지 변환기는 포함하지 않았습니다.\n');
console.log(JSON.stringify({bundle,version,architecture}));
