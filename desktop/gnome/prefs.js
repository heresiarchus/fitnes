import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {Account} from './account.js';
import {say} from './words.js';

const SIZES = ['small', 'medium', 'large'];

export default class FitnesPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings(), account = new Account(), page = new Adw.PreferencesPage();
        window.add(page);
        window.set_default_size(560, 620);

        const who = new Adw.PreferencesGroup({title: say('account'), description: say('accountHelp')});
        const status = new Adw.ActionRow({title: say('out')});
        const leave = new Gtk.Button({label: say('signOut'), valign: Gtk.Align.CENTER});
        status.add_suffix(leave);
        const google = new Adw.ActionRow({title: say('google'), activatable: true});
        google.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
        const email = new Adw.EntryRow({title: say('email'), input_purpose: Gtk.InputPurpose.EMAIL, show_apply_button: false});
        const send = new Gtk.Button({icon_name: 'mail-send-symbolic', tooltip_text: say('send'), valign: Gtk.Align.CENTER, css_classes: ['flat']});
        email.add_suffix(send);
        for (const row of [status, google, email]) who.add(row);
        page.add(who);

        let cancel = null;
        const show = signedIn => {
            status.title = say(signedIn ? 'in' : 'out');
            leave.visible = signedIn;
            google.visible = email.visible = !signedIn;
        };
        const changed = async () => {
            show(await account.signedIn().catch(() => false));
            settings.set_int('account', settings.get_int('account') % 1e6 + 1);
        };
        const enter = async address => {
            // A second try replaces the first.
            cancel?.cancel();
            const mine = cancel = new Gio.Cancellable();
            status.subtitle = say(address ? 'mail' : 'browser');
            try {
                await account.signIn({email: address, cancel: mine, page: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Fitnes</title><body style="font:600 18px system-ui;display:grid;place-items:center;min-height:90vh">${say('done')}`,
                    open: url => Gio.AppInfo.launch_default_for_uri(url, null)});
                status.subtitle = '';
                await changed();
                window.present();
            } catch (e) {
                if (mine === cancel) status.subtitle = GLib.markup_escape_text(say('failed').replace('{e}', e.message), -1);
            }
        };
        google.connect('activated', () => enter(null));
        const letter = () => { if (/^\S+@\S+$/.test(email.text.trim())) enter(email.text.trim()); };
        send.connect('clicked', letter);
        email.connect('entry-activated', letter);
        leave.connect('clicked', () => account.signOut().then(changed));
        window.connect('close-request', () => { cancel?.cancel(); return false; });
        show(false);
        account.signedIn().then(show, e => { status.subtitle = GLib.markup_escape_text(e.message, -1); });

        const look = new Adw.PreferencesGroup({title: say('look')});
        const size = new Adw.ComboRow({title: say('size'), model: Gtk.StringList.new(SIZES.map(say)), selected: SIZES.indexOf(settings.get_string('size'))});
        size.connect('notify::selected', () => settings.set_string('size', SIZES[size.selected]));
        const place = new Adw.ActionRow({title: say('place'), subtitle: say('placeHelp')});
        const back = new Gtk.Button({label: say('back'), valign: Gtk.Align.CENTER});
        back.connect('clicked', () => settings.reset('position'));
        place.add_suffix(back);
        look.add(size);
        look.add(place);
        page.add(look);
    }
}
