// The Performance overlay (docs/UI.md "Performance overlay"): what each part of the PC does now, with less on screen the farther the camera is.
import { computed, effect } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { PerfFeed } from './perfFeed';
import * as models from './perfModel';
import { PerfPill } from './PerfPill';
import * as card from './PerfCard';
import { PerfPlacer } from './perfPlacer';
import type { PerfShow } from './nextShow';
import type { PerfScene } from './perfScene';

type PerfModel = models.PerfModel;

/** The time a level takes to fade out as the next fades in (the CSS has the same). */
const FADE_MS = 200;
const HITS = new Set(['codeCache', 'dataCache', 'l2Cache']);

interface HudProps {
  scene: PerfScene;
  feed: PerfFeed;
  /** The overlay is on and nothing covers the world. */
  on: boolean;
  /** The player's hand carries something: the pills go until it lets go. */
  away?: boolean;
}

/** The numbers go to the placer and the placer follows the camera, for as long as the overlay is on. */
function usePlacer({ scene, feed, on }: HudProps) {
  const model = useMemo(() => computed(() => (feed.now.value ? models.modelOf(feed.now.value) : null)), [feed]);
  const placer = useMemo(() => new PerfPlacer(scene, model), [scene, model]);
  useEffect(() => {
    if (!on) {
      // oxlint-disable-next-line unicorn/no-useless-undefined -- noImplicitReturns needs the value
      return undefined;
    }
    feed.want(true);
    const stop = effect(() => {
      // Read the three signals so that the effect runs again when one of them changes.
      const watched = [scene.moved(), model.value, placer.tip.value];
      if (watched.length > 0) {
        placer.update();
      }
    });
    return () => {
      stop();
      feed.want(false);
      placer.stop();
    };
  }, [on, scene, feed, placer, model]);
  return { model, placer };
}

/** What shows now, and the level before it while that fades out. */
function useFade(show: PerfShow | null): PerfShow[] {
  const [seen, setSeen] = useState<{ now: PerfShow | null; out: PerfShow | null }>({ now: null, out: null });
  const level = show?.level,
    before = seen.now?.level;
  useEffect(() => {
    setSeen((s) => ({ now: show, out: s.now?.level === show?.level ? s.out : s.now }));
  }, [show]);
  useEffect(() => {
    const t = setTimeout(() => {
      setSeen((s) => ({ ...s, out: null }));
    }, FADE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [level]);
  // (the render between the change and the effect)
  const out = before === level ? seen.out : seen.now;
  return [show, out?.level === level ? null : out].filter((s) => s !== null);
}

interface LayerProps {
  show: PerfShow;
  model: PerfModel;
  placer: PerfPlacer;
  scene: PerfScene;
}

/** One part fills the view: its card, and for the open die the hit rates on their caches. */
function OnePart({ show, model, placer }: LayerProps) {
  const it = model.byId.get(show.level.slice(5)),
    marks = show.marks ? (it?.rows.filter((r) => HITS.has(r.key)) ?? []) : [];
  const slowRam = model.items.some((x) => x.kind === 'ram' && x.why !== null);
  return it ? (
    <>
      <card.PerfCard
        it={it}
        placer={placer}
        place={`card|${it.id}`}
        without={marks.map((r) => r.key)}
        slowTime={slowRam ? 'time.ram' : null}
      />
      {marks.map((r) => (
        <card.DieMark key={r.key} row={r} placer={placer} />
      ))}
    </>
  ) : null;
}

function Pills({ show, model, placer, scene }: LayerProps) {
  const { level } = show;
  return level === 'case' || level === 'board' ? (
    <>
      {show.ids.map((id) => {
        const it = model.byId.get(id);
        return it ? <PerfPill key={id} it={it} level={level} placer={placer} closer={scene.closer} /> : null;
      })}
    </>
  ) : null;
}

/** The full card beside the pill that the pointer or the keyboard is on. */
function Tip({ model, placer }: Pick<LayerProps, 'model' | 'placer'>) {
  const id = placer.tip.value,
    it = id === null ? undefined : model.byId.get(id);
  return it ? <card.PerfCard key={it.id} it={it} placer={placer} place="tip" /> : null;
}

/** A tap beside the pill closes its card. */
function useTapAway(placer: PerfPlacer): void {
  useEffect(() => {
    const down = (e: PointerEvent): void => {
      if (!(e.target instanceof Element && e.target.closest('.pf-pill'))) {
        placer.tip.value = null;
      }
    };
    globalThis.addEventListener('pointerdown', down, true);
    return () => {
      globalThis.removeEventListener('pointerdown', down, true);
    };
  }, [placer]);
}

export function PerfHud(props: HudProps): JSX.Element | null {
  const { model, placer } = usePlacer(props),
    m = model.value,
    show = placer.show.value;
  const layers = useFade(show);
  useTapAway(placer);
  if (!props.on || !m || !show) {
    return null;
  }
  if (!m.powered) {
    return <div class="st-hud pf-hud">{show.level === 'room' ? null : <card.PcOff placer={placer} />}</div>;
  }
  const { scene, away = false } = props;
  return (
    <div class={`st-hud pf-hud ${away ? 'away' : ''}`}>
      {layers.map((s) => (
        <div key={s.level} class={`pf-level ${s === show ? '' : 'out'}`} aria-hidden={s !== show}>
          <Pills show={s} model={m} placer={placer} scene={scene} />
          {s.level.startsWith('part:') && <OnePart show={s} model={m} placer={placer} scene={scene} />}
        </div>
      ))}
      <Tip model={m} placer={placer} />
    </div>
  );
}
