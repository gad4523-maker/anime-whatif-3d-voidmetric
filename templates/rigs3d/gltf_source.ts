import { Texture } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type GltfSource = string | ArrayBuffer;

export function readGLTF(loader: GLTFLoader, source: GltfSource) {
  if (typeof source === "string") return loader.loadAsync(source);
  // Scene audits use the same GLB geometry, skin, and motion without decoding raster textures.
  loader.register(() => ({
    name: "VoidmetricGeometryOnly",
    loadTexture: async () => new Texture(),
  }));
  return loader.parseAsync(source, "");
}
