<sub>*Hero made by [@ybouane](https://x.com/ybouane).*</sub>
<p align="center">
  <img src="https://crazygl.com/heroes/hero-neon-orbital/banner-full.png" alt="Neon Orbital Integrations" width="640">
</p>

# @crazygl/hero-neon-orbital

A dashboard screenshot at the centre with integration chips orbiting around it on an inclined plane, linked to the dashboard by glowing neon lines that pulse with travelling beads of light. Drag to spin the ring with momentum.

## Demo
[Neon Orbital Integrations](https://crazygl.com/hero/neon-orbital)

## Install

```bash
npm install @crazygl/hero-neon-orbital
```

## Usage

```tsx
import NeonOrbital from '@crazygl/hero-neon-orbital';

export default function Page() {
  return (
    <NeonOrbital
      screenshot="https://crazygl.com/samples/screenshot-dashboard-dark.avif"
      ringTilt={25}
      lineColor="#56e3ff"
      pulseEnabled
    />
  );
}
```

## Customise

- **Screenshot** — `screenshot` (image or video at the centre; aspect auto-derived), plus `screenshotX/Y`, `screenshotScale`, `screenshotTilt`, `screenEmissive`.
- **Chips** — `chips` (one per line, `label | glyph | color`, up to 12), `chipSize`, `outlineIntensity`.
- **Ring** — `ringRadius`, `ringTilt`, `autoRotateSpeed`, `dragSensitivity`, `momentumDecay`.
- **Connection lines** — `lineColor`, `lineOpacity`, `pulseEnabled`, `pulseSpeed`, `pulseBrightness`.
- **Atmosphere** — `haloColor`, `haloStrength`, `bgCenter` / `bgEdge` radial backdrop, `transparentBackground`, `parallaxStrength`.

## Best for

- iPaaS and automation platforms; integration marketplaces.
- Premium SaaS launch pages that plug into many tools.
- Developer-tool and API products saying "we connect to everything you use."



This hero is part of [CrazyGL](https://crazygl.com), a collection of production-ready WebGL, canvas, 3D, and typography effects. Every CrazyGL hero ships with an agent-ready `SKILL.md` file that helps developers and coding agents adapt the effect into custom landing pages and interactive experiences.
