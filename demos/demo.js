(function () {
	const tiers = {
		'luxury-villa.html': {
			name: 'Agent Starter',
			setup: 400,
			maintenance: 125,
			description: 'A focused first-launch package for one listing or agent presence.',
			features: ['1 professional landing page', '5 social post drafts', '5 property description drafts', '1 inquiry form', '3 follow-up templates', 'Setup and handover']
		},
		'modern-apartment.html': {
			name: 'Listing Growth',
			setup: 800,
			maintenance: 250,
			description: 'Everything in Starter, expanded for agents managing active listings.',
			features: ['5 listing campaign kits', '15 social post drafts', '10 property descriptions', 'Lead tracker setup', 'Follow-up templates', 'Workflow testing']
		},
		'commercial-property.html': {
			name: 'Market Authority',
			setup: 1200,
			maintenance: 375,
			description: 'A higher-volume content package with a tailored inquiry workflow.',
			features: ['Everything in Listing Growth', '10 campaign kits', '30 social post drafts', '20 property descriptions', 'Custom inquiry workflow', 'Priority handover session']
		}
	};

	const tier = tiers[window.location.pathname.split('/').pop()];
	if (!tier) return;

	const stylesheet = document.createElement('link');
	stylesheet.rel = 'stylesheet';
	stylesheet.href = '/demos/package.css';
	document.head.append(stylesheet);

	document.querySelectorAll('[data-demo-form]').forEach((form) => {
		const formTitle = document.createElement('div');
		formTitle.className = 'package-summary';
		const title = document.createElement('p');
		title.className = 'eyebrow';
		title.textContent = `${tier.name} package demo`;
		const description = document.createElement('p');
		description.textContent = tier.description;
		const pricing = document.createElement('p');
		pricing.className = 'package-pricing';
		pricing.textContent = `$${tier.setup} setup · $${tier.maintenance}/month maintenance (USD)`;
		const list = document.createElement('ul');
		tier.features.forEach((feature) => {
			const item = document.createElement('li');
			item.textContent = feature;
			list.append(item);
		});
		formTitle.append(title, description, pricing, list);
		form.insertAdjacentElement('beforebegin', formTitle);

		let phone = form.elements.phone;
		if (!phone) {
			const label = document.createElement('label');
			label.textContent = 'Phone number';
			phone = document.createElement('input');
			phone.name = 'phone';
			phone.type = 'tel';
			label.append(phone);
			form.insertBefore(label, form.querySelector('[name="message"]')?.parentElement || form.firstChild);
		}
		phone.required = true;
		phone.autocomplete = 'tel';
		phone.placeholder = 'Include country code';

		if (!form.elements.country) {
			const label = document.createElement('label');
			label.textContent = 'Country';
			const country = document.createElement('input');
			country.name = 'country';
			country.autocomplete = 'country-name';
			country.required = true;
			label.append(country);
			form.insertBefore(label, form.querySelector('[name="message"]')?.parentElement || form.firstChild);
		}

		const consent = form.elements.consent;
		consent.required = true;
		const consentLabel = consent.closest('label');
		const consentText = document.createElement('span');
		consentText.textContent = 'I consent to my details being collected and stored to respond to this inquiry.';
		consentLabel.replaceChildren(consent, consentText);

		form.addEventListener('submit', async (event) => {
			event.preventDefault();
			const button = form.querySelector('button[type="submit"], button:not([type])');
			const status = form.querySelector('.status');
			const data = Object.fromEntries(new FormData(form).entries());
			const excluded = new Set(['name', 'email', 'phone', 'country', 'consent', 'message']);
			const extras = Object.entries(data)
				.filter(([key, value]) => !excluded.has(key) && value)
				.map(([key, value]) => `${key}: ${value}`)
				.join('\n');
			const payload = {
				name: data.name.trim(),
				email: data.email.trim(),
				phone: data.phone.trim(),
				country: data.country.trim(),
				city: data.city || '',
				brokerage: data.company || '',
				package: tier.name,
				currency: 'USD',
				language: 'en',
				preferredLanguage: 'English',
				message: `[DEMO: ${tier.name} · ${form.dataset.kind}] ${data.message.trim()}${extras ? `\n${extras}` : ''}`,
				consent: consent.checked
			};

			button.disabled = true;
			button.textContent = 'Sending...';
			status.className = 'status';
			status.textContent = '';
			try {
				const response = await fetch('/api/inquiries', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(payload)
				});
				const result = await response.json();
				if (!response.ok) throw new Error(result.error || 'Unable to send inquiry.');
				status.textContent = 'Thanks. Your demo inquiry was received.';
				form.reset();
			} catch (error) {
				status.className = 'status error';
				status.textContent = `Could not send: ${error.message}. Please use the main contact form.`;
			} finally {
				button.disabled = false;
				button.textContent = 'Send enquiry';
			}
		});
	});
})();