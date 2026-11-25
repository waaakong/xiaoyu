import fs from 'node:fs';
import path from 'node:path';
import {probeProcesses} from './win-process.js';

const clients = {
  qq: {names: ['QQ'], paths: ['Tencent/QQNT/QQ.exe', 'Tencent/QQ/QQ.exe']},
  wechat: {names: ['Weixin','WeChat'], paths: ['Tencent/Weixin/Weixin.exe','Tencent/WeChat/WeChat.exe']},
  dsh: {names: ['DeepSeek Harness'], paths: ['DeepSeek Harness/DeepSeek Harness.exe']}
};

export function installedPath(id) {
  const local = process.env.LOCALAPPDATA;
  const roots = [local && path.join(local,'Programs'), process.env.ProgramW6432,
    process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean);
  for (const root of new Set(roots)) {
    for (const rel of clients[id].paths) {
      const file = path.join(root,rel);
      if (fs.statSync(file,{throwIfNoEntry:false})?.isFile()) return file;
    }
  }
  return '';
}

export async function findInstalledClient(id) {
  const standard = installedPath(id);
  if (standard) return standard;
  const names = clients[id].names;
  const {rows} = await probeProcesses(names);
  const allowed = names.map(name=>name.toLowerCase()+'.exe');
  for (const {ExecutablePath:file} of rows) {
    if (file && path.isAbsolute(file) && allowed.includes(path.basename(file).toLowerCase())
        && fs.statSync(file,{throwIfNoEntry:false})?.isFile()) return file;
  }
  return '';
}
