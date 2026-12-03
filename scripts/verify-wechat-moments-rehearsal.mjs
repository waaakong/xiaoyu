import {readFile} from 'node:fs/promises';
import {verifyMomentUiRehearsal} from '../src/wechat-moments-ui.js';

try {
  const [manifest] = process.argv.slice(2);
  if (!manifest || process.argv.length !== 3) {
    throw Error('用法：node scripts/verify-wechat-moments-rehearsal.mjs <演练清单.json>');
  }
  const {body, captures} = JSON.parse(await readFile(manifest, 'utf8'));
  const result = await verifyMomentUiRehearsal(body, captures);
  process.stdout.write(JSON.stringify(result) + '\n');
  if (!result.rehearsalPassed) process.exitCode = 2;
} catch (error) {
  process.stderr.write(String(error.message) + '\n');
  process.exitCode = 1;
}
