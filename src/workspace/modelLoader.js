/**
 * modelLoader.js
 *
 * Loads GLTF/GLB anatomical 3D models with Meshopt compression support,
 * normalizes orientation, scale, origin, and PBR materials for studio lighting,
 * attaches verified clinical metadata & layer IDs to each sub-mesh, and
 * precomputes radial explosion vectors for Exploded Views.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { normalizeObjectToCanonicalBounds } from './transformations.js';
import { getStructureInfo, getModelLayers } from './anatomyData.js';

export const ANATOMICAL_MODELS = [
  {
    id: 'brain',
    name: 'Human Brain',
    system: 'Neurology',
    subtitle: 'Neuroanatomy · Cerebral Lobes, Cerebellum & Brainstem',
    description: '19-structure anatomical encephalon with selectable lobes, hippocampi, ventricular system, and brainstem.',
    url: './assets/models/brain.glb',
    license: 'CC BY 4.0 (BodyParts3D 4.0, DBCLS via OrganUI brain-3d)',
    initialRotation: [0, 0, 0],
    materialStyle: 'anatomical-tissue',
    targetSize: 2.15,
    accentSwatch: '#c48176',
    supportsExplode: true,
    explodeScale: 0.72,
  },
  {
    id: 'heart',
    name: 'Human Heart',
    system: 'Cardiovascular',
    subtitle: 'Cardiology · Chambers, Aortic Arch & Coronary Arteries',
    description: '11-part cardiac anatomy with selectable atria, ventricles, great vessels, and coronary arteries.',
    url: './assets/models/heart.glb',
    license: 'CC BY 4.0 (BodyParts3D 4.0, DBCLS via OrganUI heart-3d)',
    initialRotation: [0, 0, 0],
    materialStyle: 'anatomical-tissue',
    targetSize: 2.15,
    accentSwatch: '#a83c3c',
    supportsExplode: true,
    explodeScale: 0.68,
  },
  {
    id: 'lungs',
    name: 'Human Lungs',
    system: 'Respiratory',
    subtitle: 'Pulmonology · Bronchopulmonary Segments & Airways',
    description: '20-part pulmonary model with bilateral segments, trachea, and left/right bronchial trees.',
    url: './assets/models/lungs.glb',
    license: 'CC BY-SA 2.1 Japan (BodyParts3D 4.3, DBCLS via OrganUI lungs-3d)',
    initialRotation: [0, 0, 0],
    materialStyle: 'anatomical-tissue',
    targetSize: 2.25,
    accentSwatch: '#c78b7e',
    supportsExplode: true,
    explodeScale: 0.78,
  },
  {
    id: 'skull',
    name: 'Human Skull',
    system: 'Skeletal',
    subtitle: 'Osteology · Cranium & Facial Skeleton',
    description: 'High-resolution cranial and mandibular osteology; supports interactive cross-sectional slicing.',
    url: './assets/models/skull.glb',
    license: 'CC0 1.0 Public Domain (Khronos glTF Sample Assets / Vladimir Petkovic)',
    initialRotation: [0, 0, 0],
    materialStyle: 'cortical-bone',
    targetSize: 2.15,
    accentSwatch: '#d8cfc0',
    supportsExplode: false,
    explodeScale: 0,
  },
  {
    id: 'skeleton',
    name: 'Human Skeleton',
    system: 'Skeletal',
    subtitle: 'Systemic Osteology · Full 242-Bone Articulated Frame',
    description: 'Full human skeleton segmented into 242 individually pickable bones with regional layer controls.',
    url: './assets/models/skeleton.glb',
    license: 'CC BY-SA 2.1 Japan (BodyParts3D 3.0, DBCLS via OrganUI skeleton-3d)',
    initialRotation: [0, 0, 0],
    materialStyle: 'anatomical-bone',
    targetSize: 2.45,
    accentSwatch: '#cbb898',
    supportsExplode: true,
    explodeScale: 0.55,
  },
  {
    id: 'ribcage',
    name: 'Thoracic Ribcage',
    system: 'Skeletal',
    subtitle: 'Thoracic Cage · Costal Arches, Cartilages & Sternum',
    description: '25-part CT-segmented thoracic ribcage showing sternum, costal cartilages, and ribs 1–12.',
    url: './assets/models/ribcage.glb',
    license: 'CC BY 4.0 (CT Anatomy GLB / TotalSegmentator v2.0.1)',
    initialRotation: [0, 0, 0],
    materialStyle: 'anatomical-bone',
    targetSize: 2.25,
    accentSwatch: '#cfc8b8',
    supportsExplode: true,
    explodeScale: 0.72,
  },
];

export class ModelLoader {
  constructor() {
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.cache = new Map();
  }

  async loadModel(modelDescriptor) {
    if (!modelDescriptor || !modelDescriptor.url) {
      throw new Error('Invalid model descriptor: missing asset URL.');
    }

    if (this.cache.has(modelDescriptor.id)) {
      return this.cache.get(modelDescriptor.id);
    }

    const gltf = await new Promise((resolve, reject) => {
      this.loader.load(
        modelDescriptor.url,
        (loaded) => resolve(loaded),
        undefined,
        (err) => {
          const reason = err?.message || `Unable to fetch ${modelDescriptor.url}`;
          reject(new Error(`Failed to load ${modelDescriptor.name}: ${reason}`));
        }
      );
    });

    const root = gltf.scene || gltf.scenes?.[0];
    if (!root) {
      throw new Error(`Model file ${modelDescriptor.url} contains no 3D scene.`);
    }

    this._refineAnatomicalMaterials(root, modelDescriptor);

    if (Array.isArray(modelDescriptor.initialRotation)) {
      const [rx, ry, rz] = modelDescriptor.initialRotation;
      root.rotation.set(rx, ry, rz);
    }

    const normalized = normalizeObjectToCanonicalBounds(
      root,
      modelDescriptor.targetSize ?? 2.2
    );

    // Precompute per-mesh rest positions & radial explosion vectors in local parent space
    const partEntries = this._prepareInteractiveParts(normalized.wrapper, modelDescriptor);
    const meshStats = this._computeMeshStats(normalized.wrapper);

    const result = {
      descriptor: modelDescriptor,
      object3D: normalized.wrapper,
      minY: normalized.minY,
      finalSize: normalized.finalSize,
      stats: meshStats,
      parts: partEntries,
      layers: getModelLayers(modelDescriptor.id),
    };

    this.cache.set(modelDescriptor.id, result);
    return result;
  }

  _refineAnatomicalMaterials(root, descriptor) {
    root.traverse((node) => {
      if (!node.isMesh) return;

      node.castShadow = true;
      node.receiveShadow = true;

      if (node.geometry && !node.geometry.attributes.normal) {
        node.geometry.computeVertexNormals();
      }

      const rawName = node.name || node.parent?.name || descriptor.name;
      const info = getStructureInfo(descriptor.id, rawName);
      node.userData.structureInfo = info;
      node.userData.structureLabel = info.name;
      node.userData.layerId = info.layerId;

      if (descriptor.materialStyle === 'cortical-bone') {
        const prevMat = Array.isArray(node.material) ? node.material[0] : node.material;
        node.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#d8cdb9'),
          roughness: 0.5,
          metalness: 0.03,
          normalMap: prevMat?.normalMap ?? null,
          bumpMap: prevMat?.bumpMap ?? null,
          envMapIntensity: 0.78,
          side: THREE.DoubleSide,
        });
      } else if (node.material) {
        // Clone per-mesh material so hovering/selecting/flashing one anatomical structure
        // never alters sibling structures that share a source glTF material.
        const cloneOne = (mat) => {
          const cloned = mat.clone();
          if (cloned.isMeshStandardMaterial || cloned.isMeshPhysicalMaterial) {
            if (descriptor.materialStyle === 'anatomical-tissue') {
              cloned.roughness = Math.min(Math.max(cloned.roughness ?? 0.44, 0.34), 0.56);
              cloned.metalness = 0.02;
              cloned.envMapIntensity = 0.9;
            } else {
              cloned.roughness = Math.min(Math.max(cloned.roughness ?? 0.52, 0.42), 0.68);
              cloned.metalness = 0.03;
              cloned.envMapIntensity = 0.8;
            }
            cloned.side = THREE.DoubleSide;
          }
          return cloned;
        };

        node.material = Array.isArray(node.material)
          ? node.material.map(cloneOne)
          : cloneOne(node.material);
      }

      // Preserve base emissive values for clean highlight restoration
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      node.userData.baseEmissives = mats.map((m) => ({
        color: m?.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
        intensity: m?.emissiveIntensity ?? 0,
      }));
    });
  }

  /**
   * Computes each sub-mesh's centroid relative to the normalized specimen origin (0,0,0)
   * and converts the outward radial vector into the mesh's parent coordinate space
   * so exploded views separate cleanly regardless of glTF hierarchy scaling.
   */
  _prepareInteractiveParts(wrapper, descriptor) {
    wrapper.updateMatrixWorld(true);
    const parts = [];
    const box = new THREE.Box3();
    const worldCentroid = new THREE.Vector3();
    const invParent = new THREE.Matrix4();
    const originLocal = new THREE.Vector3();
    const targetLocal = new THREE.Vector3();

    let fallbackIndex = 0;
    wrapper.traverse((node) => {
      if (!node.isMesh) return;

      box.setFromObject(node);
      box.getCenter(worldCentroid);

      // Compute outward radial vector in wrapper world space
      const radialWorld = worldCentroid.clone();
      const dist = radialWorld.length();
      if (dist < 0.06) {
        // Central midline structures (e.g., third ventricle, sternum) separate gently along Y/Z
        const angle = (fallbackIndex++ * 2.1) % (Math.PI * 2);
        radialWorld.set(Math.cos(angle) * 0.25, 0.45, Math.sin(angle) * 0.35);
      } else {
        // Weight outward vector slightly by initial distance so outer lobes expand farther than inner cores
        const factor = Math.min(1.35, Math.max(0.55, dist * 1.1));
        radialWorld.normalize().multiplyScalar(factor);
      }

      // Express world-space offset as a vector in `node.parent` local space
      const explodeLocalVec = new THREE.Vector3();
      if (node.parent) {
        node.parent.updateMatrixWorld(true);
        invParent.copy(node.parent.matrixWorld).invert();
        originLocal.set(0, 0, 0).applyMatrix4(invParent);
        targetLocal.copy(radialWorld).applyMatrix4(invParent);
        explodeLocalVec.copy(targetLocal).sub(originLocal);
      } else {
        explodeLocalVec.copy(radialWorld);
      }

      const restPosition = node.position.clone();
      node.userData.restPosition = restPosition;
      node.userData.explodeVector = explodeLocalVec;

      parts.push({
        mesh: node,
        info: node.userData.structureInfo,
        layerId: node.userData.layerId,
        supportsExplode: Boolean(descriptor.supportsExplode),
      });
    });

    return parts;
  }

  _computeMeshStats(root) {
    let meshes = 0;
    let triangles = 0;
    root.traverse((node) => {
      if (node.isMesh && node.geometry) {
        meshes += 1;
        const index = node.geometry.index;
        const pos = node.geometry.attributes.position;
        if (index) {
          triangles += Math.floor(index.count / 3);
        } else if (pos) {
          triangles += Math.floor(pos.count / 3);
        }
      }
    });
    return { meshes, triangles };
  }

  dispose() {
    for (const entry of this.cache.values()) {
      entry.object3D.traverse((node) => {
        if (node.isMesh) {
          node.geometry?.dispose();
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((m) => m?.dispose?.());
        }
      });
    }
    this.cache.clear();
  }
}
