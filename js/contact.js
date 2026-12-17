// Calendly is requested only after someone clicks a booking link. The anchors
// also work as direct links without JS, with a blocked embed or in a new tab.
(function () {
    'use strict';
    const lang = (document.documentElement.lang || 'en').toLowerCase().startsWith('de') ? 'de' : 'en';
    const de = lang === 'de';
    const SERVICES = ['ai-coaching', 'ai-strategy', 'workflow-pilot', 'ai-features', 'team-enablement'];
    const params = new URLSearchParams(window.location.search);
    const requested = (params.get('service') || '').toLowerCase();
    const known = value => SERVICES.includes(value) ? value : 'none';

    function track(name, fields) {
        if (typeof window.gtag === 'function') {
            window.gtag('event', name, Object.assign({ page_language: lang }, fields));
        }
    }

    let library;
    function loadScheduler() {
        if (window.Calendly?.initInlineWidget) return Promise.resolve(window.Calendly);
        if (!library) {
            library = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = 'https://assets.calendly.com/assets/external/widget.js';
                script.async = true;
                script.onload = () => resolve(window.Calendly);
                script.onerror = () => { library = null; script.remove(); reject(new Error('Calendly unavailable')); };
                document.head.appendChild(script);
            });
        }
        return library;
    }

    function openScheduler(link, service) {
        const dialog = document.createElement('dialog');
        const bar = document.createElement('div');
        const direct = document.createElement('a');
        const close = document.createElement('button');
        const panel = document.createElement('div');
        const note = document.createElement('p');
        const label = de ? 'Kostenloses Erstgespräch' : 'Free introductory call';
        dialog.setAttribute('aria-label', label);
        dialog.style.cssText = 'position:fixed;inset:0;margin:auto;width:min(1060px,100vw);max-width:100vw;height:min(820px,100vh);height:min(820px,100dvh);max-height:100dvh;padding:0;border:0;color:#161616;background:white;overflow:hidden;box-shadow:0 0 0 100vmax rgba(0,0,0,.44);';
        bar.style.cssText = 'height:56px;padding:0 16px;display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #ddd;box-sizing:border-box;';
        direct.href = link.href;
        direct.target = '_blank';
        direct.rel = 'noopener noreferrer';
        direct.style.cssText = 'color:#171717;font-size:15px;text-decoration:underline;text-underline-offset:3px;';
        direct.textContent = de ? 'Auf Calendly öffnen ↗' : 'Open in Calendly ↗';
        close.type = 'button';
        close.style.cssText = 'padding:6px 10px;min-height:44px;background:white;color:#171717;cursor:pointer;border:0;font-size:16px;';
        close.textContent = de ? 'Schliessen ×' : 'Close ×';
        close.autofocus = true;
        close.addEventListener('click', () => dialog.close());
        dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
        panel.style.cssText = 'height:calc(100% - 56px);width:100%;overflow:auto;overscroll-behavior:contain;';
        note.setAttribute('role', 'status');
        note.style.cssText = 'padding:24px;text-align:center;font-size:16px;';
        note.textContent = de ? 'Verfügbare Termine werden geladen …' : 'Loading available times…';
        bar.append(direct, close);
        panel.append(note);
        dialog.append(bar, panel);
        document.body.append(dialog);
        dialog.showModal();
        const scroll = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';

        let counted = false;
        function receive(e) {
            const frame = panel.querySelector('iframe');
            if (!frame || !e.source || e.source !== frame.contentWindow || e.origin !== 'https://calendly.com') return;
            if (e.data?.event !== 'calendly.event_scheduled' || counted) return;
            counted = true;
            // Do not forward the booking's personal details or identifiers.
            track('book_appointment', { service, inquiry_type: 'intro-call' });
        }
        window.addEventListener('message', receive);
        dialog.addEventListener('close', () => {
            document.documentElement.style.overflow = scroll;
            window.removeEventListener('message', receive);
            dialog.remove();
            link.focus({preventScroll:true});
        }, {once:true});
        loadScheduler().then(api => {
            if (!dialog.open) return;
            panel.replaceChildren();
            api.initInlineWidget({url:link.href, parentElement:panel});
            const frame = panel.querySelector('iframe');
            if (frame) {
                frame.title = label;
                frame.style.cssText = 'display:block;width:100%;height:100%;border:0;';
            }
        }).catch(() => {
            if (!dialog.open) return;
            note.textContent = de ? 'Der Kalender konnte nicht geladen werden. Öffnen Sie Calendly über den Link oben.' : 'The calendar could not load. Use the link above to open Calendly directly.';
            panel.replaceChildren(note);
        });
    }

    document.querySelectorAll('a[data-intro-cta]').forEach(link => {
        link.addEventListener('click', e => {
            if (e.defaultPrevented) return;
            const service = known(link.dataset.service || requested);
            track('booking_click', { service, inquiry_type:'intro-call' });
            if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0 ||
                typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
            openScheduler(link, service);
            e.preventDefault();
        });
    });

    // ---------------------------------------------------------- inquiry form
    const form = document.querySelector('form[data-inquiry-form]');
    if (!form) return;

    const serviceField = form.elements.namedItem('service');
    const typeField = form.elements.namedItem('inquiry_type');
    const button = form.querySelector('button[type="submit"]');
    const status = document.getElementById('inquiry-status');
    const message = (name) => document.querySelector('[data-msg="' + name + '"]');

    form.elements.namedItem('language').value = lang;

    // Service context from a service page: only known identifiers count.
    if (serviceField && SERVICES.indexOf(requested) !== -1) {
        serviceField.value = requested;
    }

    // A project enquiry remains independent of any calendar interaction.
    typeField.value = 'project';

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
                const selectedService = serviceField && serviceField.value;
                form.reset();
                form.elements.namedItem('language').value = lang;
                if (serviceField) serviceField.value = selectedService;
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
