import { contextBridge, ipcRenderer } from 'electron';
import type {
  GameApi,
  GameSnapshot,
  MenuAction,
  MenuState,
  RoomAction,
  RoomInitPayload,
  WindowControlAction,
} from '../shared/ipc';
import { IPC } from '../shared/ipc';

const api: GameApi = {
  getMenuState: () => ipcRenderer.invoke(IPC.menuGetState) as Promise<MenuState>,
  menuAction: (action: MenuAction) =>
    ipcRenderer.invoke(IPC.menuAction, action) as Promise<MenuState>,
  roomReady: (roomId: string) =>
    ipcRenderer.invoke(IPC.roomReady, roomId) as Promise<RoomInitPayload | null>,
  sendRoomAction: (action: RoomAction) => {
    ipcRenderer.send(IPC.roomAction, action);
  },
  onMenuState: (listener: (state: MenuState) => void) => {
    const handler = (_event: unknown, state: MenuState) => listener(state);
    ipcRenderer.on(IPC.menuState, handler);
    return () => ipcRenderer.removeListener(IPC.menuState, handler);
  },
  onGameSnapshot: (listener: (snapshot: GameSnapshot) => void) => {
    const handler = (_event: unknown, snapshot: GameSnapshot) =>
      listener(snapshot);
    ipcRenderer.on(IPC.gameSnapshot, handler);
    return () => ipcRenderer.removeListener(IPC.gameSnapshot, handler);
  },
  windowControl: (action: WindowControlAction) => {
    ipcRenderer.send(IPC.windowControl, action);
  },
};

contextBridge.exposeInMainWorld('outOfWindow', api);
