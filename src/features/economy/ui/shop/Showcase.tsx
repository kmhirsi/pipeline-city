import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import * as keptStage from './keptStage';
import { PartArt } from './PartArt';
import type { Object3D } from 'three';
import type { Viewer } from '@/core/render/three/viewer';
import { openSettings, settingsOpen } from '@/core/ui/state';
import { Icon } from '@/core/ui/kit/Icons';
import type * as showcaseTypes from '@/features/board/render/three/showcase';

type Build = (specId: string) => Object3D | null;
interface Studio {
  frame: () => HTMLElement | null;
}

/** Fit the viewer to the host, and to the studio frame when there is one (the dock grows with a part's variants). */
function fitShowcase(el: HTMLElement, vw: Viewer, studio?: Studio): void {
  const f = studio?.frame();
  if (studio && f) {
    const s = el.getBoundingClientRect(),
      b = f.getBoundingClientRect();
    vw.setInsets({
      left: Math.max(0, b.left - s.left),
      right: Math.max(0, s.right - b.right),
      top: Math.max(0, b.top - s.top),
      bottom: Math.max(0, s.bottom - b.bottom),
    });
  }
  vw.resize();
}

/** Dev only: `?preview=rack` in the page's address puts a model the game does not have yet in every part's place. */
const previews = (): boolean =>
  import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('preview');
async function previewOf(build: Build): Promise<Build> {
  if (import.meta.env.DEV) {
    const { previewed } = await import('@/features/board/render/three/showcase/rack');
    return previewed(build);
  }
  return build;
}

/**
 * The showcase: the part you picked as a 3D model on a turntable. Its pointers read as the game's (`core/render/three/pad.ts`): drag to pan, right-drag or
 * two fingers swiped together to turn it, scroll or pinch to zoom toward a point, double-click or double-tap to reset. The viewer
 * and the part builders load on the first look, so the shop opens as fast as before; the shop keeps its viewer when it closes (`keptStage.ts`).
 * The part's still picture shows until the model has been drawn.
 * `studio`: the Gallery's look (the stage fills the screen, its bar is the studio's pill bar with Graphics, and the part is framed in the box
 * `frame` names: the viewer's insets are that box's edges measured from the stage).
 */

/** The part builders, a server's too. */
async function builders(): Promise<typeof showcaseTypes> {
  const sc = await import('@/features/board/render/three/showcase');
  await sc.loadServerParts();
  return sc;
}

/** `none`: the part has no model. `failed`: no 3D here. */
type ShowState = 'loading' | 'ready' | 'none' | 'failed';

function startShowcase(opts: {
  host: { current: HTMLDivElement | null };
  studio: Studio | undefined;
  stage: { current: keptStage.Stage | null };
  build: { current: Build | null };
  setState: (s: ShowState) => void;
}): () => void {
  let dead = false;
  let ro: ResizeObserver | null = null;
  const { host, studio, stage, build, setState } = opts;
  const load = async () => {
    try {
      const [v, sc] = await Promise.all([import('@/core/render/three/viewer'), builders()]);
      const model = previews() ? await previewOf(sc.buildShowcaseModel) : sc.buildShowcaseModel;
      if (dead || !host.current) {
        return;
      }
      const el = host.current;
      const on = keptStage.mountStage(v.mountViewer, el, studio === undefined),
        vw = on.viewer;
      stage.current = on;
      build.current = model;
      // (the panels' own size changes too: the dock grows with a part's variants)
      const fit = () => {
        fitShowcase(el, vw, studio);
      };
      ro = new ResizeObserver(fit);
      ro.observe(el);
      const f = studio?.frame();
      if (f) {
        ro.observe(f);
      }
      fit();
      setState('ready');
    } catch {
      if (!dead) {
        setState('failed');
      }
    }
  };
  void load();
  return () => {
    dead = true;
    ro?.disconnect();
    stage.current?.leave();
    stage.current = null;
  };
}

function useShowcaseViewer(opts: {
  host: { current: HTMLDivElement | null };
  studio: Studio | undefined;
  specId: string;
  turning: boolean;
}): { stage: { current: keptStage.Stage | null }; state: ShowState; drawn: string | null } {
  const { host, studio, specId, turning } = opts;
  const stage = useRef<keptStage.Stage | null>(null);
  const build = useRef<Build | null>(null);
  const [state, setState] = useState<ShowState>('loading');
  // the part whose model the stage has drawn
  const [drawn, setDrawn] = useState<string | null>(null);

  useEffect(
    () =>
      startShowcase({
        host,
        studio,
        stage,
        build,
        setState,
      }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- one viewer for the life of this view: the host and the studio do not change under it
    [],
  );

  useEffect(() => {
    if (state !== 'ready' && state !== 'none') {
      return;
    }
    const has = stage.current?.show(specId, build.current, () => {
      setDrawn(specId);
    });
    setState(has === true ? 'ready' : 'none');
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- runs when the viewer comes up or the part changes, not when this effect flips 'ready' and 'none'
  }, [specId, state === 'loading' || state === 'failed']);

  useEffect(() => {
    stage.current?.viewer.setAutoTurn(turning);
  }, [turning, state]);

  return { stage, state, drawn };
}

export function Showcase({
  specId,
  onClose,
  studio,
}: {
  specId: string;
  onClose: () => void;
  studio?: Studio;
}): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const [turning, setTurning] = useState(true);
  const { stage, state, drawn } = useShowcaseViewer({ host, studio, specId, turning }),
    waits = state === 'loading' || (state === 'ready' && drawn !== specId);

  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class={`showcase ${studio ? 'studio' : ''}`} role="group" aria-label="3D view">
      <div class={`showcase-host ${waits ? 'waits' : ''}`} ref={host} />
      {waits && (
        <div class="showcase-note showcase-still">
          <PartArt id={specId} fill />
        </div>
      )}
      {state === 'none' && <div class="showcase-note mute">No 3D model for this item yet.</div>}
      {state === 'failed' && <div class="showcase-note mute">3D view is not available here.</div>}
      <ShowcaseBars studio={studio} turning={turning} setTurning={setTurning} stage={stage} onClose={onClose} />
    </div>
  );
}

function ShowcaseBars(opts: {
  studio: Studio | undefined;
  turning: boolean;
  setTurning: (v: boolean) => void;
  stage: { current: keptStage.Stage | null };
  onClose: () => void;
}) {
  const { studio, turning, setTurning, stage, onClose } = opts;
  const { spin, reset } = spinReset({ studio, turning, setTurning, stage });
  if (studio) {
    return (
      <div class="showcase-bar mode-bar mode-top bld-util" role="toolbar" aria-label="View">
        {spin}
        {reset}
        <i class="mode-sep" aria-hidden="true" />
        <button
          type="button"
          class={settingsOpen.value ? 'on' : ''}
          aria-haspopup="dialog"
          title="Picture, light and detail settings"
          onClick={() => {
            openSettings('studio');
          }}
        >
          <Icon name="sliders" size={12} />
          Settings
        </button>
      </div>
    );
  }
  return (
    <div class="showcase-bar">
      <span
        class="mute showcase-hint"
        title="Drag: pan. Right-drag, or two fingers swiped together: turn. Scroll or pinch: zoom. Double-click or double-tap: reset."
      >
        Pan · turn · zoom
      </span>
      {spin}
      {reset}
      <button type="button" title="Back to the picture" aria-label="Close 3D view" onClick={onClose}>
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}

function spinReset(opts: {
  studio: Studio | undefined;
  turning: boolean;
  setTurning: (v: boolean) => void;
  stage: { current: keptStage.Stage | null };
}): { spin: JSX.Element; reset: JSX.Element } {
  const { studio, turning, setTurning, stage } = opts;
  // (in the studio the buttons carry an icon, as Build my PC's view options do)
  return {
    spin: (
      <button
        type="button"
        class={turning ? 'on' : ''}
        aria-pressed={turning}
        title="Turn by itself"
        onClick={() => {
          setTurning(!turning);
        }}
      >
        {studio && <Icon name="spin" size={12} />}Spin
      </button>
    ),
    reset: (
      <button type="button" title="Reset the view (double-click)" onClick={() => stage.current?.viewer.reset()}>
        {studio && <Icon name="reset" size={12} />}Reset
      </button>
    ),
  };
}
