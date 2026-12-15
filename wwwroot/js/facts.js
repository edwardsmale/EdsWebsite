/**
 * Fact, a visualisation that shows one fact on the Facts page: a header (header, plain text) above
 * any HTML (contentHtml).  It has no data, so it renders immediately.
 *
 * Its right-click menu edits them: "Edit heading..." for the header, and "Edit content..." for the
 * HTML, as an HtmlContent has.
 */
(() => {

    const createFact = (_tabularData, visualisation) => {

        // Classed as HTML content too, for the site's styles for its headings and tables.
        const element = document.createElement("section");
        element.classList.add("fact", "ren-html-content");

        const header = document.createElement("h2");
        header.classList.add("fact__header");
        element.appendChild(header);

        // A fact with no header shows none, rather than an empty space.
        const showHeader = () => {

            header.textContent = visualisation.header ?? "";
            header.hidden = !visualisation.header;
        };

        showHeader();

        const content = document.createElement("div");
        content.classList.add("fact__content");
        Ren.HtmlUtils.setHTML(content, visualisation.contentHtml ?? "");
        element.appendChild(content);

        // Not in a downloaded report, whose settings can't be saved.
        if (!Ren.UrlContext.isDownloadedReport()) {

            const editor = Ren.HtmlContentEditor(visualisation, content);
            const contentMenuItem = editor.getMenuItem();

            const headingMenuItem = {
                section: contentMenuItem.section,
                text: "Edit heading...",
                id: "fact-edit-heading",
                action: () => Ren.CreateTextEditorPopupWindow(
                    "Edit heading",
                    visualisation.header ?? "",
                    (text) => {

                        // On one line, as the editor allows several.
                        visualisation.header = text.replace(/\s+/g, " ").trim();

                        showHeader();

                        Ren.Messages.Events.visualisationSettingsChanged.notify(visualisation);
                    })
            };

            Ren.AddContextMenuItems(element, () => [headingMenuItem, contentMenuItem]);
        }

        return {
            element
        };
    };

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "Fact",
            tagName: "ren-fact",
            renderImmediately: true,
            availableOptions: {
                header: "String",
                contentHtml: "String"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createFact
        },
        { selfClosing: true });
})();
