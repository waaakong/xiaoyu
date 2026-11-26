import fs from 'node:fs';
import path from 'node:path';

export const appearanceDefaults = {theme:'dark', opacity:78, blur:22, reduceMotion:false, lowEffects:false};
const accepts = {
  theme: value => value === 'dark' || value === 'light',
  opacity: value => Number.isFinite(value) && value >= 45 && value <= 96,
  blur: value => Number.isFinite(value) && value >= 0 && value <= 32,
  reduceMotion: value => typeof value === 'boolean',
  lowEffects: value => typeof value === 'boolean'
};

export class Appearance {
  constructor(dataDir) {
    this.dir = path.join(dataDir,'appearance');
    this.file = path.join(this.dir,'settings.json');
  }
  read() {
    const values = {...appearanceDefaults};
    let stored;
    try { stored = JSON.parse(fs.readFileSync(this.file,'utf8')); } catch { return values; }
    for (const [name,check] of Object.entries(accepts)) {
      if (check(stored?.[name])) values[name] = stored[name];
    }
    return values;
  }
  save(changes) {
    const next = this.read();
    for (const [name,value] of Object.entries(changes)) {
      if (!Object.hasOwn(accepts,name) || !accepts[name](value)) throw Error('工作台显示选项无效');
      next[name] = value;
    }
    fs.mkdirSync(this.dir,{recursive:true});
    fs.writeFileSync(this.file+'.tmp',JSON.stringify(next,null,2));
    fs.renameSync(this.file+'.tmp',this.file);
    return next;
  }
}
