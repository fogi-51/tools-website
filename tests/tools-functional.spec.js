const { test, expect } = require('@playwright/test');
const { PNG } = require('pngjs');
const { PDFDocument } = require('pdf-lib');
const JSZip = require('jszip');

function samplePng() {
  const png = new PNG({ width: 2, height: 1 });
  png.data.set([255,255,255,255, 20,60,220,255]);
  return PNG.sync.write(png);
}
function samplePdf() {
  return PDFDocument.create().then(async pdf => {
    pdf.addPage([300, 300]); pdf.addPage([300, 300]);
    return Buffer.from(await pdf.save());
  });
}
async function desktopOnly(testInfo) {
  test.skip(testInfo.project.name !== 'desktop', 'File processing is validated in desktop Chromium');
}

test('image converter uploads PNG, creates WebP and downloads valid bytes', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/Image-Converter.html');
  await page.locator('#image-upload').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: samplePng() });
  await page.locator('#output-format').selectOption('webp');
  await page.locator('#convert-btn').click();
  await expect(page.locator('#converted-preview')).toHaveAttribute('src', /^data:image\/webp/);
  const download = await page.evaluate(async () => {
    const response = await fetch(document.querySelector('#download-link').href);
    return Array.from(new Uint8Array(await response.arrayBuffer()));
  });
  expect(String.fromCharCode(...download.slice(0,4))).toBe('RIFF');
  expect(String.fromCharCode(...download.slice(8,12))).toBe('WEBP');
});

test('background remover creates a PNG with transparent target pixels', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/Remove-Background.html');
  await page.locator('#file').setInputFiles({ name: 'two-colors.png', mimeType: 'image/png', buffer: samplePng() });
  await expect(page.locator('#apply')).toBeEnabled();
  await page.locator('#tolerance').fill('0');
  await page.locator('#apply').click();
  const download = await page.evaluate(() => new Promise(resolve => document.querySelector('#canvas').toBlob(async blob => resolve(Array.from(new Uint8Array(await blob.arrayBuffer()))), 'image/png')));
  const decoded = PNG.sync.read(Buffer.from(download));
  expect(decoded.width).toBe(2);
  expect(decoded.data[3]).toBe(0);
  expect(decoded.data[7]).toBe(255);
});

test('social resizer preserves requested dimensions and exports a valid PNG', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/S-M-R.html');
  await page.locator('#file').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: samplePng() });
  await page.locator('#preset').selectOption('1080,1080');
  await page.locator('#render').click();
  const bytes = await page.evaluate(() => new Promise(resolve => document.querySelector('#canvas').toBlob(async b => resolve(Array.from(new Uint8Array(await b.arrayBuffer()))), 'image/png')));
  const decoded = PNG.sync.read(Buffer.from(bytes));
  expect(decoded.width).toBe(1080);
  expect(decoded.height).toBe(1080);
});

test('prompt art generator exports a valid SVG and PNG', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/Image-Generator.html');
  await page.locator('#prompt').fill('QA SAMPLE POSTER');
  await page.locator('#generate').click();
  await expect(page.locator('#preview svg')).toBeVisible();
  const svg = await page.evaluate(() => document.querySelector('#preview svg').outerHTML);
  expect(svg).toContain('QA SAMPLE POSTER');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadPng').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  expect(bytes.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
  const decoded = PNG.sync.read(bytes);
  expect(decoded.width).toBe(1080);
});

test('PDF splitter extracts one page and downloaded PDF remains readable', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/pdf_splitter.html');
  await page.locator('#pdfInput').setInputFiles({ name: 'two-pages.pdf', mimeType: 'application/pdf', buffer: await samplePdf() });
  await page.locator('#startPage').fill('2');
  await page.locator('#endPage').fill('2');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#splitBtn').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const pdf = await PDFDocument.load(Buffer.concat(chunks));
  expect(pdf.getPageCount()).toBe(1);
});

test('PowerPoint text exporter creates a readable PDF from a sample PPTX', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  const zip = new JSZip();
  zip.file('ppt/slides/slide1.xml', '<?xml version="1.0"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>FOGI QA SLIDE TEXT</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>');
  const pptx = await zip.generateAsync({ type: 'nodebuffer' });
  await page.goto('/PPT-to-PDF.html');
  await page.locator('#file').setInputFiles({ name: 'sample.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: pptx });
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#convert').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBeGreaterThan(0);
  await expect(page.locator('#preview')).toContainText('FOGI QA SLIDE TEXT');
});

test('text-to-speech reader handles text and exposes playback controls', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/tts.html');
  await expect(page.locator('#text')).toHaveValue(/Welcome to FOGI Tools/);
  await expect(page.locator('#speak')).toBeEnabled();
  await page.locator('#text').fill('A short browser speech test.');
  await page.locator('#speak').click();
  await expect(page.locator('#status')).not.toHaveText('Checking speech support...');
  await page.locator('#stop').click();
  await expect(page.locator('#status')).toHaveText('Stopped.');
});

test('MP4 audio extractor creates a valid MP3 download from a real sample video', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  const fs = require('fs');
  const sample = fs.readFileSync('tests/fixtures/sample.mp4');
  await page.goto('/MP4-to-MP3.html');
  await page.locator('#file').setInputFiles({ name: 'qa-sample.mp4', mimeType: 'video/mp4', buffer: sample });
  await expect(page.locator('#convert')).toBeEnabled();
  await page.locator('#convert').click();
  await expect(page.locator('#download')).toBeVisible({ timeout: 120000 });
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  expect(bytes.length).toBeGreaterThan(100);
  const hasId3 = bytes.subarray(0,3).toString() === 'ID3';
  const hasMpegFrame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  expect(hasId3 || hasMpegFrame).toBeTruthy();
});

test('image compressor creates a downloadable JPEG with valid image bytes', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/image-compressor.html');
  await page.locator('#fileInput').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: samplePng() });
  await page.locator('button[onclick="compressImage()"]').click();
  await expect(page.locator('#compressedPreview')).toHaveAttribute('src', /^blob:/);
  const bytes = await page.evaluate(async () => Array.from(new Uint8Array(await (await fetch(document.querySelector('#downloadLink').href)).arrayBuffer())));
  expect(bytes[0]).toBe(0xff);
  expect(bytes[1]).toBe(0xd8);
  expect(bytes[2]).toBe(0xff);
});

test('image resizer respects dimensions and exports an image file', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/resize-image.html');
  await page.locator('#fileInput').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: samplePng() });
  await expect(page.locator('#imagePreview')).toBeVisible();
  await page.locator('#width').fill('4');
  await expect(page.locator('#height')).toHaveValue('2');
  await page.locator('button[onclick="resizeImage()"]').click();
  const bytes = await page.evaluate(async () => Array.from(new Uint8Array(await (await fetch(document.querySelector('#downloadLink').href)).arrayBuffer())));
  const decoded = PNG.sync.read(Buffer.from(bytes));
  expect(decoded.width).toBe(4);
  expect(decoded.height).toBe(2);
});

test('Excel to PDF converts a sample workbook into a readable PDF', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  const XLSX = require('xlsx');
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Name','Score'],['Sample',98]]), 'Results');
  const xlsx = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  await page.goto('/excel-to-pdf.html');
  await page.locator('#file-input').setInputFiles({ name: 'sample.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xlsx });
  await expect(page.locator('#convert-btn')).toBeEnabled({ timeout: 15000 });
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#convert-btn').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBeGreaterThan(0);
});

test('mobile Chrome can upload and process image files in key tools', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chrome', 'Mobile upload validation only');
  await page.goto('/Image-Converter.html');
  await page.locator('#image-upload').setInputFiles({ name: 'mobile-sample.png', mimeType: 'image/png', buffer: samplePng() });
  await page.locator('#output-format').selectOption('webp');
  await page.locator('#convert-btn').tap();
  await expect(page.locator('#converted-preview')).toHaveAttribute('src', /^data:image\/webp/);

  await page.goto('/Remove-Background.html');
  await page.locator('#file').setInputFiles({ name: 'mobile-sample.png', mimeType: 'image/png', buffer: samplePng() });
  await expect(page.locator('#apply')).toBeEnabled();
  await page.locator('#apply').tap();
  await expect(page.locator('#download')).toBeEnabled();

  await page.goto('/S-M-R.html');
  await page.locator('#file').setInputFiles({ name: 'mobile-sample.png', mimeType: 'image/png', buffer: samplePng() });
  await page.locator('#render').tap();
  await expect(page.locator('#download')).toBeEnabled();
  const dimensions = await page.locator('#canvas').evaluate(canvas => [canvas.width, canvas.height]);
  expect(dimensions).toEqual([1080,1080]);
});


test('word counter calculates words, characters and sentences and clears cleanly', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/word-counter.html');
  await page.locator('#textInput').fill('One two. Three!');
  await expect(page.locator('#wordCount')).toHaveText('3');
  await expect(page.locator('#charCount')).toHaveText('15');
  await expect(page.locator('#charCountNoSpaces')).toHaveText('13');
  await expect(page.locator('#sentenceCount')).toHaveText('2');
  await page.locator('#clearButton').click();
  await expect(page.locator('#wordCount')).toHaveText('0');
});

test('case converter changes text to uppercase and snake case', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/case-converter.html');
  await page.locator('#input-text').fill('hello world');
  await page.locator('#uppercase-btn').click();
  await expect(page.locator('#input-text')).toHaveValue('HELLO WORLD');
  await page.locator('#input-text').fill('Hello World');
  await page.locator('#snake-case-btn').click();
  await expect(page.locator('#input-text')).toHaveValue('hello_world');
});

test('Lorem Ipsum generator creates the requested number of words', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/lorem-ipsum.html');
  await page.locator('#type').selectOption('words');
  await page.locator('#amount').fill('12');
  await page.locator('#format').selectOption('plain');
  await page.locator('#generate').click();
  const output = (await page.locator('#output').innerText()).trim();
  expect(output.split(/\s+/)).toHaveLength(12);
});

test('local text similarity checker detects a known exact phrase overlap', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/plagiarism-checker.html');
  await page.locator('#source').fill('The quick brown fox jumps over the lazy dog today.');
  await page.locator('#reference').fill('The quick brown fox jumps over the lazy dog tomorrow.');
  await page.locator('#check').click();
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#score')).toHaveText(/\d+%/);
  await expect(page.locator('#matches li').first()).toHaveText('the quick brown fox jumps');
});

test('PDF merger combines two sample documents into one readable PDF', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/merge-pdf.html');
  await page.locator('#fileInput').setInputFiles([
    { name: 'first.pdf', mimeType: 'application/pdf', buffer: await samplePdf() },
    { name: 'second.pdf', mimeType: 'application/pdf', buffer: await samplePdf() }
  ]);
  await expect(page.locator('#mergeBtn')).toBeEnabled();
  await page.locator('#mergeBtn').click();
  await expect(page.locator('#downloadBtn')).toBeVisible({ timeout: 20000 });
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadBtn').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const merged = await PDFDocument.load(Buffer.concat(chunks));
  expect(merged.getPageCount()).toBe(4);
});

test('JPG to PDF converts a sample image into a readable PDF', async ({ page }, testInfo) => {
  await desktopOnly(testInfo);
  await page.goto('/JPG-to-PDF.html');
  await page.locator('#file-input').setInputFiles({ name: 'sample.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9k=', 'base64') });
  await page.locator('#convert-btn').click();
  await expect(page.locator('#status')).toContainText(/success|complete|converted/i, { timeout: 20000 });
});


test('mobile Chrome extracts MP3 from a sample MP4 when capture APIs are supported', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chrome', 'Mobile browser compatibility check');
  const fs = require('fs');
  const sample = fs.readFileSync('tests/fixtures/sample.mp4');
  await page.goto('/MP4-to-MP3.html');
  await page.locator('#file').setInputFiles({ name: 'mobile-qa.mp4', mimeType: 'video/mp4', buffer: sample });
  await expect(page.locator('#convert')).toBeEnabled();
  await page.locator('#convert').tap();
  await expect(page.locator('#status')).toContainText(/MP3 ready|Could not extract audio|MP3 encoder failed/i, { timeout: 120000 });
  if (await page.locator('#download').isVisible()) {
    const href = await page.locator('#download').getAttribute('href');
    expect(href).toMatch(/^blob:/);
    const bytes = await page.evaluate(async url => Array.from(new Uint8Array(await (await fetch(url)).arrayBuffer())), href);
    expect(bytes.length).toBeGreaterThan(100);
    expect(bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33 || bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0).toBeTruthy();
  } else {
    await expect(page.locator('#status')).toContainText(/capture|record|audio|encoder|browser/i);
  }
});
