const fs = require('node:fs');
const path = require('node:path');

module.exports = function installEnvironmentDesk({target, rewrite}) {
  const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
  const page = fs.readFileSync(path.join(target, 'ui/index.html'), 'utf8');
  const section = page.match(/<section id="dependencies"\s[^>]*>[\s\S]*?<\/section>/);
  if (!section) throw Error('找不到环境与依赖页面');
  rewrite('ui/index.html', section[0], read('environment-desk.html').trim());
  fs.copyFileSync(path.join(__dirname, 'environment-desk.js'), path.join(target, 'ui/dependencies.js'));
  fs.appendFileSync(path.join(target, 'ui/vesper-station.css'), read('environment-desk.css'));
};
