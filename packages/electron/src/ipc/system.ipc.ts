import { ipcMain, dialog, shell } from "electron";
import {
  getStaticStats,
  getDynamicStats,
  checkPort,
  killProcess,
} from "../../../shared/dist/node.js";

export function registerSystemIPC() {
  ipcMain.handle("app:open-external", async (_, url: string) => {
    return await shell.openExternal(url);
  });

  ipcMain.handle("select:folder", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("system:stats", () => getStaticStats());

  let statsInterval: NodeJS.Timeout | null = null;

  ipcMain.handle("system:stats:start", (event) => {
    const wc = event.sender;
    if (statsInterval) clearInterval(statsInterval);

    statsInterval = setInterval(() => {
      if (wc.isDestroyed()) {
        if (statsInterval) clearInterval(statsInterval);
        statsInterval = null;
        return;
      }
      wc.send("system:stats:update", getDynamicStats());
    }, 2000);

    return { ok: true };
  });

  ipcMain.handle("system:stats:stop", () => {
    if (statsInterval) {
      clearInterval(statsInterval);
      statsInterval = null;
    }
    return { ok: true };
  });

  ipcMain.handle("port:check", async (_, port: number) => checkPort(port));

  ipcMain.handle("port:kill", async (_, pid: number) => {
    try {
      await killProcess(pid);
      return { ok: true };
    } catch (e: any) {
      console.error(`Failed to kill process ${pid}:`, e);
      return { ok: false, error: e.message };
    }
  });
}
