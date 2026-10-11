import * as THREE from './vendor/three.module.js';
import {OBJLoader} from './vendor/OBJLoader.js';
import {STLLoader} from './vendor/STLLoader.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {OrbitControls} from './vendor/OrbitControls.js';
export async function showModel(container,item,url){
  if(item.size>50*1024*1024)throw new Error('3D 미리보기는 50 MiB 이하 파일을 지원합니다.');
  const response=await fetch(url);if(!response.ok)throw new Error('3D 파일을 읽을 수 없습니다.');
  const bytes=await response.arrayBuffer();let model;
  if(item.ext==='obj')model=new OBJLoader().parse(new TextDecoder().decode(bytes));
  else if(item.ext==='stl'){const geometry=new STLLoader().parse(bytes);model=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x9bafff,roughness:.6,side:THREE.DoubleSide}));}
  else{const loader=new GLTFLoader();const document=await new Promise((resolve,reject)=>loader.parse(bytes,'',resolve,reject));model=document.scene;}
  if(!container.isConnected)return()=>{};
  const scene=new THREE.Scene();scene.background=new THREE.Color('#202229');scene.add(new THREE.HemisphereLight(0xffffff,0x334455,2.5));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(3,4,5);scene.add(light);
  const box=new THREE.Box3().setFromObject(model);if(box.isEmpty())throw new Error('3D 파일에 표시할 도형이 없습니다.');
  const center=box.getCenter(new THREE.Vector3()),extent=box.getSize(new THREE.Vector3()).length();model.position.sub(center);scene.add(model);
  const camera=new THREE.PerspectiveCamera(45,1,.01,Math.max(extent*100,100));camera.position.set(extent*.9,extent*.6,extent*1.4);
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.domElement.id='model-canvas';container.replaceChildren(renderer.domElement);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.target.set(0,0,0);
  const resize=()=>{const width=Math.max(300,container.clientWidth),height=Math.max(300,container.clientHeight);renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();};resize();
  const observer=new ResizeObserver(resize);observer.observe(container);let frame,disposed=false;
  function draw(){if(disposed)return;controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(draw);}draw();
  return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();model.traverse(node=>{node.geometry?.dispose();if(node.material){for(const material of(Array.isArray(node.material)?node.material:[node.material])){for(const value of Object.values(material))if(value?.isTexture)value.dispose();material.dispose();}}});renderer.dispose();};
}
