const { app, BrowserWindow, Menu, protocol, net } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.join(__dirname, 'web');
protocol.registerSchemesAsPrivileged([{scheme:'vesper', privileges:{standard:true, secure:true, supportFetchAPI:true}}]);
app.commandLine.appendSwitch('enable-features', [app.commandLine.getSwitchValue('enable-features'),'OverlayScrollbar','FluentOverlayScrollbar'].filter(Boolean).join(','));
app.setAppUserModelId('local.vesper.elesia.observatory');
let mainWindow;
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(() => {
    protocol.handle('vesper', request => {
      const url = new URL(request.url);
      if (url.host !== 'app' || request.method !== 'GET') return new Response(null,{status:403});
      let route;
      try { route=decodeURIComponent(url.pathname); } catch { return new Response(null,{status:400}); }
      const file=path.resolve(root, '.' + route);
      const relative=path.relative(root,file);
      if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return new Response(null,{status:403});
      return net.fetch(pathToFileURL(file).href);
    });
    Menu.setApplicationMenu(null);
    mainWindow = new BrowserWindow({
      title: '伊蕾希娅 · 月蚀观测台', width:1440, height:940, minWidth:800, minHeight:600,
      titleBarStyle:'hidden', titleBarOverlay:{color:'#00000000',symbolColor:'#ffffff',height:36},
      backgroundColor:'#191520', show:false, icon:path.join(__dirname,'icon.ico'),
      webPreferences:{preload:path.join(__dirname,"preload.cjs"),nodeIntegration:false, contextIsolation:true, sandbox:true, devTools:!app.isPackaged}
    });
    mainWindow.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    mainWindow.webContents.on('will-navigate', (event,url) => { if (url !== 'vesper://app/index.html') event.preventDefault(); });
    mainWindow.once('ready-to-show', () => mainWindow.show());
    const station=require('./station.cjs');
    station.bindStation(mainWindow);
    require('./window-lifecycle.cjs').installWindowLifecycle(mainWindow,station.stopStation);
    mainWindow.loadURL('vesper://app/index.html');
  });
  app.on('window-all-closed', () => app.quit());
}
