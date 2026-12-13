/**
 * The 1825 board, as two visualisations:
 *
 * - BoardGame1825, the board: the sea, holding the hexes, and sized to the columns and rows
 *   (firstColumn to lastColumn, firstRow to lastRow) they cover.
 * - BoardGame1825Hex, one hex on it, at its column and row, drawn with its track, stations,
 *   towns, values and text.  Each hex is a visualisation of its own, contained by the board
 *   (containerVisualisationId), so that hexes can later be dragged onto the board and rotated.
 * - BoardGame1825GameStatus, the game status diagram printed in the sea, also contained by the
 *   board.  The board's other printing, such as its logo, is StaticSvg (see js/static-svg.js).
 *
 * Hexes have their points at the top and bottom, and odd rows sit half a hex to the left of even
 * ones.  The hexes' contents are positioned as in the 1825_01 app's XML layouts, in its pixels,
 * which these drawings scale to regular hexes.
 */
(() => {

    const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

    // A hex's size, in the board's units: a regular hex as wide as the app's, widened very slightly
    // (WIDTH_SCALE).  Everything across a hex is widened with it, but circles and text keep their shape.
    const REGULAR_HEX_WIDTH = 112;
    const WIDTH_SCALE = 1.035;
    const HEX_WIDTH = REGULAR_HEX_WIDTH * WIDTH_SCALE;
    const SIDE_LENGTH = REGULAR_HEX_WIDTH / Math.sqrt(3);
    const ROW_SPACING = 1.5 * SIDE_LENGTH;

    // The app's scales from its XML's units to its pixels, and the stretch from its hexes, a
    // little flatter than regular ones, to these.
    const APP_SCALE_X = 1.4;
    const APP_SCALE_Y = 1.65;
    const APP_TO_REGULAR_Y = SIDE_LENGTH / (36 * APP_SCALE_Y);

    // The sea below the bottom row of hexes.
    const BOARD_MARGIN = 28;

    const TRACK_WIDTH = 10;
    const TRACK_EDGING_WIDTH = 12;

    // The board's sea, and the land off the playing area round its coasts.
    const SEA_COLOUR = "#001490";
    const OUTLAND_COLOUR = "#183A2E";

    const SIDES = ["TopLeft", "TopRight", "Right", "BottomRight", "BottomLeft", "Left"];

    const HEX_COLOURS = {
        Buff: "#F8EC86",
        Yellow: "#FEEE3B",
        Green: "#95F240",
        Russet: "#c37c29",
        Grey: "#8a8a8a",
        Brown: "#1A0505"
    };

    // The hex's corners, clockwise from the top-left one, round its centre.
    const VERTICES = [
        { x: -HEX_WIDTH / 2, y: -SIDE_LENGTH / 2 },
        { x: 0, y: -SIDE_LENGTH },
        { x: HEX_WIDTH / 2, y: -SIDE_LENGTH / 2 },
        { x: HEX_WIDTH / 2, y: SIDE_LENGTH / 2 },
        { x: 0, y: SIDE_LENGTH },
        { x: -HEX_WIDTH / 2, y: SIDE_LENGTH / 2 }
    ];

    // The middle of each side: side i runs from corner i to corner i + 1.
    const SIDE_MIDDLES = VERTICES.map((vertex, i) => {

        const next = VERTICES[(i + 1) % 6];

        return { x: (vertex.x + next.x) / 2, y: (vertex.y + next.y) / 2 };
    });

    const POINTS = VERTICES.map(vertex => vertex.x + "," + vertex.y).join(" ");

    /**
     * Gets the centre of the hex at the given column and row, in the board's units.
     */
    const getHexCentre = (column, row) => ({
        x: column * HEX_WIDTH + (row % 2 === 0 ? HEX_WIDTH / 2 : 0),
        y: row * ROW_SPACING
    });

    const createSvgElement = (name, attributes) => {

        const element = document.createElementNS(SVG_NAMESPACE, name);

        for (const [attribute, value] of Object.entries(attributes ?? {})) {

            if (value !== undefined && value !== null) element.setAttribute(attribute, String(value));
        }

        return element;
    };

    const getSideIndex = (side) => SIDES.indexOf(side);

    /**
     * Gets the centre of a large station (a city), which the layout gives as a side of the hex
     * it's towards, an X and Y, or an angle (theta) and distance (r) from the hex's centre.
     */
    const getStationCentre = (station) => {

        if (station.side) {

            const theta = ((getSideIndex(station.side) + 4) % 6) * Math.PI / 3;
            const r = station.radius ?? 28;

            return { x: r * Math.cos(theta) * WIDTH_SCALE, y: r * Math.sin(theta) * APP_TO_REGULAR_Y };
        }

        if (station.x !== undefined) {

            const r = station.radius;

            if (r === undefined) return { x: station.x * WIDTH_SCALE, y: station.y * APP_TO_REGULAR_Y };

            const theta = Math.atan2(station.y, station.x);

            return { x: r * Math.cos(theta) * WIDTH_SCALE, y: r * Math.sin(theta) * APP_TO_REGULAR_Y };
        }

        return {
            x: station.r * Math.cos(station.theta) * WIDTH_SCALE,
            y: station.r * Math.sin(station.theta) * APP_TO_REGULAR_Y
        };
    };

    /**
     * Gets the SVG path of track from one side of the hex to another.  Track leaves each side
     * square on, at its middle: straight across to the opposite side, and otherwise as an arc
     * about the point where the lines of the two sides meet - a corner of the hex for a tight
     * curve between neighbouring sides, and for a gentle one, a point outside the hex beyond the
     * side between them.
     */
    const getSideToSidePath = (startSide, endSide) => {

        const start = SIDE_MIDDLES[startSide];
        const end = SIDE_MIDDLES[endSide];
        const move = "M " + start.x + " " + start.y;

        let turn = (endSide - startSide + 6) % 6;

        if (turn === 3) return move + " L " + end.x + " " + end.y;

        // Measured the short way round, from the start side.
        const clockwise = turn <= 2;
        const between = clockwise ? turn : 6 - turn;
        const first = clockwise ? startSide : endSide;

        let centre;
        let radius;

        if (between === 1) {

            centre = VERTICES[(first + 1) % 6];
            radius = SIDE_LENGTH / 2;
        }
        else {

            const corner1 = VERTICES[(first + 1) % 6];
            const corner2 = VERTICES[(first + 2) % 6];

            centre = { x: corner1.x + corner2.x, y: corner1.y + corner2.y };
            radius = 1.5 * SIDE_LENGTH;
        }

        // Sweeps the way that keeps the arc inside the hex.
        const cross = (start.x - centre.x) * (end.y - centre.y) - (start.y - centre.y) * (end.x - centre.x);
        const sweep = cross > 0 ? 1 : 0;

        return move + " A " + radius * WIDTH_SCALE + " " + radius + " 0 0 " + sweep + " " + end.x + " " + end.y;
    };

    /**
     * Gets the SVG path of track from the middle of a side of the hex to a point in it, such as a
     * station's centre.  Track leaves the side square on, as it does between sides, and bends into
     * the point along the arc of a circle that runs straight in from the side; a point straight in
     * from the side is reached in a straight line.
     */
    const getSideToPointPath = (sideIndex, point) => {

        const start = SIDE_MIDDLES[sideIndex];
        const move = "M " + start.x + " " + start.y;

        // The way into the hex from the side, and square to it.
        const length = Math.hypot(start.x, start.y);
        const inward = { x: -start.x / length, y: -start.y / length };
        const across = { x: -inward.y, y: inward.x };

        const toPoint = { x: point.x - start.x, y: point.y - start.y };
        const offset = toPoint.x * across.x + toPoint.y * across.y;

        if (Math.abs(offset) < 0.5) return move + " L " + point.x + " " + point.y;

        // The circle's centre is on the line along the side, as far from the point as from the
        // side's middle.
        const radius = Math.abs((toPoint.x * toPoint.x + toPoint.y * toPoint.y) / (2 * offset));
        const sweep = inward.x * toPoint.y - inward.y * toPoint.x > 0 ? 1 : 0;

        return move + " A " + radius + " " + radius + " 0 0 " + sweep + " " + point.x + " " + point.y;
    };

    /**
     * Gets the SVG paths of the hex's track.
     */
    const getTrackPaths = (hex) => {

        const stations = hex.largeStations ?? [];
        const paths = [];

        for (const join of hex.joins ?? []) {

            const startSide = getSideIndex(join.start);
            const endSide = join.end ? getSideIndex(join.end) : -1;

            if (startSide >= 0 && endSide >= 0) {

                paths.push(getSideToSidePath(startSide, endSide));
                continue;
            }

            // From a side to a station, or the hex's centre if it has a double station.
            const sideIndex = startSide >= 0 ? startSide : endSide;
            const stationId = startSide >= 0 ? join.endStation : join.startStation;
            const station = stations.find(candidate => candidate.id === stationId);

            if (sideIndex < 0 || !station) continue;

            const target = hex.hasDoubleStation ? { x: 0, y: 0 } : getStationCentre(station);

            paths.push(getSideToPointPath(sideIndex, target));
        }

        return paths;
    };

    const drawTrack = (svg, hex, clipId) => {

        const paths = getTrackPaths(hex);

        if (paths.length === 0) return;

        const track = createSvgElement("g", { "clip-path": "url(#" + clipId + ")", fill: "none" });

        // Track on any but a yellow hex is edged in white.
        if (hex.colour !== "Yellow") {

            for (const path of paths) {

                track.appendChild(createSvgElement("path", {
                    d: path,
                    stroke: "#fff",
                    "stroke-width": TRACK_EDGING_WIDTH
                }));
            }
        }

        for (const path of paths) {

            track.appendChild(createSvgElement("path", {
                d: path,
                stroke: "#000",
                "stroke-width": TRACK_WIDTH
            }));
        }

        svg.appendChild(track);
    };

    const drawLargeStations = (svg, hex) => {

        for (const station of hex.largeStations ?? []) {

            const centre = getStationCentre(station);
            const size = station.size ?? 38;

            if (station.dot) {

                svg.appendChild(createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 8, fill: "#fff" }));
                svg.appendChild(createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 6, fill: "#000" }));
            }
            else if (station.hollow) {

                svg.appendChild(createSvgElement("circle", {
                    cx: centre.x,
                    cy: centre.y,
                    r: size / 2 - 1,
                    fill: "none",
                    stroke: "#000",
                    "stroke-width": 2
                }));
            }
            else {

                svg.appendChild(createSvgElement("circle", {
                    cx: centre.x,
                    cy: centre.y,
                    r: size / 2 - 1,
                    fill: "#fff",
                    stroke: "#000",
                    "stroke-width": 2
                }));
            }
        }

        drawStationNotches(svg, hex);
    };

    /**
     * Gets the joins of track to stations whose circles come so near the side the track leaves
     * from, as in London's, that hardly any of the track shows, each with the station, its centre
     * and radius, and the side's middle.
     */
    const getJoinsHiddenByStations = (hex) => {

        if (hex.hasDoubleStation) return [];

        const joins = [];

        for (const join of hex.joins ?? []) {

            const sideIndex = getSideIndex(join.start);
            const station = (hex.largeStations ?? []).find(candidate => candidate.id === join.endStation);

            if (sideIndex < 0 || !station || station.dot) continue;

            const centre = getStationCentre(station);
            const radius = (station.size ?? 38) / 2 - 1;
            const side = SIDE_MIDDLES[sideIndex];
            const distance = Math.hypot(side.x - centre.x, side.y - centre.y);

            if (distance - radius < 4) joins.push({ station, centre, radius, side, distance });
        }

        return joins;
    };

    /**
     * Draws a black notch into a station's circle where track it hides joins it, unless the
     * station is marked as not notched (notched: false), as GER's in London is.
     */
    const drawStationNotches = (svg, hex) => {

        for (const { station, centre, radius, side } of getJoinsHiddenByStations(hex)) {

            if (station.notched === false) continue;

            // A slice of the circle, towards the side, whose point stops short of the centre.
            const angle = Math.atan2(side.y - centre.y, side.x - centre.x);
            const halfAngle = 0.32;
            const outer = radius + 1;
            const inner = radius - 13;
            const point = (r, a) => (centre.x + r * Math.cos(a)) + " " + (centre.y + r * Math.sin(a));

            svg.appendChild(createSvgElement("path", {
                d: "M " + point(inner, angle) +
                    " L " + point(outer, angle - halfAngle) +
                    " A " + outer + " " + outer + " 0 0 1 " + point(outer, angle + halfAngle) +
                    " Z",
                fill: "#000"
            }));
        }
    };

    /**
     * Adds text whose top-left corner is at the given point, as the app drew it, one line per
     * line of the text.
     */
    const addText = (svg, text, x, y, attributes) => {

        const element = createSvgElement("text", Object.assign({
            x,
            y,
            "dominant-baseline": "text-before-edge"
        }, attributes));

        element.style.whiteSpace = "pre";

        const lines = String(text).split("\n");

        for (let i = 0; i < lines.length; i++) {

            const line = createSvgElement("tspan", { x, dy: i === 0 ? 0 : "1.1em" });
            line.textContent = lines[i];
            element.appendChild(line);
        }

        svg.appendChild(element);
    };

    const drawTowns = (svg, hex) => {

        for (const town of hex.towns ?? []) {

            const x = (town.circleX * APP_SCALE_X + 5.6) * WIDTH_SCALE;
            const y = (town.circleY + 5.8) * APP_TO_REGULAR_Y;

            svg.appendChild(createSvgElement("circle", { cx: x, cy: y, r: 5.5, fill: "none", stroke: "#000", "stroke-width": 1 }));
            svg.appendChild(createSvgElement("circle", { cx: x, cy: y, r: 3.5, fill: "#000" }));

            addText(svg, town.name, town.nameX * APP_SCALE_X * WIDTH_SCALE, town.nameY * APP_TO_REGULAR_Y, {
                "font-family": "sans-serif",
                "font-size": 9,
                fill: "#000"
            });
        }
    };

    const drawValueCircles = (svg, hex) => {

        for (const circle of hex.valueCircles ?? []) {

            const colour = (circle.colour ?? "White").toLowerCase();
            const x = circle.x * WIDTH_SCALE;
            const y = circle.y * APP_TO_REGULAR_Y;

            svg.appendChild(createSvgElement("circle", {
                cx: x,
                cy: y,
                r: circle.size / 2,
                fill: "none",
                stroke: colour,
                "stroke-width": 2
            }));

            const value = createSvgElement("text", {
                x,
                y,
                "text-anchor": "middle",
                "dominant-baseline": "central",
                "font-family": "Arial, sans-serif",
                "font-size": circle.size * 0.6,
                fill: colour
            });

            value.textContent = String(circle.value);
            svg.appendChild(value);
        }
    };

    /**
     * Draws the hex's texts.  A company's name in the circle of a station it starts from (its
     * startingBase), such as SECR, is bold and centred in the circle.
     */
    const drawTexts = (svg, hex) => {

        const stations = hex.largeStations ?? [];

        for (const text of hex.texts ?? []) {

            const attributes = {
                "font-family": text.fontFamily ? "'" + text.fontFamily + "', serif" : "Arial, sans-serif",
                "font-style": text.fontStyle,
                "font-size": text.fontSize * 4 / 3,
                fill: (text.colour ?? "Black").toLowerCase()
            };

            const base = stations.find(station => station.startingBase === text.text);

            if (base) {

                const centre = getStationCentre(base);

                addText(svg, text.text, centre.x, centre.y, Object.assign(attributes, {
                    "font-weight": "bold",
                    "text-anchor": "middle",
                    "dominant-baseline": "central"
                }));
            }
            else {

                addText(svg, text.text, text.x * APP_SCALE_X * WIDTH_SCALE, text.y * APP_SCALE_Y * APP_TO_REGULAR_Y, attributes);
            }
        }
    };

    const drawMountain = (svg, hex) => {

        if (!hex.mountain) return;

        const k = APP_TO_REGULAR_Y;

        svg.appendChild(createSvgElement("polygon", {
            points: "0," + (-16 * k) + " -12," + (4 * k) + " 12," + (4 * k),
            fill: "none",
            stroke: "#fff",
            "stroke-width": 3,
            "stroke-linejoin": "round"
        }));
    };

    const drawReservedFor = (svg, hex) => {

        if (!hex.reservedFor) return;

        const text = createSvgElement("text", {
            x: 0,
            y: 0,
            "text-anchor": "middle",
            "dominant-baseline": "central",
            "font-family": "'Times New Roman', serif",
            "font-style": "italic",
            "font-size": 16,
            fill: "#fff"
        });

        text.textContent = hex.reservedFor;
        svg.appendChild(text);
    };

    // The narrowest the board can be dragged to, in pixels.
    const MIN_BOARD_WIDTH = 200;

    /**
     * Applies the board's size and position, as its handles set them and its settings save them:
     * boardWidth, in pixels (its height follows from its shape), and boardLeft and boardTop, in
     * pixels from where it would otherwise sit.  A board with no boardWidth fits its space.
     */
    const applyBoardSizeAndPosition = (board, visualisation) => {

        board.style.width = Number.isFinite(visualisation.boardWidth) ? visualisation.boardWidth + "px" : "";
        board.style.left = Number.isFinite(visualisation.boardLeft) ? visualisation.boardLeft + "px" : "";
        board.style.top = Number.isFinite(visualisation.boardTop) ? visualisation.boardTop + "px" : "";
    };

    /**
     * Follows a drag begun by a press of the main mouse button (or a touch or pen) on an element:
     * the element captures the pointer, and onMove is called with how far it has moved since, in
     * pixels, until it's released.  It has the grabbedClass meanwhile, if one's given, such as a
     * modifier showing a closed hand.  Other buttons are ignored.
     */
    const followDrag = (element, downEvent, onMove, grabbedClass) => {

        if (downEvent.button !== 0) return;

        downEvent.preventDefault();
        element.setPointerCapture(downEvent.pointerId);
        if (grabbedClass) element.classList.add(grabbedClass);

        const onPointerMove = moveEvent => onMove(moveEvent.clientX - downEvent.clientX, moveEvent.clientY - downEvent.clientY);

        const onEnd = () => {
            if (grabbedClass) element.classList.remove(grabbedClass);
            element.removeEventListener("pointermove", onPointerMove);
            element.removeEventListener("pointerup", onEnd);
            element.removeEventListener("pointercancel", onEnd);
        };

        element.addEventListener("pointermove", onPointerMove);
        element.addEventListener("pointerup", onEnd);
        element.addEventListener("pointercancel", onEnd);
    };

    /**
     * Moves the board as the pointer moves, from the position it has when the drag begins.  The
     * element dragged, the board or one of its handles, has its grabbed modifier meanwhile.
     */
    const followBoardMove = (element, grabbedClass, downEvent, board, visualisation) => {

        const left = visualisation.boardLeft ?? 0;
        const top = visualisation.boardTop ?? 0;

        followDrag(element, downEvent, (dx, dy) => {

            visualisation.boardLeft = Math.round(left + dx);
            visualisation.boardTop = Math.round(top + dy);

            applyBoardSizeAndPosition(board, visualisation);
        }, grabbedClass);
    };

    /**
     * Lets the board be moved by dragging it anywhere, on the sea or on a hex, apart from its
     * resize handles and any hex that's draggable itself (board-game-1825__hex--draggable), such as
     * one put on the board from the box, which is moved rather than the board.  The position is
     * set on the visualisation, so Ctrl+S saves it in the report's settings.
     */
    const makeBoardMovable = (board, visualisation) => {

        board.addEventListener("pointerdown", downEvent => {

            if (downEvent.target.closest(".board-game-1825__handle, .board-game-1825__hex--draggable")) return;

            followBoardMove(board, "board-game-1825--grabbed", downEvent, board, visualisation);
        });
    };

    /**
     * Adds invisible handles to the board's edges.  Those on its top and left edges move it when
     * dragged, as the rest of it does.  Those on its right and bottom edges and bottom-right corner
     * resize it, keeping its shape: dragging an edge sets its width (its height follows), and
     * dragging the corner scales it to the point on its diagonal nearest the pointer.  Once
     * resized, the board keeps the width it's given rather than fitting its space.  The size is set
     * on the visualisation, so Ctrl+S saves it in the report's settings.
     */
    const addHandles = (board, visualisation) => {

        ["top", "left", "right", "bottom", "corner"].forEach(edge => {

            const handle = document.createElement("div");
            handle.classList.add("board-game-1825__handle", "board-game-1825__handle--" + edge);

            handle.addEventListener("pointerdown", downEvent => {

                if (edge === "top" || edge === "left") {

                    followBoardMove(handle, "board-game-1825__handle--grabbed", downEvent, board, visualisation);
                    return;
                }

                const { width, height } = board.getBoundingClientRect();

                followDrag(handle, downEvent, (dx, dy) => {

                    let newWidth;

                    if (edge === "right") {
                        newWidth = width + dx;
                    } else if (edge === "bottom") {
                        newWidth = (height + dy) * width / height;
                    } else {
                        newWidth = width * ((width + dx) * width + (height + dy) * height) / (width * width + height * height);
                    }

                    visualisation.boardWidth = Math.round(Math.max(MIN_BOARD_WIDTH, newWidth));

                    applyBoardSizeAndPosition(board, visualisation);
                });
            });

            board.appendChild(handle);
        });
    };

    /**
     * Creates the board: the sea, with an element sized to the board that the hexes are put in.
     */
    const createBoard = (_tabularData, visualisation) => {

        const first = getHexCentre(visualisation.firstColumn, visualisation.firstRow);
        const last = getHexCentre(visualisation.lastColumn, visualisation.lastRow);

        // The board is cut at the outer sides of the even rows' first and last hexes, so the odd
        // rows' first hexes are cut in half, and at the top halfway between the first row and the
        // one before it, so slivers of that row, from the board above, show.  Only the bottom has
        // sea round it.
        const left = visualisation.firstColumn * HEX_WIDTH;
        const right = (visualisation.lastColumn + 1) * HEX_WIDTH;
        const top = first.y - ROW_SPACING / 2;
        const bottom = last.y + SIDE_LENGTH + BOARD_MARGIN;

        const board = document.createElement("div");
        board.classList.add("board-game-1825");
        board.style.background = SEA_COLOUR;

        const hexes = document.createElement("div");
        hexes.classList.add("board-game-1825__hexes");
        board.style.setProperty("--board-left", String(left));
        board.style.setProperty("--board-top", String(top));
        board.style.setProperty("--board-width", String(right - left));
        board.style.setProperty("--board-height", String(bottom - top));
        board.style.setProperty("--hex-width", String(HEX_WIDTH));
        board.style.setProperty("--hex-height", String(2 * SIDE_LENGTH));

        board.appendChild(hexes);
        addHandles(board, visualisation);
        makeBoardMovable(board, visualisation);
        applyBoardSizeAndPosition(board, visualisation);

        Ren.VisualisationContainers.registerChildrenElement(visualisation, hexes);

        return {
            element: board
        };
    };

    /**
     * Draws areas of the hex in a colour, clipped to the hex: each a polygon, as a list of [x, y]
     * points in the board's units from the hex's centre, which may run outside the hex.  They're
     * drawn as one shape, filled even-odd, so a polygon inside another, such as an island in the
     * sea, is a hole in it.
     */
    const drawAreas = (svg, areas, colour, clipId) => {

        if (!areas?.length) return;

        const path = areas.map(area => "M " + area.map(point => point[0] + " " + point[1]).join(" L ") + " Z").join(" ");

        svg.appendChild(createSvgElement("path", {
            d: path,
            fill: colour,
            "fill-rule": "evenodd",
            "clip-path": "url(#" + clipId + ")"
        }));
    };

    /**
     * Creates a hex, positioned on the board by its column and row.  A hex coloured Sea is a
     * cell of the board's sea, not a hex: it has no fill or outline, only its areas and texts.  Any hex may
     * have areas of sea, and of outland, the dark green land off the playing area.
     */
    const createHex = (_tabularData, visualisation) => {

        const centre = getHexCentre(visualisation.column, visualisation.row);

        // The visualisation's own element is what the board holds, so it's what is positioned.
        visualisation.element.style.setProperty("--hex-x", String(centre.x));
        visualisation.element.style.setProperty("--hex-y", String(centre.y));

        const hex = document.createElement("div");
        hex.classList.add("board-game-1825-hex");

        const svg = createSvgElement("svg", {
            viewBox: (-HEX_WIDTH / 2) + " " + (-SIDE_LENGTH) + " " + HEX_WIDTH + " " + (2 * SIDE_LENGTH),
            class: "board-game-1825-hex__drawing"
        });

        const clipId = "board-game-1825-hex-clip-" + Ren.RandomUtils.generateRandomClassName("hex");
        const clipPath = createSvgElement("clipPath", { id: clipId });

        clipPath.appendChild(createSvgElement("polygon", { points: POINTS }));
        svg.appendChild(createSvgElement("defs")).appendChild(clipPath);

        const isSea = visualisation.colour === "Sea";

        // A cell of sea goes under the hexes, so the land on it doesn't cover their outlines.
        visualisation.element.classList.add("board-game-1825__hex");
        visualisation.element.classList.toggle("board-game-1825__hex--sea", isSea);

        if (!isSea) {

            svg.appendChild(createSvgElement("polygon", {
                points: POINTS,
                fill: HEX_COLOURS[visualisation.colour] ?? HEX_COLOURS.Buff
            }));
        }

        drawAreas(svg, visualisation.sea, SEA_COLOUR, clipId);
        drawAreas(svg, visualisation.outland, OUTLAND_COLOUR, clipId);

        if (isSea) {

            // Such as the name of a stretch of water.
            drawTexts(svg, visualisation);
            hex.appendChild(svg);

            return {
                element: hex
            };
        }

        drawTrack(svg, visualisation, clipId);
        drawMountain(svg, visualisation);
        drawReservedFor(svg, visualisation);
        drawTowns(svg, visualisation);

        svg.appendChild(createSvgElement("polygon", {
            points: POINTS,
            fill: "none",
            stroke: "#fff",
            "stroke-width": 3,
            "stroke-linejoin": "round"
        }));

        // Stations go over the outline, which London's run to the outer edge of, meeting the track
        // from the hexes round it; such a hex goes over those hexes, so their outlines don't cover
        // its stations.
        drawLargeStations(svg, visualisation);
        drawValueCircles(svg, visualisation);
        drawTexts(svg, visualisation);

        visualisation.element.classList.toggle("board-game-1825__hex--over-neighbours", getJoinsHiddenByStations(visualisation).length > 0);

        hex.appendChild(svg);

        return {
            element: hex
        };
    };

    // The game status diagram's size, in the board's units, and its lettering, as printed in the
    // sea at the bottom right of Unit 1's board.
    const GAME_STATUS_WIDTH = 205;
    const GAME_STATUS_HEIGHT = 82;
    const GAME_STATUS_FONT = "'Century Schoolbook', 'New Century Schoolbook', Century, Georgia, serif";

    /**
     * Creates the game status diagram: GAME STATUS over a table of a game's rounds, share dealing
     * and then railway operation's rounds 1, 2 and 3, printed in white on the sea.  It's placed on
     * the board by its top left corner (x, y), in the board's units.
     */
    const createGameStatus = (_tabularData, visualisation) => {

        const x = visualisation.x ?? 0;
        const y = visualisation.y ?? 0;

        visualisation.element.classList.add("board-game-1825__piece");
        visualisation.element.style.setProperty("--viewbox-x", String(x));
        visualisation.element.style.setProperty("--viewbox-y", String(y));
        visualisation.element.style.setProperty("--viewbox-width", String(GAME_STATUS_WIDTH));
        visualisation.element.style.setProperty("--viewbox-height", String(GAME_STATUS_HEIGHT));

        const svg = createSvgElement("svg", {
            viewBox: "0 0 " + GAME_STATUS_WIDTH + " " + GAME_STATUS_HEIGHT,
            class: "board-game-1825-game-status",
            fill: "none",
            stroke: "#fff",
            "stroke-width": 0.7
        });

        const addLine = (x1, y1, x2, y2) => svg.appendChild(createSvgElement("line", { x1, y1, x2, y2 }));

        const addLabel = (text, textX, textY, fontSize, textLength) => {

            const label = createSvgElement("text", {
                x: textX,
                y: textY,
                fill: "#fff",
                stroke: "none",
                "font-family": GAME_STATUS_FONT,
                "font-size": fontSize,
                "text-anchor": "middle",
                textLength,
                lengthAdjust: textLength ? "spacingAndGlyphs" : undefined
            });

            // Lining figures, as some serifs, such as Georgia, have numbers that drop below the line.
            label.style.fontVariantNumeric = "lining-nums";
            label.textContent = text;
            svg.appendChild(label);
        };

        // The table, measured from a photo of the board: a double outline round a column for share
        // dealing and one for each of railway operation's rounds, numbered at their top left.
        // RAILWAY OPERATION runs across the rounds, breaking the lines between them.
        const innerLeft = 6.5;
        const innerRight = 199.5;
        const innerTop = 26.4;
        const innerBottom = 75.4;
        const shareDealingRight = 55.3;
        const roundWidth = (innerRight - shareDealingRight) / 3;
        const railwayOperationBaseline = 54.9;

        svg.appendChild(createSvgElement("rect", { x: 3.5, y: 23.4, width: 199, height: 55.1 }));
        svg.appendChild(createSvgElement("rect", { x: innerLeft, y: innerTop, width: innerRight - innerLeft, height: innerBottom - innerTop }));

        addLine(shareDealingRight, innerTop, shareDealingRight, innerBottom);

        for (let round = 1; round <= 3; round++) {

            const roundLeft = shareDealingRight + (round - 1) * roundWidth;

            if (round > 1) {
                addLine(roundLeft, innerTop, roundLeft, railwayOperationBaseline - 10);
                addLine(roundLeft, railwayOperationBaseline + 2, roundLeft, innerBottom);
            }

            addLabel(String(round), roundLeft + 8.8, 38.8, 11.5);
        }

        addLabel("GAME STATUS", 104.4, 17.1, 14.5, 93.6);
        addLabel("SHARE", (innerLeft + shareDealingRight) / 2, 49.8, 11.4, 32.6);
        addLabel("DEALING", (innerLeft + shareDealingRight) / 2, 61.4, 11.4, 42);
        addLabel("RAILWAY OPERATION", 127.4, railwayOperationBaseline, 12, 102.2);

        return {
            element: svg
        };
    };

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825GameStatus",
            tagName: "ren-board-game-1825-game-status",
            renderImmediately: true,
            availableOptions: {
                x: "Number",
                y: "Number"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createGameStatus
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825",
            tagName: "ren-board-game-1825",
            renderImmediately: true,
            availableOptions: {
                firstColumn: "Number",
                lastColumn: "Number",
                firstRow: "Number",
                boardWidth: "Number",
                boardLeft: "Number",
                boardTop: "Number",
                lastRow: "Number"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createBoard
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825Hex",
            tagName: "ren-board-game-1825-hex",
            renderImmediately: true,
            availableOptions: {
                column: "Number",
                row: "Number",
                colour: "String",
                name: "String",
                reservedFor: "String",
                mountain: "Boolean",
                river: "Boolean",
                hasDoubleStation: "Boolean",
                joins: "Array",
                largeStations: "Array",
                towns: "Array",
                valueCircles: "Array",
                texts: "Array",
                sea: "Array",
                outland: "Array"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createHex
        },
        { selfClosing: true });
})();
