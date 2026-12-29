(function () {
	if (!document.querySelector('link[href="/demos/media.css"]')) {
		const mediaStyles = document.createElement('link');
		mediaStyles.rel = 'stylesheet';
		mediaStyles.href = '/demos/media.css';
		document.head.append(mediaStyles);
	}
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

	const images = document.querySelectorAll('.gallery img, .social-media img, .photo img');
	if (!images.length) return;

	const dialog = document.createElement('dialog');
	dialog.className = 'media-lightbox';
	dialog.setAttribute('aria-label', 'Fullscreen image viewer');

	const closeButton = document.createElement('button');
	closeButton.className = 'lightbox-close';
	closeButton.type = 'button';
	closeButton.setAttribute('aria-label', 'Close fullscreen image');
	closeButton.textContent = '×';

	const frame = document.createElement('figure');
	frame.className = 'lightbox-frame';
	const fullImage = document.createElement('img');
	const caption = document.createElement('figcaption');
	frame.append(fullImage, caption);
	dialog.append(closeButton, frame);
	document.body.append(dialog);

	let previousImage;

	function openImage(image) {
		previousImage = image;
		const source = new URL(image.currentSrc || image.src, window.location.href);
		if (source.hostname === 'images.unsplash.com') {
			source.searchParams.set('w', '2000');
			source.searchParams.set('q', '90');
		}
		fullImage.src = source.toString();
		fullImage.alt = image.alt;
		caption.textContent = image.alt;
		dialog.showModal();
		closeButton.focus();
	}

	images.forEach((image) => {
		image.classList.add('lightbox-image');
		image.tabIndex = 0;
		image.setAttribute('role', 'button');
		image.setAttribute('aria-label', `View image fullscreen: ${image.alt || 'demo image'}`);
		image.addEventListener('click', () => openImage(image));
		image.addEventListener('keydown', (event) => {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				openImage(image);
			}
		});
	});

	closeButton.addEventListener('click', () => dialog.close());
	dialog.addEventListener('click', (event) => {
		if (event.target === dialog) dialog.close();
	});
	dialog.addEventListener('close', () => {
		fullImage.removeAttribute('src');
		previousImage?.focus();
	});
})();