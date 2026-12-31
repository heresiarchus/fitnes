// The app's landscape for the desktop: the person has walked as much of the path to the flag as
// the share of the goal that is done. The geometry is that of src/lib/trail.ts and Landscape.tsx;
// the little man, what grows and falls and all the colours are the app's own (scene.json, made by
// src/lib/widgetArt.tsx, which build.mjs puts into shared.js).

import {art as drawings, dayPhase} from './shared.js';

const STARS = [[0.72, 0.05], [0.78, 0.14], [0.95, 0.27], [0.9, 0.06], [0.67, 0.27], [0.74, 0.42], [0.93, 0.44], [0.97, 0.13]];
/** From the feet to the top of the hat: someone with raised hands is drawn a little smaller, not taller. */
const TALL = 34.5;

/** The sky over `date` (YYYY-MM-DD): `palette` is a part of the day chosen in the app, or "auto". */
export function skyOf(palette, dark, date, now = new Date()) {
    const all = drawings(), phases = all.colours[dark ? 'dark' : 'light'], phase = phases[palette] ? palette : dayPhase(now), season = all.seasons[Number(date.slice(5, 7)) - 1], d = date.slice(5);
    return {phase, season, lights: d >= all.lights[0] || d <= all.lights[1], colours: phases[phase][season]};
}

/** `#rrggbb` or the name of one of the sky's colours, for CSS too. */
export const css = (sky, name) => `#${sky.colours[name].slice(2)}`;

function color(cr, sky, name, alpha = 1) {
    const hex = sky.colours[name] ?? `ff${name.slice(1)}`, n = i => parseInt(hex.slice(i, i + 2), 16) / 255;
    cr.setSourceRGBA(n(2), n(4), n(6), n(0) * alpha);
}

function rounded(cr, x, y, w, h, r) {
    cr.newSubPath();
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    cr.closePath();
}

/** Outlines of M, L, C and Z, one after another. */
function paint(cr, sky, shapes) {
    for (const [d, fill, stroke, width, alpha] of shapes) {
        const words = d.split(' '), n = () => Number(words[++i]);
        let i = 0;
        cr.newPath();
        for (; i < words.length; i++) {
            if (words[i] === 'M') cr.moveTo(n(), n()); else if (words[i] === 'L') cr.lineTo(n(), n()); else if (words[i] === 'C') cr.curveTo(n(), n(), n(), n(), n(), n()); else cr.closePath();
        }
        if (fill) { color(cr, sky, fill, alpha); if (stroke) cr.fillPreserve(); else cr.fill(); }
        if (stroke) { color(cr, sky, stroke, alpha); cr.setLineWidth(width); cr.stroke(); }
    }
}

/** progress: 0–1, or null without a goal (then only the view). `sceneH`: the sky and hills; below is the nearest hill with the goals. `man`: {pose, pair}.
 *  `lines`: where each line of text over the sky ends, [from the left, from the top]: a star or a snowflake right beside a word looks like a full stop. */
export function draw(cr, cairo, w, h, sceneH, sky, progress, man, radius, lines = []) {
    const free = (x, y) => { const l = lines.find(q => y < q[1] + 2); return !l || x > l[0] + 14; };
    const all = drawings(), H = sceneH, fig = Math.max(0.6, Math.min(1.1, H / 156)), night = sky.phase === 'night', lit = night || sky.phase === 'evening', low = H < 150, k = low ? 1 : Math.max(0.6, Math.min(1, H / 260));
    const X = p => w * 0.07 + w * 0.79 * p;
    const Y = x => H * (0.945 - 0.25 * x / w) - H * 0.035 * Math.sin(x / w * 9);
    cr.save();
    rounded(cr, 0, 0, w, h, radius);
    cr.clip();

    cr.setLineCap(cairo.LineCap.ROUND); cr.setLineJoin(cairo.LineJoin.ROUND);
    const put = ([name, , , size, turn], x, y) => { cr.save(); cr.translate(x, y); cr.scale(size * k, size * k); cr.rotate(turn * Math.PI / 180); paint(cr, sky, all.art[name]); cr.restore(); };

    const g = new cairo.LinearGradient(0, 0, 0, H);
    for (const [at, name] of [[0, 'k1'], [1, 'g0']])
        g.addColorStopRGBA(at, ...[2, 4, 6].map(i => parseInt(sky.colours[name].slice(i, i + 2), 16) / 255), 1);
    cr.setSource(g);
    // Under the nearest hill nothing is painted: it would shine out at the round corners.
    const floor = h > H ? H + 6 : h;
    cr.rectangle(0, 0, w, floor); cr.fill();

    // Always high in the corner: lower down it would shine through the words.
    const sr = Math.min(24, H * 0.1), sx = w * 0.85, sy = H * 0.24;
    if (night) {
        color(cr, sky, '#ffffff');
        for (const [x, y] of STARS.filter(q => free(q[0] * w, q[1] * H))) { cr.arc(x * w, y * H, 1.1, 0, 7); cr.fill(); }
    }
    color(cr, sky, 'sun', 0.22); cr.arc(sx, sy, sr * 1.9, 0, 7); cr.fill();
    color(cr, sky, 'sun');
    if (night) {
        // The moon: the disc without the circle that covers it.
        cr.save();
        cr.rectangle(0, 0, w, H); cr.newSubPath(); cr.arcNegative(sx + sr * 0.45, sy - sr * 0.4, sr * 0.82, 2 * Math.PI, 0); cr.clip();
        cr.arc(sx, sy, sr, 0, 7); cr.fill();
        cr.restore();
    } else {
        cr.arc(sx, sy, sr, 0, 7); cr.fill();
        const z = sr / 24, cx = sx - w * 0.08, cy = sy + sr * 1.1;
        cr.pushGroup();
        color(cr, sky, 'cl', 255 / parseInt(sky.colours.cl.slice(0, 2), 16));
        rounded(cr, cx, cy - 11 * z, 58 * z, 11 * z, 5.5 * z); cr.fill();
        for (const [x, y, r] of [[11, 9, 9], [32, 16, 15], [48, 9, 9]]) { cr.arc(cx + x * z, cy - y * z, r * z, 0, 7); cr.fill(); }
        cr.popGroupToSource();
        cr.paintWithAlpha(parseInt(sky.colours.cl.slice(0, 2), 16) / 255);
    }

    const len = Math.max(w, 320);
    const edge = (name, f) => {
        color(cr, sky, name);
        cr.moveTo(0, floor);
        for (let x = 0; x <= w + 4; x += 4) cr.lineTo(x, f(x));
        cr.lineTo(w + 4, floor); cr.closePath(); cr.fill();
    };
    const hill = (base, amp, l, ph) => x => H * base - amp * Math.sin(x / l + ph) - amp * 0.4 * Math.sin(x / l * 2.3 + ph * 2);
    const near = hill(0.72, H * 0.07, len * 0.17, 3.4), size = low ? 'low' : 'tall';
    edge('g1', hill(0.62, H * 0.09, len * 0.13, 1));
    edge('g2', near);
    for (const p of (sky.lights && sky.season === 'winter' ? all.hillLights : all.hill[sky.season])[size]) put(p, p[1] * w, Math.min(near(p[1] * w), Y(p[1] * w)) + p[2]);
    edge('g3', Y);
    if (!low) for (const p of all.front[sky.season]) put(p, p[1] * w, Y(p[1] * w) + p[2] * k);

    const goal = progress != null, met = goal && progress >= 1, p = Math.max(0, Math.min(1, progress ?? 0)), fx = X(1), fy = Y(fx);
    const walked = to => { const n = Math.max(1, Math.ceil(to * 40)); for (let i = 0; i <= n; i++) { const x = X(to * i / n); if (i) cr.lineTo(x, Y(x)); else cr.moveTo(x, Y(x)); } };
    if (goal) {
        color(cr, sky, 'tr', 0.7); cr.setLineWidth(2.6 * fig); cr.setDash([0.1, 7.5 * fig], 0); walked(1); cr.stroke();
        cr.setDash([], 0); color(cr, sky, 'tr'); cr.setLineWidth(3.6 * fig);
        if (p > 0) { walked(p); cr.stroke(); }
        cr.setLineWidth(3 * fig); cr.moveTo(fx, fy); cr.lineTo(fx, fy - 36 * fig); cr.stroke();
        cr.save(); cr.translate(fx, fy); cr.scale(fig, fig); color(cr, sky, 'flag');
        if (met) { cr.moveTo(1.5, -37); cr.curveTo(9, -41, 15, -33, 25, -37); cr.lineTo(25, -23); cr.curveTo(15, -19, 9, -27, 1.5, -23); }
        else { cr.moveTo(1.5, -36); cr.curveTo(7, -35, 9, -31, 8.5, -25); cr.curveTo(8, -20, 10, -18, 8, -15); cr.curveTo(5, -17, 3, -19, 1.5, -20); }
        cr.closePath(); cr.fill(); cr.restore();
    }

    // The same places as in the app (Picture in Landscape.tsx).
    const people = all.figures[sky.season], figure = name => typeof people[name] === 'string' ? people[people[name]] : people[name];
    const name = met && man.pose === 'walk' ? 'met' : man.pose, turned = p > 0.5 && all.turns.includes(man.pose);
    const him = (lit && figure(`${name}Lit`)) || figure(name) || figure('walk'), beside = man.pair ? figure(`${name}+`) : null;
    const top = Math.max(...him.flatMap(([d]) => d.split(' ').filter(q => /\d/.test(q)).filter((_q, i) => i % 2).map(q => -q)));
    const f = fig * Math.min(1, TALL / top), reach = (turned && beside ? 32 : all.reach[name] ?? 15) * f;
    let x = goal ? Math.min(X(p), fx - reach) : X(p);
    if (!turned) x = Math.max(x, (beside ? 30 : name === 'sleep' ? 30 : 0) * f);
    cr.save(); cr.translate(x, Y(x)); cr.scale(turned ? -f : f, f);
    if (beside) paint(cr, sky, beside);
    paint(cr, sky, him);
    cr.restore();
    for (const q of all[night ? 'airNight' : 'air'][sky.season][size]) if (free(q[1] * w, q[2] * H)) put(q, q[1] * w, q[2] * H);

    if (h > H) {
        // The nearest hill: a gentle rise under the picture.
        color(cr, sky, 'nav');
        cr.moveTo(0, h); cr.lineTo(0, H + 2);
        cr.curveTo(w * 0.2, H + 1.5, w * 0.3, H - 4, w * 0.52, H - 4);
        cr.curveTo(w * 0.72, H - 4, w * 0.82, H + 1.5, w, H + 1);
        cr.lineTo(w, h); cr.closePath(); cr.fill();
    }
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
        color(cr, sky, i === values.length - 1 ? 'lamp' : 'nav-dim', i === values.length - 1 ? 1 : 0.55);
        rounded(cr, step * i + (step - bar) / 2, h - bh, bar, bh, Math.min(r, bh / 2)); cr.fill();
    });
    if (target > 0) { color(cr, sky, 'nav-ink', 0.8); cr.setLineWidth(1.4); cr.setDash([4, 4], 0); const y = h - target / top * (h - 2); cr.moveTo(0, y); cr.lineTo(w, y); cr.stroke(); cr.setDash([], 0); }
}
