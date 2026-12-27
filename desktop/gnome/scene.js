// The app's landscape for the desktop: the person has walked as much of the path to the flag as
// the share of the goal that is done. The geometry is that of src/lib/trail.ts and Landscape.tsx,
// the colours come from the app itself (build.mjs).

import {sky as colours} from './shared.js';

const FLAG = 'f4502f';
const STARS = [[0.72, 0.05], [0.78, 0.14], [0.95, 0.27], [0.9, 0.06], [0.67, 0.27], [0.74, 0.42], [0.93, 0.44], [0.97, 0.13]];

export const skyOf = (phase, dark) => (dark && colours().dark[phase]) || colours().light[phase];

function color(cr, hex, alpha = 1) {
    const n = i => parseInt(hex.slice(i, i + 2), 16) / 255;
    cr.setSourceRGBA(n(0), n(2), n(4), (hex.length > 6 ? n(6) : 1) * alpha);
}

function rounded(cr, x, y, w, h, r) {
    cr.newSubPath();
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    cr.closePath();
}

/** progress: 0–1, or null without a goal (then only the view). `sceneH`: the sky and hills; the ground goes on below. */
export function draw(cr, cairo, w, h, sceneH, sky, phase, progress, radius) {
    const H = sceneH, fig = Math.max(0.7, Math.min(1.25, H / 130)), night = phase === 'night';
    const X = p => w * 0.07 + w * 0.79 * p;
    const Y = x => H * (0.945 - 0.25 * x / w) - H * 0.035 * Math.sin(x / w * 9);
    cr.save();
    rounded(cr, 0, 0, w, h, radius);
    cr.clip();

    const g = new cairo.LinearGradient(0, 0, 0, H);
    for (const [at, hex] of [[0, sky.k1], [1, sky.k2]])
        g.addColorStopRGBA(at, ...[0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), 1);
    cr.setSource(g);
    cr.paint();

    // Always high in the corner: lower down it would shine through the words.
    const sr = Math.min(24, H * 0.1), sx = w * 0.85, sy = H * 0.24;
    if (night) {
        color(cr, 'ffffff');
        for (const [x, y] of STARS) { cr.arc(x * w, y * H, 1.1, 0, 7); cr.fill(); }
    }
    color(cr, sky.sun, 0.22); cr.arc(sx, sy, sr * 1.9, 0, 7); cr.fill();
    color(cr, sky.sun);
    if (night) {
        // The moon: the disc without the circle that covers it.
        cr.save();
        cr.rectangle(0, 0, w, H); cr.newSubPath(); cr.arcNegative(sx + sr * 0.45, sy - sr * 0.4, sr * 0.82, 2 * Math.PI, 0); cr.clip();
        cr.arc(sx, sy, sr, 0, 7); cr.fill();
        cr.restore();
    } else {
        cr.arc(sx, sy, sr, 0, 7); cr.fill();
        const k = sr / 24, cx = sx - w * 0.08, cy = sy + sr * 1.1;
        cr.pushGroup();
        color(cr, sky.cl.slice(0, 6));
        rounded(cr, cx, cy - 11 * k, 58 * k, 11 * k, 5.5 * k); cr.fill();
        for (const [x, y, r] of [[11, 9, 9], [32, 16, 15], [48, 9, 9]]) { cr.arc(cx + x * k, cy - y * k, r * k, 0, 7); cr.fill(); }
        cr.popGroupToSource();
        cr.paintWithAlpha(parseInt(sky.cl.slice(6), 16) / 255);
    }

    const len = Math.max(w, 320);
    const hill = (hex, base, amp, l, ph) => {
        color(cr, hex);
        cr.moveTo(0, h);
        for (let x = 0; x <= w + 4; x += 4) cr.lineTo(x, H * base - amp * Math.sin(x / l + ph) - amp * 0.4 * Math.sin(x / l * 2.3 + ph * 2));
        cr.lineTo(w + 4, h); cr.closePath(); cr.fill();
    };
    hill(sky.h1, 0.62, H * 0.09, len * 0.13, 1);
    hill(sky.h2, 0.72, H * 0.07, len * 0.17, 3.4);
    color(cr, sky.h3);
    cr.moveTo(0, h);
    for (let x = 0; x <= w + 4; x += 4) cr.lineTo(x, Y(x));
    cr.lineTo(w + 4, h); cr.closePath(); cr.fill();

    const met = progress != null && progress >= 1, p = Math.max(0, Math.min(1, progress ?? 0)), fx = X(1), fy = Y(fx);
    cr.setLineCap(cairo.LineCap.ROUND); cr.setLineJoin(cairo.LineJoin.ROUND);
    const walked = to => { const n = Math.max(1, Math.ceil(to * 40)); for (let i = 0; i <= n; i++) { const x = X(to * i / n); if (i) cr.lineTo(x, Y(x)); else cr.moveTo(x, Y(x)); } };
    if (progress != null) {
        color(cr, sky.tr, 0.7); cr.setLineWidth(2.4 * fig); cr.setDash([0.1, 6.5 * fig], 0); walked(1); cr.stroke();
        cr.setDash([], 0); color(cr, sky.tr); cr.setLineWidth(3.2 * fig);
        if (p > 0) { walked(p); cr.stroke(); }
        cr.setLineWidth(2.6 * fig); cr.moveTo(fx, fy); cr.lineTo(fx, fy - 36 * fig); cr.stroke();
        cr.save(); cr.translate(fx, fy); cr.scale(fig, fig); color(cr, FLAG);
        if (met) { cr.moveTo(1.5, -37); cr.curveTo(9, -41, 15, -33, 25, -37); cr.lineTo(25, -23); cr.curveTo(15, -19, 9, -27, 1.5, -23); }
        else { cr.moveTo(1.5, -36); cr.curveTo(7, -35, 9, -31, 8.5, -25); cr.curveTo(8, -20, 10, -18, 8, -15); cr.curveTo(5, -17, 3, -19, 1.5, -20); }
        cr.closePath(); cr.fill(); cr.restore();
    }
    const px = met ? fx - 15 * fig : X(p);
    cr.save(); cr.translate(px, Y(px)); cr.scale(fig, fig);
    color(cr, sky.tr); cr.arc(0, -23, 5.5, 0, 7); cr.fill();
    cr.setLineWidth(3.5);
    cr.moveTo(0, -15); cr.lineTo(0, -7); cr.moveTo(-5, 0); cr.lineTo(0, -7); cr.lineTo(5, 0);
    if (met) { cr.moveTo(-8, -21); cr.lineTo(0, -14); cr.lineTo(8, -21); } else { cr.moveTo(-6, -11); cr.lineTo(0, -14); cr.lineTo(6, -10); }
    cr.stroke(); cr.restore();
    cr.restore();
}

/** Seven bars of the main measure, today's in full colour, with the goal as a dashed line. */
export function week(cr, w, h, sky, values, target) {
    const top = Math.max(target, ...values.map(v => v ?? 0));
    if (top <= 0) return;
    const step = w / values.length, bar = Math.min(26, step * 0.62), r = Math.min(4, bar / 3);
    values.forEach((v, i) => {
        if (v == null) return;
        const bh = Math.max(3, v / top * (h - 2));
        color(cr, sky.band, i === values.length - 1 ? 1 : 0.47);
        rounded(cr, step * i + (step - bar) / 2, h - bh, bar, bh, Math.min(r, bh / 2)); cr.fill();
    });
    if (target > 0) { color(cr, sky.tr, 0.8); cr.setLineWidth(1.4); cr.setDash([4, 4], 0); const y = h - target / top * (h - 2); cr.moveTo(0, y); cr.lineTo(w, y); cr.stroke(); cr.setDash([], 0); }
}
