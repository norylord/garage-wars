// electron scripts/icon.mjs in.svg out.png   рисует иконку приложения 1024×1024 без сторонних программ
import { BrowserWindow, app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';

const [from, to] = process.argv.slice(-2);
app.dock?.hide();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<meta charset=utf-8>');
  const png = await win.webContents.executeJavaScript(`new Promise((done, fail) => {
    const image = new Image();
    image.onload = () => { const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }); c.getContext('2d').drawImage(image, 0, 0, 1024, 1024); done(c.toDataURL('image/png')); };
    image.onerror = () => fail(new Error('SVG не читается'));
    image.src = 'data:image/svg+xml;base64,${readFileSync(from).toString('base64')}';
  })`);
  writeFileSync(to, Buffer.from(png.split(',')[1], 'base64'));
  app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
