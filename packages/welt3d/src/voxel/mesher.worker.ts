import { buildLitChunkMeshData, type ChunkMeshOptions, type ChunkNeighborSlices } from './greedyMesher';
import type { ChunkLightRegion } from './light';
import type { ChunkData } from '../light/types';

/*
 * Web Worker für asynchrones Voxel-Greedy-Meshing (#1611, W8 #1620).
 * Mit Lichtbereich (`region`, 3 × 3 × 3 Chunks, #1842) rechnet er zuerst das Licht und meshet dann mit `aLight`;
 * mit `options.fluid` (#1848) rechnet er aus demselben Bereich auch das Fließwasser und schickt dessen Feld mit zurück.
 * Überträgt erzeugte Vertex-/Index-Puffer per Zero-Copy Transferable zurück.
 */

export interface MesherWorkerRequest {
  jobId: number;
  key: string;
  revision: number;
  chunk: ChunkData;
  neighbors?: ChunkNeighborSlices;
  region?: ChunkLightRegion | null;
  options?: ChunkMeshOptions;
}

export interface MesherWorkerResponse {
  jobId: number;
  key: string;
  revision: number;
  meshData: ReturnType<typeof buildLitChunkMeshData>;
}

const workerScope = typeof self !== 'undefined' ? (self as unknown as {
  onmessage: ((ev: MessageEvent<MesherWorkerRequest>) => void) | null;
  postMessage: (message: MesherWorkerResponse, transfer?: Transferable[]) => void;
}) : null;

if (workerScope && typeof workerScope.postMessage === 'function') {
  workerScope.onmessage = (ev: MessageEvent<MesherWorkerRequest>) => {
    const req = ev.data;
    const meshData = buildLitChunkMeshData(req.chunk, req.neighbors, req.region, req.options);
    const transfers: Transferable[] = [];
    for (const sub of [meshData.opaque, meshData.water]) {
      transfers.push(sub.positions.buffer, sub.normals.buffer, sub.tileUvs.buffer, sub.tileRects.buffer, sub.colors.buffer, sub.lights.buffer, sub.indices.buffer);
      if (sub.flows) transfers.push(sub.flows.buffer);
    }
    if (meshData.fluid) transfers.push(meshData.fluid.buffer);
    workerScope.postMessage(
      {
        jobId: req.jobId,
        key: req.key,
        revision: req.revision,
        meshData,
      },
      transfers,
    );
  };
}
