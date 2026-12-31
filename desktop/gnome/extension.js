import cairo from 'cairo';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {Account, SignedOut, SITE} from './account.js';
import {css, draw, skyOf, week} from './scene.js';
import {manNow, summary} from './shared.js';
import {say} from './words.js';

const EVERY_S = 600;
const SIZES = {small: [300, 150], medium: [300, 262], large: [300, 356]};
const SCENE = 150;
/** Moved less than this, a press is a click. */
const SLIP = 6;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const FitnesWidget = GObject.registerClass(
class FitnesWidget extends St.Widget {
    constructor(settings, act) {
        super({style_class: 'fitnes', reactive: true, can_focus: true, track_hover: true, layout_manager: new Clutter.BinLayout(), accessible_name: 'Fitnes'});
        this._settings = settings;
        this._act = act;
        this._state = {kind: 'wait'};
        this._look = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        this._canvas = new St.DrawingArea({x_expand: true, y_expand: true});
        this._canvas.connect('repaint', a => this._paint(a));
        this._box = new St.BoxLayout({x_expand: true, y_expand: true, style_class: 'fitnes-box'});
        this._box.layout_manager.orientation = Clutter.Orientation.VERTICAL;
        this.add_child(this._canvas);
        this.add_child(this._box);

        this._menu = new PopupMenu.PopupMenu(this, 0.5, St.Side.TOP);
        for (const [word, what] of [['refresh', 'refresh'], ['open', 'open'], ['settings', 'prefs']])
            this._menu.addAction(say(word), () => act[what]());
        Main.uiGroup.add_child(this._menu.actor);
        this._menu.actor.hide();
        this._menus = new PopupMenu.PopupMenuManager(this);
        this._menus.addMenu(this._menu);
        this.connect('destroy', () => this._menu.destroy());

        this._look.connectObject('changed::color-scheme', () => this.render(), this);
        St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor', () => this.render(), this);
        settings.connectObject('changed::size', () => this.render(), 'changed::position', () => this.place(), this);
        this.render();
    }

    show(state) { this._state = state; this.render(); }

    get _dark() {
        const theme = this._state.data?.theme ?? 'auto';
        return theme === 'auto' ? this._look.get_string('color-scheme') === 'prefer-dark' : theme === 'dark';
    }

    render() {
        const size = this._settings.get_string('size'), d = this._state.data, scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const [w, h] = SIZES[d ? size : 'small'];
        this.set_size(w * scale, h * scale);
        const now = new Date(), date = iso(now);
        this._sky = skyOf(d?.palette, this._dark, date, now);
        this._share = !d?.goal ? null : d.main.v == null || d.main.target <= 0 ? 0 : d.main.v / d.main.target;
        this._man = manNow(d?.men ?? {}, date, now.getHours(), this._share ?? 0);
        const over = `color: ${css(this._sky, 'hi')};`, under = `color: ${css(this._sky, 'nav-dim')};`, bright = `color: ${css(this._sky, 'nav-ink')};`;
        this._box.destroy_all_children();
        if (!d) {
            this._box.add_child(new St.Label({text: 'Fitnes', style_class: 'fitnes-big', style: over}));
            const l = new St.Label({text: say(this._state.kind), style_class: 'fitnes-sub fitnes-wrap', style: over});
            l.clutter_text.line_wrap = true;
            this._box.add_child(l);
            this._canvas.queue_repaint();
            this.place();
            return;
        }
        const num = (v, dec) => v.toLocaleString(d.lang === 'uk' ? 'uk-UA' : 'en-GB', {maximumFractionDigits: dec});
        const fill = (s, o) => Object.entries(o).reduce((a, [k, v]) => a.split(`{${k}}`).join(v), s);
        const m = d.main, gap = m.target - (m.v ?? 0), step = 10 ** -m.dec;
        const sub = !d.goal ? d.unit : Math.abs(gap) < step / 2 ? fill(d.met, {unit: d.unit}) : fill(gap > 0 ? d.left : d.over, {unit: d.unit, n: num(Math.abs(gap), m.dec)});
        const value = m.v == null ? d.none : num(m.v, m.dec);
        this._box.add_child(new St.Label({text: value, style_class: 'fitnes-big', style: over}));
        this._box.add_child(new St.Label({text: sub, style_class: 'fitnes-sub', style: over}));
        this.accessible_name = `Fitnes: ${value} ${sub}`;
        if (size !== 'small') {
            const low = new St.BoxLayout({style_class: 'fitnes-low', y_expand: true, y_align: Clutter.ActorAlign.END});
            low.layout_manager.orientation = Clutter.Orientation.VERTICAL;
            for (const g of d.others.slice(0, 3)) {
                const done = g.v != null && g.v >= g.target, row = new St.BoxLayout({x_expand: true});
                row.add_child(new St.Label({text: g.label, style_class: 'fitnes-goal', style: under, x_expand: true}));
                row.add_child(new St.Label({text: `${done ? '✓ ' : ''}${g.v == null ? d.none : num(g.v, g.dec)} / ${num(g.target, g.dec)}${g.unit ? ` ${g.unit}` : ''}`, style_class: 'fitnes-goal fitnes-num', style: bright}));
                low.add_child(row);
            }
            if (size === 'large') {
                const bars = new St.DrawingArea({height: 62 * scale, x_expand: true, style_class: 'fitnes-week'}), names = new St.BoxLayout({x_expand: true}), today = new Date().getDay();
                bars.connect('repaint', a => { const cr = a.get_context(), [bw, bh] = a.get_surface_size(); cr.scale(scale, scale); week(cr, bw / scale, bh / scale, this._sky, d.week, d.goal ? m.target : 0); cr.$dispose(); });
                names.layout_manager.homogeneous = true;
                for (let i = 0; i < 7; i++) names.add_child(new St.Label({text: d.days[(today + 1 + i) % 7], style_class: 'fitnes-day', style: under, x_expand: true, x_align: Clutter.ActorAlign.CENTER}));
                low.add_child(bars);
                low.add_child(names);
            }
            const at = d.changed ? new Date(d.changed) : null;
            low.add_child(new St.Label({text: at ? fill(d.asOf, {t: `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`}) : say('none'), style_class: 'fitnes-day', style: under}));
            this._box.add_child(low);
        }
        this._canvas.queue_repaint();
        this.place();
    }

    _paint(area) {
        const cr = area.get_context(), [w, h] = area.get_surface_size(), scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        cr.scale(scale, scale);
        // Where the number and the words under it end. This runs before they are put in their places, so it adds up their sizes.
        const box = this._box.get_theme_node(), left = box.get_padding(St.Side.LEFT);
        let y = box.get_padding(St.Side.TOP);
        const lines = this._box.get_children().slice(0, 2).map(l => [(left + l.get_preferred_width(-1)[1]) / scale, (y += l.get_preferred_height(-1)[1]) / scale]);
        draw(cr, cairo, w / scale, h / scale, SCENE, this._sky, this._share, this._man, 20, lines);
        cr.$dispose();
    }

    /** Puts the widget at its share of the free space, so it stays on the screen after a change of screens. */
    place() {
        const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex), [ax, ay] = this._settings.get_value('position').deepUnpack();
        this.set_position(Math.round(area.x + (area.width - this.width) * ax), Math.round(area.y + (area.height - this.height) * ay));
    }

    vfunc_button_press_event(event) {
        if (event.get_button() === Clutter.BUTTON_SECONDARY) { this._menu.toggle(); return Clutter.EVENT_STOP; }
        if (event.get_button() !== Clutter.BUTTON_PRIMARY) return Clutter.EVENT_PROPAGATE;
        const [x, y] = event.get_coords();
        this._from = {x, y, left: this.x - x, top: this.y - y, moved: false};
        this._grab = global.stage.grab(this);
        return Clutter.EVENT_STOP;
    }

    vfunc_motion_event(event) {
        if (!this._from) return Clutter.EVENT_PROPAGATE;
        const [x, y] = event.get_coords();
        this._from.moved ||= Math.hypot(x - this._from.x, y - this._from.y) > SLIP;
        if (this._from.moved) this.set_position(Math.round(x + this._from.left), Math.round(y + this._from.top));
        return Clutter.EVENT_STOP;
    }

    vfunc_button_release_event(event) {
        if (!this._from || event.get_button() !== Clutter.BUTTON_PRIMARY) return Clutter.EVENT_PROPAGATE;
        const {moved} = this._from;
        this._from = null;
        this._grab?.dismiss();
        this._grab = null;
        if (moved) {
            const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
            const at = (v, from, free) => free <= 0 ? 0 : Math.max(0, Math.min(1, (v - from) / free));
            this._settings.set_value('position', new GLib.Variant('(dd)', [at(this.x, area.x, area.width - this.width), at(this.y, area.y, area.height - this.height)]));
            this.place();
        } else if (this._state.kind === 'signedOut') this._act.prefs(); else this._act.open();
        return Clutter.EVENT_STOP;
    }

    vfunc_key_press_event(event) {
        if (![Clutter.KEY_Return, Clutter.KEY_space, Clutter.KEY_KP_Enter].includes(event.get_key_symbol())) return Clutter.EVENT_PROPAGATE;
        if (this._state.kind === 'signedOut') this._act.prefs(); else this._act.open();
        return Clutter.EVENT_STOP;
    }
});

export default class FitnesExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._account = new Account();
        this._widget = new FitnesWidget(this._settings, {
            refresh: () => this._refresh(),
            open: () => Gio.AppInfo.launch_default_for_uri(SITE, global.create_app_launch_context(0, -1)),
            prefs: () => this.openPreferences(),
        });
        // Under the windows, over the wallpaper.
        Main.layoutManager._backgroundGroup.add_child(this._widget);
        this._widget.place();
        Main.layoutManager.connectObject('monitors-changed', () => this._widget.place(), this._widget);
        global.display.connectObject('workareas-changed', () => this._widget.place(), this._widget);
        this._settings.connectObject('changed::account', () => { this._account.reload(); this._rows = null; this._refresh(); }, this._widget);
        Gio.NetworkMonitor.get_default().connectObject('network-changed', (_m, on) => { if (on) this._refresh(); }, this._widget);
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, EVERY_S, () => { this._refresh(); return GLib.SOURCE_CONTINUE; });
        this._show('wait');
        this._refresh();
    }

    disable() {
        GLib.source_remove(this._timer);
        this._timer = null;
        this._widget.destroy();
        // The last rows stay: GNOME also turns extensions off while the screen is locked.
        this._widget = this._account = this._settings = null;
    }

    async _refresh() {
        const account = this._account, turn = this._turn = (this._turn ?? 0) + 1, now = new Date(), since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
        let kind = 'empty', rows = null;
        try {
            rows = await account.rows(iso(since));
        } catch (e) {
            // Without a network the last numbers stay; a new day still begins from nothing.
            if (e instanceof SignedOut) kind = 'signedOut'; else { kind = 'offline'; rows = this._rows; console.log(`Fitnes: ${e.message}`); }
        }
        // Turned off meanwhile, or the account has changed.
        if (this._account !== account || this._turn !== turn) return;
        this._rows = rows;
        this._show(kind);
    }

    _show(kind) {
        const data = this._rows ? summary(this._rows, new Date()) : null;
        this._widget.show(data ? {kind: 'ok', data} : {kind});
    }
}
