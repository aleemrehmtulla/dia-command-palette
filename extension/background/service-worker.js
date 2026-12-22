// Entry point. Wires browser events to the overlay and action modules.

import { runAction } from './actions.js';
import { freshCorpus } from '../palette/sources.js';
import { PALETTE_URL, dismissPalette, togglePalette } from './overlay.js';

chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-palette') togglePalette();
});

chrome.action.onClicked.addListener(() => togglePalette());

// Build the history corpus ahead of time, so the first palette of a session
// already has it.
const warmHistory = () => freshCorpus().catch(() => {});
chrome.runtime.onStartup.addListener(warmHistory);
chrome.runtime.onInstalled.addListener(warmHistory);

// Only a palette document may close the overlay or act on a result.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(PALETTE_URL)) return;
  if (message?.type === 'close') dismissPalette(sender);
  if (message?.type === 'act' && message.item) runAction(message, sender);
});
