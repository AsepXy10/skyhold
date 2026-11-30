// The world around the blocks: renderer, bright-day sky, sun, drifting voxel clouds, the
// island mesh, six glowing shards, the beacon, the mining highlight, cracks and falling debris.

import { BLOCKS, CRUMBLE, WORLD } from './config.js';
import { buildIslandGeometry } from './mesher.js';
import { createRandom } from './random.js';
import { createBlockAtlas, createGlowTexture } from './textures.js';

function box(width, height, depth, color) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createStage(canvas, seed = 1) {
  const rng = createRandom(seed * 97 + 23);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4e6fb, 85, 250);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 900);
  camera.position.set(36, 30, 38);

  const atlas = createBlockAtlas();
  const glowTexture = createGlowTexture();

  // A block-sized decal with three increasingly broken fissure patterns. The canvas alpha keeps
  // the block's own texture visible while the dark cracks and their hot rim read at a distance.
  const crackTintGeometry = new THREE.BoxGeometry(1.012, 1.012, 1.012);
  const CRACK_PATHS = [
    [[8, 120], [34, 92], [29, 62], [56, 41], [48, 8]],
    [[94, 4], [82, 36], [99, 61], [76, 82], [88, 123]],
    [[9, 18], [31, 29], [39, 13], [58, 20]],
    [[122, 72], [98, 79], [83, 101], [88, 122]],
    [[34, 92], [18, 69], [37, 55], [30, 33]],
    [[56, 41], [77, 55], [68, 74], [84, 91]],
  ];
  const makeCrackTexture = (stage) => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const count = [2, 4, CRACK_PATHS.length][stage];
    for (let i = 0; i < count; i += 1) {
      const path = CRACK_PATHS[i];
      context.beginPath();
      context.moveTo(path[0][0], path[0][1]);
      for (let j = 1; j < path.length; j += 1) context.lineTo(path[j][0], path[j][1]);
      context.strokeStyle = 'rgba(255, 104, 20, 0.78)';
      context.lineWidth = 18;
      context.stroke();
      context.strokeStyle = 'rgba(26, 12, 4, 1)';
      context.lineWidth = 8;
      context.stroke();
      context.strokeStyle = 'rgba(255, 226, 150, 0.95)';
      context.lineWidth = 2.8;
      context.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;
    return texture;
  };
  const crackTextures = [0, 1, 2].map(makeCrackTexture);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(440, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3b8fd4) },
        bottomColor: { value: new THREE.Color(0xd9f2ff) },
      },
      vertexShader: `
        varying vec3 vPosition;
        void main() {
          vPosition = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vPosition;
        void main() {
          float h = normalize(vPosition).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, smoothstep(-0.08, 0.62, h)), 1.0);
        }
      `,
    }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  const sun = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xfff0b8,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.95,
    }),
  );
  sun.position.set(-135, 108, -158);
  sun.scale.set(62, 62, 1);
  scene.add(sun);
  const sunCore = sun.clone();
  sunCore.material = sun.material.clone();
  sunCore.material.opacity = 0.8;
  sunCore.scale.set(24, 24, 1);
  scene.add(sunCore);

  const hemisphere = new THREE.HemisphereLight(0xd6ecff, 0x53633f, 0.8);
  scene.add(hemisphere);
  const sunlight = new THREE.DirectionalLight(0xfff1cf, 1.0);
  sunlight.position.set(38, 58, 24);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  sunlight.shadow.camera.left = -46;
  sunlight.shadow.camera.right = 46;
  sunlight.shadow.camera.top = 46;
  sunlight.shadow.camera.bottom = -46;
  sunlight.shadow.camera.near = 1;
  sunlight.shadow.camera.far = 180;
  sunlight.shadow.bias = -0.0004;
  sunlight.shadow.normalBias = 0.04;
  scene.add(sunlight);
  sunlight.target.position.set(0, 12, 0);
  scene.add(sunlight.target);

  const cloudMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.86 });
  const clouds = new THREE.Group();
  const cloudSpots = [];
  for (let i = 0; i < 10; i += 1) {
    const cluster = new THREE.Group();
    const pieces = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < pieces; p += 1) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.5 + rng() * 5, 1.1 + rng() * 1.5, 3 + rng() * 4),
        cloudMaterial,
      );
      mesh.position.set((rng() - 0.5) * 8, (rng() - 0.5) * 1.6, (rng() - 0.5) * 6);
      cluster.add(mesh);
    }
    const angle = (i / 10) * Math.PI * 2 + rng() * 0.4;
    const distance = 58 + rng() * 94;
    cluster.position.set(Math.cos(angle) * distance, 24 + rng() * 30, Math.sin(angle) * distance);
    cluster.userData.speed = 0.3 + rng() * 0.55;
    clouds.add(cluster);
    cloudSpots.push(cluster);
  }
  scene.add(clouds);

  // Two far-off fragments of sky island make the horizon feel inhabited.
  function distantIsland(x, y, z, scale) {
    const group = new THREE.Group();
    const cap = box(11 * scale, 1.2 * scale, 8 * scale, 0x6cae4e);
    cap.position.y = 0;
    group.add(cap);
    const under = box(9 * scale, 4 * scale, 6.5 * scale, 0x7a6f62);
    under.position.y = -2.4 * scale;
    group.add(under);
    const tip = box(5 * scale, 3 * scale, 4 * scale, 0x5e5750);
    tip.position.y = -5.3 * scale;
    group.add(tip);
    for (let i = 0; i < 3; i += 1) {
      const rock = box((1 + rng() * 2) * scale, (1 + rng() * 2) * scale, (1 + rng() * 2) * scale, 0x655d55);
      rock.position.set((rng() - 0.5) * 12 * scale, -7 * scale - rng() * 3 * scale, (rng() - 0.5) * 8 * scale);
      group.add(rock);
    }
    const tree = new THREE.Group();
    const trunk = box(0.7 * scale, 3.4 * scale, 0.7 * scale, 0x6b4a2d);
    trunk.position.y = 1.8 * scale;
    tree.add(trunk);
    const crown = box(4.4 * scale, 3.4 * scale, 4.4 * scale, 0x3e8a45);
    crown.position.y = 4.6 * scale;
    tree.add(crown);
    tree.position.set(-2 * scale, 0.4 * scale, 0);
    group.add(tree);
    group.position.set(x, y, z);
    return group;
  }
  scene.add(distantIsland(-82, 8, -64, 1.2));
  scene.add(distantIsland(96, 20, -88, 0.9));
  scene.add(distantIsland(70, -4, 92, 0.7));

  const island = new THREE.Group();
  scene.add(island);
  const solidMaterial = new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true });
  const waterMaterial = new THREE.MeshLambertMaterial({
    map: atlas.texture,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  let solidMesh = null;
  let waterMesh = null;
  let activeWorld = null;

  const shards = [];
  const shardGroup = new THREE.Group();
  scene.add(shardGroup);
  let beacon = null;
  let beaconActive = false;

  const highlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
  );
  highlight.visible = false;
  scene.add(highlight);

  const crackMeshes = new Map();
  const debris = [];
  const flashes = [];
  const puffs = [];
  const flashGeometry = new THREE.BoxGeometry(1.08, 1.08, 1.08);
  const puffFade = 0.55;
  const shardGeometry = new THREE.OctahedronGeometry(0.46, 0);
  const shardInnerGeometry = new THREE.OctahedronGeometry(0.23, 0);
  const ringGeometry = new THREE.TorusGeometry(0.82, 0.04, 6, 28);
  const shardBeamGeometry = new THREE.CylinderGeometry(0.035, 0.1, 7, 8, 1, true);
  const shardBeamMaterial = new THREE.MeshBasicMaterial({
    color: 0x7fe8ff,
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  function disposeGroup(group) {
    const keep = new Set([shardGeometry, shardInnerGeometry, ringGeometry, shardBeamGeometry, shardBeamMaterial, atlas.texture, glowTexture]);
    group.traverse((child) => {
      if (child.geometry && !keep.has(child.geometry)) child.geometry.dispose();
      if (child.material) {
        if (child.material.map && !keep.has(child.material.map)) child.material.map.dispose();
        if (!keep.has(child.material)) child.material.dispose();
      }
    });
    group.clear();
  }

  function buildShards(world) {
    disposeGroup(shardGroup);
    shards.length = 0;
    world.shards.forEach((shard, index) => {
      const group = new THREE.Group();
      const crystal = new THREE.Mesh(
        shardGeometry,
        new THREE.MeshStandardMaterial({
          color: 0x9af4ff,
          emissive: 0x1c9fbe,
          emissiveIntensity: 1.25,
          roughness: 0.18,
          metalness: 0.15,
          transparent: true,
          opacity: 0.94,
        }),
      );
      crystal.scale.set(1.25, 2.05, 1.25);
      crystal.castShadow = true;
      group.add(crystal);
      const inner = new THREE.Mesh(
        shardInnerGeometry,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
      );
      inner.scale.set(1.25, 2.15, 1.25);
      group.add(inner);
      const beam = new THREE.Mesh(shardBeamGeometry, shardBeamMaterial);
      beam.position.y = 3;
      group.add(beam);
      const ring = new THREE.Mesh(
        ringGeometry,
        new THREE.MeshBasicMaterial({ color: 0x9af4ff, transparent: true, opacity: 0.8 }),
      );
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: 0x7fe8ff,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.75,
        }),
      );
      glow.scale.set(4.6, 4.6, 1);
      group.add(glow);
      group.position.set(shard.x, shard.y, shard.z);
      group.userData = {
        index,
        baseY: shard.y,
        phase: index * 1.31,
        collected: false,
        crystal,
        inner,
        ring,
        beam,
        glow,
      };
      shardGroup.add(group);
      shards.push(group);
    });
  }

  function buildBeacon(world) {
    if (beacon) {
      scene.remove(beacon);
      disposeGroup(beacon);
    }
    const group = new THREE.Group();
    const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x8b9099, roughness: 0.9, metalness: 0.05 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 0.55, 8), baseMaterial);
    base.position.y = 0.28;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 0.35, 8), baseMaterial);
    step.position.y = 0.73;
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
    for (let i = 0; i < 4; i += 1) {
      const pillar = box(0.22, 0.8, 0.22, 0x9aa0a8);
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      pillar.position.set(Math.cos(angle) * 1.05, 1.1, Math.sin(angle) * 1.05);
      group.add(pillar);
    }
    const obeliskMaterial = new THREE.MeshStandardMaterial({
      color: 0x8fefff,
      emissive: 0x1b91ad,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.95,
    });
    const obelisk = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), obeliskMaterial);
    obelisk.scale.set(1, 2.1, 1);
    obelisk.position.y = 3.2;
    obelisk.castShadow = true;
    group.add(obelisk);
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x8fefff, transparent: true, opacity: 0.8 });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.045, 6, 36), ringMaterial);
    ringA.rotation.x = Math.PI / 2;
    ringA.position.y = 2.1;
    group.add(ringA);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.03, 6, 40), ringMaterial.clone());
    ringB.rotation.x = Math.PI / 2;
    ringB.position.y = 3.9;
    group.add(ringB);
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: 0x9af4ff,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.55, 22, 12, 1, true), beamMaterial);
    beam.position.y = 13;
    group.add(beam);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0x8fefff,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.7,
      }),
    );
    glow.scale.set(10, 10, 1);
    glow.position.y = 3.2;
    group.add(glow);
    group.position.set(world.beacon.x, world.beacon.y, world.beacon.z);
    group.userData = { obelisk, obeliskMaterial, ringA, ringB, beam, beamMaterial, glow, ringMaterial };
    scene.add(group);
    beacon = group;
    setBeaconActive(beaconActive);
  }

  function setBeaconActive(active) {
    beaconActive = active;
    if (!beacon) return;
    const data = beacon.userData;
    const colour = active ? 0xffd76b : 0x8fefff;
    const emissive = active ? 0xc78413 : 0x1b91ad;
    data.obeliskMaterial.color.setHex(colour);
    data.obeliskMaterial.emissive.setHex(emissive);
    data.obeliskMaterial.emissiveIntensity = active ? 1.8 : 1.1;
    data.beamMaterial.color.setHex(colour);
    data.beamMaterial.opacity = active ? 0.4 : 0.14;
    data.ringMaterial.color.setHex(colour);
    data.ringA.material.color.setHex(colour);
    data.ringB.material.color.setHex(colour);
    data.glow.material.color.setHex(colour);
    data.glow.scale.set(active ? 17 : 10, active ? 17 : 10, 1);
    data.glow.material.opacity = active ? 1 : 0.7;
  }

  function setWorld(world) {
    activeWorld = world;
    if (solidMesh) {
      island.remove(solidMesh);
      solidMesh.geometry.dispose();
      solidMesh = null;
    }
    if (waterMesh) {
      island.remove(waterMesh);
      waterMesh.geometry.dispose();
      waterMesh = null;
    }
    const geometry = buildIslandGeometry(world, atlas.tileUV);
    solidMesh = new THREE.Mesh(geometry.solid.geometry, solidMaterial);
    solidMesh.castShadow = true;
    solidMesh.receiveShadow = true;
    island.add(solidMesh);
    waterMesh = new THREE.Mesh(geometry.water.geometry, waterMaterial);
    waterMesh.receiveShadow = true;
    waterMesh.renderOrder = 2;
    island.add(waterMesh);
    buildShards(world);
    buildBeacon(world);
    clearCracks();
  }

  /** Rebuild the island after a block changes. */
  function refresh() {
    if (!activeWorld || !solidMesh) return;
    const geometry = buildIslandGeometry(activeWorld, atlas.tileUV);
    island.remove(solidMesh);
    solidMesh.geometry.dispose();
    solidMesh.geometry = geometry.solid.geometry;
    island.add(solidMesh);
    island.remove(waterMesh);
    waterMesh.geometry.dispose();
    waterMesh.geometry = geometry.water.geometry;
    island.add(waterMesh);
  }

  function collectShard(index, effect = true) {
    const group = shards[index];
    if (!group || group.userData.collected) return;
    group.userData.collected = true;
    const position = group.position.clone();
    group.visible = false;
    if (effect) {
      spawnSparkles(position, 0x9af4ff, 24);
      spawnPuff(position.x, position.y, position.z, 0xbdf6ff, 1.4);
    }
  }

  function setHighlight(hit) {
    if (!hit) {
      highlight.visible = false;
      return;
    }
    highlight.visible = true;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }

  function clearCracks() {
    for (const [key, mesh] of crackMeshes) {
      scene.remove(mesh);
      mesh.userData.tintMaterial.dispose();
      for (const material of mesh.userData.decalMaterials) material.dispose();
      mesh.userData.ember?.material.dispose();
      crackMeshes.delete(key);
    }
  }

  function syncCracks(pending, time) {
    const live = new Set();
    for (const entry of pending) {
      live.add(entry.key);
      let mesh = crackMeshes.get(entry.key);
      if (!mesh) {
        const tintMaterial = new THREE.MeshBasicMaterial({
          color: 0xff6b25,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const decalMaterials = crackTextures.map((map) => new THREE.MeshBasicMaterial({
          map,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          alphaTest: 0.02,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }));
        const decals = decalMaterials.map((material) => new THREE.Mesh(crackTintGeometry, material));
        const tint = new THREE.Mesh(crackTintGeometry, tintMaterial);
        // A hot ember glow reads the warning even when the fissures are only a few pixels wide.
        const ember = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTexture,
            color: 0xff7a26,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.35,
          }),
        );
        ember.scale.set(1.9, 1.9, 1);
        mesh = new THREE.Group();
        mesh.add(tint, ...decals, ember);
        mesh.userData = { tintMaterial, decalMaterials, decals, ember };
        mesh.position.set(entry.x + 0.5, entry.y + 0.5, entry.z + 0.5);
        scene.add(mesh);
        crackMeshes.set(entry.key, mesh);
      }
      const progress = 1 - Math.max(0, entry.left) / entry.total;
      const pulse = 0.72 + Math.sin(time * (10 + progress * 18) + entry.x) * 0.18;
      const stage = progress < 0.34 ? 0 : progress < 0.68 ? 1 : 2;
      mesh.userData.decals.forEach((decal, index) => {
        decal.visible = index === stage;
        mesh.userData.decalMaterials[index].opacity = 0.72 + progress * 0.25 * pulse;
      });
      mesh.userData.tintMaterial.opacity = 0.16 + progress * 0.5 * pulse;
      mesh.userData.ember.material.opacity = (0.16 + progress * 0.4) * pulse;
      mesh.userData.ember.scale.setScalar(1.7 + progress * 0.7 + Math.sin(time * 7 + entry.x) * 0.08);
      // Lift the overlay just clear of the block face so it cannot z-fight away.
      mesh.scale.setScalar(1.022 + Math.sin(time * 16 + entry.z) * 0.004 * progress);
    }
    for (const [key, mesh] of crackMeshes) {
      if (live.has(key)) continue;
      scene.remove(mesh);
      mesh.userData.tintMaterial.dispose();
      for (const material of mesh.userData.decalMaterials) material.dispose();
      mesh.userData.ember?.material.dispose();
      crackMeshes.delete(key);
    }
  }

  function spawnFallingBlock(x, y, z, blockId) {
    const info = BLOCKS[blockId];
    if (!info) return;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, 0.94, 0.94),
      new THREE.MeshLambertMaterial({ color: info.ui }),
    );
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    mesh.castShadow = true;
    const heading = Math.atan2(z, x);
    mesh.userData = {
      vx: Math.cos(heading) * (0.35 + Math.random() * 0.45),
      vy: 0.25 + Math.random() * 0.35,
      vz: Math.sin(heading) * (0.35 + Math.random() * 0.45),
      spinX: (Math.random() - 0.5) * 2.4,
      spinY: (Math.random() - 0.5) * 2.4,
      life: CRUMBLE.debrisLife,
      fade: 0,
      gravity: 22,
      fullBlock: true,
    };
    scene.add(mesh);
    debris.push(mesh);
  }

  function spawnDebris(x, y, z, blockId, direction = 1) {
    const info = BLOCKS[blockId];
    if (!info) return;
    const size = 0.42 + Math.random() * 0.3;
    const material = new THREE.MeshLambertMaterial({ color: info.ui });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), material);
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    const heading = Math.atan2(z, x);
    mesh.userData = {
      vx: Math.cos(heading) * (0.7 + Math.random()) * direction,
      vy: 0.8 + Math.random() * 1.4,
      vz: Math.sin(heading) * (0.7 + Math.random()) * direction,
      spinX: (Math.random() - 0.5) * 6,
      spinY: (Math.random() - 0.5) * 6,
      life: 3.2,
      fade: 0.85,
    };
    scene.add(mesh);
    debris.push(mesh);
  }

  /** A warm flash on a block the player has just placed, so the action always reads. */
  function spawnPlaceFlash(x, y, z, color = 0xffe3a5) {
    const mesh = new THREE.Mesh(
      flashGeometry,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    mesh.userData.life = 0.3;
    scene.add(mesh);
    flashes.push(mesh);
  }

  /** A soft dust puff that swells and fades — the visual half of a block breaking. */
  function spawnPuff(x, y, z, color = 0xd9d2ba, size = 1) {
    const material = new THREE.SpriteMaterial({
      map: glowTexture,
      color,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x + 0.5, y + 0.5, z + 0.5);
    sprite.scale.setScalar(0.5 * size);
    sprite.userData = { life: puffFade, maxLife: puffFade, size, drift: Math.random() * 0.5 };
    scene.add(sprite);
    puffs.push(sprite);
  }

  function spawnSparkles(position, color, count = 10) {
    for (let i = 0; i < count; i += 1) {
      const size = 0.06 + Math.random() * 0.1;
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), material);
      mesh.position.copy(position);
      mesh.userData = {
        vx: (Math.random() - 0.5) * 4,
        vy: Math.random() * 3.6,
        vz: (Math.random() - 0.5) * 4,
        spinX: (Math.random() - 0.5) * 8,
        spinY: (Math.random() - 0.5) * 8,
        life: 0.7 + Math.random() * 0.7,
        fade: 1.2,
      };
      scene.add(mesh);
      debris.push(mesh);
    }
  }

  function update(dt, time) {
    for (const cloud of cloudSpots) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 165) cloud.position.x = -165;
    }
    for (let i = flashes.length - 1; i >= 0; i -= 1) {
      const mesh = flashes[i];
      mesh.userData.life -= dt;
      if (mesh.userData.life <= 0) {
        scene.remove(mesh);
        mesh.material.dispose();
        flashes.splice(i, 1);
        continue;
      }
      const t = 1 - mesh.userData.life / 0.3;
      mesh.scale.setScalar(1 + t * 0.32);
      mesh.material.opacity = 0.55 * (1 - t);
    }
    for (let i = puffs.length - 1; i >= 0; i -= 1) {
      const sprite = puffs[i];
      const data = sprite.userData;
      data.life -= dt;
      if (data.life <= 0) {
        scene.remove(sprite);
        sprite.material.dispose();
        puffs.splice(i, 1);
        continue;
      }
      const t = 1 - data.life / data.maxLife;
      sprite.scale.setScalar((0.5 + t * 1.5) * data.size);
      sprite.material.opacity = 0.5 * (1 - t) * (1 - t);
      sprite.position.y += dt * (0.4 + data.drift);
    }

    for (const group of shards) {
      if (group.userData.collected) continue;
      const data = group.userData;
      group.position.y = data.baseY + Math.sin(time * 1.6 + data.phase) * 0.22;
      group.rotation.y = time * 0.9 + data.phase;
      data.ring.rotation.z = time * 1.4 + data.phase;
      data.crystal.scale.y = 2.05 + Math.sin(time * 2.1 + data.phase) * 0.1;
      data.glow.material.opacity = 0.62 + Math.sin(time * 2.5 + data.phase) * 0.16;
      data.beam.scale.x = 1 + Math.sin(time * 1.7 + data.phase) * 0.14;
      data.beam.scale.z = data.beam.scale.x;
    }
    shardBeamMaterial.opacity = 0.075 + Math.sin(time * 2.2) * 0.025;
    if (beacon) {
      const data = beacon.userData;
      data.obelisk.rotation.y = time * 0.5;
      data.obelisk.position.y = 3.2 + Math.sin(time * 1.3) * 0.12;
      data.ringA.rotation.z = time * 0.7;
      data.ringB.rotation.z = -time * 0.45;
      data.glow.material.opacity = (beaconActive ? 0.9 : 0.62) + Math.sin(time * 2.2) * 0.12;
    }

    for (let i = debris.length - 1; i >= 0; i -= 1) {
      const mesh = debris[i];
      const data = mesh.userData;
      data.life -= dt;
      if (data.life <= 0 || mesh.position.y < WORLD.voidY - 4) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        debris.splice(i, 1);
        continue;
      }
      data.vy -= (data.gravity ?? 18) * dt;
      mesh.position.x += data.vx * dt;
      mesh.position.y += data.vy * dt;
      mesh.position.z += data.vz * dt;
      mesh.rotation.x += data.spinX * dt;
      mesh.rotation.y += data.spinY * dt;
      if (data.fade > 0) {
        const scale = Math.min(1, data.life / data.fade);
        mesh.scale.setScalar(scale);
      }
    }
  }

  function titleCamera(time) {
    const angle = 0.8 + time * 0.026;
    camera.position.set(Math.sin(angle) * 46, 31 + Math.sin(time * 0.25) * 1.2, Math.cos(angle) * 46);
    camera.lookAt(0, 12.5, 0);
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function render() {
    renderer.render(scene, camera);
  }

  window.addEventListener('resize', resize);

  return {
    renderer,
    scene,
    camera,
    island,
    shards,
    setWorld,
    refresh,
    collectShard,
    setHighlight,
    syncCracks,
    clearCracks,
    spawnDebris,
    spawnFallingBlock,
    spawnSparkles,
    spawnPlaceFlash,
    spawnPuff,
    setBeaconActive,
    update,
    titleCamera,
    resize,
    render,
    get beacon() {
      return beacon;
    },
    get solidMesh() {
      return solidMesh;
    },
  };
}
