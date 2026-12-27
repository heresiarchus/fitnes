import GLib from 'gi://GLib';

const WORDS = {
    uk: {wait: 'Завантажую…', signedOut: 'Натисни, щоб увійти в акаунт', offline: 'Немає зв\'язку, спробую ще', empty: 'В акаунті ще немає записів', none: 'за сьогодні ще нічого',
        refresh: 'Оновити', open: 'Відкрити Fitnes', settings: 'Налаштування',
        account: 'Акаунт', accountHelp: 'Той самий, що в додатку. Віджет лише читає: кроки, цілі й цей тиждень.', in: 'Вхід виконано', out: 'Не виконано вхід', google: 'Увійти через Google', email: 'Або електронна пошта', send: 'Надіслати лист для входу',
        browser: 'Відкрив браузер. Заверши вхід там.', mail: 'Лист надіслано. Відкрий посилання з нього на цьому комп\'ютері.', failed: 'Не вийшло: {e}', signOut: 'Вийти',
        look: 'Вигляд', size: 'Розмір', small: 'Малий: кроки', medium: 'Середній: ще цілі', large: 'Великий: ще тиждень', place: 'Місце на екрані', placeHelp: 'Віджет можна перетягнути мишею', back: 'Повернути в кут', done: 'Готово. Можна закрити цю вкладку.'},
    en: {wait: 'Loading…', signedOut: 'Click to sign in', offline: 'No connection. Will try again', empty: 'The account has no records yet', none: 'nothing today yet',
        refresh: 'Refresh', open: 'Open Fitnes', settings: 'Settings',
        account: 'Account', accountHelp: 'The same as in the app. The widget only reads: steps, goals and this week.', in: 'Signed in', out: 'Not signed in', google: 'Sign in with Google', email: 'Or an email address', send: 'Send a sign-in letter',
        browser: 'The browser is open. Finish there.', mail: 'Letter sent. Open its link on this computer.', failed: 'It did not work: {e}', signOut: 'Sign out',
        look: 'Look', size: 'Size', small: 'Small: steps', medium: 'Medium: and the goals', large: 'Large: and the week', place: 'Place on the screen', placeHelp: 'Drag the widget with the mouse', back: 'Back to the corner', done: 'Done. You can close this tab.'},
};
const lang = GLib.get_language_names().some(l => l.startsWith('uk')) ? 'uk' : 'en';
export const say = key => WORDS[lang][key] ?? key;
