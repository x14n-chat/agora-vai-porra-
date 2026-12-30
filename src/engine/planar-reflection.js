import * as THREE from 'three';

// Reflexo planar em um plano horizontal y = planeY.
// Renderiza a cena com uma câmera espelhada (clipping oblíquo, como o Reflector do three)
// num render target HDR; o shader da água amostra o resultado com textureMatrix.
export function createPlanarReflection({ planeY = 0, scale = 0.5 } = {}) {
  const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter
  });
  renderTarget.texture.generateMipmaps = false;

  const virtualCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const normal = new THREE.Vector3(0, 1, 0);
  const planePoint = new THREE.Vector3(0, planeY, 0);
  const cameraWorldPosition = new THREE.Vector3();
  const rotationMatrix = new THREE.Matrix4();
  const lookAtPosition = new THREE.Vector3();
  const view = new THREE.Vector3();
  const target = new THREE.Vector3();
  const reflectorPlane = new THREE.Plane();
  const clipPlane = new THREE.Vector4();
  const q = new THREE.Vector4();

  const hidden = new Set();
  let enabled = true;
  let viewportW = 0;
  let viewportH = 0;
  let currentScale = scale;

  function setViewportSize(w, h) {
    if (w === viewportW && h === viewportH) return;
    viewportW = w;
    viewportH = h;
    renderTarget.setSize(Math.max(1, Math.floor(w * currentScale)), Math.max(1, Math.floor(h * currentScale)));
  }

  function render(renderer, scene, camera) {
    if (!enabled || viewportW === 0 || viewportH === 0) return false;
    camera.updateMatrixWorld();
    cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    view.subVectors(planePoint, cameraWorldPosition);
    if (view.dot(normal) > 0) return false; // câmera abaixo do plano

    view.reflect(normal).negate().add(planePoint);
    rotationMatrix.extractRotation(camera.matrixWorld);
    lookAtPosition.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPosition);
    target.subVectors(planePoint, lookAtPosition).reflect(normal).negate().add(planePoint);

    virtualCamera.position.copy(view);
    virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(normal);
    virtualCamera.lookAt(target);
    virtualCamera.near = camera.near;
    virtualCamera.far = camera.far;
    virtualCamera.updateMatrixWorld();
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix);
    virtualCamera.projectionMatrixInverse.copy(virtualCamera.projectionMatrix).invert();

    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    // Near plane oblíquo para cortar tudo que está abaixo da água.
    reflectorPlane.setFromNormalAndCoplanarPoint(normal, planePoint);
    reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
    clipPlane.set(reflectorPlane.normal.x, reflectorPlane.normal.y, reflectorPlane.normal.z, reflectorPlane.constant);

    const pm = virtualCamera.projectionMatrix;
    q.x = (Math.sign(clipPlane.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(clipPlane.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
    pm.elements[2] = clipPlane.x;
    pm.elements[6] = clipPlane.y;
    pm.elements[10] = clipPlane.z + 1.0;
    pm.elements[14] = clipPlane.w;

    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;

    const restore = [];
    for (const obj of hidden) {
      if (obj.visible) {
        obj.visible = false;
        restore.push(obj);
      }
    }

    renderer.setRenderTarget(renderTarget);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(prevTarget);

    for (const obj of restore) obj.visible = true;
    renderer.xr.enabled = prevXr;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    return true;
  }

  return {
    texture: renderTarget.texture,
    textureMatrix,
    render,
    setViewportSize,
    setScale(s) {
      const next = Math.max(0.1, s);
      if (Math.abs(next - currentScale) < 0.001) return;
      currentScale = next;
      const w = viewportW;
      const h = viewportH;
      viewportW = 0;
      viewportH = 0;
      setViewportSize(w, h);
    },
    setEnabled(v) {
      enabled = !!v;
    },
    get enabled() {
      return enabled;
    },
    get scale() {
      return currentScale;
    },
    hide(obj) {
      hidden.add(obj);
    },
    dispose() {
      renderTarget.dispose();
    }
  };
}
