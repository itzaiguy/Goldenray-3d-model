import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const modelURL = './files/golden-ray-villa.glb';

export async function loadVilla(onProgress) {
  const loader = new GLTFLoader();
  const meta = document.querySelector('meta[name="villa-parts"]');
  if (!meta || !globalThis.DecompressionStream) return loader.loadAsync(modelURL, onProgress);

  // On Pages, stream the compressed pieces into one preallocated GLB buffer.
  const { parts, size } = JSON.parse(meta.content);
  const bytes = new Uint8Array(size);
  let offset = 0;
  try {
    for (const path of parts) {
      const response = await fetch(path);
      if (!response.ok) throw new Error('Missing model part ' + path);
      const reader = response.body.pipeThrough(new DecompressionStream('gzip')).getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes.set(value, offset);
        offset += value.length;
        onProgress?.({ lengthComputable: true, loaded: offset, total: size });
      }
    }
    if (offset !== size) throw new Error('Incomplete model');
  } catch (error) {
    console.warn('Retrying with the original GLB', error);
    return loader.loadAsync(modelURL, onProgress);
  }
  return loader.parseAsync(bytes.buffer, './files/');
}
