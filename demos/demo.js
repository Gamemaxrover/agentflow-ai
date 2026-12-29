(function () {
	document.querySelectorAll('[data-demo-form]').forEach((form) => {
		form.addEventListener('submit', async (event) => {
			event.preventDefault();
			const button = form.querySelector('button[type="submit"]');
			const status = form.querySelector('.status');
			const data = Object.fromEntries(new FormData(form).entries());
			const payload = {
				name: data.name,
				email: data.email,
				phone: data.phone,
				country: data.country,
				city: data.city || '',
				brokerage: data.company || '',
				package: form.dataset.package,
				currency: 'USD',
				language: 'en',
				preferredLanguage: 'English',
				message: `[DEMO: ${form.dataset.kind}] ${data.message || ''} ${JSON.stringify({ viewing: data.viewing || '', space: data.space || '' })}`,
				consent: form.elements.consent.checked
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
				if (!response.ok) throw new Error(result.error || 'Unable to send');
				status.textContent = 'Thanks. Your demo enquiry was received.';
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