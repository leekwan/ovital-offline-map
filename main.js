const { app, BrowserWindow, dialog, ipcMain, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 640,
    title: '奥维互动地图 离线版',
    backgroundColor: '#e9eef3',
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.loadFile('index.html');
  // 生产环境不显示开发者工具
  // mainWindow.webContents.openDevTools();
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

/* ---------- IPC ---------- */
ipcMain.handle('open-file', async (e, opts) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: opts.title || '打开文件',
    properties: ['openFile'],
    filters: opts.filters || [{ name: '全部', extensions: ['*'] }]
  });
  if (res.canceled || !res.filePaths.length) return null;
  const filePath = res.filePaths[0];
  let content = fs.readFileSync(filePath, 'utf-8');
  // KMZ 自动解压为 KML
  if (filePath.toLowerCase().endsWith('.kmz')) {
    try {
      const zip = new AdmZip(filePath);
      const entry = zip.getEntries().find(en => en.entryName.toLowerCase().endsWith('.kml'));
      if (entry) content = entry.getData().toString('utf-8');
      else content = '';
    } catch (err) {
      content = '';
    }
    return { fileName: 'archive.kml', content };
  }
  return { fileName: path.basename(filePath), content };
});

ipcMain.handle('save-file', async (e, fileName, content) => {
  const res = await dialog.showSaveDialog(mainWindow, {
    title: '保存文件',
    defaultPath: fileName,
    filters: [{ name: '文件', extensions: [path.extname(fileName).replace('.', '') || 'txt'] }]
  });
  if (res.canceled || !res.filePath) return false;
  fs.writeFileSync(res.filePath, content, 'utf-8');
  return true;
});

ipcMain.handle('capture', async () => {
  try {
    const png = await mainWindow.webContents.capturePage();
    const res = await dialog.showSaveDialog(mainWindow, {
      title: '保存截图',
      defaultPath: 'ovital-capture.png',
      filters: [{ name: 'PNG', extensions: ['png'] }]
    });
    if (res.canceled || !res.filePath) return;
    fs.writeFileSync(res.filePath, png.toPNG());
  } catch (err) { dialog.showErrorBox('截图失败', err.message); }
});

ipcMain.on('quit', () => app.quit());
