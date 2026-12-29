// One block of a file goes from a drive to the same file on another drive. A plain helper for the moves of client data (features/economy/sim/cloudMove.ts).

import { BLOCK_BYTES } from '@/core/sim/memmap';
import type { Disk } from './disk';
import type { FsFile } from './fsTypes';

/** A file and the drive that it is on. */
export interface FileOnDrive {
  disk: Disk;
  file: FsFile;
}

/** Where block `k` of the file lies on the drive. */
function placeOf({ extents }: FsFile, k: number): number | undefined {
  let left = k;
  for (const e of extents) {
    if (left < e.len) {
      return e.first + left;
    }
    left -= e.len;
  }
  return undefined;
}

export function copyBlock(from: FileOnDrive, to: FileOnDrive, k: number): void {
  const a = placeOf(from.file, k),
    b = placeOf(to.file, k);
  if (a === undefined || b === undefined) {
    return;
  }
  to.disk.data.set(from.disk.data.subarray(a * BLOCK_BYTES, (a + 1) * BLOCK_BYTES), b * BLOCK_BYTES);
  from.disk.bytesRead += BLOCK_BYTES;
  to.disk.bytesWritten += BLOCK_BYTES;
  to.disk.noteWrite(b);
}
