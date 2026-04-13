import {
    loadPDF, getPages, getDeletedPages, addPages,
    reorderPages, reorderDeletedPages,
    softRemovePage, restorePage, rotatePage,
    clearAll, permanentlyDeleteAll,
    moveFromDeletedToPages, moveFromPagesToDeleted
} from './pdf-manager.js';
import { initSortable } from './drag-drop.js';
import { mergePages, downloadPDF } from './merge.js';

const uploadZone = document.getElementById('upload-zone');
const fileInput = document.getElementById('file-input');
const pageGrid = document.getElementById('page-grid');
const deletedGrid = document.getElementById('deleted-grid');
const pagesSection = document.getElementById('pages-section');
const deletedSection = document.getElementById('deleted-section');
const combineBtn = document.getElementById('combine-btn');
const pageCount = document.getElementById('page-count');
const filenameInput = document.getElementById('filename-input');
const clearAllBtn = document.getElementById('clear-all-btn');
const clearDeletedBtn = document.getElementById('clear-deleted-btn');
const loadingBar = document.getElementById('loading-bar');
const loadingFill = loadingBar.querySelector('.loading-bar-fill');

// Shared SortableJS group so items can be dragged between grids
initSortable(pageGrid, {
    group: 'pages',
    onEnd(evt) {
        if (evt.from === pageGrid && evt.to === pageGrid) {
            reorderPages(evt.oldIndex, evt.newIndex);
        } else if (evt.from === pageGrid && evt.to === deletedGrid) {
            moveFromPagesToDeleted(evt.oldIndex, evt.newIndex);
        } else if (evt.from === deletedGrid && evt.to === pageGrid) {
            moveFromDeletedToPages(evt.oldIndex, evt.newIndex);
        }
        updateUI();
        renumberCards();
    }
});

initSortable(deletedGrid, {
    group: 'pages',
    onEnd(evt) {
        if (evt.from === deletedGrid && evt.to === deletedGrid) {
            reorderDeletedPages(evt.oldIndex, evt.newIndex);
        } else if (evt.from === deletedGrid && evt.to === pageGrid) {
            moveFromDeletedToPages(evt.oldIndex, evt.newIndex);
        } else if (evt.from === pageGrid && evt.to === deletedGrid) {
            moveFromPagesToDeleted(evt.oldIndex, evt.newIndex);
        }
        updateUI();
        renumberCards();
    }
});

// Upload zone click
uploadZone.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', (e) => {
    handleFiles(e.target.files);
    fileInput.value = '';
});

// Drag & drop on upload zone
uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('dragover');
});

uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('dragover');
});

uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
    const files = [...e.dataTransfer.files].filter(f => f.type === 'application/pdf');
    if (files.length > 0) {
        handleFiles(files);
    }
});

// Remove page (event delegation on both grids)
pageGrid.addEventListener('click', handleCardClick);
deletedGrid.addEventListener('click', handleCardClick);

function handleCardClick(e) {
    const card = e.target.closest('.page-card');
    if (!card) return;
    const id = card.dataset.pageId;

    // Remove button
    if (e.target.closest('.remove-btn')) {
        softRemovePage(id);
        card.remove();
        // Re-add card to deleted grid
        const deletedPage = getDeletedPages().find(p => p.id === id);
        if (deletedPage) {
            deletedGrid.appendChild(createPageCard(deletedPage, true));
        }
        updateUI();
        renumberCards();
        return;
    }

    // Restore button
    if (e.target.closest('.restore-btn')) {
        restorePage(id);
        card.remove();
        const restoredPage = getPages().find(p => p.id === id);
        if (restoredPage) {
            pageGrid.appendChild(createPageCard(restoredPage, false));
        }
        updateUI();
        renumberCards();
        return;
    }

    // Rotate button
    if (e.target.closest('.rotate-btn')) {
        const page = rotatePage(id);
        if (page) {
            const canvas = card.querySelector('canvas');
            canvas.style.transform = `rotate(${page.rotation}deg)`;
        }
        return;
    }
}

// Clear all
clearAllBtn.addEventListener('click', () => {
    clearAll();
    // Move all cards from page grid to deleted grid
    while (pageGrid.firstChild) {
        const card = pageGrid.firstChild;
        pageGrid.removeChild(card);
        // Rebuild as deleted card (with restore button)
        const id = card.dataset.pageId;
        const page = getDeletedPages().find(p => p.id === id);
        if (page) {
            deletedGrid.appendChild(createPageCard(page, true));
        }
    }
    updateUI();
    renumberCards();
});

// Clear deleted permanently
clearDeletedBtn.addEventListener('click', () => {
    permanentlyDeleteAll();
    deletedGrid.innerHTML = '';
    updateUI();
});

// Combine button
combineBtn.addEventListener('click', async () => {
    const pages = getPages();
    if (pages.length === 0) return;

    combineBtn.disabled = true;
    combineBtn.textContent = 'Wird zusammengeführt...';

    try {
        const pdfBytes = await mergePages(pages);
        const name = filenameInput.value.trim() || 'combined';
        downloadPDF(pdfBytes, `${name}.pdf`);
    } catch (err) {
        console.error('Merge error:', err);
        alert('Fehler beim Zusammenführen: ' + err.message);
    } finally {
        combineBtn.disabled = false;
        combineBtn.textContent = 'Zusammenführen & Download';
    }
});

async function handleFiles(files) {
    const pdfFiles = [...files].filter(f => f.type === 'application/pdf');
    if (pdfFiles.length === 0) return;

    showLoading(true);

    let processed = 0;
    const total = pdfFiles.length;

    for (const file of pdfFiles) {
        try {
            const newPages = await loadPDF(file);
            addPages(newPages);

            for (const page of newPages) {
                pageGrid.appendChild(createPageCard(page, false));
            }
        } catch (err) {
            console.error(`Error loading ${file.name}:`, err);
            alert(`Fehler beim Laden von "${file.name}": ${err.message}`);
        }

        processed++;
        loadingFill.style.width = `${(processed / total) * 100}%`;
    }

    showLoading(false);
    updateUI();
    renumberCards();
}

function createPageCard(page, isDeleted) {
    const card = document.createElement('div');
    card.className = 'page-card';
    card.dataset.pageId = page.id;

    // Canvas wrapper
    const wrapper = document.createElement('div');
    wrapper.className = 'canvas-wrapper';

    const canvas = page.thumbnailCanvas;
    if (page.rotation !== 0) {
        canvas.style.transform = `rotate(${page.rotation}deg)`;
    }
    wrapper.appendChild(canvas);

    // Action buttons on canvas
    const actions = document.createElement('div');
    actions.className = 'card-actions';

    if (isDeleted) {
        const restoreBtn = document.createElement('button');
        restoreBtn.className = 'card-btn restore-btn';
        restoreBtn.setAttribute('aria-label', 'Wiederherstellen');
        restoreBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 14l-4-4 4-4"/><path d="M5 10h11a4 4 0 0 1 0 8h-1"/></svg>';
        actions.appendChild(restoreBtn);
    } else {
        const rotateBtn = document.createElement('button');
        rotateBtn.className = 'card-btn rotate-btn';
        rotateBtn.setAttribute('aria-label', 'Drehen');
        rotateBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M1 4v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>';
        actions.appendChild(rotateBtn);

        const removeBtn = document.createElement('button');
        removeBtn.className = 'card-btn remove-btn';
        removeBtn.setAttribute('aria-label', 'Entfernen');
        removeBtn.innerHTML = '&times;';
        actions.appendChild(removeBtn);
    }

    // Footer with page number and label
    const footer = document.createElement('div');
    footer.className = 'card-footer';

    const pageNum = document.createElement('span');
    pageNum.className = 'page-number';
    footer.appendChild(pageNum);

    const label = document.createElement('span');
    label.className = 'page-label';
    label.textContent = `${page.fileName} – S. ${page.pageNumber}`;
    label.title = label.textContent;
    footer.appendChild(label);

    card.appendChild(wrapper);
    card.appendChild(footer);
    card.appendChild(actions);

    return card;
}

function renumberCards() {
    const cards = pageGrid.querySelectorAll('.page-card');
    cards.forEach((card, i) => {
        const numEl = card.querySelector('.page-number');
        if (numEl) numEl.textContent = i + 1;
    });

    const deletedCards = deletedGrid.querySelectorAll('.page-card');
    deletedCards.forEach((card) => {
        const numEl = card.querySelector('.page-number');
        if (numEl) numEl.textContent = '';
    });
}

function updateUI() {
    const pages = getPages();
    const deleted = getDeletedPages();

    if (pages.length > 0) {
        pagesSection.hidden = false;
        pageCount.textContent = `${pages.length} Seite${pages.length !== 1 ? 'n' : ''}`;
    } else {
        pagesSection.hidden = deleted.length === 0 && pages.length === 0;
        if (pagesSection.hidden === false) {
            pageCount.textContent = '0 Seiten';
        }
    }

    // Always show pages section if there are pages OR deleted pages
    if (pages.length > 0 || deleted.length > 0) {
        pagesSection.hidden = false;
    } else {
        pagesSection.hidden = true;
    }

    pageCount.textContent = `${pages.length} Seite${pages.length !== 1 ? 'n' : ''}`;

    deletedSection.hidden = deleted.length === 0;
}

function showLoading(show) {
    loadingBar.hidden = !show;
    if (show) {
        loadingFill.style.width = '0%';
    }
}
