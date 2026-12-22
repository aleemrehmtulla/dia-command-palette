// Proof that a palette document was opened by the extension itself.
//
// The palette has to be web-accessible to be framed over a page, which also
// lets any site frame it or link to it. So the service worker issues a
// one-time key each time it opens the palette, and the palette refuses to
// start without one. Keys live in session storage, which pages can't read.

export const admissionKey = (key) => `open:${key}`;

/** Spends the key from the palette's address; false if it was never issued. */
export async function admit(key) {
  if (!key) return false;
  const name = admissionKey(key);
  try {
    const issued = (await chrome.storage.session.get(name))[name] === true;
    if (issued) await chrome.storage.session.remove(name);
    return issued;
  } catch {
    return false;
  }
}
