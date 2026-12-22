/**
 * scene.js
 *
 * Studio-grade Three.js WebGL 3D Medical Visualization Viewport with Interactive Anatomy:
 * - Perspective Projection Camera (38 deg studio FOV, smooth damped framing)
 * - Procedural Studio IBL Environment Map (PMREMGenerator + RoomEnvironment)
 * - Soft PCF Shadow Mapping with grounded Studio Contact Shadow Plane
 * - Explicit 4x4 Model Matrix application (modelPivot.matrixAutoUpdate = false)
 * - Clipping-aware 3D Raycaster picking (for both mouse pointer and gesture virtual cursor)
 * - Per-structure emissive highlighting (hover, selected, quiz correct/incorrect flash)
 * - Smooth Exploded View displacement along anatomical radial vectors
 * - Real-time WebGL Cross-Sectional Clipping Plane (Axial Y, Sagittal X, Coronal Z)
 * - Anatomical Layer Visibility & Single-Structure Isolation controls
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TransformState, clamp } from './transformations.js';

const CLIP_AXIS_NORMALS = {
  axial: new THREE.Vector3(0, -1, 0),
  sagittal: new THREE.Vector3(-1, 0, 0),
  coronal: new THREE.Vector3(0, 0, -1),
};

export class MedicalScene {
  constructor(container) {
    this.container = container;
    this.transform = new TransformState(1.0);
    this.activeModelGroup = null;
    this.activeDescriptor = null;
    this.activeParts = [];
    this.activeStats = { meshes: 0, triangles: 0 };

    this.isRunning = false;
    this.rafId = null;
    this.lastFrameTime = 0;
    this.fpsSmoothed = 60;
    this.theme = 'light';

    // Interactive Anatomy States
    this.targetExplode = 0;
    this.currentExplode = 0;
    this.layerVisibility = new Map();
    this.isolatedStructureId = null;

    // Cross-Sectional Slicing State
    this.clippingEnabled = false;
    this.clippingAxis = 'axial';
    this.clippingPosition = 0.0; // -1.35 .. +1.35
    this.clipPlane = new THREE.Plane(CLIP_AXIS_NORMALS.axial.clone(), 0);

    // Picking & Highlighting State
    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2(-2, -2);
    this.hoveredMesh = null;
    this.selectedMesh = null;
    this.flashMeshes = new Map(); // mesh -> { colorHex, intensity, expiresAt }
    this.lastPickTime = 0;

    this.onTransformReadout = null;
    this.onStructureHover = null;
    this.onStructureSelect = null;

    this._initRenderer();
    this._initSceneAndCamera();
    this._initEnvironmentAndLighting();
    this._initGroundShadowAndHelpers();
    this._bindEvents();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;

    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.renderer.setSize(width, height, false);
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);
  }

  _initSceneAndCamera() {
    this.scene = new THREE.Scene();

    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    this.camera.position.set(0, 0.08, 4.95);
    this.camera.lookAt(0, 0, 0);

    // Pivot node driven explicitly by 4x4 composite Model Matrix M = T * R * S
    this.modelPivot = new THREE.Group();
    this.modelPivot.name = 'AnatomicalModelPivot';
    this.modelPivot.matrixAutoUpdate = false;
    this.scene.add(this.modelPivot);
  }

  _initEnvironmentAndLighting() {
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTex = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.52;

    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 0.68);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fffcf7', 1.38);
    this.keyLight.position.set(2.2, 5.4, 3.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 14.0;
    this.keyLight.shadow.camera.left = -2.4;
    this.keyLight.shadow.camera.right = 2.4;
    this.keyLight.shadow.camera.top = 2.4;
    this.keyLight.shadow.camera.bottom = -2.4;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 7;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight('#dbeafe', 0.5);
    this.fillLight.position.set(-4.0, 1.4, 2.5);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#f1f5f9', 0.52);
    this.rimLight.position.set(-0.6, 2.6, -4.4);
    this.scene.add(this.rimLight);
  }

  _initGroundShadowAndHelpers() {
    const shadowGeo = new THREE.PlaneGeometry(8, 8);
    this.shadowMat = new THREE.ShadowMaterial({ opacity: 0.095 });
    this.shadowPlane = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.shadowPlane.rotation.x = -Math.PI / 2;
    this.shadowPlane.position.y = -1.32;
    this.shadowPlane.receiveShadow = true;
    this.scene.add(this.shadowPlane);

    // Subtle visual indicator frame for the active Cross-Sectional Clipping Plane
    const planeGeo = new THREE.PlaneGeometry(2.7, 2.7);
    const edgesGeo = new THREE.EdgesGeometry(planeGeo);
    planeGeo.dispose();
    this.clipHelper = new THREE.LineSegments(
      edgesGeo,
      new THREE.LineBasicMaterial({
        color: '#0f766e',
        transparent: true,
        opacity: 0.48,
      })
    );
    this.clipHelper.visible = false;
    this.scene.add(this.clipHelper);

    // Optional Developer Coordinate Axes & Grid
    this.helpersGroup = new THREE.Group();
    this.helpersGroup.visible = false;
    this.axesHelper = new THREE.AxesHelper(1.55);
    this.gridHelper = new THREE.GridHelper(4.4, 16, '#94a3b8', '#d5dce6');
    this.gridHelper.position.y = -1.31;
    this.helpersGroup.add(this.axesHelper);
    this.helpersGroup.add(this.gridHelper);
    this.scene.add(this.helpersGroup);
  }

  _bindEvents() {
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);

    let downX = 0;
    let downY = 0;

    this._onPointerDown = (e) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    this._onPointerUp = (e) => {
      if (e.button !== 0) return;
      // Treat click without drag (< 5px movement) as anatomical structure selection
      if (Math.hypot(e.clientX - downX, e.clientY - downY) < 5) {
        this.selectAtScreenPoint(e.clientX, e.clientY);
      }
    };

    this._onPointerMove = (e) => {
      const now = performance.now();
      if (now - this.lastPickTime < 45) return;
      this.lastPickTime = now;
      this.hoverAtScreenPoint(e.clientX, e.clientY);
    };

    this._onPointerLeave = () => {
      this._setHoveredMesh(null);
    };

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('pointermove', this._onPointerMove);
    dom.addEventListener('pointerleave', this._onPointerLeave);
  }

  setTheme(theme) {
    this.theme = theme === 'dark' ? 'dark' : 'light';
    const groundY = this.gridHelper ? this.gridHelper.position.y : -1.31;

    if (this.gridHelper) {
      this.helpersGroup.remove(this.gridHelper);
      this.gridHelper.geometry?.dispose?.();
      this.gridHelper.material?.dispose?.();
    }
    this.gridHelper =
      this.theme === 'light'
        ? new THREE.GridHelper(4.4, 16, '#94a3b8', '#d5dce6')
        : new THREE.GridHelper(4.4, 16, '#475569', '#252b34');
    this.gridHelper.position.y = groundY;
    this.helpersGroup.add(this.gridHelper);

    if (this.clipHelper?.material) {
      this.clipHelper.material.color.set(this.theme === 'light' ? '#0f766e' : '#14b8a6');
    }

    if (this.theme === 'light') {
      this.renderer.toneMappingExposure = 1.0;
      this.scene.environmentIntensity = 0.52;
      this.hemiLight.color.set('#ffffff');
      this.hemiLight.groundColor.set('#cbd5e1');
      this.hemiLight.intensity = 0.68;
      this.keyLight.intensity = 1.38;
      this.fillLight.intensity = 0.5;
      this.rimLight.intensity = 0.52;
      this.shadowMat.opacity = 0.095;
    } else {
      this.renderer.toneMappingExposure = 1.08;
      this.scene.environmentIntensity = 0.48;
      this.hemiLight.color.set('#e2e8f0');
      this.hemiLight.groundColor.set('#1e242d');
      this.hemiLight.intensity = 0.62;
      this.keyLight.intensity = 1.55;
      this.fillLight.intensity = 0.65;
      this.rimLight.intensity = 0.88;
      this.shadowMat.opacity = 0.25;
    }
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  setHelpersVisible(visible) {
    this.helpersGroup.visible = Boolean(visible);
  }

  /**
   * Swaps the active anatomical specimen and resets explosion, layers, selection, and slicing.
   */
  setModel(loadedModel) {
    // Restore previous model's highlights & explode state before detaching
    this._clearSelectionAndHover();
    this._applyExplodeToParts(0);

    while (this.modelPivot.children.length > 0) {
      this.modelPivot.remove(this.modelPivot.children[0]);
    }

    this.activeModelGroup = loadedModel.object3D;
    this.activeDescriptor = loadedModel.descriptor;
    this.activeParts = loadedModel.parts || [];
    this.activeStats = loadedModel.stats || { meshes: 0, triangles: 0 };

    // Reset layers to all-visible
    this.layerVisibility.clear();
    this.isolatedStructureId = null;
    (loadedModel.layers || []).forEach((layer) => {
      this.layerVisibility.set(layer.id, true);
    });
    this.activeParts.forEach((p) => {
      p.mesh.visible = true;
    });

    this.targetExplode = 0;
    this.currentExplode = 0;
    this._applyExplodeToParts(0);
    this._syncClippingToMaterials();

    this.modelPivot.add(this.activeModelGroup);

    const minY = typeof loadedModel.minY === 'number' ? loadedModel.minY : -1.1;
    const groundY = Math.min(-1.05, minY - 0.14);
    this.shadowPlane.position.y = groundY;
    this.gridHelper.position.y = groundY + 0.01;

    this.transform.triggerEntranceTransition();
    this._applyTransformStep(1 / 60);
  }

  // --- Interactive Anatomy: Raycasting & Highlighting ---

  /**
   * Raycasts from screen pixel coordinates (supports both mouse and gesture virtual cursor).
   * Automatically ignores hidden layers and geometry clipped away by the Cross-Section plane.
   * When `withTolerance` is true (touchless cursor), probes a compact 8px radial ring if the
   * center pixel misses, making thin structures (coronary arteries, bronchi) effortless to pick.
   */
  pickAtScreenPoint(clientX, clientY, withTolerance = false) {
    const direct = this._pickExactPixel(clientX, clientY);
    if (direct || !withTolerance) return direct;

    const offsets = [
      [7, 0],
      [-7, 0],
      [0, 7],
      [0, -7],
      [5, 5],
      [-5, -5],
    ];
    for (const [ox, oy] of offsets) {
      const hit = this._pickExactPixel(clientX + ox, clientY + oy);
      if (hit) return hit;
    }
    return null;
  }

  _pickExactPixel(clientX, clientY) {
    if (!this.activeModelGroup) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Fast broad-phase bounding sphere rejection skips 230k+ triangle tests when pointing at empty background
    if (!this._pickSphere) this._pickSphere = new THREE.Sphere();
    this._pickSphere.center.set(
      this.transform.current.panX,
      this.transform.current.panY,
      this.transform.current.panZ
    );
    const explodePad = 1 + this.currentExplode * (this.activeDescriptor?.explodeScale ?? 0.65);
    this._pickSphere.radius = 1.65 * this.transform.current.scale * explodePad;
    if (!this.raycaster.ray.intersectsSphere(this._pickSphere)) {
      return null;
    }

    const visibleMeshes = this.activeParts
      .filter((p) => p.mesh.visible)
      .map((p) => p.mesh);

    if (visibleMeshes.length === 0) return null;

    const hits = this.raycaster.intersectObjects(visibleMeshes, false);
    for (const hit of hits) {
      if (!hit.object?.isMesh) continue;
      // Ignore intersections on the clipped-away side of the active cross-section plane
      if (this.clippingEnabled && this.clipPlane.distanceToPoint(hit.point) < -0.002) {
        continue;
      }
      return hit.object;
    }
    return null;
  }

  hoverAtScreenPoint(clientX, clientY, withTolerance = false) {
    const mesh = this.pickAtScreenPoint(clientX, clientY, withTolerance);
    this._setHoveredMesh(mesh);
    return mesh ? mesh.userData.structureInfo : null;
  }

  clearHover() {
    this._setHoveredMesh(null);
  }

  selectAtScreenPoint(clientX, clientY, withTolerance = false) {
    const mesh = this.pickAtScreenPoint(clientX, clientY, withTolerance);
    if (!mesh) return null;
    this.setSelectedMesh(mesh);
    const info = mesh.userData.structureInfo || null;
    if (info && this.onStructureSelect) {
      this.onStructureSelect(info, mesh);
    }
    return info;
  }

  selectStructureById(structureId) {
    const found = this.activeParts.find((p) => p.info?.id === structureId && p.mesh.visible);
    if (!found) return null;
    this.setSelectedMesh(found.mesh);
    return found.info;
  }

  clearSelection() {
    this.setSelectedMesh(null);
  }

  _setHoveredMesh(mesh) {
    if (this.hoveredMesh === mesh) return;
    const prev = this.hoveredMesh;
    this.hoveredMesh = mesh;
    if (prev) this._refreshMeshHighlight(prev);
    if (mesh) this._refreshMeshHighlight(mesh);

    const label = mesh?.userData?.structureInfo?.name || '';
    this.onStructureHover?.(label, mesh?.userData?.structureInfo || null);
  }

  setSelectedMesh(mesh) {
    if (this.selectedMesh === mesh) return;
    const prev = this.selectedMesh;
    this.selectedMesh = mesh;
    if (prev) this._refreshMeshHighlight(prev);
    if (mesh) this._refreshMeshHighlight(mesh);
  }

  /**
   * Flashes one or more anatomical structures (by node ID) with emerald/crimson feedback
   * for Anatomy Quiz answers.
   */
  flashStructuresByIds(ids, colorHex = '#16a34a', durationMs = 1500) {
    const idSet = new Set(ids);
    const expiresAt = performance.now() + durationMs;
    this.activeParts.forEach((p) => {
      if (idSet.has(p.info?.id)) {
        this.flashMeshes.set(p.mesh, { colorHex, intensity: 0.72, expiresAt });
        this._refreshMeshHighlight(p.mesh);
      }
    });
  }

  _refreshMeshHighlight(mesh) {
    if (!mesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const bases = mesh.userData.baseEmissives || [];
    const flash = this.flashMeshes.get(mesh);

    mats.forEach((mat, idx) => {
      if (!mat?.emissive) return;
      const base = bases[idx] || { color: new THREE.Color(0x000000), intensity: 0 };

      if (flash && performance.now() < flash.expiresAt) {
        mat.emissive.set(flash.colorHex);
        mat.emissiveIntensity = flash.intensity;
      } else if (mesh === this.selectedMesh) {
        mat.emissive.set(this.theme === 'dark' ? '#14b8a6' : '#0f766e');
        mat.emissiveIntensity = 0.52;
      } else if (mesh === this.hoveredMesh) {
        mat.emissive.set(this.theme === 'dark' ? '#2dd4bf' : '#0f766e');
        mat.emissiveIntensity = 0.28;
      } else {
        mat.emissive.copy(base.color);
        mat.emissiveIntensity = base.intensity;
      }
    });
  }

  _clearSelectionAndHover() {
    this.flashMeshes.clear();
    const prevHover = this.hoveredMesh;
    const prevSelect = this.selectedMesh;
    this.hoveredMesh = null;
    this.selectedMesh = null;
    if (prevHover) this._refreshMeshHighlight(prevHover);
    if (prevSelect) this._refreshMeshHighlight(prevSelect);
    this.onStructureHover?.('', null);
  }

  // --- Exploded Views ---

  setExplodeAmount(amount) {
    if (!this.activeDescriptor?.supportsExplode) {
      this.targetExplode = 0;
      return;
    }
    this.targetExplode = clamp(Number(amount) || 0, 0, 1);
  }

  _applyExplodeToParts(amount) {
    const scale = this.activeDescriptor?.explodeScale ?? 0.65;
    for (const part of this.activeParts) {
      const rest = part.mesh.userData.restPosition;
      const vec = part.mesh.userData.explodeVector;
      if (rest && vec) {
        part.mesh.position.copy(rest).addScaledVector(vec, amount * scale);
      }
    }
  }

  // --- Adjustable Cross-Sectional Clipping Plane ---

  setClipping({ enabled, axis, position }) {
    if (enabled !== undefined) this.clippingEnabled = Boolean(enabled);
    if (axis && CLIP_AXIS_NORMALS[axis]) this.clippingAxis = axis;
    if (position !== undefined) this.clippingPosition = clamp(Number(position) || 0, -1.35, 1.35);

    const normal = CLIP_AXIS_NORMALS[this.clippingAxis];
    this.clipPlane.normal.copy(normal);
    this.clipPlane.constant = this.clippingPosition;

    this._updateClipHelperPose();
    this._syncClippingToMaterials();
  }

  _updateClipHelperPose() {
    if (!this.clipHelper) return;
    this.clipHelper.visible = this.clippingEnabled;
    if (!this.clippingEnabled) return;

    this.clipHelper.rotation.set(0, 0, 0);
    this.clipHelper.position.set(0, 0, 0);

    if (this.clippingAxis === 'axial') {
      this.clipHelper.rotation.x = Math.PI / 2;
      this.clipHelper.position.y = this.clippingPosition;
    } else if (this.clippingAxis === 'sagittal') {
      this.clipHelper.rotation.y = Math.PI / 2;
      this.clipHelper.position.x = this.clippingPosition;
    } else {
      this.clipHelper.position.z = this.clippingPosition;
    }
  }

  _syncClippingToMaterials() {
    const planes = this.clippingEnabled ? [this.clipPlane] : [];
    for (const part of this.activeParts) {
      const mats = Array.isArray(part.mesh.material)
        ? part.mesh.material
        : [part.mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        m.clippingPlanes = planes;
        m.clipShadows = true;
      });
    }
  }

  // --- Anatomical Layer Visibility & Isolation ---

  setLayerVisibility(layerId, visible) {
    this.layerVisibility.set(layerId, Boolean(visible));
    this.isolatedStructureId = null;
    this._applyVisibilityRules();
  }

  toggleIsolateStructure(structureId) {
    if (!structureId || this.activeParts.length <= 1) return false;
    this.isolatedStructureId = this.isolatedStructureId === structureId ? null : structureId;
    this._applyVisibilityRules();
    return this.isolatedStructureId !== null;
  }

  showAllLayers() {
    this.isolatedStructureId = null;
    for (const key of this.layerVisibility.keys()) {
      this.layerVisibility.set(key, true);
    }
    this._applyVisibilityRules();
  }

  _applyVisibilityRules() {
    for (const part of this.activeParts) {
      if (this.isolatedStructureId) {
        part.mesh.visible = part.info?.id === this.isolatedStructureId;
      } else {
        part.mesh.visible = this.layerVisibility.get(part.layerId) !== false;
      }
      if (!part.mesh.visible) {
        if (this.hoveredMesh === part.mesh) this._setHoveredMesh(null);
        if (this.selectedMesh === part.mesh) this.setSelectedMesh(null);
      }
    }
  }

  // --- Camera / Transform Controls ---

  rotateBy(deltaYaw, deltaPitch) {
    this.transform.rotateBy(deltaYaw, deltaPitch);
  }

  panBy(deltaX, deltaY) {
    this.transform.panBy(deltaX, deltaY);
  }

  zoomByFactor(factorDelta) {
    this.transform.zoomByFactor(factorDelta);
  }

  setPresetView(viewName) {
    return this.transform.setPresetView(viewName);
  }

  resetView() {
    this.transform.reset(false);
    this.setExplodeAmount(0);
    this.setClipping({ enabled: false, position: 0 });
    this.showAllLayers();
  }

  _applyTransformStep(dt) {
    const modelMatrix = this.transform.step(dt);
    this.modelPivot.matrix.copy(modelMatrix);
    this.modelPivot.matrixWorldNeedsUpdate = true;

    // Smoothly interpolate Exploded View expansion
    if (Math.abs(this.targetExplode - this.currentExplode) > 0.001) {
      const alpha = 1 - Math.pow(1 - 0.16, clamp(dt, 0.001, 0.1) * 60);
      this.currentExplode += (this.targetExplode - this.currentExplode) * alpha;
      this._applyExplodeToParts(this.currentExplode);
    }

    // Expire temporary Quiz feedback flashes cleanly
    if (this.flashMeshes.size > 0) {
      const now = performance.now();
      for (const [mesh, flash] of this.flashMeshes.entries()) {
        if (now >= flash.expiresAt) {
          this.flashMeshes.delete(mesh);
          this._refreshMeshHighlight(mesh);
        }
      }
    }
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastFrameTime = performance.now();

    const loop = (now) => {
      if (!this.isRunning) return;
      this.rafId = requestAnimationFrame(loop);

      const dt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      if (dt > 0.001 && dt < 0.25) {
        this.fpsSmoothed = this.fpsSmoothed * 0.9 + (1 / dt) * 0.1;
      }

      this._applyTransformStep(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.onTransformReadout) {
        this.onTransformReadout({
          ...this.transform.getReadout(),
          fps: Math.round(this.fpsSmoothed),
          stats: this.activeStats,
        });
      }
    };

    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.isRunning = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getCanvas() {
    return this.renderer.domElement;
  }

  dispose() {
    this.stop();
    this.resizeObserver?.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this._onPointerDown);
    dom.removeEventListener('pointerup', this._onPointerUp);
    dom.removeEventListener('pointermove', this._onPointerMove);
    dom.removeEventListener('pointerleave', this._onPointerLeave);
    this.pmremGenerator?.dispose();
    this.renderer.dispose();
  }
}
