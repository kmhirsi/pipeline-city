// One tick of the thermal model. Called from ThermalModel.step.
import { deviceSpec, findDevices, fittedRadiator, isServer, specOfDevice } from './board';
import { coolerOver, installedSupplies, supplyWatts, workingCpus, workingSupplies } from './boardPower';
import { serverAir } from './serverAir';
import type * as airTypes from './serverAir';
import type * as boardTypes from './board';
import { BOARD_TIERS } from './specs';
import { CASE_FAN_K, LOOP_BLOCK_K, parseStepOpts } from './thermalCore';
import type * as thermalCoreTypes from './thermalCore';
import {
  cardDrawW,
  kindLoad,
  lastTickTherm,
  makePowerOf,
  serverDraw,
  pruneDevices,
  psuDraw,
  ramAtOf,
  throttleOf,
  vrmAtOf,
} from './thermalStepSupport';
import type * as thermalStepSupportTypes from './thermalStepSupport';
import { caseAir, coolerCoeff, stepCoolant, stepDeviceTemps, stepVrm } from './thermalHeat';

/**
 * Advance one base tick. `opts` is either a `Loads` map (the old second argument) or a `ThermalStepOpts` object.
 */
export function runThermalStep(
  model: thermalStepSupportTypes.ThermalRuntime,
  board: boardTypes.Board,
  opts: thermalCoreTypes.Loads | thermalCoreTypes.ThermalStepOpts = {},
): void {
  applyThermalHeat(gatherThermal(model, board, opts));
}

function boardVrmSpecs(tier: number): {
  vspec: (typeof BOARD_TIERS)[number]['vrm'];
  rspec: (typeof BOARD_TIERS)[number]['ramVrm'];
} {
  const boardSpec = BOARD_TIERS[tier];
  if (boardSpec === undefined) {
    throw new Error(`unknown board tier ${tier}`);
  }
  return { vspec: boardSpec.vrm, rspec: boardSpec.ramVrm };
}

const workingSticks = (board: boardTypes.Board) => findDevices(board, 'ram').filter((d) => d.burnt !== true);

function gatherThermal(
  model: thermalStepSupportTypes.ThermalRuntime,
  board: boardTypes.Board,
  opts: thermalCoreTypes.Loads | thermalCoreTypes.ThermalStepOpts,
) {
  const { loads, powered, fans, fed } = parseStepOpts(opts);
  const supplies = workingSupplies(board, fed);
  const { tripped } = model.power;
  const live = powered && supplies.length > 0 && !tripped && board.burnt !== true;
  const { vspec, rspec } = boardVrmSpecs(board.tier);
  const load = kindLoad(loads);
  const cpuLoad = Math.max(0, ...findDevices(board, 'cpu').map((d) => load(d)));
  const therm = lastTickTherm(model, board);
  const vrmThrottle = throttleOf(model.vrm, vspec);
  const ramThrottle = throttleOf(model.ramVrm, rspec);
  pruneDevices(model, board);
  const wind = isServer(board) ? serverAir({ board, live, ...lastTick(model, board) }) : null;
  const own = wind && serverDraw(wind, supplies);
  const powerOf = makePowerOf({ board, live, fans, load, cpuLoad, therm, vrmThrottle, ramThrottle, own });
  const vrmAt = vrmAtOf({ cpus: workingCpus(board), live, vspec, powerOf });
  const ramAt = ramAtOf({ ramDevs: workingSticks(board), live, rspec, powerOf });
  const budget = supplyWatts(supplies);
  const drawn = psuDraw({ live, tripped, board, budget, vrmAt, ramAt, powerOf });
  const radFit = fittedRadiator(board);
  const radSide = fans.radSide ?? radFit?.side ?? null;
  const airW =
    cardDrawW({ board, effLive: drawn.effLive, psuFactor: drawn.psuFactor, powerOf }) +
    (radSide === 'front' ? model.loopRejectW : 0);
  const { air, caseRiseC, airOf } = caseAir({ board, fans, airW, effLive: drawn.effLive, wind });
  Object.assign(model, { air, caseRiseC });
  return {
    model,
    board,
    fans,
    vspec,
    rspec,
    therm,
    vrmThrottle,
    ramThrottle,
    powerOf,
    budget,
    drawn,
    radFit,
    radSide,
    air,
    airOf,
    wind,
    supplies,
  };
}

/** What a server's management controller reads before it sets the fans: the temperatures and the processors' draw of the last tick. */
function lastTick(model: thermalStepSupportTypes.ThermalRuntime, board: boardTypes.Board) {
  return {
    tempOf: (id: string) => model.devices.get(id)?.tempC ?? model.ambientC,
    cpuW: workingCpus(board).reduce((w, d) => w + (model.devices.get(d.id)?.powerW ?? 0), 0),
  };
}

/** What each supply of a server gives: they share the load, each by its size. */
function supplyReports(
  board: boardTypes.Board,
  working: ReturnType<typeof workingSupplies>,
  totalW: number,
): thermalCoreTypes.SupplyReport[] {
  const all = supplyWatts(working);
  return installedSupplies(board).map(({ dev, spec }) => {
    const ok = working.some((s) => s.dev === dev);
    return { slot: dev.slot, watts: spec.watts, ok, loadW: ok ? (totalW * spec.watts) / all : 0 };
  });
}

/** The cooling of each processor: a PC has one cooler, a server's sockets each have their own heatsink in the same air. */
function coolerOf(board: boardTypes.Board, wind: airTypes.ServerAir | null, coolerK: number) {
  return (cpu: boardTypes.InstalledDevice): number => {
    if (!wind) {
      return coolerK;
    }
    const sink = coolerOver(board, cpu);
    return sink ? wind.sinkK(specOfDevice(sink, 'cooler')) : 0;
  };
}

function applyThermalHeat(ctx: ReturnType<typeof gatherThermal>): void {
  const { model, board, fans, therm, powerOf, budget, drawn, radFit, radSide, air, airOf, wind, supplies } = ctx;
  const cooler = findDevices(board, 'cooler').find((d) => d.burnt !== true);
  const coolerKind = cooler === undefined ? undefined : deviceSpec(cooler);
  const coolerSpec = coolerKind !== undefined && coolerKind.kind === 'cooler' ? coolerKind : null;
  const { coolerK, cpuAir, loop, loopK } = coolerCoeff({ cooler, coolerSpec, fans, effLive: drawn.effLive, board });
  const pumping = loop !== undefined && drawn.effLive && fans.cpu;
  const blockK = pumping ? LOOP_BLOCK_K : 0;
  const radK = pumping ? loopK : 0;
  const airInC = model.ambientC + (radSide === 'top' ? air.north.riseC : 0);
  const rejectW = loop
    ? Math.max(0, loop.pumpPerC * (model.loopC - model.ambientC) + radK * (model.loopC - airInC))
    : 0;
  const { cpus, partsW } = stepDeviceTemps({
    board,
    model,
    effLive: drawn.effLive,
    psuFactor: drawn.psuFactor,
    powerOf,
    airOf,
    air,
    coolerK: coolerOf(board, wind, coolerK),
    wind,
    therm,
  });
  // the coolant: what the block brought in less what the radiator gave away
  stepCoolant({ model, loop, pumping, blockK, rejectW, cpus, radFit, radSide });
  applyVrmPair(ctx, cpuAir);
  const totalW = drawn.drawn + partsW;
  model.power = {
    totalW,
    vrmLossW: drawn.effLive ? drawn.vrmNow.loss + drawn.ramNow.loss : 0,
    budgetW: budget,
    psuFactor: drawn.psuFactor,
    off: !drawn.effLive,
    tripped: drawn.nowTripped,
    ...(wind ? { supplies: supplyReports(board, supplies, totalW) } : {}),
  };
}

function applyVrmPair(ctx: ReturnType<typeof gatherThermal>, cpuAir: number): void {
  const { model, board, fans, vspec, rspec, vrmThrottle, ramThrottle, drawn, air } = ctx;
  const north = { k: drawn.effLive ? air.north.fans * CASE_FAN_K : 0, rise: air.north.riseC };
  stepVrm({
    board,
    v: model.vrm,
    vspec,
    now: drawn.vrmNow,
    throttle: vrmThrottle,
    live: drawn.effLive,
    sinkKind: 'vrm-sink',
    ambientC: model.ambientC,
    caseRiseC: north.rise,
    sinkFanOn: fans.vrm,
    cpuAir,
    caseAirK: north.k,
  });
  stepVrm({
    board,
    v: model.ramVrm,
    vspec: rspec,
    now: drawn.ramNow,
    throttle: ramThrottle,
    live: drawn.effLive,
    sinkKind: 'ram-sink',
    ambientC: model.ambientC,
    caseRiseC: north.rise,
    sinkFanOn: fans.ram,
    cpuAir,
    caseAirK: north.k,
  });
}
