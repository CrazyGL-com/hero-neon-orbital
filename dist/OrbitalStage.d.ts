import * as React from 'react';
interface ChipDef {
    glyph: string;
    label: string;
    color: string;
}
interface StageProps {
    rootRef: React.RefObject<HTMLElement | null>;
    size: {
        width: number;
        height: number;
        dpr: number;
    };
    input: {
        x: number;
        y: number;
        active: boolean;
    };
    seed: number;
    reducedMotion: boolean;
    screenshot: string;
    screenshotX: number;
    screenshotY: number;
    screenshotScale: number;
    screenshotTilt: number;
    screenEmissive: number;
    chipSize: number;
    chipList: ChipDef[];
    outlineIntensity: number;
    ringRadius: number;
    ringTilt: number;
    autoRotateSpeed: number;
    dragSensitivity: number;
    momentumDecay: number;
    lineColor: string;
    lineOpacity: number;
    pulseEnabled: boolean;
    pulseSpeed: number;
    pulseBrightness: number;
    haloColor: string;
    haloStrength: number;
    parallaxStrength: number;
}
export default function OrbitalStage(props: StageProps): import("react/jsx-runtime").JSX.Element;
export {};
