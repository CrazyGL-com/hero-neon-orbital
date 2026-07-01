import { jsx as _jsx } from "react/jsx-runtime";
import * as React from 'react';
import * as THREE from 'three';
import { useHeroAnimationFrame, useHeroAssetGate } from '@crazygl/core';
const MAX_CHIPS = 12;
const LINE_SEGMENTS = 32; // vertices per line (chip → dashboard)
const DEFAULT_ASPECT = 16 / 9;
/* Internal screenshot scale multiplier. The user-facing `screenshotScale`
   slider is multiplied by this constant so the dashboard plane reads larger
   without changing the slider's defaults / range. Bump to make the centre
   screen more prominent. */
const BASE_SCREENSHOT_SCALE = 2.0;
/* ── Halo plane shader (additive radial glow behind the dashboard). ── */
const HALO_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const HALO_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 u_color;
uniform float u_intensity;
uniform float u_time;
void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float core = exp(-pow(r / 0.55, 2.0));
    float halo = exp(-pow(r / 1.10, 2.0)) * 0.45;
    float breathe = 0.88 + 0.12 * sin(u_time * 0.7);
    float a = (core + halo) * u_intensity * breathe;
    gl_FragColor = vec4(u_color * (1.2 + core * 0.8), a);
}
`;
/* ── Connection-line shader. Each vertex carries `aU` in [0,1]:
       u = 1 at the chip end, u = 0 at the dashboard centre.

   We draw a Gaussian "bead" at a phase position `u_phase` that wraps in
   [0,1]; the bead is brighter near the chip (small u falls toward the
   dashboard). We also bake a base gradient: bright near the chip, fading
   toward the dashboard, so the line reads even with pulses disabled.

   Per-line uniforms via onBeforeCompile would force a unique program per
   line; here we instead use AdditiveBlending + a shared ShaderMaterial
   cloned per line so we get one program with per-instance uniforms.   ── */
const LINE_VERT = /* glsl */ `
attribute float aU;
varying float vU;
void main() {
    vU = aU;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const LINE_FRAG = /* glsl */ `
precision highp float;
varying float vU;
uniform vec3 u_color;
uniform float u_opacity;
uniform float u_pulsePhase;     // 0..1, drifts in time
uniform float u_pulseBrightness;
uniform float u_pulseEnabled;   // 0 or 1
uniform float u_pulseDir;       // +1 or -1
void main() {
    // Base gradient: bright at chip end (u=1), faded toward dashboard (u=0).
    float baseBright = mix(0.35, 1.0, vU);

    // Bead — Gaussian centered at u_pulsePhase, travelling in u_pulseDir.
    // Direction is folded into the phase upstream so this shader can be
    // simple. Width is small so the bead reads as a discrete light.
    float d = vU - u_pulsePhase;
    // Wrap so a bead leaving one end wraps to the other end.
    d = d - floor(d + 0.5);
    float w = 0.06;
    float bead = exp(-pow(d / w, 2.0)) * u_pulseEnabled * u_pulseBrightness;

    // Combine: base line color + bright bead spot (white-tinged).
    vec3 col = u_color * baseBright + (u_color * 0.6 + vec3(1.0) * 0.4) * bead;
    float a = clamp(baseBright * u_opacity + bead * 0.85, 0.0, 1.0);
    gl_FragColor = vec4(col, a);
}
`;
/* ── Chip outline plane shader (slightly larger than the chip, additive
   neon glow ring around the rounded square). ── */
const OUTLINE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const OUTLINE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 u_color;
uniform float u_intensity;
void main() {
    // Rounded-square SDF — distance to a rounded square centred at 0.5.
    vec2 p = (vUv - 0.5) * 2.0;       // -1..1
    vec2 d = abs(p) - 0.78;
    float box = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.18; // negative inside

    // Bright thin ring near the boundary (|box| ≈ 0), soft outer halo.
    float ring = exp(-pow(box / 0.04, 2.0));
    float halo = exp(-pow(box / 0.22, 2.0)) * 0.35;
    float a = (ring + halo) * u_intensity;
    if (a < 0.001) discard;
    gl_FragColor = vec4(u_color * (1.0 + ring * 0.8), a);
}
`;
function hexToColor(hex) {
    return new THREE.Color(hex);
}
/* Paint the front face of a chip: rounded panel with glyph + label below. */
function makeChipTexture(glyph, label, accent) {
    const W = 512;
    const H = 512;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    // Dark panel with slight gradient.
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#10182c');
    grad.addColorStop(1, '#070b1a');
    const r = 80;
    ctx.fillStyle = grad;
    // Rounded rect
    ctx.beginPath();
    ctx.moveTo(r, 2);
    ctx.lineTo(W - r, 2);
    ctx.quadraticCurveTo(W - 2, 2, W - 2, r);
    ctx.lineTo(W - 2, H - r);
    ctx.quadraticCurveTo(W - 2, H - 2, W - r, H - 2);
    ctx.lineTo(r, H - 2);
    ctx.quadraticCurveTo(2, H - 2, 2, H - r);
    ctx.lineTo(2, r);
    ctx.quadraticCurveTo(2, 2, r, 2);
    ctx.closePath();
    ctx.fill();
    // Inner thin border tinted with accent.
    ctx.lineWidth = 5;
    ctx.strokeStyle = accent + 'aa';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Glyph background disc — accent tinted.
    ctx.fillStyle = accent + '22';
    ctx.beginPath();
    ctx.arc(W / 2, H / 2 - 30, 140, 0, Math.PI * 2);
    ctx.fill();
    // Glyph text — large, centred.
    ctx.fillStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 32;
    ctx.font = '800 200px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Compress the font size for longer glyphs so "AWS"/"Pg" fit.
    let fontSize = 200;
    if (glyph.length >= 3)
        fontSize = 130;
    else if (glyph.length === 2)
        fontSize = 160;
    ctx.font = `800 ${fontSize}px "Inter", system-ui, sans-serif`;
    ctx.fillText(glyph, W / 2, H / 2 - 30);
    ctx.shadowBlur = 0;
    // Label below.
    ctx.fillStyle = '#e4ecff';
    ctx.font = '600 56px "Inter", system-ui, sans-serif';
    ctx.fillText(label, W / 2, H - 90);
    // Tiny status dot top-right.
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(W - 60, 60, 12, 0, Math.PI * 2);
    ctx.fill();
    return cv;
}
export default function OrbitalStage(props) {
    const { rootRef, size, input, seed, reducedMotion, screenshot, screenshotX, screenshotY, screenshotScale, screenshotTilt, screenEmissive, chipSize, chipList, outlineIntensity, ringRadius, ringTilt, autoRotateSpeed, dragSensitivity, momentumDecay, lineColor, lineOpacity, pulseEnabled, pulseSpeed, pulseBrightness, haloColor, haloStrength, parallaxStrength, } = props;
    void seed;
    // Hold the hero "not ready" until the dashboard screenshot texture has
    // settled. It loads via THREE.TextureLoader into a GL texture — off-DOM,
    // so the wrapper can't observe it automatically. Chip canvases are sync.
    const [assetReady, setAssetReady] = React.useState(false);
    useHeroAssetGate(assetReady);
    const canvasRef = React.useRef(null);
    const rendererRef = React.useRef(null);
    const sceneRef = React.useRef(null);
    const cameraRef = React.useRef(null);
    // Dashboard
    const screenGroupRef = React.useRef(null);
    const screenMeshRef = React.useRef(null);
    const screenMatRef = React.useRef(null);
    const screenTexRef = React.useRef(null);
    const screenAspectRef = React.useRef(DEFAULT_ASPECT);
    // Halo plane
    const haloMatRef = React.useRef(null);
    // Ring (auto-rotation + drag)
    const ringGroupRef = React.useRef(null);
    const chipSlotsRef = React.useRef([]);
    const lineSlotsRef = React.useRef([]);
    // Yaw state — drag + momentum + auto-rotation
    const ringYawRef = React.useRef(0);
    const angVelRef = React.useRef(0);
    const dragRef = React.useRef({
        active: false,
        startX: 0,
        startYaw: 0,
        lastX: 0,
        lastT: 0,
        lastVel: 0,
        pointerId: -1,
    });
    // Latest prop refs so event handlers don't re-bind on every change.
    const dragSensRef = React.useRef(dragSensitivity);
    const momentumDecayRef = React.useRef(momentumDecay);
    const autoRotateSpeedRef = React.useRef(autoRotateSpeed);
    React.useEffect(() => { dragSensRef.current = dragSensitivity; }, [dragSensitivity]);
    React.useEffect(() => { momentumDecayRef.current = momentumDecay; }, [momentumDecay]);
    React.useEffect(() => { autoRotateSpeedRef.current = autoRotateSpeed; }, [autoRotateSpeed]);
    // Camera parallax
    const camOffRef = React.useRef({ x: 0, y: 0 });
    // Scene epoch — StrictMode-safe async work guards.
    const sceneEpochRef = React.useRef(0);
    // One-time scene + slot allocation.
    React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        // Bump the scene epoch so any in-flight async work from a prior
        // mount (StrictMode) is discarded.
        ++sceneEpochRef.current;
        const renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: true,
            premultipliedAlpha: false,
            powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.setClearColor(0x000000, 0);
        rendererRef.current = renderer;
        const scene = new THREE.Scene();
        scene.background = null;
        sceneRef.current = scene;
        const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
        camera.position.set(0, 0.35, 7.2);
        camera.lookAt(0, 0, 0);
        cameraRef.current = camera;
        // Lights — fill for the dashboard and ambient warmth on the chip
        // fronts. Most of the chip brightness comes from emissive maps.
        const amb = new THREE.AmbientLight(0xffffff, 0.55);
        scene.add(amb);
        const dir = new THREE.DirectionalLight(0xb0c8ff, 0.7);
        dir.position.set(2, 3, 4);
        scene.add(dir);
        // ── Halo plane behind dashboard (additive radial glow) ──
        const haloGeom = new THREE.PlaneGeometry(1, 1);
        const haloMat = new THREE.ShaderMaterial({
            uniforms: {
                u_color: { value: hexToColor(haloColor) },
                u_intensity: { value: haloStrength },
                u_time: { value: 0 },
            },
            vertexShader: HALO_VERT,
            fragmentShader: HALO_FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
        });
        const haloMesh = new THREE.Mesh(haloGeom, haloMat);
        haloMesh.position.set(0, 0, -1.0);
        haloMesh.scale.set(7.0, 7.0, 1);
        scene.add(haloMesh);
        haloMatRef.current = haloMat;
        // ── Dashboard screenshot ──
        const screenGroup = new THREE.Group();
        screenGroup.position.set(screenshotX, screenshotY, 0);
        scene.add(screenGroup);
        screenGroupRef.current = screenGroup;
        const baseH = 1.6;
        const aspect0 = screenAspectRef.current;
        const screenGeom = new THREE.PlaneGeometry(baseH * aspect0, baseH);
        const screenMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xffffff,
            emissiveIntensity: screenEmissive,
            metalness: 0.0,
            roughness: 0.65,
            transparent: false,
            depthWrite: true,
            side: THREE.FrontSide,
        });
        screenMatRef.current = screenMat;
        const screenMesh = new THREE.Mesh(screenGeom, screenMat);
        screenMesh.renderOrder = 5;
        screenGroup.add(screenMesh);
        screenMeshRef.current = screenMesh;
        // ── Ring group ──
        // ringTilt range is [-45..45]. Apply the tilt directly so negative
        // values naturally flip the ring's vertical orientation (chips orbit
        // at the bottom rather than the top of the dashboard).
        const ring = new THREE.Group();
        ring.rotation.x = (ringTilt * Math.PI) / 180;
        scene.add(ring);
        ringGroupRef.current = ring;
        // ── Chip slot allocation (MAX_CHIPS) ──
        // The chip itself is a RoundedBoxGeometry — but to avoid pulling in
        // the geometry-extras dep, we use a thin BoxGeometry with a custom
        // onBeforeCompile rounded-rect alpha mask on the front face. Actually
        // simpler: use a small flat plane for the front + a thin extruded
        // frame mesh isn't needed for a billboard at this distance. We just
        // use a PlaneGeometry with the canvas texture — the rounded corners
        // come from the alpha channel in the canvas texture itself.
        // The "neon outline" is a slightly larger additive plane behind it.
        const chipPlaneGeom = new THREE.PlaneGeometry(1, 1);
        const outlinePlaneGeom = new THREE.PlaneGeometry(1, 1);
        for (let i = 0; i < MAX_CHIPS; i++) {
            // Initial slot textures use whatever chipList we have at mount; the
            // repaint effect rewrites them on every chipList change.
            const def = chipList[i % Math.max(1, chipList.length)]
                ?? { glyph: '?', label: 'app', color: '#56e3ff' };
            const accent = def.color || '#56e3ff';
            const cv = makeChipTexture(def.glyph, def.label, accent);
            const tex = new THREE.CanvasTexture(cv);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = false;
            tex.anisotropy = 4;
            tex.needsUpdate = true;
            const mat = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: tex,
                emissive: 0xffffff,
                emissiveMap: tex,
                emissiveIntensity: 0.4,
                metalness: 0.0,
                roughness: 0.7,
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            const card = new THREE.Mesh(chipPlaneGeom, mat);
            card.renderOrder = 6;
            const outlineMat = new THREE.ShaderMaterial({
                uniforms: {
                    u_color: { value: hexToColor(accent) },
                    u_intensity: { value: outlineIntensity },
                },
                vertexShader: OUTLINE_VERT,
                fragmentShader: OUTLINE_FRAG,
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
            });
            const outline = new THREE.Mesh(outlinePlaneGeom, outlineMat);
            outline.position.set(0, 0, -0.002);
            outline.scale.set(1.25, 1.25, 1);
            outline.renderOrder = 5;
            const group = new THREE.Group();
            group.add(outline);
            group.add(card);
            ring.add(group);
            chipSlotsRef.current.push({
                group,
                card,
                mat,
                tex,
                outline,
                outlineMat,
                accent,
                worldPos: new THREE.Vector3(),
            });
        }
        // ── Connection lines (one per chip slot) ──
        const baseLineMat = new THREE.ShaderMaterial({
            uniforms: {
                u_color: { value: hexToColor(lineColor) },
                u_opacity: { value: lineOpacity },
                u_pulsePhase: { value: 0 },
                u_pulseBrightness: { value: pulseBrightness },
                u_pulseEnabled: { value: pulseEnabled ? 1 : 0 },
                u_pulseDir: { value: 1 },
            },
            vertexShader: LINE_VERT,
            fragmentShader: LINE_FRAG,
            transparent: true,
            depthWrite: false,
            depthTest: true,
            blending: THREE.AdditiveBlending,
        });
        for (let i = 0; i < MAX_CHIPS; i++) {
            const positions = new Float32Array(LINE_SEGMENTS * 3);
            const us = new Float32Array(LINE_SEGMENTS);
            for (let j = 0; j < LINE_SEGMENTS; j++) {
                us[j] = j / (LINE_SEGMENTS - 1); // u=0 at index 0 (dashboard), u=1 at last (chip)
            }
            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geom.setAttribute('aU', new THREE.BufferAttribute(us, 1));
            geom.setDrawRange(0, LINE_SEGMENTS);
            const mat = baseLineMat.clone();
            // Clone shares the program; we still need per-instance uniforms.
            mat.uniforms = {
                u_color: { value: hexToColor(lineColor) },
                u_opacity: { value: lineOpacity },
                u_pulsePhase: { value: Math.random() },
                u_pulseBrightness: { value: pulseBrightness },
                u_pulseEnabled: { value: pulseEnabled ? 1 : 0 },
                u_pulseDir: { value: i % 2 === 0 ? 1 : -1 },
            };
            const line = new THREE.Line(geom, mat);
            line.frustumCulled = false;
            line.renderOrder = 4;
            scene.add(line);
            lineSlotsRef.current.push({
                line,
                geom,
                positions,
                mat,
                phaseOffset: Math.random(),
                dir: i % 2 === 0 ? 1 : -1,
            });
        }
        // Discard the prototype (clones own their own state).
        baseLineMat.dispose();
        return () => {
            sceneEpochRef.current++;
            renderer.dispose();
            haloGeom.dispose();
            haloMat.dispose();
            screenGeom.dispose();
            screenMat.dispose();
            screenTexRef.current?.dispose();
            screenTexRef.current = null;
            chipPlaneGeom.dispose();
            outlinePlaneGeom.dispose();
            for (const s of chipSlotsRef.current) {
                s.mat.dispose();
                s.tex.dispose();
                s.outlineMat.dispose();
            }
            chipSlotsRef.current.length = 0;
            for (const l of lineSlotsRef.current) {
                l.geom.dispose();
                l.mat.dispose();
            }
            lineSlotsRef.current.length = 0;
            rendererRef.current = null;
            sceneRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Resize.
    React.useEffect(() => {
        const renderer = rendererRef.current;
        const camera = cameraRef.current;
        if (!renderer || !camera)
            return;
        const w = Math.max(1, Math.floor(size.width));
        const h = Math.max(1, Math.floor(size.height));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }, [size.width, size.height]);
    // Halo color + strength live update.
    React.useEffect(() => {
        const m = haloMatRef.current;
        if (!m)
            return;
        m.uniforms.u_color.value = hexToColor(haloColor);
        m.uniforms.u_intensity.value = haloStrength;
    }, [haloColor, haloStrength]);
    // Ring tilt live update. Negative tilts flip the ring (chips orbit
    // below the dashboard) since we don't negate the angle anymore.
    React.useEffect(() => {
        const ring = ringGroupRef.current;
        if (!ring)
            return;
        ring.rotation.x = (ringTilt * Math.PI) / 180;
    }, [ringTilt]);
    // Dashboard texture loader.
    React.useEffect(() => {
        if (!screenshot) {
            // No dashboard image to load — nothing to wait for.
            setAssetReady(true);
            return;
        }
        const epoch = sceneEpochRef.current;
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        let cancelled = false;
        loader.load(screenshot, (tex) => {
            if (cancelled || sceneEpochRef.current !== epoch) {
                tex.dispose();
                return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = true;
            tex.anisotropy = 8;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.needsUpdate = true;
            screenTexRef.current?.dispose();
            screenTexRef.current = tex;
            const img = tex.image;
            const iw = img?.naturalWidth || img?.width || 16;
            const ih = img?.naturalHeight || img?.height || 9;
            screenAspectRef.current = iw / Math.max(1, ih);
            const mat = screenMatRef.current;
            const mesh = screenMeshRef.current;
            if (mat) {
                mat.map = tex;
                mat.emissiveMap = tex;
                mat.needsUpdate = true;
            }
            if (mesh) {
                const baseH = 1.6;
                mesh.geometry.dispose();
                mesh.geometry = new THREE.PlaneGeometry(baseH * screenAspectRef.current, baseH);
            }
            setAssetReady(true);
        }, undefined, () => {
            /* fail silently — leave placeholder white */
            setAssetReady(true);
        });
        return () => {
            cancelled = true;
        };
    }, [screenshot]);
    // Dashboard transform live update.
    React.useEffect(() => {
        const g = screenGroupRef.current;
        if (g) {
            g.position.set(screenshotX, screenshotY, 0);
            // User-facing screenshotScale × internal BASE_SCREENSHOT_SCALE — the
            // constant lets the centre plane read large without exposing a
            // huge slider range.
            g.scale.setScalar(Math.max(0.1, screenshotScale) * BASE_SCREENSHOT_SCALE);
            g.rotation.x = (screenshotTilt * Math.PI) / 180;
        }
        const mat = screenMatRef.current;
        if (mat)
            mat.emissiveIntensity = screenEmissive;
    }, [screenshotX, screenshotY, screenshotScale, screenshotTilt, screenEmissive]);
    // Repaint chip textures when chipList changes.
    React.useEffect(() => {
        const slots = chipSlotsRef.current;
        const n = Math.max(1, chipList.length);
        for (let i = 0; i < slots.length; i++) {
            const s = slots[i];
            if (!s)
                continue;
            const def = chipList[i % n] ?? { glyph: '?', label: 'app', color: '#56e3ff' };
            const accent = def.color || '#56e3ff';
            s.accent = accent;
            const cv = makeChipTexture(def.glyph, def.label, accent);
            s.tex.image = cv;
            s.tex.needsUpdate = true;
            s.outlineMat.uniforms.u_color.value = hexToColor(accent);
        }
    }, [chipList]);
    // Outline intensity live update.
    React.useEffect(() => {
        for (const s of chipSlotsRef.current) {
            s.outlineMat.uniforms.u_intensity.value = outlineIntensity;
        }
    }, [outlineIntensity]);
    // Chip visibility + layout (ring placement on the inclined plane).
    // Number of orbiting chips = chipList.length (capped at MAX_CHIPS; the
    // textarea is the canonical source for count).
    React.useEffect(() => {
        const slots = chipSlotsRef.current;
        const n = Math.max(1, Math.min(MAX_CHIPS, chipList.length));
        for (let i = 0; i < MAX_CHIPS; i++) {
            const s = slots[i];
            if (!s)
                continue;
            s.group.visible = i < n;
            if (i >= n)
                continue;
            const theta = (i / n) * Math.PI * 2;
            const x = Math.cos(theta) * ringRadius;
            const z = Math.sin(theta) * ringRadius;
            s.group.position.set(x, 0, z);
            // Chip size — uniform scale of the group containing card + outline.
            s.group.scale.setScalar(chipSize);
        }
        // Hide unused lines.
        const lines = lineSlotsRef.current;
        for (let i = 0; i < lines.length; i++) {
            const l = lines[i];
            if (!l)
                continue;
            l.line.visible = i < n;
        }
    }, [chipList, ringRadius, chipSize]);
    // Line color / opacity / pulse uniform live updates.
    React.useEffect(() => {
        const col = hexToColor(lineColor);
        for (const l of lineSlotsRef.current) {
            l.mat.uniforms.u_color.value = col;
            l.mat.uniforms.u_opacity.value = lineOpacity;
            l.mat.uniforms.u_pulseBrightness.value = pulseBrightness;
            l.mat.uniforms.u_pulseEnabled.value = pulseEnabled ? 1 : 0;
        }
    }, [lineColor, lineOpacity, pulseBrightness, pulseEnabled]);
    // Drag-to-rotate with momentum.
    React.useEffect(() => {
        const el = rootRef?.current;
        if (!el)
            return;
        const onDown = (e) => {
            if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse')
                return;
            const d = dragRef.current;
            d.active = true;
            d.startX = e.clientX;
            d.startYaw = ringYawRef.current;
            d.lastX = e.clientX;
            d.lastT = performance.now();
            d.lastVel = 0;
            d.pointerId = e.pointerId;
            angVelRef.current = 0;
            el.setAttribute('data-dragging', 'true');
            try {
                el.setPointerCapture(e.pointerId);
            }
            catch { /* non-fatal */ }
        };
        const onMove = (e) => {
            const d = dragRef.current;
            if (!d.active || e.pointerId !== d.pointerId)
                return;
            const rect = el.getBoundingClientRect();
            const canvasW = Math.max(1, rect.width);
            const dx = e.clientX - d.startX;
            const sens = dragSensRef.current;
            const newYaw = d.startYaw + (dx / canvasW) * sens * Math.PI * 2;
            const now = performance.now();
            const dt = Math.max(1, now - d.lastT) / 1000;
            const stepDx = e.clientX - d.lastX;
            const stepYaw = (stepDx / canvasW) * sens * Math.PI * 2;
            const instVel = stepYaw / dt;
            d.lastVel = d.lastVel * 0.5 + instVel * 0.5;
            d.lastX = e.clientX;
            d.lastT = now;
            ringYawRef.current = newYaw;
        };
        const endDrag = (e) => {
            const d = dragRef.current;
            if (!d.active || (e.pointerId !== d.pointerId && e.pointerId !== -1))
                return;
            d.active = false;
            angVelRef.current = Math.max(-50, Math.min(50, d.lastVel));
            d.pointerId = -1;
            el.removeAttribute('data-dragging');
            try {
                if (e.pointerId !== -1)
                    el.releasePointerCapture(e.pointerId);
            }
            catch { /* non-fatal */ }
        };
        el.addEventListener('pointerdown', onDown);
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerup', endDrag);
        el.addEventListener('pointercancel', endDrag);
        return () => {
            el.removeEventListener('pointerdown', onDown);
            el.removeEventListener('pointermove', onMove);
            el.removeEventListener('pointerup', endDrag);
            el.removeEventListener('pointercancel', endDrag);
            el.removeAttribute('data-dragging');
        };
    }, [rootRef]);
    // Animation loop.
    useHeroAnimationFrame(rootRef, ({ delta, elapsed }) => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const ring = ringGroupRef.current;
        if (!renderer || !scene || !camera || !ring)
            return;
        const t = reducedMotion ? 0 : elapsed;
        // Yaw integration.
        const drag = dragRef.current;
        if (!drag.active && !reducedMotion) {
            const dt = Math.min(delta, 0.066);
            ringYawRef.current += (autoRotateSpeedRef.current + angVelRef.current) * dt;
            const decay = Math.max(0, Math.min(0.999, momentumDecayRef.current));
            const k = Math.pow(decay, dt * 60);
            angVelRef.current *= k;
            if (Math.abs(angVelRef.current) < 0.0005)
                angVelRef.current = 0;
        }
        ring.rotation.y = ringYawRef.current;
        // Halo time uniform.
        const hm = haloMatRef.current;
        if (hm)
            hm.uniforms.u_time.value = t;
        // Camera parallax — gentle nudge.
        const px = (input?.x ?? 0.5) - 0.5;
        const py = (input?.y ?? 0.5) - 0.5;
        const targetCamX = px * 0.8 * parallaxStrength;
        const targetCamY = 0.35 - py * 0.4 * parallaxStrength;
        const camEase = 1 - Math.exp(-Math.max(0.001, delta) * 3.5);
        camOffRef.current.x += (targetCamX - camOffRef.current.x) * camEase;
        camOffRef.current.y += (targetCamY - camOffRef.current.y) * camEase;
        camera.position.set(camOffRef.current.x, camOffRef.current.y, 7.2);
        camera.lookAt(0, 0, 0);
        // Pulse phase advancement (shared phase ref).
        // Each line carries its own dir + offset; the phase value is the
        // time-driven cursor in [0,1].
        const phaseT = (t * pulseSpeed) % 1;
        // Per-chip per-frame work: billboard, update line endpoints, update
        // line phase. We pull each chip's world position once.
        const n = Math.max(1, Math.min(MAX_CHIPS, chipList.length));
        const chips = chipSlotsRef.current;
        const lines = lineSlotsRef.current;
        // Pre-compute dashboard world position (centre of the screen group).
        _tmpScreenPos.set(screenshotX, screenshotY, 0);
        for (let i = 0; i < n; i++) {
            const s = chips[i];
            if (!s)
                continue;
            // World position of the chip — group is a child of `ring`, so
            // getWorldPosition includes the ring's tilt + yaw.
            s.group.getWorldPosition(s.worldPos);
            // Billboard: rotate chip group to face the camera. Because the
            // chip group is a child of the tilted/rotating ring, we have to
            // compute the world-space rotation we want and invert the ring's
            // world rotation onto it. Easiest: use Object3D.lookAt() in world
            // space by temporarily detaching — but that's expensive. Instead,
            // compute the chip group's *local* rotation so that the card's
            // world normal aligns with (camera.position - chipWorldPos).
            //
            // We pre-grab the inverse of the ring's matrixWorld each frame.
            _tmpQuatRing.copy(ring.quaternion);
            _tmpQuatRingInv.copy(_tmpQuatRing).invert();
            _tmpV3a.copy(camera.position).sub(s.worldPos).normalize();
            // Apply inverse ring rotation to get the target direction in the
            // ring's local space.
            _tmpV3a.applyQuaternion(_tmpQuatRingInv);
            // Build a quaternion that rotates +Z to this direction (plane's
            // default normal is +Z).
            _tmpQuatTmp.setFromUnitVectors(_unitZ, _tmpV3a);
            s.group.quaternion.copy(_tmpQuatTmp);
            // Update connection line: 32 vertices from dashboard (u=0) to
            // chip (u=1). We use a slight outward bow on the line so it
            // doesn't tangle with the dashboard plane visually.
            const ls = lines[i];
            if (!ls)
                continue;
            const positions = ls.positions;
            const cx = s.worldPos.x;
            const cy = s.worldPos.y;
            const cz = s.worldPos.z;
            // Midpoint bows slightly forward (toward camera) so the line
            // doesn't disappear behind the dashboard.
            const bowZ = 0.25 + 0.08 * Math.sin(t * 0.7 + i * 0.9);
            for (let j = 0; j < LINE_SEGMENTS; j++) {
                const u = j / (LINE_SEGMENTS - 1);
                // Linear interpolation from dashboard (u=0) to chip (u=1).
                const lx = _tmpScreenPos.x + (cx - _tmpScreenPos.x) * u;
                const ly = _tmpScreenPos.y + (cy - _tmpScreenPos.y) * u;
                let lz = _tmpScreenPos.z + (cz - _tmpScreenPos.z) * u;
                // Add a sine bow that peaks at u = 0.5.
                lz += Math.sin(u * Math.PI) * bowZ;
                positions[j * 3] = lx;
                positions[j * 3 + 1] = ly;
                positions[j * 3 + 2] = lz;
            }
            ls.geom.getAttribute('position').needsUpdate = true;
            // Phase: the bead position in [0,1]. Direction folded so the
            // shader treats positive d as travel-forward; we shift the phase
            // per slot and per direction.
            const ph = (phaseT * ls.dir + ls.phaseOffset + 1.0) % 1.0;
            ls.mat.uniforms.u_pulsePhase.value = ph;
        }
        // Active lines visible, spare lines hidden.
        for (let i = 0; i < lines.length; i++) {
            const l = lines[i];
            if (l)
                l.line.visible = i < n;
        }
        renderer.render(scene, camera);
    });
    return _jsx("canvas", { ref: canvasRef, className: "crazygl-norb-canvas", "aria-hidden": "true" });
}
// Module-scope scratch — allocate once, mutate in place per frame.
const _tmpV3a = new THREE.Vector3();
const _tmpScreenPos = new THREE.Vector3();
const _tmpQuatRing = new THREE.Quaternion();
const _tmpQuatRingInv = new THREE.Quaternion();
const _tmpQuatTmp = new THREE.Quaternion();
const _unitZ = new THREE.Vector3(0, 0, 1);
