// All of Skyhold's pixels are painted here at boot: a 16-pixel block atlas drawn with the
// canvas API (so the game needs no image files) plus the soft glow map.

const TILE = 16;
const ATLAS_TILES = 3;

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** A tiny fixed LCG so the atlas looks the same on every load. */
function speckle(seed) {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 8) / 16777216;
  };
}

function paintTile(g, ox, oy, painter) {
  const rand = speckle(101 + ox * 7 + oy * 13);
  painter(g, ox, oy, rand);
}

function flecks(g, ox, oy, rand, colours, count, size = 1) {
  for (let i = 0; i < count; i += 1) {
    g.fillStyle = colours[Math.floor(rand() * colours.length)];
    g.fillRect(ox + Math.floor(rand() * TILE), oy + Math.floor(rand() * TILE), size, size);
  }
}

function drawAtlas(canvas) {
  const g = canvas.getContext('2d');

  // 0: grass top.
  paintTile(g, 0, 0, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#478735';
    ctx.fillRect(ox, oy, TILE, TILE);
    flecks(ctx, ox, oy, rand, ['#4f913c', '#3f7a2e', '#579b43', '#396f29'], 64, 1);
    flecks(ctx, ox, oy, rand, ['#5ba347', '#326325'], 10, 2);
  });

  // 1: grass side, with a ragged green lip over dirt.
  paintTile(g, TILE, 0, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#865632';
    ctx.fillRect(ox, oy, TILE, TILE);
    flecks(ctx, ox, oy, rand, ['#99643c', '#744a2a', '#a06c42', '#6c4326'], 80, 1);
    ctx.fillStyle = '#478735';
    ctx.fillRect(ox, oy, TILE, 4);
    for (let x = 0; x < TILE; x += 1) {
      const drip = 1 + Math.floor(rand() * 4);
      ctx.fillStyle = rand() > 0.5 ? '#478735' : '#3b762c';
      ctx.fillRect(ox + x, oy + 3, 1, drip);
    }
    flecks(ctx, ox, oy, rand, ['#4f913c', '#3f7a2e'], 12, 1);
  });

  // 2: dirt.
  paintTile(g, TILE * 2, 0, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#8a5a36';
    ctx.fillRect(ox, oy, TILE, TILE);
    flecks(ctx, ox, oy, rand, ['#9c673f', '#744728', '#a97348', '#673d23', '#8f603b'], 110, 1);
    flecks(ctx, ox, oy, rand, ['#b17e50', '#5d351e'], 8, 2);
  });

  // 3: stone with a couple of hairline cracks.
  paintTile(g, 0, TILE, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#868b93';
    ctx.fillRect(ox, oy, TILE, TILE);
    flecks(ctx, ox, oy, rand, ['#969ba3', '#747980', '#a3a8ae', '#696e76'], 100, 1);
    ctx.fillStyle = '#62676e';
    for (let i = 0; i < 10; i += 1) {
      const x = Math.floor(rand() * TILE);
      const y = Math.floor(rand() * TILE);
      ctx.fillRect(ox + x, oy + y, 1, 2 + Math.floor(rand() * 3));
    }
  });

  // 4: log side with vertical bark grooves.
  paintTile(g, TILE, TILE, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#785332';
    ctx.fillRect(ox, oy, TILE, TILE);
    for (let x = 0; x < TILE; x += 1) {
      ctx.fillStyle = x % 3 === 0 ? '#5d3c22' : x % 4 === 0 ? '#8b6440' : '#73502f';
      ctx.fillRect(ox + x, oy, 1, TILE);
    }
    flecks(ctx, ox, oy, rand, ['#8f6a45', '#51331c', '#9a7450'], 36, 1);
  });

  // 5: log top, sawn rings.
  paintTile(g, TILE * 2, TILE, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#b08a5a';
    ctx.fillRect(ox, oy, TILE, TILE);
    ctx.strokeStyle = '#8c6740';
    ctx.lineWidth = 1;
    for (let r = 3; r < 7; r += 2) {
      ctx.beginPath();
      ctx.arc(ox + 8, oy + 8, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#6f4f30';
    ctx.fillRect(ox + 7, oy + 7, 2, 2);
    flecks(ctx, ox, oy, rand, ['#c09a68', '#a07a4e'], 18, 1);
  });

  // 6: leaves, with darker holes in the canopy.
  paintTile(g, 0, TILE * 2, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#3a7a3d';
    ctx.fillRect(ox, oy, TILE, TILE);
    flecks(ctx, ox, oy, rand, ['#438648', '#326f36', '#4c914f', '#2b612e'], 88, 1);
    flecks(ctx, ox, oy, rand, ['#285c2c', '#549a56'], 14, 2);
  });

  // 7: sand, pale and rippled.
  paintTile(g, TILE, TILE * 2, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#ddc88a';
    ctx.fillRect(ox, oy, TILE, TILE);
    flecks(ctx, ox, oy, rand, ['#e8d69e', '#cbb375', '#f0e0b0', '#bea56a'], 100, 1);
    for (let y = 2; y < TILE; y += 5) {
      ctx.fillStyle = 'rgba(170,145,90,0.35)';
      ctx.fillRect(ox, oy + y, TILE, 1);
    }
  });

  // 8: water, bright with slow horizontal glints.
  paintTile(g, TILE * 2, TILE * 2, (ctx, ox, oy, rand) => {
    ctx.fillStyle = '#3f9fca';
    ctx.fillRect(ox, oy, TILE, TILE);
    flecks(ctx, ox, oy, rand, ['#58b7dd', '#348bb6', '#6cc8e8', '#2e7fa7'], 90, 1);
    ctx.fillStyle = 'rgba(190,240,255,0.5)';
    for (let i = 0; i < 5; i += 1) ctx.fillRect(ox + Math.floor(rand() * 12), oy + Math.floor(rand() * TILE), 3, 1);
  });
}

/** Build the block atlas and return a nearest-filtered THREE texture plus a tile -> UV helper. */
export function createBlockAtlas() {
  const canvas = makeCanvas(TILE * ATLAS_TILES);
  drawAtlas(canvas);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.encoding = THREE.sRGBEncoding;

  const inset = 0.5 / canvas.width;
  const tileUV = (index) => {
    const column = index % ATLAS_TILES;
    const row = Math.floor(index / ATLAS_TILES);
    const u0 = (column * TILE) / canvas.width + inset;
    const v0 = 1 - ((row + 1) * TILE) / canvas.height + inset;
    const u1 = ((column + 1) * TILE) / canvas.width - inset;
    const v1 = 1 - (row * TILE) / canvas.height - inset;
    return { u0, v0, u1, v1 };
  };
  return { texture, tileUV, canvas };
}

/** A soft white radial glow used by the sun, shards and the beacon. */
export function createGlowTexture() {
  const canvas = makeCanvas(128);
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.encoding = THREE.sRGBEncoding;
  return texture;
}

