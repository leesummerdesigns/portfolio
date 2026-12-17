// Production only. The owner can visit /#analytics-off once per browser.
// /#analytics-on removes our opt-out. Neither shortcut overrides another opt-out.
(function () {
    'use strict';
    const id = 'G-8CJV18QFG6';
    const host = location.hostname;
    if (location.protocol !== 'https:' || !['louishenrich.com', 'www.louishenrich.com'].includes(host)) return;
    const de = document.documentElement.lang.toLowerCase().startsWith('de');
    const key = 'lh.analytics.off';
    const off = location.hash === '#analytics-off';
    const on = location.hash === '#analytics-on';
    let blocked = off;
    let saved = false;
    try {
        if (off) localStorage.setItem(key, '1');
        if (on) localStorage.removeItem(key);
        blocked = localStorage.getItem(key) === '1';
        saved = blocked === off;
    } catch (_) { /* The opt-out still applies to this page. */ }
    if (on || off) {
        history.replaceState(history.state, '', location.pathname + location.search);
        const note = document.createElement('p');
        note.setAttribute('role', 'status');
        note.style.cssText = 'position:fixed;bottom:1rem;left:1rem;right:1rem;background:#161616;color:white;padding:1rem;z-index:99999;text-align:center;';
        note.textContent = !saved ? (de ? 'Einstellung konnte nicht gespeichert werden.' : 'Could not save the setting.')
            : blocked ? (de ? 'Statistik für diesen Browser deaktiviert.' : 'Analytics disabled for this browser.')
            : (de ? 'Lokale Statistiksperre entfernt.' : 'Local analytics exclusion removed.');
        document.body.appendChild(note);
        setTimeout(() => note.remove(), 12000);
    }
    if (blocked || off || window['ga-disable-' + id]) {
        window['ga-disable-' + id] = true;
        return;
    }

    // Keep only simple campaign labels for the current tab, never enquiry fields.
    const query = new URLSearchParams(location.search);
    const fields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
    const tags = new URLSearchParams();
    for (const field of fields) {
        const value = query.get(field);
        if (value && /^[\w.-]{1,80}$/.test(value)) tags.set(field, value);
    }
    const campaignKey = 'lh.campaign';
    let campaign = tags;
    try {
        if (fields.some(name => query.has(name))) {
            sessionStorage.setItem(campaignKey, tags.toString());
        } else {
            campaign = new URLSearchParams(sessionStorage.getItem(campaignKey) || '');
        }
    } catch (_) { /* No storage required for the form. */ }
    const form = document.querySelector('form[data-inquiry-form]');
    if (form) {
        fields.forEach(name => {
            const field = form.elements.namedItem(name);
            if (field && !query.has(name) && campaign.has(name)) field.value = campaign.get(name);
        });
    }

    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag('js', new Date());
    const page = location.origin + location.pathname;
    gtag('config', id, {page_location: page + (tags.toString() ? '?' + tags : '')});
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(script);

    const services = ['ai-coaching', 'ai-strategy', 'workflow-pilot', 'ai-features', 'team-enablement'];
    function track(name, service, intro) {
        gtag('event', name, {
            page_language: de ? 'de' : 'en',
            service: services.includes(service) ? service : 'none',
            inquiry_type: intro ? 'intro-call' : 'project'
        });
    }
    document.addEventListener('click', function (e) {
        const a = e.target.closest('a[href]');
        if (!a) return;
        if (a.protocol === 'mailto:') {
            gtag('event', 'email_click', {page_language: de ? 'de' : 'en'});
            return;
        }
        if (a.origin !== location.origin || !['/pages/contact.html', '/pages/de/kontakt.html'].includes(a.pathname)) return;
        const params = new URLSearchParams(a.search);
        track('contact_click', a.dataset.service || params.get('service'),
            a.hasAttribute('data-intro-cta') || params.get('intent') === 'intro-call');
    }, true);
    if (form) {
        let started = false;
        form.addEventListener('input', function (e) {
            if (started || !['name','email','company','message','service','discovery_source'].includes(e.target.name)) return;
            started = true;
            track('inquiry_start', form.elements.namedItem('service').value,
                form.elements.namedItem('inquiry_type').value === 'intro-call');
        });
        form.addEventListener('reset', function () { started = false; });
    }
})();
