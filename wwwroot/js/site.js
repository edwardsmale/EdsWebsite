// Reports the outcome of saving a report's settings with Ctrl+S, which Ren posts to the save
// endpoint named in the page's Ren config.  The server's reason for a failure is its { "Error": ... }
// response, which Ren reads into errorDetails.error.
Ren.Messages.Events.reportSettingsSaved.handle((success, _url, errorDetails) => {

    if (success) {

        Ren.PopupSuccessMessage("Report saved", { centredYOffset: "-4rem" });
    }
    else {

        Ren.PopupErrorMessage(
            "The report couldn't be saved.\n\n" + Ren.HtmlUtils.escapeHtml(errorDetails?.error ?? ""),
            { title: "Not saved" }
        );
    }
});
