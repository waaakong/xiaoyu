import {execFile} from 'node:child_process';
import {mkdtemp, rm, rmdir, stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import sharp from 'sharp';
import {windowsPowerShell, windowsPowerShellEnv} from './windows-powershell.js';

const run = promisify(execFile);
const scriptPath = fileURLToPath(new URL('../integrations/wechat/moments-ocr.ps1', import.meta.url));
const scale = 3;
const padding = 20;

async function openControlImage(imagePath) {
  const file = await stat(imagePath);
  if (!file.isFile() || file.size > 12 * 1024 * 1024) {
    throw new Error('请选择 12 MB 以内的控件截图');
  }
  const image = sharp(imagePath, {limitInputPixels: 512 * 512});
  const {width, height, format} = await image.metadata();
  if (!['png', 'jpeg'].includes(format) || width > 512 || height > 512) {
    throw new Error('请选择边长不超过 512 像素的 PNG 或 JPEG 控件截图');
  }
  return {image, width, height};
}

async function runOcr(imagePath, option) {
  const {stdout} = await run(windowsPowerShell(), [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-ImagePath', imagePath,
    ...(option ? [option] : []),
  ], {encoding: 'utf8', windowsHide: true, timeout: 20000, env: windowsPowerShellEnv()});
  return JSON.parse(stdout);
}

async function withPreparedControlImage(imagePath, read, border = padding) {
  const {image, width, height} = await openControlImage(imagePath);
  const directory = await mkdtemp(path.join(tmpdir(), 'xiaoyu-moments-labels-'));
  const prepared = path.join(directory, 'labels.png');
  try {
    await image.resize(width * scale, height * scale).grayscale().normalize().negate()
      .extend({top: border, bottom: border, left: border, right: border, background: '#fff'})
      .png().toFile(prepared);
    return await read(prepared, width, height);
  } finally {
    await rm(prepared, {force: true});
    await rmdir(directory);
  }
}

// Diagnostic only. Input is a tightly cropped, local image of a control area.
export async function readSmallMomentsLabels(imagePath) {
  return withPreparedControlImage(imagePath, async (prepared, width, height) => {
    const {targets} = await runOcr(prepared);
    return {
      width,
      height,
      targets: targets
        .filter(box => box.x >= padding && box.y >= padding &&
          box.x + box.width <= padding + width * scale && box.y + box.height <= padding + height * scale)
        .map(box => ({
          label: box.label,
          x: (box.x - padding) / scale,
          y: (box.y - padding) / scale,
          width: box.width / scale,
          height: box.height / scale,
        })),
    };
  });
}

export async function readMomentsControlText(imagePath) {
  return withPreparedControlImage(imagePath, async prepared => {
    const {lines} = await runOcr(prepared, '-Readback');
    return lines;
  }, 30);
}

// Input covers the dialog prompt and both buttons, with no surrounding content.
export async function findMomentsDiscard(imagePath) {
  const {image, width, height} = await openControlImage(imagePath);
  if (width < 170 || height < 65 || width / height < 2.4 || width / height > 2.9) return null;
  const {targets} = await runOcr(path.resolve(imagePath), '-DiscardDialog');
  const titles = targets.filter(box =>
    box.label === '将此次编辑保留' && box.y < height * 0.34 &&
    box.x > width * 0.15 && box.x + box.width < width * 0.85);
  if (titles.length !== 1) return null;

  const crop = {left: Math.round(width * 144 / 245), top: Math.round(height * 59 / 92),
    width: Math.round(width * 80 / 245), height: Math.round(height * 29 / 92)};
  const factor = 4;
  const border = 28;
  const directory = await mkdtemp(path.join(tmpdir(), 'xiaoyu-moments-discard-'));
  const prepared = path.join(directory, 'discard.png');
  try {
    await image.extract(crop).resize(crop.width * factor, crop.height * factor).greyscale().negate()
      .extend({top: border, bottom: border, left: border, right: border, background: '#fff'})
      .png().toFile(prepared);
    const {targets: boxes} = await runOcr(prepared, '-DiscardDialog');
    const candidates = boxes.filter(box => box.label === '不保留' &&
      box.x >= border && box.y >= border && box.x + box.width <= border + crop.width * factor &&
      box.y + box.height <= border + crop.height * factor);
    if (candidates.length !== 1) return null;
    const [button] = candidates;
    return {
      x: crop.left + (button.x + button.width / 2 - border) / factor,
      y: crop.top + (button.y + button.height / 2 - border) / factor,
    };
  } finally {
    await rm(prepared, {force: true});
    await rmdir(directory);
  }
}
