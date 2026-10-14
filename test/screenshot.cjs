'use strict';

// Hidden Electron windows can stall CDP screenshots even after fonts settle.
// Capture the rendered surface without showing or focusing the test window.
async function capturePage(app, rectangle) {
  if (rectangle !== undefined && (!rectangle || !['x','y','width','height'].every(key => Number.isFinite(rectangle[key])) || rectangle.width <= 0 || rectangle.height <= 0)) throw new Error('Invalid screenshot rectangle');
  const clip = rectangle ? { x:Math.floor(rectangle.x), y:Math.floor(rectangle.y), width:Math.ceil(rectangle.width), height:Math.ceil(rectangle.height) } : undefined;
  const pixels = await app.evaluate(async ({ BrowserWindow }, clip) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage(clip, { stayHidden:true, stayAwake:true })).toPNG().toString('base64'), clip);
  return Buffer.from(pixels, 'base64');
}

module.exports = { capturePage };
