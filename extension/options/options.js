// Settings page. Every change saves immediately; the palette reads settings
// each time it opens.

import { PROVIDER_LABELS } from '../palette/suggest.js';
import { clearPicks } from '../shared/learning.js';
import { applyTheme, loadSettings, saveSettings } from '../shared/settings.js';

const toggle = document.getElementById('web-suggestions');
const providers = document.getElementById('provider');
const status = document.getElementById('status');

const settings = await loadSettings();

// Appearance applies to this page too, as soon as it's chosen.
const themes = document.getElementById('theme');
applyTheme(settings.theme);
// Anything unexpected in storage reads as "system", the first choice.
const choices = [...themes.querySelectorAll('input')];
(choices.find((choice) => choice.value === settings.theme) ?? choices[0]).checked = true;
themes.addEventListener('change', (event) => {
  applyTheme(event.target.value);
  save({ theme: event.target.value });
});

const learn = document.getElementById('learn');
learn.checked = settings.learnFromPicks;
learn.addEventListener('change', () => save({ learnFromPicks: learn.checked }));
document.getElementById('forget').addEventListener('click', () =>
  report(clearPicks(), 'Forgotten.', "Couldn't clear that. Try again.")
);

for (const [id, label] of Object.entries(PROVIDER_LABELS)) {
  const option = document.createElement('label');
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'provider';
  radio.value = id;
  radio.checked = id === settings.suggestionProvider;
  option.append(radio, label);
  providers.append(option);
}

toggle.checked = settings.webSuggestions;
providers.disabled = !toggle.checked;

const currency = document.getElementById('currency-conversion');
currency.checked = settings.currencyConversion;
currency.addEventListener('change', () => save({ currencyConversion: currency.checked }));

// One switch for the lot. It only ever turns things on.
const all = document.getElementById('all');
const switches = [learn, toggle, currency];
const reflectAll = () => {
  all.disabled = switches.every((input) => input.checked);
  all.textContent = all.disabled ? 'All on' : 'Turn on all';
};
reflectAll();
for (const input of switches) input.addEventListener('change', reflectAll);
all.addEventListener('click', () => {
  for (const input of switches) input.checked = true;
  providers.disabled = false;
  reflectAll();
  save({ learnFromPicks: true, webSuggestions: true, currencyConversion: true });
});

toggle.addEventListener('change', () => {
  providers.disabled = !toggle.checked;
  save({ webSuggestions: toggle.checked });
});

providers.addEventListener('change', (event) => {
  save({ suggestionProvider: event.target.value });
});

function save(changes) {
  return report(saveSettings(changes), 'Saved.', "Couldn't save that. Try again.");
}

function report(work, done, failed) {
  return work.then(
    () => say(done),
    () => say(failed)
  );
}

let statusTimer;

function say(message) {
  status.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (status.textContent = ''), 1600);
}
