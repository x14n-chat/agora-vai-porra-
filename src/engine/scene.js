import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createAtmosphere } from './atmosphere.js';
import { createGraphicsController } from './graphics-quality.js';
import { ColorGradePass } from './postfx.js';



export function createEngine(host){
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9ad8f7);scene.fog=new THREE.Fog(0x9ad8f7,118,325);
const camera=new THREE.PerspectiveCamera(60,1,.1,520);camera.position.set(0,4,8);camera.lookAt(0,1.5,0);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.06;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
host.append(renderer.domElement);
const isSoftwareGl=(()=>{
  try{
    const gl=renderer.getContext();
    const ext=gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu=String(gl?.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||'');
    return /SwiftShader|llvmpipe|softpipe/i.test(gpu);
  }catch{return false;}
})();
const hemisphere=new THREE.HemisphereLight(0xd5e9ff,0x576246,2.4);scene.add(hemisphere);
const light=new THREE.DirectionalLight(0xffedd4,2.7);light.position.set(15,25,12);light.castShadow=true;light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:2,far:105});scene.add(light);

light.shadow.bias = -0.00035;
light.shadow.normalBias = 0.04;
light.shadow.radius = 2.4;
const atmosphere=createAtmosphere(scene,camera,renderer,hemisphere,light);

// Composer com RT HDR.
const initW=Math.max(1,host.clientWidth||640);
const initH=Math.max(1,host.clientHeight||360);
const composerTarget=new THREE.WebGLRenderTarget(initW,initH,{
  type:THREE.HalfFloatType
});
const composer=new EffectComposer(renderer,composerTarget);
composer.addPass(new RenderPass(scene,camera));
// Bloom em metade da resolução: visual praticamente idêntico com ~4x menos custo de GPU.
const bloom=new UnrealBloomPass(new THREE.Vector2(Math.max(1,Math.floor((host.clientWidth||640)/2)),Math.max(1,Math.floor((host.clientHeight||360)/2))),.14,.26,1.32);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// Color grading por último (já sobre a imagem tonemapeada em sRGB).
const colorGrade=new ColorGradePass({atmosphere});
composer.addPass(colorGrade);

const graphics=createGraphicsController(renderer,composer,light,bloom,undefined,{colorGrade});
graphics.apply('balanced');
return {scene,camera,renderer,composer,bloom,atmosphere,graphics,sun:light,isSoftwareGl,postfx:{colorGrade}};
}
