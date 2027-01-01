const {app,BrowserWindow,ipcMain,dialog}=require('electron');const fs=require('fs');const path=require('path');
let win;function create(){win=new BrowserWindow({width:1440,height:900,minWidth:1024,minHeight:640,title:'BandMate',webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false}});win.loadFile(path.join(__dirname,'src','index.html'));}
app.whenReady().then(create);app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)create();});
const storeFile=()=>path.join(app.getPath('userData'),'bandmate-data.json');
ipcMain.handle('store:load',()=>{try{return JSON.parse(fs.readFileSync(storeFile(),'utf8'));}catch{return null;}});
ipcMain.handle('store:save',(e,data)=>{fs.mkdirSync(path.dirname(storeFile()),{recursive:true});fs.writeFileSync(storeFile(),JSON.stringify(data));return true;});
ipcMain.handle('file:saveText',async(e,{name,content})=>{const r=await dialog.showSaveDialog(win,{defaultPath:name});if(r.canceled)return null;fs.writeFileSync(r.filePath,content);return r.filePath;});
