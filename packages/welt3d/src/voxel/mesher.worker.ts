import { buildChunkMeshData, type ChunkNeighborSlices } from './greedyMesher';
import type { ChunkData } from '../light/types';

/*
 * Web Worker für asynchrones Voxel-Greedy-Meshing (#1611, W8 #1620).
 * Überträgt erzeugte Vertex-/Index-Puffer per Zero-Copy Transferable zurück.
 */

export interface MesherWorkerRequest {
  jobId: number;
  key: string;
  revision: number;
  chunk: ChunkData;
  neighbors?: ChunkNeighborSlices;
}

export interface MesherWorkerResponse {
  jobId: number;
  key: string;
  revision: number;
  meshData: ReturnType<typeof buildChunkMeshData>;
}

const workerScope = typeof self !== 'undefined' ? (self as unknown as {
  onmessage: ((ev: MessageEvent<MesherWorkerRequest>) => void) | null;
  postMessage: (message: MesherWorkerResponse, transfer?: Transferable[]) => void;
}) : null;

if (workerScope && typeof workerScope.postMessage === 'function') {
  workerScope.onmessage = (ev: MessageEvent<MesherWorkerRequest>) => {
    const req = ev.data;
    const meshData = buildChunkMeshData(req.chunk, req.neighbors);
    const transfers: Transferable[] = [
      meshData.opaque.positions.buffer,
      meshData.opaque.normals.buffer,
      meshData.opaque.tileUvs.buffer,
      meshData.opaque.tileRects.buffer,
      meshData.opaque.colors.buffer,
      meshData.opaque.indices.buffer,
      meshData.water.positions.buffer,
      meshData.water.normals.buffer,
      meshData.water.tileUvs.buffer,
      meshData.water.tileRects.buffer,
      meshData.water.colors.buffer,
      meshData.water.indices.buffer,
    ];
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
