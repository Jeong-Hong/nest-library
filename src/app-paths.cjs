'use strict';
const fs=require('node:fs'),path=require('node:path');
const ID='nest-library-independent-project';
function ordinary(target){let current=path.parse(path.resolve(target)).root;for(const part of path.resolve(target).slice(current.length).split(path.sep).filter(Boolean)){current=path.join(current,part);if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())throw Error('라이브러리 저장 경로에 링크를 사용할 수 없습니다.');}}
function resolveProjectRoot({codeRoot,identity,appData,testMode=false,testProjectRoot}){
  if(identity.id!==ID)throw Error('독립 프로젝트 식별자가 없습니다.');
  const managed=identity.storageMode==='userData'&&!testMode;
  const root=managed?path.join(appData,'Nest Library'):testMode&&identity.storageMode==='userData'&&testProjectRoot?path.resolve(testProjectRoot):path.resolve(codeRoot,identity.projectRelative||'.');ordinary(root);
  if(managed){const marker=path.join(root,'.project-identity.json');ordinary(marker);if(fs.existsSync(root)&&!fs.existsSync(marker)&&fs.readdirSync(root).length)throw Error('같은 이름의 기존 폴더를 보호하기 위해 저장 폴더 생성을 중단했습니다.');fs.mkdirSync(root,{recursive:true});if(!fs.existsSync(marker))fs.writeFileSync(marker,JSON.stringify({id:ID}),{flag:'wx'});}
  if(root!==codeRoot){const marker=path.join(root,'.project-identity.json');ordinary(marker);if(JSON.parse(fs.readFileSync(marker,'utf8')).id!==ID)throw Error('독립 저장 경로 식별자가 없습니다.');}
  return root;
}
module.exports={resolveProjectRoot};
