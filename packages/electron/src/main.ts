import { app, BrowserWindow } from "electron";
import path from "path";
import { fileURLToPath } from "url";
import { registerTaskIPC } from "./ipc/tasks.ipc.js";
import { registerGraphIPC } from "./ipc/graph.ipc.js";
import { registerMcpIPC, startMcpServer, stopMcpServer } from "./ipc/mcp.ipc.js";
import { orchestra } from "./orchestra.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Register IPC handlers
registerTaskIPC();
registerGraphIPC();
registerMcpIPC();

let mainWindow: BrowserWindow | null = null;

const isDev = !app.isPackaged;

// Enable High-DPI support on systems with scaling (such as Linux)
app.commandLine.appendSwitch("high-dpi-support", "1");

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    autoHideMenuBar: true,
    icon: path.join(__dirname, "../../../assets/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "../preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Reset zoom factor to 1.0 to clear any saved Chromium zoom settings
  mainWindow.webContents.on("did-finish-load", () => {
    mainWindow?.webContents.setZoomFactor(1.0);
  });

  // Disable Ctrl/Cmd + (+/-/_/0) shortcuts to lock the zoom factor
  mainWindow.webContents.on("before-input-event", (event, input) => {
    const isControlOrMeta = process.platform === "darwin" ? input.meta : input.control;
    if (isControlOrMeta && (input.key === "=" || input.key === "-" || input.key === "0")) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on("console-message", (event) => {
    if (event.level === "error") {
      console.error(`[Renderer Error] ${event.message} (${event.sourceId}:${event.lineNumber})`);
    }
  });

  const indexPath = path.join(__dirname, "../../client/dist/index.html");
  if (isDev) {
    mainWindow.loadURL("http://localhost:6080");
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(indexPath);
  }
}

app.whenReady().then(() => {
  startMcpServer(3030);
  createWindow();

  if (process.platform === "darwin") {
    app.dock?.setIcon(path.join(__dirname, "../../../assets/icon.icns"));
  }
});

app.on("window-all-closed", () => {
  orchestra.stopAll();
  stopMcpServer();
  app.quit();
});

export function getMainWindow() {
  return mainWindow;
}
