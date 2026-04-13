const { PDFDocument, degrees } = PDFLib;

export async function mergePages(pages) {
    const newDoc = await PDFDocument.create();
    const sourceCache = new Map();

    for (const page of pages) {
        let srcDoc = sourceCache.get(page.pdfBytes);
        if (!srcDoc) {
            srcDoc = await PDFDocument.load(page.pdfBytes);
            sourceCache.set(page.pdfBytes, srcDoc);
        }

        const [copiedPage] = await newDoc.copyPages(srcDoc, [page.pageNumber - 1]);

        if (page.rotation !== 0) {
            const currentRotation = copiedPage.getRotation().angle;
            copiedPage.setRotation(degrees(currentRotation + page.rotation));
        }

        newDoc.addPage(copiedPage);
    }

    return await newDoc.save();
}

export function downloadPDF(bytes, filename) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
