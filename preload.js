const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('bandmate',{load:()=>ipcRenderer.invoke('store:load'),save:d=>ipcRenderer.invoke('store:save',d),saveText:(name,content)=>ipcRenderer.invoke('file:saveText',{name,content})});
