export function initSortable(gridElement, options = {}) {
    const Sortable = window.Sortable;

    return Sortable.create(gridElement, {
        group: options.group || undefined,
        animation: 150,
        ghostClass: 'sortable-ghost',
        chosenClass: 'sortable-chosen',
        dragClass: 'sortable-drag',
        onEnd(evt) {
            if (options.onEnd) {
                options.onEnd(evt);
            }
        }
    });
}
