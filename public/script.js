document.getElementById('year').textContent = new Date().getFullYear();

const form = document.getElementById('lead-form');
const packageSelect = document.getElementById('package');
const status = document.getElementById('form-status');
const languageSelect = document.getElementById('language-select');
const currencySelect = document.getElementById('currency-select');
const preferredLanguage = document.getElementById('preferred-language');
const countryInput = document.getElementById('country');

const rates = { USD: 1, CAD: 1.36, EUR: 0.92, GBP: 0.79, AUD: 1.52, NZD: 1.66, CHF: 0.88, JPY: 156, CNY: 7.24, INR: 83.8, BRL: 5.62, MXN: 20.1, ZAR: 18.2, SGD: 1.34, AED: 3.67, SAR: 3.75, SEK: 10.42, NOK: 10.85, DKK: 6.87, PLN: 4.01, CZK: 23.2, HUF: 384, TRY: 32.8, KRW: 1375, TWD: 32.5, THB: 36.2, PHP: 58.4, MYR: 4.72, IDR: 16250, KES: 129, NGN: 1580 };

const countryCurrency = {
  'United States': 'USD', US: 'USD', Canada: 'CAD', 'United Kingdom': 'GBP', UK: 'GBP', Australia: 'AUD', 'New Zealand': 'NZD',
  Austria: 'EUR', Belgium: 'EUR', Cyprus: 'EUR', Estonia: 'EUR', Finland: 'EUR', France: 'EUR', Germany: 'EUR', Greece: 'EUR', Ireland: 'EUR', Italy: 'EUR', Latvia: 'EUR', Lithuania: 'EUR', Luxembourg: 'EUR', Malta: 'EUR', Netherlands: 'EUR', Portugal: 'EUR', Slovakia: 'EUR', Slovenia: 'EUR', Spain: 'EUR',
  Switzerland: 'CHF', Japan: 'JPY', China: 'CNY', India: 'INR', Brazil: 'BRL', Mexico: 'MXN', 'South Africa': 'ZAR', Singapore: 'SGD', 'United Arab Emirates': 'AED', 'Saudi Arabia': 'SAR', Sweden: 'SEK', Norway: 'NOK', Denmark: 'DKK', Poland: 'PLN', 'Czech Republic': 'CZK', Hungary: 'HUF', Turkey: 'TRY', 'South Korea': 'KRW', Taiwan: 'TWD', Thailand: 'THB', Philippines: 'PHP', Malaysia: 'MYR', Indonesia: 'IDR', Kenya: 'KES', Nigeria: 'NGN'
};

const regionCountry = { US: 'United States', CA: 'Canada', GB: 'United Kingdom', AU: 'Australia', NZ: 'New Zealand', FR: 'France', DE: 'Germany', ES: 'Spain', PT: 'Portugal', IT: 'Italy', BR: 'Brazil', MX: 'Mexico', JP: 'Japan', CN: 'China', IN: 'India', ZA: 'South Africa', SG: 'Singapore', AE: 'United Arab Emirates', SA: 'Saudi Arabia', CH: 'Switzerland', SE: 'Sweden', NO: 'Norway', DK: 'Denmark', PL: 'Poland', CZ: 'Czech Republic', HU: 'Hungary', TR: 'Turkey', KR: 'South Korea', TW: 'Taiwan', TH: 'Thailand', PH: 'Philippines', MY: 'Malaysia', ID: 'Indonesia', KE: 'Kenya', NG: 'Nigeria', NL: 'Netherlands', IE: 'Ireland', BE: 'Belgium' };

function formatMoney(usdAmount, currency) {
  const amount = Math.round(Number(usdAmount) * (rates[currency] || 1));
  return new Intl.NumberFormat(document.documentElement.lang, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}

function updatePrices() {
  const currency = currencySelect.value;
  document.querySelectorAll('.setup-price, .plan-price').forEach((element) => {
    if (element.dataset.usd) element.innerHTML = `${formatMoney(element.dataset.usd, currency)} <small>${currency}</small>`;
  });
  document.querySelectorAll('.price-original').forEach((element) => element.textContent = formatMoney(element.dataset.usd, currency));
  document.querySelectorAll('[data-usd].maintenance-price, [data-usd].maintenance-line').forEach((element) => element.textContent = `Maintenance: ${formatMoney(element.dataset.usd, currency)} / month`);

  const packages = [['Agent Starter', 400], ['Listing Growth', 800], ['Market Authority', 1200]];
  packages.forEach(([name, amount]) => {
    packageSelect.querySelectorAll('option').forEach((option) => {
      if (option.textContent.startsWith(name)) option.textContent = `${name} - ${formatMoney(amount, currency)} ${currency}`;
    });
  });
}

for (const button of document.querySelectorAll('.package-button')) {
  button.addEventListener('click', () => {
    packageSelect.value = Array.from(packageSelect.options).find((option) => option.textContent.startsWith(button.dataset.package))?.textContent || '';
    document.getElementById('contact').scrollIntoView({ behavior: 'smooth' });
  });
}

const translations = {
  fr: { navConsult: 'Prendre rendez-vous', submit: 'Envoyer la demande', success: 'Merci. Votre demande a été reçue.', sending: 'Envoi en cours...' },
  es: { navConsult: 'Reservar una consulta', submit: 'Enviar solicitud', success: 'Gracias. Su solicitud ha sido recibida.', sending: 'Enviando...' },
  pt: { navConsult: 'Agendar consulta', submit: 'Enviar pedido', success: 'Obrigado. Seu pedido foi recebido.', sending: 'Enviando...' },
  en: { navConsult: 'Book a consultation', submit: 'Send project inquiry', success: 'Thank you. Your project inquiry has been received.', sending: 'Sending inquiry...' }
};

function updateLanguage() {
  const language = languageSelect.value;
  document.documentElement.lang = language === 'pt' ? 'pt-BR' : language;
  document.querySelector('.nav-cta').textContent = translations[language].navConsult;
  document.querySelector('.submit-button').textContent = translations[language].submit;
  preferredLanguage.value = { en: 'English', fr: 'French', es: 'Spanish', pt: 'Portuguese' }[language];
  updatePrices();
}

function updateCountryCurrency() {
  const key = countryInput.value.trim();
  const currency = countryCurrency[key] || countryCurrency[key.replace(/^[^ ]+ /, '')];
  if (currency) {
    ensureCurrencyOption(currency);
    currencySelect.value = currency;
    updatePrices();
  }
}

function ensureCurrencyOption(currency) {
  if (!Array.from(currencySelect.options).some((option) => option.value === currency)) {
    currencySelect.add(new Option(currency, currency));
  }
}

const detectedLocale = navigator.languages?.[0] || navigator.language || 'en-US';
const detectedLanguageCode = detectedLocale.split('-')[0].toLowerCase();
const phoneLanguage = ['en', 'fr', 'es', 'pt'].includes(detectedLanguageCode) ? detectedLanguageCode : 'en';
languageSelect.value = phoneLanguage;
updateLanguage();

try {
  const locale = new Intl.Locale(detectedLocale);
  const region = locale.region;
  if (region && regionCountry[region]) {
    countryInput.value = regionCountry[region];
    updateCountryCurrency();
  }
} catch {}

countryInput.addEventListener('input', updateCountryCurrency);
countryInput.addEventListener('change', updateCountryCurrency);
currencySelect.addEventListener('change', updatePrices);
languageSelect.addEventListener('change', updateLanguage);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submitButton = form.querySelector('.submit-button');
  submitButton.disabled = true;
  submitButton.textContent = translations[languageSelect.value].sending;
  status.className = 'form-status';
  status.textContent = '';

  const payload = Object.fromEntries(new FormData(form).entries());
  for (const key of ['name', 'email', 'phone', 'city', 'country', 'brokerage', 'package', 'message']) {
    if (typeof payload[key] === 'string') payload[key] = payload[key].trim();
  }
  payload.consent = form.elements.consent.checked;
  payload.currency = currencySelect.value;
  payload.language = languageSelect.value;
  payload.detectedLanguage = detectedLocale;
  payload.detectedCountry = regionCountry[new Intl.Locale(detectedLocale).region] || '';
  payload.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';

  try {
    const response = await fetch('/api/inquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to send inquiry.');
    form.reset();
    status.className = 'form-status success';
    status.textContent = translations[languageSelect.value].success;
  } catch (error) {
    status.className = 'form-status error';
    status.textContent = error.message;
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = translations[languageSelect.value].submit;
  }
});
