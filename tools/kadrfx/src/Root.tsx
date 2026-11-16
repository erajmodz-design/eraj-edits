// KADR -> Remotion bridge. One composition, driven by props from tools/kadr.py:
//  {w,h,fps,frames, a, b?, trans?: {name, props}, effects?: [{name, props}], overlay?: {name, props}}
// Any numeric prop may be [from, to] (or [from, to, "in"|"out"|"io"]) and is animated over the clip.
import React from 'react';
import {Composition, staticFile, useCurrentFrame, useVideoConfig, interpolate, Easing, Solid, AbsoluteFill, HtmlInCanvas, OffthreadVideo} from 'remotion';
import {Video} from '@remotion/media';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {fade} from '@remotion/transitions/fade';
import {slide} from '@remotion/transitions/slide';
import {wipe} from '@remotion/transitions/wipe';
import {cube} from '@remotion/transitions/cube';
import {flip} from '@remotion/transitions/flip';
import {clockWipe} from '@remotion/transitions/clock-wipe';
import {bookFlip} from '@remotion/transitions/book-flip';
import {zoomBlur as zoomBlurT} from '@remotion/transitions/zoom-blur';
import {dreamyZoom} from '@remotion/transitions/dreamy-zoom';
import {filmBurn as filmBurnT} from '@remotion/transitions/film-burn';
import {linearBlur} from '@remotion/transitions/linear-blur';
import {zoomInOut} from '@remotion/transitions/zoom-in-out';
import {iris} from '@remotion/transitions/iris';
import {dissolve} from '@remotion/transitions/dissolve';
import {ripple} from '@remotion/transitions/ripple';
import {crosswarp} from '@remotion/transitions/crosswarp';
import {crossZoom} from '@remotion/transitions/cross-zoom';
import {swap} from '@remotion/transitions/swap';
import {pushCut} from '@remotion/transitions/push-cut';
import {blurSlide} from '@remotion/transitions/blur-slide';
import {glow} from '@remotion/effects/glow';
import {chromaticAberration} from '@remotion/effects/chromatic-aberration';
import {shatter} from '@remotion/effects/shatter';
import {tear} from '@remotion/effects/tear';
import {lightTrail} from '@remotion/effects/light-trail';
import {starburst} from '@remotion/effects/starburst';
import {tvSignalOff} from '@remotion/effects/tv-signal-off';
import {shine} from '@remotion/effects/shine';
import {lightLeak} from '@remotion/effects/light-leak';
import {zoomBlur} from '@remotion/effects/zoom-blur';
import {filmBurn} from '@remotion/effects/film-burn';
import {barrelDistortion} from '@remotion/effects/barrel-distortion';
import {noiseDisplacement} from '@remotion/effects/noise-displacement';
import {pixelDissolve} from '@remotion/effects/pixel-dissolve';
import {scanlines} from '@remotion/effects/scanlines';
import {halftone} from '@remotion/effects/halftone';
import {outline} from '@remotion/effects/outline';
import {vignette} from '@remotion/effects/vignette';
import {wave} from '@remotion/effects/wave';
import {fisheye} from '@remotion/effects/fisheye';
import {mirror} from '@remotion/effects/mirror';
import {lensBlur} from '@remotion/effects/lens-blur';
import {evolve} from '@remotion/effects/evolve';

const TRANS: Record<string, (p: any) => any> = {fade, slide, wipe, cube, flip, clockWipe, bookFlip, zoomBlur: zoomBlurT, dreamyZoom,
  filmBurn: filmBurnT, linearBlur, zoomInOut, iris, dissolve, ripple, crosswarp, crossZoom, swap, pushCut, blurSlide};
const FX: Record<string, (p: any) => any> = {glow, chromaticAberration, shatter, tear, lightTrail, starburst, tvSignalOff, shine,
  lightLeak, zoomBlur, filmBurn, barrelDistortion, noiseDisplacement, pixelDissolve, scanlines, halftone, outline, vignette, wave,
  fisheye, mirror, lensBlur, evolve};
const EASE: Record<string, (t: number) => number> = {in: Easing.in(Easing.cubic), out: Easing.out(Easing.cubic), io: Easing.inOut(Easing.cubic)};

const anim = (props: any, frame: number, n: number) => {
  const out: any = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (Array.isArray(v) && v.length >= 2 && typeof v[0] === 'number' && typeof v[1] === 'number') {
      out[k] = interpolate(frame, [0, Math.max(n - 1, 1)], [v[0], v[1]], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
        easing: typeof v[2] === 'string' ? EASE[v[2]] : undefined});
    } else out[k] = v;
  }
  return out;
};
const fxList = (effects: any[], frame: number, n: number) =>
  (effects || []).map((e) => { const f = FX[e.name]; if (!f) throw new Error('unknown effect ' + e.name); return f(anim(e.props, frame, n)); });

// Effects need a GPU: on this CPU-only server <Video effects> renders black and <HtmlInCanvas> white (tested 2026-11-16).
// Transitions work. KADR refuses rfx=/ovl= unless KADR_GPU=1.
const Clip: React.FC<{src: string; effects?: any[]}> = ({src, effects}) => {
  const frame = useCurrentFrame(); const {durationInFrames} = useVideoConfig();
  if (!effects || !effects.length) return <OffthreadVideo src={staticFile(src)} muted style={{width: '100%', height: '100%'}} />;
  return <Video src={staticFile(src)} muted effects={fxList(effects, frame, durationInFrames)} style={{width: '100%', height: '100%'}} />;
};
const Over: React.FC<{o: any}> = ({o}) => {
  const frame = useCurrentFrame(); const {durationInFrames, width, height} = useVideoConfig();
  return <Solid width={width} height={height} color="#000000" effects={fxList([o], frame, durationInFrames)} />;
};

export const Fx: React.FC<any> = (p) => {
  if (p.overlay) return <AbsoluteFill style={{background: '#000'}}><Over o={p.overlay} /></AbsoluteFill>;
  if (p.trans) {
    const make = TRANS[p.trans.name]; if (!make) throw new Error('unknown transition ' + p.trans.name);
    return (
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={p.frames}><Clip src={p.a} /></TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={make(p.trans.props || {})} timing={linearTiming({durationInFrames: p.frames})} />
        <TransitionSeries.Sequence durationInFrames={p.frames}><Clip src={p.b} /></TransitionSeries.Sequence>
      </TransitionSeries>
    );
  }
  return <Clip src={p.a} effects={p.effects} />;
};

export const Root: React.FC = () => (
  <Composition id="Fx" component={Fx} durationInFrames={30} fps={60} width={1280} height={720}
    defaultProps={{w: 1280, h: 720, fps: 60, frames: 30, a: 'a.mp4'}}
    calculateMetadata={({props}: any) => ({durationInFrames: props.frames, fps: props.fps, width: props.w, height: props.h})} />
);
