// ========================================
// Contact and booking flow
// Loaded by the homepage, the service pages and the contact pages.
// ========================================

// The one place to configure the scheduler. Paste the public link to a free
// 20-minute intro call (for example a Cal.com or Calendly event) and every
// intro-call button on the site, English and German, becomes
// "Book a free 20-minute intro call" and opens it. Leave it empty and the
// buttons stay "Request an intro call" and lead to the inquiry form.
const CONTACT_CONFIG = {
    bookingUrl: ''
};

(function () {
    const lang = (document.documentElement.lang || 'en').toLowerCase().startsWith('de') ? 'de' : 'en';
    const bookingUrl = /^https:\/\//.test(CONTACT_CONFIG.bookingUrl) ? CONTACT_CONFIG.bookingUrl : '';
    const SERVICES = ['ai-coaching', 'ai-strategy', 'workflow-pilot', 'ai-features', 'team-enablement'];

    // Analytics: event names and labels only, never what a visitor typed.
    function track(name, params) {
        if (typeof window.gtag === 'function') {
            window.gtag('event', name, Object.assign({ page_language: lang }, params));
        }
    }

    // ---------------------------------------------------------- intro-call buttons
    // Markup: <a data-intro-cta data-service="workflow-pilot" href="/pages/contact.html?intent=intro-call&service=workflow-pilot#inquiry">
    //           <span data-cta-request>Request an intro call →</span><span data-cta-book hidden>Book a free 20-minute intro call →</span></a>
    document.querySelectorAll('[data-intro-cta]').forEach(function (link) {
        const service = link.getAttribute('data-service') || '';
        if (bookingUrl) {
            link.href = bookingUrl;
            link.rel = 'noopener';
            link.querySelectorAll('[data-cta-request]').forEach(function (el) { el.hidden = true; });
            link.querySelectorAll('[data-cta-book]').forEach(function (el) { el.hidden = false; });
            // A click is only a click. Confirmed bookings are counted in the scheduler.
            link.addEventListener('click', function () {
                track('booking_click', { service: service || 'none' });
            });
        }
    });
    document.querySelectorAll('[data-booking-only]').forEach(function (el) { el.hidden = !bookingUrl; });
    document.querySelectorAll('[data-inquiry-only]').forEach(function (el) { el.hidden = !!bookingUrl; });

    // ---------------------------------------------------------- inquiry form
    const form = document.querySelector('form[data-inquiry-form]');
    if (!form) return;

    const params = new URLSearchParams(window.location.search);
    const serviceField = form.elements.namedItem('service');
    const typeField = form.elements.namedItem('inquiry_type');
    const button = form.querySelector('button[type="submit"]');
    const status = document.getElementById('inquiry-status');
    const message = (name) => document.querySelector('[data-msg="' + name + '"]');

    form.elements.namedItem('language').value = lang;

    // Service context from a service page: only known identifiers count.
    const requested = (params.get('service') || '').toLowerCase();
    if (serviceField && SERVICES.indexOf(requested) !== -1) {
        serviceField.value = requested;
    }

    function setIntent(intent) {
        const intro = intent === 'intro-call';
        typeField.value = intro ? 'intro-call' : 'project';
        document.querySelectorAll('[data-intent-intro]').forEach(function (el) { el.hidden = !intro; });
        button.querySelectorAll('[data-label="intro"]').forEach(function (el) { el.hidden = !intro; });
        button.querySelectorAll('[data-label="project"]').forEach(function (el) { el.hidden = intro; });
    }
    setIntent(params.get('intent') === 'intro-call' && !bookingUrl ? 'intro-call' : 'project');

    // "Request an intro call" on this page: switch the form instead of reloading.
    document.querySelectorAll('a[data-intro-cta]').forEach(function (link) {
        if (bookingUrl) return;
        link.addEventListener('click', function (e) {
            if (link.pathname !== window.location.pathname) return;
            e.preventDefault();
            setIntent('intro-call');
            const url = new URL(window.location.href);
            url.searchParams.set('intent', 'intro-call');
            url.hash = 'inquiry';
            history.replaceState(null, '', url);
            document.getElementById('inquiry').scrollIntoView({ block: 'start' });
            form.elements.namedItem('name').focus({ preventScroll: true });
        });
    });

    function showStatus(name) {
        const source = message(name);
        status.innerHTML = source ? source.innerHTML : '';
        status.className = 'form-status form-status--' + name;
        status.focus();
    }

    let pending = false;
    function setPending(on) {
        pending = on;
        button.disabled = on;
        form.setAttribute('aria-busy', on ? 'true' : 'false');
        button.querySelectorAll('[data-label="busy"]').forEach(function (el) { el.hidden = !on; });
        button.querySelectorAll('[data-label="idle"]').forEach(function (el) { el.hidden = on; });
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (pending) return;
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }
        const data = Object.fromEntries(new FormData(form).entries());
        delete data.redirect;
        setPending(true);
        status.innerHTML = '';
        status.className = 'form-status';

        const controller = new AbortController();
        const timer = setTimeout(function () { controller.abort(); }, 20000);

        fetch(form.action, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(data),
            signal: controller.signal
        })
            .then(function (res) { return res.json().catch(function () { return {}; }); })
            .then(function (json) {
                if (!json || json.success !== true) throw new Error('not sent');
                // Count the inquiry only after Web3Forms confirms it.
                track('generate_lead', {
                    inquiry_type: typeField.value,
                    service: (serviceField && serviceField.value) || 'none'
                });
                const intent = typeField.value;
                form.reset();
                form.elements.namedItem('language').value = lang;
                setIntent(intent);
                showStatus('success');
            })
            .catch(function () {
                // The visitor's text stays in the form; they can retry or email.
                showStatus('error');
            })
            .finally(function () {
                clearTimeout(timer);
                setPending(false);
            });
    });
})();
