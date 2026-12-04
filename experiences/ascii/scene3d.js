// Source 3D : formes générées ou modèle .glb / .gltf importé, éclairé en blanc.
// La scène est rendue dans une texture hors écran, que le shader convertit en caractères.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export const FORMES = ["noeud", "tore", "facettes", "cubes"];

export function creerScene3D(renderer, canvas, versionThree) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100);
  camera.position.set(0, 0.4, 7);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x202028, 0.45));
  const cle = new THREE.DirectionalLight(0xffffff, 1.7);
  cle.position.set(3, 4, 5); scene.add(cle);
  const contre = new THREE.DirectionalLight(0xffffff, 0.9);
  contre.position.set(-4, -1, -3); scene.add(contre);

  const controles = new OrbitControls(camera, canvas);
  controles.enableDamping = true; controles.dampingFactor = 0.08;
  controles.enablePan = false; controles.minDistance = 2.5; controles.maxDistance = 16;

  const pivot = new THREE.Group();
  scene.add(pivot);
  const matiere = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.08 });
  let objet = null, melangeur = null, t = 0;
  const cible = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true });
  cible.texture.minFilter = THREE.LinearFilter;

  function vider() {
    if (!objet) return;
    pivot.remove(objet);
    objet.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material !== matiere) for (const m of [].concat(o.material)) m.dispose();
    });
    objet = null; melangeur = null;
  }

  function forme(nom) {
    vider();
    const g = new THREE.Group();
    if (nom === "noeud") g.add(new THREE.Mesh(new THREE.TorusKnotGeometry(1.05, 0.34, 240, 36, 2, 3), matiere));
    else if (nom === "tore") { const m = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.5, 48, 120), matiere); m.rotation.x = 1.1; g.add(m); }
    else if (nom === "facettes") g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), matiere));
    else if (nom === "cubes") {
      const geo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
      for (let i = 0; i < 18; i++) {
        const m = new THREE.Mesh(geo, matiere);
        const a = (i / 18) * Math.PI * 2, r = 1.05 + (i % 3) * 0.28;
        m.position.set(Math.cos(a) * r, Math.sin(a * 3) * 0.55, Math.sin(a) * r);
        m.rotation.set(a, a * 2, 0); m.userData.tourne = 0.6 + (i % 4) * 0.25;
        g.add(m);
      }
    }
    pivot.add(g); objet = g;
  }

  let chargeur = null;
  function obtenirChargeur() {
    if (chargeur) return chargeur;
    chargeur = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath(`https://cdn.jsdelivr.net/npm/three@${versionThree}/examples/jsm/libs/draco/gltf/`);
    chargeur.setDRACOLoader(draco);
    chargeur.setMeshoptDecoder(MeshoptDecoder);
    return chargeur;
  }

  // fichiers : un .glb seul, ou un .gltf avec ses .bin et textures déposés ensemble
  async function charger(fichiers) {
    const principal = fichiers.find((f) => /\.(glb|gltf)$/i.test(f.name));
    if (!principal) throw new Error("Aucun fichier .glb ou .gltf");
    const urls = new Map(fichiers.map((f) => [f.name, URL.createObjectURL(f)]));
    const gestion = new THREE.LoadingManager();
    gestion.setURLModifier((u) => {
      const nom = decodeURIComponent(u.split("/").pop().split("?")[0]);
      return urls.get(nom) || u;
    });
    const ch = obtenirChargeur();
    ch.manager = gestion;
    try {
      const gltf = await ch.loadAsync(urls.get(principal.name));
      vider();
      const racine = gltf.scene;
      // Centrer et mettre à l'échelle
      const boite = new THREE.Box3().setFromObject(racine);
      const taille = boite.getSize(new THREE.Vector3()).length() || 1;
      const centre = boite.getCenter(new THREE.Vector3());
      const g = new THREE.Group();
      racine.position.sub(centre);
      g.add(racine); g.scale.setScalar(3.6 / taille);
      pivot.add(g); objet = g;
      if (gltf.animations.length) {
        melangeur = new THREE.AnimationMixer(racine);
        for (const clip of gltf.animations) melangeur.clipAction(clip).play();
      }
      return principal.name;
    } finally {
      setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 4000);
    }
  }

  return {
    texture: cible.texture,
    forme,
    charger,
    actif: true,
    redimensionner(L, H) {
      // La conversion lit au plus quelques pixels par case : une demi-résolution suffit
      cible.setSize(Math.max(2, Math.round(L * 0.5)), Math.max(2, Math.round(H * 0.5)));
      camera.aspect = L / H;
      camera.fov = L < H ? 52 : 38;
      // Sur grand écran, l'objet se décale vers la gauche pour laisser la place au panneau
      if (L > 900) camera.setViewOffset(L, H, 150, 0, L, H); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },
    pas(dt, rotation) {
      t += dt;
      pivot.rotation.y += dt * rotation;
      pivot.rotation.x = Math.sin(t * 0.3) * 0.25 * Math.min(1, rotation);
      if (objet) objet.traverse((o) => { if (o.userData.tourne) { o.rotation.x += dt * o.userData.tourne; o.rotation.z += dt * o.userData.tourne * 0.6; } });
      if (melangeur) melangeur.update(dt);
      controles.update(dt);
    },
    rendre() {
      renderer.setRenderTarget(cible);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    },
    activerControles(oui) { controles.enabled = oui; },
  };
}
