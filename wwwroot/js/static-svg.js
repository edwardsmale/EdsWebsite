/**
 * StaticSvg, a visualisation that shows a fixed piece of SVG, given as markup in its svg option,
 * such as a logo or a caption.  It has no data, so it renders immediately.
 *
 * It isn't specific to any page, so it could move into Ren itself.  A container that places its
 * children, such as the 1825 board, can place it by its SVG's viewBox, which it sets on its
 * element as --viewbox-x, --viewbox-y, --viewbox-width and --viewbox-height, with the classes
 * in its elementCssClass option.  The SVG fills its element's width, keeping its shape.
 */
(() => {

    const createStaticSvg = (_tabularData, visualisation) => {

        const element = document.createElement("div");
        element.classList.add("static-svg");

        // Parsed by a template, which gives the SVG's elements the SVG namespace.
        const template = document.createElement("template");
        template.innerHTML = (visualisation.svg ?? "").trim();

        const svg = template.content.querySelector("svg");

        if (svg) {

            svg.style.display = "block";
            svg.style.width = "100%";
            svg.style.height = "auto";

            const viewBox = svg.viewBox?.baseVal;

            if (viewBox && (viewBox.width || viewBox.height)) {

                visualisation.element.style.setProperty("--viewbox-x", String(viewBox.x));
                visualisation.element.style.setProperty("--viewbox-y", String(viewBox.y));
                visualisation.element.style.setProperty("--viewbox-width", String(viewBox.width));
                visualisation.element.style.setProperty("--viewbox-height", String(viewBox.height));
            }

            element.appendChild(svg);
        }

        if (visualisation.elementCssClass) {

            const classNames = visualisation.elementCssClass.split(/\s+/).filter(Boolean);

            for (const className of classNames) {
                visualisation.element.classList.add(className);
            }
        }

        return {
            element
        };
    };

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "StaticSvg",
            tagName: "ren-static-svg",
            renderImmediately: true,
            availableOptions: {
                svg: "String",
                elementCssClass: "String"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createStaticSvg
        },
        { selfClosing: true });
})();
