// Pictures for the board: chosen from a folder on this computer, shrunk here, then uploaded.
import { h, fill, toast } from '../shared/dom.js';

const MAX_SIDE = 1920;

async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  // PNG keeps transparency and sharp drawings; photos are much smaller as JPEG.
  const type = /png|gif|svg/.test(file.type) ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
  return { blob, width: canvas.width, height: canvas.height };
}

export function createImagePanel(onPlace) {
  const strip = h('div', { class: 'thumbs' });
  const uploaded = new Map(); // file -> { src, width, height }

  async function place(file) {
    try {
      let image = uploaded.get(file);
      if (!image) {
        const { blob, width, height } = await shrink(file);
        const res = await fetch('/api/board/image', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
        if (!res.ok) throw new Error(await res.text());
        image = { src: (await res.json()).src, width, height };
        uploaded.set(file, image);
      }
      onPlace(image.src, image.width, image.height);
    } catch {
      toast(`“${file.name}” could not be added to the board.`);
    }
  }

  function load(files) {
    const pictures = [...files].filter((f) => /^image\//.test(f.type)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, 200);
    if (!pictures.length) return toast('There are no pictures there.');
    for (const old of strip.querySelectorAll('img')) URL.revokeObjectURL(old.src);
    fill(strip, pictures.map((file) => h('button', { type: 'button', class: 'thumb', title: file.name, 'aria-label': `Add ${file.name}`, onclick: () => place(file) },
      h('img', { src: URL.createObjectURL(file), alt: '', loading: 'lazy' }))));
  }

  const picker = (label, props) => h('label', { class: 'btn small filebtn' }, label,
    h('input', { type: 'file', ...props, onchange: (e) => { load(e.target.files); e.target.value = ''; } }));

  return h('div', { class: 'card images' },
    h('p', { class: 'eyebrow' }, 'Pictures'),
    h('div', { class: 'actions' },
      picker('🖼 Choose pictures', { accept: 'image/*', multiple: true }),
      picker('📁 Choose a folder', { webkitdirectory: true, multiple: true })),
    strip);
}
