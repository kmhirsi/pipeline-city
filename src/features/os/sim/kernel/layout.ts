// Where the kernel keeps its data in RAM: the scratch words, the multicore words, the PCBs, the frame map and the job table, by OS tier.

import { DISPLAY_BASE, JOB_ROW, KDATA_BASE, KDATA_SLOTS, KSLOT_BYTES, NICA, NICK } from '@/core/sim/memmap';
import { ROW } from '../asmtext';

/** The kernel's scratch words follow the 16-slot block at `KDATA_BASE` on every tier, whatever the table's own place. */
const TABLE_END = KDATA_BASE + KDATA_SLOTS * KSLOT_BYTES;
/** Scratch words after the slot table. */
export const SEQ = TABLE_END; // job sequence counter
export const CUR = TABLE_END + 4; // slot of the running job
export const IKEY = TABLE_END + 8; // key id being ingested
export const ILEN = TABLE_END + 12; // its length in words
export const ILBA = TABLE_END + 16; // its spool block
export const ISLOT = TABLE_END + 20; // its slot
/** OS 2: the next free frame for a program's memory. */
export const KBUMP = TABLE_END + 24;
export const PFS = TABLE_END + 28; // OS 2: the registers the page-fault handler borrows (five words)
/** Jobs the kernel has killed (the game reads it as the fault statistic): all of them in the low 15 bits, and above those how many of them had run past their time limit (`KFAULT_LATE` each). */
export const KFAULTS = TABLE_END + 48;
export const KFAULT_LATE = 1 << 15;
/** OS 2 and 3: the number of 256-byte frames the machine has (up to MAX_FRAMES), read from the PCH at boot. */
export const NFRAMES = TABLE_END + 52;
/** OS 2: the page after those the last page fault mapped (0: no fault yet), then how many it asked for. */
export const RUN = TABLE_END + 56;
/** The most pages one page fault maps on OS 2, and on OS 3 and up, where the programs share the frames. */
export const CLUSTER_MAX = 32;
export const CLUSTER_MAX_PRE = 16;
const PAGED_END = TABLE_END + 64;
// OS 2 on a multicore CPU (docs/MULTICORE.md section 6): core 0 is the kernel core (ingest, flash, queue) and hands a job to core 1 when that is free, else runs it itself.
// Core 1 has its own arena of RAM (tables, image, heap frames), its own page-fault handler and its own display row; the shared words below are the mailbox,
// the "core 1 is busy" flag and the big kernel lock, which guards every update of the job table made by either core.
export const LOCK = PAGED_END; // the big kernel lock (0 free, 1 held: taken with amoswap)
export const MBOX = LOCK + 4; // the slot core 0 wants core 1 to run (0: nothing)
export const C1BUSY = LOCK + 8; // 1 from the hand-over until core 1 has stored the job's result
export const CUR1 = LOCK + 12; // the slot running on core 1
export const BUMP1 = LOCK + 20; // core 1's next free frame
export const PFS1 = LOCK + 24; // core 1's page-fault scratch (five words)
export const SMPON = LOCK + 44; // 1 when the machine has a second core and RAM for its arena
export const RUN1 = LOCK + 48; // core 1's `RUN` (two words)
// OS 2's pool of big blocks (`blocks.ts`): the RAM above 64K in blocks of 16K that a program's big heap is made of. Both images have it here.
/** Frames in a block: one level 1 entry maps them. */
export const FRAMES_PER_BLOCK = 64;
const POOL_AT = LOCK + 56;
/** The pool's words: the first and the last + 1 block's word in the table, what each core's job holds (its state word, 0: none), which core waits for a block, and the block the idle kernel clears and how far it is. */
export const POOL = {
  FIRST: POOL_AT,
  END: POOL_AT + 4,
  HELD: POOL_AT + 8,
  WAIT: POOL_AT + 16,
  CLEAN: POOL_AT + 24,
  AT: POOL_AT + 28,
} as const;
/** The table: the state word of each 16K block of the 1 MiB a program can reach, by block number. */
export const BLOCK_TABLE = POOL_AT + 32;
/** The card (its base address) each core's job has, 0 for none (`cards.ts`). */
export const CARDS2 = BLOCK_TABLE + 4 * 64;
/** The end of the data of OS 2. */
const KDATA_END = CARDS2 + 8;
/** Core 1's arena: its page tables at the start, its kernel stack below the image, the image at virtual + `ARENA1_SHIFT`, heap frames from `ARENA1_HEAP` up to `ARENA1_END`. Needs 128K of RAM. */
export const ARENA1 = 0x1_00_00;
export const ARENA1_SHIFT = 0x1_00_00;
export const ARENA1_HEAP = 0x1_20;
export const ARENA1_END = 0x1_80;
/** RAM frames the multicore os2 needs before it hands jobs to core 1 (128K). */
export const SMP_MIN_FRAMES = 0x2_00;
/** The kernel stack of core 1 (below its image, above its tables). */
export const KSTK1 = ARENA1 + 0x10_00;
/** The frames a paged OS manages: the virtual space is 20 bits, so RAM above 1 MiB is not used. */
const MAX_FRAMES = 4096;
// The preemptive kernel (OS 3) keeps more: a process control block per slot (plus one for the kernel itself), the map of RAM frames, and scratch words.
/** A process control block: the 15 registers (ra, sp, a0..a3, t0..t4, s0..s3), the pc, its page table (physical), `MEM_WAIT` while it waits for memory, a copy of its output row, and in one cache line what the scheduler looks at: its job slot, its core, the slices it has used up and the core that ran it last. */
export const PCB = {
  PC: 60,
  TABLE: 64,
  WAIT: 68,
  TIDX: 72,
  ROW: 80,
  SLOT: 112,
  CORE: 116,
  USED: 120,
  LAST: 124,
  BYTES: 128,
} as const;
/** PCBs: one per job slot (indexed like the slot), the kernel's is the ninth. */
export const PCBS = TABLE_END + 80;
/** The kernel's own context comes after the eight of the programs. */
export const KERNEL_PCB = PCBS + 8 * PCB.BYTES;
export const CURP = TABLE_END + 56; // OS 3: the PCB of the context that is running
/** OS 3: where the frame allocator looks next (nothing below it is free: frames are only freed by `kfreeown`, which resets it). */
export const HINT = TABLE_END + 68;
// OS 3 and up have their job table elsewhere (`JT_BASE`), so the 1K of the 16-slot table is theirs for the scheduler's words.
/** There is something for the kernel's context to do (a job ended, a device raised its line). It clears the word at the top of its loop, and is not run while it is 0. */
export const KWORK = KDATA_BASE + 20;
/** The cores that are parked without a context, one bit each. */
export const IDLE = KDATA_BASE + 4;
/** One core: the program that ran last, 0 when its slice is over. */
export const LAST_RAN = KDATA_BASE + 8;
/** The jobs that are running. */
export const RUNNING = KDATA_BASE + 16;
/** One core: what the interrupt handler borrows (t0, t1, t2 and the pending lines). */
export const KTSB = KDATA_BASE + 64;
/** OS 3 and up: the owner (job slot + 1) of each set of page tables, 0: free. */
export const SET_OWNERS = KDATA_BASE + 96;
/** OS 3 and up: the card (its base address) of the job with each set of page tables, 0 for none (`cards.ts`). */
export const CARD_OF = KDATA_BASE + 128;
/** OS 3 and up: 1 while a context may wait for a card. */
export const CARD_WAITS = KDATA_BASE + 160;
/** OS 3 and up: the pool of 16K blocks (`preempt.blocks.ts`): the first and the last + 1 block's word in the table, how many are free, the block the kernel clears next and how far it is, whether a block became small frames, a saved return address, and whether a context waits for memory (1: only for a card that is free now). */
export const POOL3 = {
  FIRST: KDATA_BASE + 32,
  END: KDATA_BASE + 36,
  FREE: KDATA_BASE + 40,
  CLEAN: KDATA_BASE + 44,
  AT: KDATA_BASE + 48,
  SPLIT: KDATA_BASE + 52,
  RA: KDATA_BASE + 56,
  WAITS: KDATA_BASE + 60,
} as const;
/** The word of each 16K block of RAM, by block number. */
export const BLOCK_TABLE_PRE = KDATA_BASE + 0x1_00;
/** The block each job took last (its word in the table, 0: none), by job slot. */
export const JOB_BLOCKS = KDATA_BASE + 0x2_00;
/** `PCB.WAIT` of a context that waits for memory, and its `PCB.CORE` when its core has let it go: no core may take it. */
export const MEM_WAIT = 64;
/** `KSLOT.DEAD` of a job that gave its memory back and went to the queue again, because every program waited for memory (1: the job was killed). */
export const REQUEUED = 2;
/** The end of the job slots in use: the slots after it are free, so the kernel's scans stop there (at least one slot). `krun` brings it down again. */
export const JT_TOP = KDATA_BASE + 12;
/** OS 3 and up: the NIC driver's event flag (`NICK.EV`). The interrupt handler and the end of a network job set it; the kernel's loop clears it and runs the driver. */
export const NIC_EV = NICA + NICK.EV;
export const PFSB = PCBS + 9 * PCB.BYTES; // OS 3: registers the page-fault handler borrows (seven saved, then the slot, the page, the level 1 entry and the PTE)
export const KSCR = PFSB + 48; // OS 3: kstart's scratch: ra, slot, image pages, owner, the four table frames
/** The job table's slots on the tiers with a frame map (see `JT_BASE`). */
export const JT_SLOTS = 56;
/** OS 3: the first frame of each job's list, by owner (job slot + 1), 0 for none: a frame's word in the frame map holds the next one. */
export const JOB_FRAMES = KSCR + 32;
const JOB_FRAMES_BYTES = 4 * (JT_SLOTS + 1);
/** After the list heads: the number of free frames. */
export const FREE_FRAMES = JOB_FRAMES_BYTES;
const KDATA_END_PRE = JOB_FRAMES + FREE_FRAMES + 4;
// The multicore OS 3 (docs/MULTICORE.md section 7, docs/OS.md "Preemption on every core") keeps more: a PCB where an interrupt on an idle core saves its registers (nobody reads them again),
// a block of scratch words per core (the page-fault handler's borrowed registers, the PCB of the context running there), and the big kernel lock. `PCB.CORE` of a context is the
// number of the core running it plus one, 0 when none does.
/** Logical cores the multicore OS 3 manages. */
export const MAX_LCORES = 8;
export const IDLEP = PCBS + 9 * PCB.BYTES;
export const PCORE = IDLEP + PCB.BYTES;
export const PCORE_BYTES = 64;
/** In a core's block: the borrowed registers (ra, a0, t0..t4: 28 bytes), then the page-fault handler's slot, page, level 1 entry and PTE entry words, its saved s3, the PCB of the running context, the timer stub's scratch and the program that ran last (0 when its slice is over). */
export const PC_S3 = 44,
  PC_CURP = 48,
  PC_SCR = 52,
  PC_NEXT = 56,
  PC_SCR2 = 60;
export const KSCR_SMP = PCORE + MAX_LCORES * PCORE_BYTES;
export const LOCK3 = KSCR_SMP + 64;
/** OS 4: how many times a core took a context that another core had run last (the affinity pass found none of its own). */
export const KMIGR = LOCK3 + 4;
/** `JOB_FRAMES` of the multicore OS 3. */
export const JOB_FRAMES_SMP = KMIGR + 4;
const KDATA_END_PRE_SMP = JOB_FRAMES_SMP + FREE_FRAMES + 4;
/**
 * Frame map (OS 3): one word per physical frame, 0 = free, else (next << 12) | (kind << 8) | (job slot + 1): kind 0 a program's image, 1 its own memory, 2 its page tables;
 * next is the frame the job took before this one (0: none), so the frames of a job are a list from `JOB_FRAMES` and its end frees them without a walk of the map. `RESERVED_FRAME` is the OS's own (the tables, the map itself, frames beyond the installed RAM). It sits above 64K, so OS 3 needs RAM that reaches `OS3_MIN_BYTES`.
 */
export const FMAP = 0x1_00_00;
export const RESERVED_FRAME = 0xf_00;
/** A frame of a free 16K block (not one of the small frames `kalloc` hands out). */
export const FREE_BLOCK_FRAME = 0xe_00;
/** Whose a frame is and its kind, without the link to the next frame. */
export const FRAME_OWNER = 0xf_ff;
export const FRAME_FIRST = 16;
export const FRAME_END = MAX_FRAMES;
/**
 * The job table of the OS tiers with a frame map (OS 3 and up) sits above the frame map, with room for the most slots the boot header's spool map holds:
 * `JT_SLOTS` x `KSLOT_BYTES` of RAM, 64 bytes a slot, so the queue is limited by the drives' room and by this RAM, not by the OS tier. The queue length (header) says how many are used.
 */
export const JT_BASE = FMAP + 4 * MAX_FRAMES;
/** After the job table: each job's last page fault, by slot (the page after the ones it mapped << 8, how many it asked for). There is no room for it below the stack pages. */
export const FAULT_RUNS = JT_BASE + JT_SLOTS * KSLOT_BYTES;
export const FAULT_RUNS_END = FAULT_RUNS + 4 * JT_SLOTS;
/**
 * The sets of page tables, one for each program that can run. Four pages: the level 1 table, the level 2 tables of the ROM and the program, of the OS and the stack, and of the heap. The boot fills in
 * what is the same for every program (the ROM, the end of a job), so a job's start only writes its own pages.
 */
export const TABLE_SETS = 8;
export const SET_BYTES = 0x4_00;
export const SETS_AT = (FAULT_RUNS_END + SET_BYTES - 1) & ~(SET_BYTES - 1);
export const SETS_END = SETS_AT + TABLE_SETS * SET_BYTES;
/** The offset of a set's word in a list with one word for each set, when the register holds the address of the set >> 8. */
export const ofSet = (list: number): number => list - (SETS_AT >> 8);
/** The level 2 tables in a set. */
export const SET_LOW = 0x1_00;
export const SET_OS = 0x2_00;
export const SET_HEAP = 0x3_00;
/** The first page of the 16K with the OS and the stack. */
export const OS_PAGES = 0xc0;
/** Frames 0xb0 up to here belong to the OS (its tables, the frame map, the job table, the last page faults and the page tables). */
export const OS_FRAMES_END = SETS_END >> 8;
/** The first frame of the blocks: the first whole 16K above the OS's own tables. */
export const POOL_FIRST_FRAME = (OS_FRAMES_END + FRAMES_PER_BLOCK - 1) & ~(FRAMES_PER_BLOCK - 1);
/** Where the job table is and how many slots it has, by OS tier. */
export const jobTableFor = (tier: number): { base: number; slots: number } =>
  tier >= 3 ? { base: JT_BASE, slots: JT_SLOTS } : { base: KDATA_BASE, slots: KDATA_SLOTS };
/** Interrupt-free stack of the code that ends a job. */
export const KSTK = 0xfc_00;
/** CPU cycles one program runs before the scheduler looks again. */
const SLICE_CYCLES = 5000;
/** The threaded kernel's slice: every core asks for the one big lock each slice, and with eight of them even 5000 cycles keeps it busy most of the time. */
const SLICE_CYCLES_THR = 20_000;
/** The timer slice of a preemptive kernel. */
export const sliceFor = (thr: boolean): number => (thr ? SLICE_CYCLES_THR : SLICE_CYCLES);
/** A program's stack pages start here: the kernel's data must end before them, as the page tables map its pages for the OS. */
export const KDATA_LIMIT = 0xf0_00;
/** Where the end of the kernel's data is, by OS tier. */
export const kdataEndFor = (tier: number, smp = false): number => {
  if (tier >= 3) {
    return smp ? KDATA_END_PRE_SMP : KDATA_END_PRE;
  }
  if (tier <= 1) {
    return RUN; // OS 1 has no page faults to count
  }
  return KDATA_END;
};
export const JOB_ROW_ADDR = DISPLAY_BASE + JOB_ROW * ROW;
export const FMAP_FIRST = FMAP + 4 * FRAME_FIRST,
  FMAP_LAST = FMAP + 4 * FRAME_END;
