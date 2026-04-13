const pdfjsLib = window.pdfjsLib;

pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let pages = [];
let deletedPages = [];
let fileCounter = 0;

export async function loadPDF(file) {
    const arrayBuffer = await file.arrayBuffer();
    const pdfBytes = new Uint8Array(arrayBuffer);
    const fileId = fileCounter++;

    const pdfDoc = await pdfjsLib.getDocument({ data: pdfBytes.slice() }).promise;
    const numPages = pdfDoc.numPages;
    const newPages = [];

    for (let i = 1; i <= numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const canvas = await renderPageToCanvas(page);

        newPages.push({
            id: `file${fileId}-page${i}`,
            fileName: file.name,
            pageNumber: i,
            pdfBytes: pdfBytes,
            thumbnailCanvas: canvas,
            rotation: 0
        });
    }

    pdfDoc.destroy();
    return newPages;
}

async function renderPageToCanvas(page) {
    const targetHeight = 200;
    const originalViewport = page.getViewport({ scale: 1 });
    const scale = targetHeight / originalViewport.height;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;

    return canvas;
}

export function getPages() {
    return pages;
}

export function getDeletedPages() {
    return deletedPages;
}

export function addPages(newPages) {
    pages.push(...newPages);
}

export function reorderPages(oldIndex, newIndex) {
    const [moved] = pages.splice(oldIndex, 1);
    pages.splice(newIndex, 0, moved);
}

export function reorderDeletedPages(oldIndex, newIndex) {
    const [moved] = deletedPages.splice(oldIndex, 1);
    deletedPages.splice(newIndex, 0, moved);
}

export function softRemovePage(id) {
    const idx = pages.findIndex(p => p.id === id);
    if (idx === -1) return null;
    const [removed] = pages.splice(idx, 1);
    deletedPages.push(removed);
    return removed;
}

export function restorePage(id) {
    const idx = deletedPages.findIndex(p => p.id === id);
    if (idx === -1) return null;
    const [restored] = deletedPages.splice(idx, 1);
    pages.push(restored);
    return restored;
}

export function moveFromDeletedToPages(deletedIndex, pagesIndex) {
    const [moved] = deletedPages.splice(deletedIndex, 1);
    pages.splice(pagesIndex, 0, moved);
    return moved;
}

export function moveFromPagesToDeleted(pagesIndex, deletedIndex) {
    const [moved] = pages.splice(pagesIndex, 1);
    deletedPages.splice(deletedIndex, 0, moved);
    return moved;
}

export function permanentlyDeleteAll() {
    deletedPages = [];
}

export function rotatePage(id) {
    const page = pages.find(p => p.id === id) || deletedPages.find(p => p.id === id);
    if (!page) return;
    page.rotation = (page.rotation + 90) % 360;
    return page;
}

export function clearAll() {
    deletedPages.push(...pages);
    pages = [];
}

export function clearPages() {
    pages = [];
    deletedPages = [];
}
