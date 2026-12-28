// What each compared stat means, in plain words for a newcomer (keyed by CompareRow.key); the picker's bars show it as their tooltip.
export const STAT_HELP: Record<string, string> = {
  board: 'The biggest motherboard this case can hold. A bigger board has more slots and a stronger power regulator.',
  dimm: 'How many memory sticks the board can hold. More sticks means more memory for bigger jobs.',
  slots: 'Total places for parts on the board.',
  cards:
    'How many big cards of one kind get jobs. On most boards only the first graphics card and the first AI card work. Where two share the jobs, the machine works on two at the same time.',
  boardlanes: 'How many lanes all its card slots have together. A wide card needs a wide slot to work at full speed.',
  regulator: 'The most current it can give the processor. A processor that needs more makes errors or does not run.',
  programs: 'How many programs the OS can run at the same time. More means more jobs done in parallel.',
  queue: 'How many jobs can wait in line for the OS. A longer queue means fewer jobs turned away.',
  memory: 'Memory the OS needs fitted before it will run. Lower is easier to meet.',
  disk: 'Drive space the OS takes up when installed. Lower leaves more room for jobs.',
  speed:
    'How quickly the processor finishes one job (clock speed times how clever its design is). Higher brings each job back sooner.',
  allcores:
    'The work of all its cores together, when enough jobs wait to keep them busy. Higher finishes a long line of jobs sooner.',
  cores: 'Each core works on a job of its own. More cores means more jobs at the same time, not a quicker job.',
  threads:
    'How many parts of one large calculation it can take at the same time. A second thread on a core works only while the first one waits, so it adds little to other jobs.',
  power: 'Electricity it draws while working. Lower is better: it costs less and leaves room on the power supply.',
  size: 'How much it can hold. More lets bigger jobs fit.',
  airflow:
    'How much air it moves, compared with a basic fan. More air keeps parts cooler, and each extra fan on a heatsink gains a little less.',
  fansize: 'The width of the fan. A fan only fits a spot of its own size.',
  life: 'How long it works before it wears out, beside a usual part. It shows signs before it fails.',
  condition:
    'What is left of a second-hand part. It falls while the PC is on. At 0% the part runs at half speed. A new part stays at 100%.',
  latency: 'How long one read takes, in ticks. Lower is better: the processor waits less.',
  watts: 'The most power the supply can deliver. Everything you fit must add up to less than this.',
  cooling:
    'Heat carried away for each degree it is hotter than the room. Higher keeps parts cooler, so they throttle less.',
  lanes:
    'How many things the card does at the same instant, all following the same instructions. More lanes means big batches finish sooner.',
  sms: 'How many compute cores (streaming multiprocessors) the card has. Each runs its own share of the lanes side by side, so more SMs finish a big launch sooner.',
  warps:
    'How many groups of lanes each SM keeps ready. While one group waits for memory another runs, so more warps hide the memory wait.',
  l2: 'The cache shared by every SM. A line one SM fetched is already there for the others, so repeated reads skip the slow card memory. Zero means the card has none.',
  cardclk:
    'How fast the card runs compared with a processor at its stock clock. Higher means every step of its work takes less time.',
  cardmem: 'The memory on the card itself. The work and its data are copied in first, so bigger jobs need more.',
  cells:
    'How many multiply-and-add cells the matrix unit has. More cells means each layer of a network finishes in fewer steps.',
  memjobs:
    'How much faster a job that jumps around in memory runs with this module, measured on a pipelined CPU with DDR3. 1x means no help. With faster memory the gain is smaller.',
  mathjobs:
    'How much faster a job full of sums with fractions runs with this module, measured on a pipelined CPU. 1x means no help.',
  measure: 'How long the module takes to check each word of memory. Lower is better: a secure job starts sooner.',
  attest: 'How long the module takes to sign a statement about what is running. Lower is better.',
  surcharge:
    'Extra processor cycles every memory access costs while a secure job runs (the encryption). Lower is better.',
  throughput: 'How many bytes per second it moves once a read has started. Higher loads and saves faster.',
};
