// Plain-language + nerd descriptions for board regions and world objects that are not device specs.
// A layperson line first, a technical line second. Ids are the ones the renderer writes to hover/selected.
import { CORE_REGIONS } from './regionsCore';

export interface Description {
  title: string;
  plain: string;
  nerd: string;
}

export const REGIONS: Record<string, Description> = {
  board: {
    title: 'Motherboard',
    plain: 'Everything plugs into this. Each part has its own socket.',
    nerd: 'A bigger board has more memory slots, expansion slots and drive ports, and a stronger regulator. It needs a case that holds it.',
  },
  vrm: {
    title: 'Voltage regulators (core)',
    plain: "Turn the power supply's 12 volts into the small, steady voltage the processor needs.",
    nerd: 'VRM: buck converters (inductor + MOSFET phases) feeding Vcore. All CPU current flows through here.',
  },
  vrm2: {
    title: 'Voltage regulators (memory)',
    plain: 'The same job for the memory sticks: a gentle, steady supply for the RAM.',
    nerd: 'DRAM VRM: phases of buck converters feeding the DIMMs at a little over 1 V. RAM current loads it; overclocking memory loads it more, a RAM VRM heatsink cools it.',
  },
  pcie: {
    title: 'Expansion slots (PCIe)',
    plain: 'Long slots for add-in cards: a network card, a graphics card or an AI card.',
    nerd: 'PCIe lanes. The more lanes a slot has, the faster data gets to its card. The top slot has the most.',
  },
  chipset: {
    title: 'Chipset (PCH)',
    plain:
      'The platform controller. It holds the boot program, runs the USB port, and performs the power-on self-test and the loader that starts each client job.',
    nerd: 'PCH: boot ROM shadowed into RAM at reset, USB host controller (key windows, STATUS/PHASE registers), display routing. Linked to the CPU over DMI.',
  },
  io: {
    title: 'Rear connectors',
    plain: 'Where the monitor cable and the USB port live. Client keys go into the USB port.',
    nerd: 'Rear I/O: HDMI out (display routing from the PCH) and the USB host port the boot ROM polls.',
  },
  atx: {
    title: 'ATX power socket (24-pin)',
    plain: 'The main power plug from the power supply. Without it nothing turns on.',
    nerd: 'ATX 24-pin: 3.3 V, 5 V, 12 V rails and power-good. Required for the power button to work.',
  },
  cpw: {
    title: 'CPU power socket (8-pin)',
    plain: 'A second plug that feeds the processor directly. Without it the self-test fails.',
    nerd: 'EPS 8-pin 12 V into the VRM row. POST reports NO CPU POWER if it is missing.',
  },
  m2: {
    title: 'M.2 storage slot',
    plain: 'A slot for fast NVMe drives. The Mainstream board has two, the Enthusiast board three. Drag a drive here.',
    nerd: 'M.2 NVMe, PCIe x4: the m2 slots (m20, m21, m22). Each accepts one NVMe drive; a missing slot is shown as a shop reason.',
  },
  sata: {
    title: 'SATA ports',
    plain:
      'The drive cables plug in here, one per drive bay. A bigger board has more of them (two, three, four, eight).',
    nerd: 'SATA ports (sata0 .. sata7, by board tier: 2, 3, 4, 8), served by the chipset. Each runs a cable to its cell in the drive cage; a drive draws PSU watts.',
  },
  bay: {
    title: 'Drive cage (SATA)',
    plain:
      'Where the storage drives go, along the front of the case. Click it to buy a drive: an HDD is slow and cheap, an SSD is faster. The OS lives on a drive.',
    nerd: 'SATA drive cage (cells sata0 .. sata7, as many as the biggest board the case holds has SATA ports). One cable per drive to its port, one power lead for all.',
  },
  case: {
    title: 'Computer case',
    plain: 'The box everything sits in: the board, the power supply and the drive bays.',
    nerd: 'The chassis. Its size sets the biggest board it holds, and how many fans, of what size.',
  },
  os: {
    title: 'Operating system (on this drive)',
    plain:
      'The OS installed on this drive. Click the badge for its status, queue and uninstall. The monitor only shows its text.',
    nerd: 'Badge for the OS on its storage device: the boot image sits on the drive, the job queue in kernel RAM. Systems on offer: click a drive bay.',
  },
  bat: {
    title: 'Clock battery',
    plain: 'A coin battery that keeps the clock and settings alive when the power is off.',
    nerd: 'CR2032 backing the RTC and CMOS. It has no effect in this game.',
  },
  audio: {
    title: 'Audio chip',
    plain: 'Would make sound. This workshop has no use for it.',
    nerd: 'HD audio codec. Decor.',
  },
  hex: {
    title: 'Decoration',
    plain: 'Just board art.',
    nerd: 'Hex-pattern silkscreen on the board: decor, no effect in the sim.',
  },
  qr: {
    title: 'Decoration',
    plain: 'A sticker. Nothing to see.',
    nerd: 'QR-style sticker on the board: decor, no effect in the sim.',
  },
  psu: {
    title: 'Power supply',
    plain: 'Feeds the whole machine. If parts ask for more power than it has, everything slows down or shuts off.',
    nerd: 'Select it for load and upgrades. The ATX and CPU cables plug into it.',
  },
  crate: {
    title: 'Parts',
    plain: 'Spare parts you own but have not fitted. Open Parts (key 1) and drag them onto the matching socket.',
    nerd: 'What you buy lands here. To swap a part of a running machine, drag the new one on: the machine waits for its job, then swaps it.',
  },
  tray: {
    title: 'Keys on the desk',
    plain: 'Clients leave their jobs here on USB keys. Pick one and plug it into the USB port.',
    nerd: 'The work queue (capped). Old keys hurt your reputation while they wait.',
  },
  usb: {
    title: 'USB port',
    plain:
      'Work comes in here. Plug in one client key and the machine runs that job and writes the answer on the key. The key then pops out and you get paid.',
    nerd: 'PCH USB host, one key at a time. The boot ROM copies the program into RAM, runs it, and writes the result back.',
  },
  power: {
    title: 'Power button',
    plain: 'Turns the machine on and off. Most parts and cables inside it only move while it is off.',
    nerd: 'On needs a PSU and the ATX cable. POST then needs a CPU, the CPU power cable and RAM.',
  },
  'cable.atx': {
    title: 'ATX cable (24-pin)',
    plain: 'The main power cable from the power supply to the motherboard.',
    nerd: 'Carries the 3.3 / 5 / 12 V rails. Without it the power button does nothing.',
  },
  'cable.cpu': {
    title: 'CPU power cable (8-pin)',
    plain: 'Feeds the processor directly from the power supply.',
    nerd: 'EPS 12 V. POST fails with NO CPU POWER without it.',
  },
  'cable.video': {
    title: 'Video cable',
    plain: 'Carries the picture from the motherboard to the monitor.',
    nerd: 'HDMI path from the PCH. The machine also runs without it, but blind.',
  },
  'cable.pcmains': {
    title: 'PC power cord',
    plain: 'Brings electricity from the wall to the power supply. Without it the machine has no power at all.',
    nerd: 'Mains into the PSU inlet. Pulling it on a running machine cuts the power: a hard power-off.',
  },
  laptop: {
    title: 'Laptop',
    plain: 'Your business on one screen. Click it to sit down at it.',
    nerd: 'A 14 inch notebook: the accounts from level 4, marketing and the market from level 5, the servers from level 14.',
  },
  socket: {
    title: 'Wall socket',
    plain: 'The wall socket. The PC and the monitor each plug into one of its holes.',
    nerd: 'All the electricity the machine uses comes through here.',
  },
  'cable.pcie': {
    title: 'PCIe power cable',
    plain: 'Extra power for a graphics card, straight from the power supply.',
    nerd: 'A PCIe slot gives a card 75 W at most. A bigger card takes the rest through its own power cable.',
  },
  'psu.readout': {
    title: 'Power readout',
    plain: 'Shows how much power the machine uses compared with what the supply can give.',
    nerd: 'Load = sum of device watts against the rated budget. Over 100% every clock slows down; over 150% the supply trips.',
  },
  // Zoomed-in processor die (src/render/die/dieview.ts, docs/DIE.md): one id per kind of block, `cpu.<kind>`.
  'cpu.power': {
    title: 'Power',
    plain: 'Where the board’s power enters the chip: the supply voltage arrives through many small pads.',
    nerd: 'vcore from the VRM, one stub per phase. A bigger load needs more phases.',
  },
  'cpu.thermal': {
    title: 'Sensors',
    plain: 'The temperature sensor and the power-management bus.',
    nerd: 'Thermal diode and SVID: the VRM and the throttle read them.',
  },
  'cpu.mc': {
    title: 'Memory controller',
    plain: 'Talks to the memory sticks.',
    nerd: 'MC: the DIMM bus, 6 lanes drawn; latency comes from the RAM spec and sets the cache miss penalty.',
  },
  'cpu.pcie': {
    title: 'PCIe, NVMe and DMI',
    plain: 'The lanes to the chipset, the drives and the cards.',
    nerd: 'The link to the PCH (DMI), the NVMe lanes and the PCIe lanes, all leaving the south edge.',
  },
  'cpu.clock': {
    title: 'Clock',
    plain: 'Sets how fast the processor steps.',
    nerd: 'Core clock domain: the PLL, a divider and multiplier against the base tick, driven by the board crystal.',
  },
  'cpu.usb': {
    title: 'USB',
    plain: 'The door for USB keys.',
    nerd: 'Memory-mapped USB host: the bytes of a key arrive here.',
  },
  'cpu.display': {
    title: 'Display',
    plain: 'Sends the picture to the monitor.',
    nerd: 'The text display device the monitor shows; written through memory-mapped registers.',
  },
  'cpu.intc': {
    title: 'Interrupt controller',
    plain: 'Lets devices interrupt the processor.',
    nerd: 'Intc: pending, mask and vector registers; the lowest line wins, the processor drains its pipeline before it enters the handler.',
  },
  'cpu.timer': {
    title: 'Timer',
    plain:
      'Counts processor cycles and interrupts the processor at a steady interval, so the operating system can take the processor back from a program.',
    nerd: 'Interval timer: a memory-mapped period register (0 = off); each time the count runs out it raises the TIMER interrupt line and restarts.',
  },
  'cpu.mpu': {
    title: 'Memory protection unit',
    plain:
      'Guards memory. A program may only touch its own region; a write outside it is stopped and the program is ended with a fault.',
    nerd: "MPU: memory-mapped region registers checked on every store; a violation sends the CPU to the kernel's fault handler.",
  },
  'cpu.fabric': {
    title: 'System bus',
    plain: 'Joins the caches, the memory controller and the devices.',
    nerd: 'Shared bus: cache misses go to RAM through it, device accesses skip the cache.',
  },
  'cpu.corering': {
    title: 'Ring',
    plain: 'Joins the cores of a server processor to the large cache between them.',
    nerd: 'A stop for each core on both sides of the shared cache; the port of the cache serves one core at a time, the others wait.',
  },
  'cpu.link': {
    title: 'Link to the other processor',
    plain:
      'Memory next to the other processor is reached over this link. That takes longer than the memory next to this one.',
    nerd: 'Socket link: one line at a time, about 1.7 times the latency of near memory; it also carries the orders to drop a line that the other socket wrote.',
  },
  ...CORE_REGIONS,
};

/** Plain explanation of the four job types. */
export const JOB_TYPES: Record<string, string> = {
  log: 'A simple log job: print a few lines. Easy and quick.',
  calc: 'A calculation job: crunch some numbers, then print the answer.',
  checksum: 'A checksum job: add up a block of data to prove it is intact.',
  scan: 'A scan job: sweep through lots of memory. Memory-hungry, so faster RAM helps.',
  db: 'A database job: lots of reads from a fast drive. Needs an operating system and a SATA SSD or better.',
  web: 'A web job: serve a page over the network. Needs a network link.',
  secure: 'A secure job: signs and checks data. Needs a secure module (TPM).',
  gpu: 'A graphics job: heavy parallel work. Needs a graphics card.',
  npu: 'An AI job: neural network work. An AI card or a graphics card does it fast.',
  hpc: 'A heavy compute job: threads that split big work between the cores. Needs OS 4 and a multicore processor.',
};
