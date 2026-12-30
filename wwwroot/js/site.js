// Reports the outcome of saving a report's settings with Ctrl+S, which Ren posts to the save
// endpoint named in the page's Ren config.  The server's reason for a failure is its
// { "Error": ... } response, which Ren reads into errorDetails.error.
Ren.Messages.Events.reportSettingsSaved.handle((success, _url, errorDetails) => {

    if (success) {
        Ren.PopupSuccessMessage("Report saved", { centredYOffset: "-4rem" });
    }
    else {

        Ren.PopupErrorMessage(
            "The report couldn't be saved.\n\n" +
                Ren.HtmlUtils.escapeHtml(errorDetails?.error ?? ""),
            { title: "Not saved" }
        );
    }
});

// Leaves out of each saved visualisation the settings that equal the defaults it would be given
// again on loading: its type's defaultOptions and, for anything its type doesn't set, the values
// Ren's VisualisationCreator gives every visualisation, such as showRowAndColumnHeadings.  Ren
// leaves out only its common defaults itself.  An option the markup sets is kept, as saved
// settings are applied over the markup's.
(() => {

    const creatorDefaults = {
        showRowAndColumnHeadings: true,
        showTabTitles: true,
        tabbedModuleTabId: null,
        tabularDataTransformers: []
    };

    const transformer = Ren.VisualisationsTransformer;
    const transform = transformer.transform;

    transformer.transform = (isForDownloadedReport, visualisationsToTransform) => {

        const visualisations = visualisationsToTransform ??
            Ren.VisualisationCollection.getVisualisationsToSerialize();

        // One for each visualisation, in the same order.
        const result = transform(isForDownloadedReport, visualisations);

        result.forEach((saved, index) => {

            const visualisation = visualisations[index];
            const type = Ren.VisualisationTypes.getByTypeName(saved.visualisationTypeName);
            const defaults = Object.assign({}, creatorDefaults, type?.defaultOptions);

            for (const key of Object.keys(defaults)) {

                if (!(key in saved) || visualisation?.markupOptionNames?.includes(key)) continue;

                if (JSON.stringify(saved[key]) === JSON.stringify(defaults[key])) delete saved[key];
            }
        });

        return result;
    };
})();
