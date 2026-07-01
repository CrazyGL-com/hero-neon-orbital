import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from 'react';
import CrazyGLWrapper, { useContent, useHeroReady, } from '@crazygl/core';
import metadata from './metadata.json';
import './style.css';
/* ─────────────────────────────────────────────────────────────────────────
   Neon Orbital Integrations — a dashboard screenshot at the centre, with
   integration chips orbiting around it on an inclined plane. Glowing neon
   lines connect each chip to the dashboard centre, carrying animated
   pulse beads that travel along the line in alternating directions.

   Layered structure (back → front):
     1. CSS radial gradient backdrop (deep navy centre → near-black edge).
     2. Soft additive halo plane behind the dashboard.
     3. Dashboard screenshot at the centre.
     4. Connection lines from each chip back to the dashboard (pulse shader).
     5. Orbital ring of integration chips (rounded-square cards with icon
        glyph + label, additive neon outline).
     6. Pointer parallax (small camera shift).

   Interaction:
     • Drag anywhere on the canvas to spin the ring around its Y axis.
     • Release with velocity to apply momentum that decays exponentially.
     • Auto-rotate keeps the ring moving slowly when idle.

   References:
     - hero-orbital-carousel/CarouselStage.tsx — drag + momentum + ring layout.
     - hero-ai-console-portal/PortalStage.tsx — billboard cards + custom
       shader for animated pulses.
     - hero-chrome-reactor/ReactorStage.tsx — orbiting labels on tilted plane.
   ───────────────────────────────────────────────────────────────────────── */
const OrbitalStage = React.lazy(() => import('./OrbitalStage'));
/* Maximum chips we can render — matches MAX_CHIPS in OrbitalStage. */
const MAX_CHIPS = 12;
const DEFAULT_CHIPS = [
    { label: 'Slack', glyph: 'S', color: '#56e3ff' },
    { label: 'GitHub', glyph: 'G', color: '#dceaff' },
    { label: 'Stripe', glyph: '$', color: '#a070ff' },
    { label: 'AWS', glyph: 'A', color: '#ffb45a' },
    { label: 'Notion', glyph: 'N', color: '#dceaff' },
    { label: 'Linear', glyph: 'L', color: '#3cffe0' },
    { label: 'Webhooks', glyph: 'W', color: '#56e3ff' },
    { label: 'Postgres', glyph: 'Pg', color: '#6ab2ff' },
];
function normaliseChipRow(row) {
    if (row && typeof row === 'object') {
        const label = typeof row.label === 'string' && row.label.length > 0 ? row.label : 'App';
        const glyph = typeof row.glyph === 'string' && row.glyph.length > 0
            ? row.glyph
            : (label[0] ?? 'A');
        const color = typeof row.color === 'string' && row.color.length > 0 ? row.color : '#56e3ff';
        return { label, glyph, color };
    }
    if (typeof row === 'string') {
        return parseChipLine(row);
    }
    return { label: 'App', glyph: 'A', color: '#56e3ff' };
}
function parseChipLine(line) {
    const parts = line.split('|').map((p) => p.trim());
    const label = parts[0] || 'App';
    const glyph = parts[1] || (label[0] ?? 'A');
    const color = parts[2] || '#56e3ff';
    return { label, glyph, color };
}
function NeonOrbitalHero(props) {
    const { size, input, seed, reducedMotion, rootRef, 
    // Screenshot
    screenshot = 'https://crazygl.com/samples/screenshot-dashboard-dark.avif', screenshotX = 0, screenshotY = 0, screenshotScale = 0.8, screenshotTilt = 0, screenEmissive = 0.55, 
    // Chips
    chips, chipSize = 0.45, outlineIntensity = 1.0, 
    // Ring
    ringRadius = 2.5, ringTilt = 25, autoRotateSpeed = 0.15, dragSensitivity = 0.4, momentumDecay = 0.95, 
    // Connection lines
    lineColor = '#56e3ff', lineOpacity = 0.75, pulseEnabled = true, pulseSpeed = 0.8, pulseBrightness = 1.5, 
    // Atmosphere
    haloColor = '#56e3ff', haloStrength = 0.4, bgCenter = '#0a1230', bgEdge = '#02040a', transparentBackground = false, 
    // Motion
    parallaxStrength = 0.35, } = props;
    const content = useContent(props);
    useHeroReady(props);
    const [mounted, setMounted] = React.useState(false);
    React.useEffect(() => setMounted(true), []);
    /* Parse chips from string (textarea) or array (programmatic). The
       textarea is the source of truth for count — number of orbiting chips
       equals chipList.length (capped at MAX_CHIPS). */
    const chipList = React.useMemo(() => {
        let parsed;
        if (Array.isArray(chips)) {
            parsed = chips.map(normaliseChipRow);
        }
        else if (typeof chips === 'string') {
            parsed = chips
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
                .map(parseChipLine);
        }
        else {
            parsed = DEFAULT_CHIPS;
        }
        if (parsed.length === 0)
            parsed = DEFAULT_CHIPS;
        return parsed.slice(0, MAX_CHIPS);
    }, [chips]);
    const bgStyle = transparentBackground
        ? { background: 'transparent' }
        : {
            background: `radial-gradient(ellipse at 50% 50%, ${bgCenter} 0%, ${bgEdge} 80%)`,
        };
    return (_jsxs(_Fragment, { children: [_jsx("crazygl-stage", { style: {
                    position: 'absolute',
                    inset: 0,
                    zIndex: 0,
                    overflow: 'hidden',
                    ...bgStyle,
                }, children: mounted ? (_jsx(React.Suspense, { fallback: null, children: _jsx(OrbitalStage, { rootRef: rootRef, size: size, input: input, seed: seed, reducedMotion: reducedMotion, screenshot: screenshot, screenshotX: screenshotX, screenshotY: screenshotY, screenshotScale: screenshotScale, screenshotTilt: screenshotTilt, screenEmissive: screenEmissive, chipSize: chipSize, chipList: chipList, outlineIntensity: outlineIntensity, ringRadius: ringRadius, ringTilt: ringTilt, autoRotateSpeed: autoRotateSpeed, dragSensitivity: dragSensitivity, momentumDecay: momentumDecay, lineColor: lineColor, lineOpacity: lineOpacity, pulseEnabled: !!pulseEnabled, pulseSpeed: pulseSpeed, pulseBrightness: pulseBrightness, haloColor: haloColor, haloStrength: haloStrength, parallaxStrength: parallaxStrength }) })) : null }), _jsx("crazygl-content", { style: {
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    zIndex: 1,
                    pointerEvents: 'none',
                }, children: _jsx("div", { className: "crazygl-norb-content", children: content.node }) })] }));
}
export { metadata };
export default function NeonOrbital(props) {
    return _jsx(CrazyGLWrapper, { hero: NeonOrbitalHero, metadata: metadata, ...props });
}
