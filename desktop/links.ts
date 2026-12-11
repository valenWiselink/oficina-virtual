import { type BrowserWindow, shell } from 'electron';

/**
 * Links to anything but the office open in the default browser, in every
 * window of the app (the office's and the compact chat's): a web address in
 * the chat must never replace the page.
 */
export function guardLinks(win: BrowserWindow, officeUrl: () => string | undefined): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const office = officeUrl();
    if (office && url.startsWith(`${new URL(office).origin}/`)) return;
    event.preventDefault();
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
  });
}
