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
 * - BoardGame1825TileTray, a popup window with a tab for each colour of tile (Yellow, Green and
 *   Russet), holding the tiles that aren't on the board.
 * - BoardGame1825Tile, one tile, of a type in TILE_TYPES, which is dragged from the tray onto a
 *   hex on the board, and turned by right-clicking it.  It's contained by the tray or the board.
 * - BoardGame1825PrivateCompany, the card of one of the private companies in PRIVATE_COMPANIES, in
 *   a popup window of its own.
 * - BoardGame1825ShareCertificate, a share certificate of one of the railway companies in
 *   SHARE_COMPANIES, its director's or an ordinary one, also in a popup window of its own.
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
        Yellow: "#FFEC24",
        Green: "#9CDC18",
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
     * Gets the circle that track from one side of the hex to another curves round (see
     * getSideToSidePath), as its centre and its radius across a regular hex (its width is widened
     * by WIDTH_SCALE), or null for straight track, between opposite sides.
     */
    const getSideToSideArc = (startSide, endSide) => {

        const turn = (endSide - startSide + 6) % 6;

        if (turn === 3) return null;

        // Measured the short way round, from the start side.
        const clockwise = turn <= 2;
        const between = clockwise ? turn : 6 - turn;
        const first = clockwise ? startSide : endSide;

        if (between === 1) return { centre: VERTICES[(first + 1) % 6], radius: SIDE_LENGTH / 2 };

        const corner1 = VERTICES[(first + 1) % 6];
        const corner2 = VERTICES[(first + 2) % 6];

        return { centre: { x: corner1.x + corner2.x, y: corner1.y + corner2.y }, radius: 1.5 * SIDE_LENGTH };
    };

    /**
     * Gets the point the given fraction of the way along track from one side of the hex to
     * another, and the direction square to the track there, as a unit vector.
     */
    const getSideToSidePoint = (startSide, endSide, fraction) => {

        const start = SIDE_MIDDLES[startSide];
        const end = SIDE_MIDDLES[endSide];
        const arc = getSideToSideArc(startSide, endSide);

        if (!arc) {

            const length = Math.hypot(end.x - start.x, end.y - start.y);

            return {
                point: { x: start.x + (end.x - start.x) * fraction, y: start.y + (end.y - start.y) * fraction },
                across: { x: -(end.y - start.y) / length, y: (end.x - start.x) / length }
            };
        }

        // Worked out on the regular hex, where the arc is a circle's, the short way round it.
        const angleTo = point => Math.atan2(point.y - arc.centre.y, (point.x - arc.centre.x) / WIDTH_SCALE);
        const startAngle = angleTo(start);
        let turn = angleTo(end) - startAngle;

        if (turn > Math.PI) turn -= 2 * Math.PI;
        if (turn < -Math.PI) turn += 2 * Math.PI;

        const angle = startAngle + turn * fraction;

        return {
            point: {
                x: arc.centre.x + arc.radius * Math.cos(angle) * WIDTH_SCALE,
                y: arc.centre.y + arc.radius * Math.sin(angle)
            },
            across: { x: Math.cos(angle), y: Math.sin(angle) }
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

        const arc = getSideToSideArc(startSide, endSide);

        if (!arc) return move + " L " + end.x + " " + end.y;

        const { centre, radius } = arc;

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
     * Gets the point the given fraction of the way along track from the middle of a side of the
     * hex to a point in it (see getSideToPointPath), and the direction square to the track there,
     * as a unit vector.
     */
    const getSideToPointPoint = (sideIndex, point, fraction) => {

        const start = SIDE_MIDDLES[sideIndex];
        const length = Math.hypot(start.x, start.y);
        const inward = { x: -start.x / length, y: -start.y / length };
        const across = { x: -inward.y, y: inward.x };

        const toPoint = { x: point.x - start.x, y: point.y - start.y };
        const offset = toPoint.x * across.x + toPoint.y * across.y;

        if (Math.abs(offset) < 0.5) {

            const distance = Math.hypot(toPoint.x, toPoint.y) || 1;

            return {
                point: { x: start.x + toPoint.x * fraction, y: start.y + toPoint.y * fraction },
                across: { x: -toPoint.y / distance, y: toPoint.x / distance }
            };
        }

        // The circle's centre, on the line along the side, as far from the point as from the
        // side's middle, and the short way round it from the one to the other.
        const radius = (toPoint.x * toPoint.x + toPoint.y * toPoint.y) / (2 * Math.abs(offset));
        const centre = {
            x: start.x + across.x * Math.sign(offset) * radius,
            y: start.y + across.y * Math.sign(offset) * radius
        };

        const startAngle = Math.atan2(start.y - centre.y, start.x - centre.x);
        let turn = Math.atan2(point.y - centre.y, point.x - centre.x) - startAngle;

        if (turn > Math.PI) turn -= 2 * Math.PI;
        if (turn < -Math.PI) turn += 2 * Math.PI;

        const angle = startAngle + turn * fraction;

        return {
            point: { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) },
            across: { x: Math.cos(angle), y: Math.sin(angle) }
        };
    };

    /**
     * Gets the point a join's track runs to from its side, when it runs to a station rather than
     * to another side: the station's centre, or the hex's if it has a double station, or null if
     * it has no such station.
     */
    const getJoinTarget = (hex, join) => {

        const stationId = getSideIndex(join.start) >= 0 ? join.endStation : join.startStation;
        const station = (hex.largeStations ?? []).find(candidate => candidate.id === stationId);

        if (!station) return null;

        return hex.hasDoubleStation ? { x: 0, y: 0 } : getStationCentre(station);
    };

    /**
     * Gets the point the given fraction of the way along a join's track, from its side, and the
     * direction square to the track there, or null if it has no track.
     */
    const getJoinPoint = (hex, join, fraction) => {

        const startSide = getSideIndex(join.start);
        const endSide = join.end ? getSideIndex(join.end) : -1;

        if (startSide >= 0 && endSide >= 0) return getSideToSidePoint(startSide, endSide, fraction);

        const sideIndex = startSide >= 0 ? startSide : endSide;
        const target = getJoinTarget(hex, join);

        return sideIndex >= 0 && target ? getSideToPointPoint(sideIndex, target, fraction) : null;
    };

    /**
     * Gets the ends of a join's track, as the sides and stations it joins, such as "side:Left" or
     * "station:0".
     */
    const getJoinEnds = (join) => [
        join.start && "side:" + join.start,
        join.end && "side:" + join.end,
        join.startStation !== undefined && "station:" + join.startStation,
        join.endStation !== undefined && "station:" + join.endStation
    ].filter(Boolean);

    /**
     * Gets the hex's track, as each join with the SVG path of its track.
     */
    const getTrackPaths = (hex) => {

        const tracks = [];

        for (const join of hex.joins ?? []) {

            const startSide = getSideIndex(join.start);
            const endSide = join.end ? getSideIndex(join.end) : -1;

            if (startSide >= 0 && endSide >= 0) {

                tracks.push({ join, path: getSideToSidePath(startSide, endSide) });
                continue;
            }

            // From a side to a station, or the hex's centre if it has a double station.
            const sideIndex = startSide >= 0 ? startSide : endSide;
            const target = getJoinTarget(hex, join);

            if (sideIndex < 0 || !target) continue;

            tracks.push({ join, path: getSideToPointPath(sideIndex, target) });
        }

        return tracks;
    };

    // The space either side of track that bridges over other track, parting it from that track.
    const BRIDGE_GAP = 6;

    // The brackets either side of a bridge: how long they are along it, how far their ends turn
    // out from it, and how thick they are.
    const BRIDGE_BRACKET_LENGTH = 26;
    const BRIDGE_BRACKET_FLARE = 6;
    const BRIDGE_BRACKET_WIDTH = 2.5;

    /**
     * Gets where track that bridges over other track crosses it, as the point on the bridging
     * track, the direction square to it there and the fraction of the way along it that is, or
     * null if they don't cross.  Track that shares an end with the bridging track, such as a side
     * or a station, runs beside it from there rather than under it, so isn't crossed.
     */
    const getBridgeCrossing = (hex, overJoin, underJoin) => {

        const overEnds = getJoinEnds(overJoin);

        if (getJoinEnds(underJoin).some(end => overEnds.includes(end))) return null;

        if (!getJoinPoint(hex, overJoin, 0) || !getJoinPoint(hex, underJoin, 0)) return null;

        // The nearest of points along each track to each other, closer than the track is wide.
        const steps = 64;
        const underPoints = [];

        for (let step = 0; step <= steps; step++) {
            underPoints.push(getJoinPoint(hex, underJoin, step / steps).point);
        }

        let nearestFraction = null;
        let nearestDistance = TRACK_WIDTH / 2;

        for (let step = 0; step <= steps; step++) {

            const { point } = getJoinPoint(hex, overJoin, step / steps);

            for (const underPoint of underPoints) {

                const distance = Math.hypot(point.x - underPoint.x, point.y - underPoint.y);

                if (distance < nearestDistance) {

                    nearestFraction = step / steps;
                    nearestDistance = distance;
                }
            }
        }

        if (nearestFraction === null) return null;

        return Object.assign(getJoinPoint(hex, overJoin, nearestFraction), { fraction: nearestFraction });
    };

    /**
     * Gets the length of a join's track, near enough, from points along it.
     */
    const getJoinLength = (hex, join) => {

        const steps = 32;
        let length = 0;
        let previous = getJoinPoint(hex, join, 0).point;

        for (let step = 1; step <= steps; step++) {

            const { point } = getJoinPoint(hex, join, step / steps);

            length += Math.hypot(point.x - previous.x, point.y - previous.y);
            previous = point;
        }

        return length;
    };

    /**
     * Draws a bracket either side of track bridging over other track where it crosses it: a line
     * along the bridge, whose ends turn out from it.
     */
    const drawBridgeBrackets = (group, crossing) => {

        const { point, across } = crossing;
        const along = { x: -across.y, y: across.x };
        const half = BRIDGE_BRACKET_LENGTH / 2;
        const offset = TRACK_WIDTH / 2 + BRIDGE_GAP;

        for (const side of [-1, 1]) {

            const at = (alongBy, acrossBy) =>
                (point.x + along.x * alongBy + across.x * side * acrossBy) + " " +
                (point.y + along.y * alongBy + across.y * side * acrossBy);

            group.appendChild(createSvgElement("path", {
                d: "M " + at(-half - BRIDGE_BRACKET_FLARE, offset + BRIDGE_BRACKET_FLARE) +
                    " L " + at(-half, offset) +
                    " L " + at(half, offset) +
                    " L " + at(half + BRIDGE_BRACKET_FLARE, offset + BRIDGE_BRACKET_FLARE),
                stroke: "#000",
                "stroke-width": BRIDGE_BRACKET_WIDTH,
                "stroke-linejoin": "round"
            }));
        }
    };

    /**
     * Draws the given track: on any but a yellow hex, edged in white.
     */
    const drawTrackPaths = (group, hex, tracks) => {

        if (hex.colour !== "Yellow") {

            for (const { path } of tracks) {

                group.appendChild(createSvgElement("path", {
                    d: path,
                    stroke: "#fff",
                    "stroke-width": TRACK_EDGING_WIDTH
                }));
            }
        }

        for (const { path } of tracks) {

            group.appendChild(createSvgElement("path", {
                d: path,
                stroke: "#000",
                "stroke-width": TRACK_WIDTH
            }));
        }
    };

    /**
     * Draws the hex's track.  Track that bridges over the rest (a join with over: true), as on
     * some tiles, is drawn over it, parted from it by a band of the hex's colour, with brackets
     * either side of it where it crosses it.
     */
    const drawTrack = (svg, hex, clipId) => {

        const tracks = getTrackPaths(hex);

        if (tracks.length === 0) return;

        const group = createSvgElement("g", { "clip-path": "url(#" + clipId + ")", fill: "none" });
        const under = tracks.filter(track => !track.join.over);

        drawTrackPaths(group, hex, under);

        for (const over of tracks.filter(track => track.join.over)) {

            const crossings = under
                .map(({ join }) => getBridgeCrossing(hex, over.join, join))
                .filter(Boolean);

            // The band parting it from the track under it, only where it crosses it, so that track
            // beside it, from a side or station they share, isn't parted from it.
            const length = getJoinLength(hex, over.join) || 1;
            const reach = (BRIDGE_BRACKET_LENGTH / 2 + BRIDGE_BRACKET_FLARE + TRACK_WIDTH) / length;

            for (const crossing of crossings) {

                const from = Math.max(0, crossing.fraction - reach);
                const to = Math.min(1, crossing.fraction + reach);

                group.appendChild(createSvgElement("path", {
                    d: over.path,
                    pathLength: 1,
                    stroke: HEX_COLOURS[hex.colour] ?? HEX_COLOURS.Buff,
                    "stroke-width": TRACK_WIDTH + 2 * BRIDGE_GAP,
                    "stroke-dasharray": (to - from) + " 2",
                    "stroke-dashoffset": -from
                }));
            }

            drawTrackPaths(group, hex, [over]);

            for (const crossing of crossings) drawBridgeBrackets(group, crossing);
        }

        svg.appendChild(group);
    };

    // A town on track, such as a tile's: a bar across the track.
    const TOWN_BAR_LENGTH = 26;
    const TOWN_BAR_WIDTH = 8;

    /**
     * Draws a bar across the track for each town on it: a join from side to side with a town
     * (town: true) has one at its middle, or at the fraction of the way along it given by townAt,
     * as two crossing tracks' towns must be kept apart.
     */
    const drawTownsOnTrack = (svg, hex) => {

        for (const join of hex.joins ?? []) {

            if (!join.town) continue;

            const startSide = getSideIndex(join.start);
            const endSide = getSideIndex(join.end);

            if (startSide < 0 || endSide < 0) continue;

            const { point, across } = getSideToSidePoint(startSide, endSide, join.townAt ?? 0.5);
            const half = TOWN_BAR_LENGTH / 2;

            svg.appendChild(createSvgElement("line", {
                x1: point.x - across.x * half,
                y1: point.y - across.y * half,
                x2: point.x + across.x * half,
                y2: point.y + across.y * half,
                stroke: "#000",
                "stroke-width": TOWN_BAR_WIDTH
            }));
        }
    };

    /**
     * Draws a double station, as some tiles have (hasDoubleStation): its two circles, joined by a
     * band as wide as they are, outlined along its sides, the circles' outlines crossing where they
     * meet.  Gets a value indicating whether the hex has one.
     */
    const drawDoubleStation = (svg, hex) => {

        const stations = hex.largeStations ?? [];

        if (!hex.hasDoubleStation || stations.length !== 2) return false;

        const [first, second] = stations.map(getStationCentre);
        const radius = (stations[0].size ?? 38) / 2 - 1;
        const length = Math.hypot(second.x - first.x, second.y - first.y);
        const across = { x: -(second.y - first.y) / length * radius, y: (second.x - first.x) / length * radius };
        const point = (centre, side) => (centre.x + across.x * side) + " " + (centre.y + across.y * side);
        const circle = (centre, attributes) => createSvgElement("circle", Object.assign({ cx: centre.x, cy: centre.y, r: radius }, attributes));

        svg.appendChild(createSvgElement("path", {
            d: "M " + point(first, -1) + " L " + point(second, -1) + " L " + point(second, 1) + " L " + point(first, 1) + " Z",
            fill: "#fff"
        }));

        svg.appendChild(circle(first, { fill: "#fff" }));
        svg.appendChild(circle(second, { fill: "#fff" }));

        for (const side of [-1, 1]) {

            svg.appendChild(createSvgElement("path", {
                d: "M " + point(first, side) + " L " + point(second, side),
                stroke: "#000",
                "stroke-width": 2
            }));
        }

        svg.appendChild(circle(first, { fill: "none", stroke: "#000", "stroke-width": 2 }));
        svg.appendChild(circle(second, { fill: "none", stroke: "#000", "stroke-width": 2 }));

        return true;
    };

    const drawLargeStations = (svg, hex) => {

        if (drawDoubleStation(svg, hex)) return;

        for (const station of hex.largeStations ?? []) {

            const centre = getStationCentre(station);
            const size = station.size ?? 38;

            if (station.dot) {

                svg.appendChild(createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 8, fill: "#fff" }));
                svg.appendChild(createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 6, fill: "#000" }));
            }
            else if (station.isTown) {

                // A town on a tile: a small white circle in a thick black ring, edged in white.
                svg.appendChild(createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 8, fill: "#fff" }));
                svg.appendChild(createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 6.7, fill: "#000" }));
                svg.appendChild(createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 4.2, fill: "#fff" }));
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

    /**
     * Draws a tile's code, small, centred on its place and running along its edge (see
     * getTileCodeLabel).
     */
    const drawTileCode = (svg, hex) => {

        if (!hex.codeLabel) return;

        const label = createSvgElement("text", {
            x: hex.codeLabel.x,
            y: hex.codeLabel.y,
            "text-anchor": "middle",
            "dominant-baseline": "central",
            "font-family": "Arial, sans-serif",
            "font-size": TILE_CODE_FONT_SIZE,
            fill: TILE_CODE_COLOUR,
            transform: "rotate(" + hex.codeLabel.rotation + " " + hex.codeLabel.x + " " + hex.codeLabel.y + ")"
        });

        label.textContent = hex.codeLabel.text;
        svg.appendChild(label);
    };

    /**
     * Draws a tile's labels, such as London's name, each centred on its place and turned by its
     * rotation, in degrees clockwise (see getTileHex).
     */
    const drawTileLabels = (svg, hex) => {

        for (const label of hex.tileLabels ?? []) {

            const element = createSvgElement("text", {
                x: label.x,
                y: label.y,
                "text-anchor": "middle",
                "dominant-baseline": "central",
                "font-family": label.serif ? "Georgia, 'Times New Roman', serif" : "Arial, sans-serif",
                "font-weight": label.bold ? "bold" : "normal",
                "font-size": label.size,
                fill: (label.colour ?? "Black").toLowerCase(),
                transform: "rotate(" + label.rotation + " " + label.x + " " + label.y + ")"
            });

            element.textContent = label.text;
            svg.appendChild(element);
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
    /**
     * Gets the edges of the board, in the board's units.  The board is cut at the outer sides of
     * the even rows' first and last hexes, so the odd rows' first hexes are cut in half, and at the
     * top halfway between the first row and the one before it, so slivers of that row, from the
     * board above, show.  Only the bottom has sea round it.
     */
    const getBoardEdges = (visualisation) => {

        const first = getHexCentre(visualisation.firstColumn, visualisation.firstRow);
        const last = getHexCentre(visualisation.lastColumn, visualisation.lastRow);

        return {
            left: visualisation.firstColumn * HEX_WIDTH,
            right: (visualisation.lastColumn + 1) * HEX_WIDTH,
            top: first.y - ROW_SPACING / 2,
            bottom: last.y + SIDE_LENGTH + BOARD_MARGIN
        };
    };

    // The board visualisations, by their boards' elements, for tiles dropped on them.
    const boardsByElement = new WeakMap();

    const createBoard = (_tabularData, visualisation) => {

        const { left, right, top, bottom } = getBoardEdges(visualisation);

        const board = document.createElement("div");
        boardsByElement.set(board, visualisation);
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

        // A cell of sea goes under the hexes, so the land on it doesn't cover their outlines.
        visualisation.element.classList.add("board-game-1825__hex");
        visualisation.element.classList.toggle("board-game-1825__hex--sea", visualisation.colour === "Sea");
        visualisation.element.classList.toggle("board-game-1825__hex--over-neighbours", getJoinsHiddenByStations(visualisation).length > 0);

        hex.appendChild(createHexDrawing(visualisation));

        return {
            element: hex
        };
    };

    /**
     * Draws a hex, from a board hex's settings or a tile's (see getTileHex), as an SVG element as
     * wide and high as the hex, in the board's units, centred on its centre.
     */
    const createHexDrawing = (hex) => {

        const svg = createSvgElement("svg", {
            viewBox: (-HEX_WIDTH / 2) + " " + (-SIDE_LENGTH) + " " + HEX_WIDTH + " " + (2 * SIDE_LENGTH),
            class: "board-game-1825-hex__drawing"
        });

        const clipId = "board-game-1825-hex-clip-" + Ren.RandomUtils.generateRandomClassName("hex");
        const clipPath = createSvgElement("clipPath", { id: clipId });

        clipPath.appendChild(createSvgElement("polygon", { points: POINTS }));
        svg.appendChild(createSvgElement("defs")).appendChild(clipPath);

        const isSea = hex.colour === "Sea";

        if (!isSea) {

            svg.appendChild(createSvgElement("polygon", {
                points: POINTS,
                fill: HEX_COLOURS[hex.colour] ?? HEX_COLOURS.Buff
            }));
        }

        drawAreas(svg, hex.sea, SEA_COLOUR, clipId);
        drawAreas(svg, hex.outland, OUTLAND_COLOUR, clipId);

        if (isSea) {

            // Such as the name of a stretch of water.
            drawTexts(svg, hex);

            return svg;
        }

        drawTrack(svg, hex, clipId);
        drawTownsOnTrack(svg, hex);
        drawMountain(svg, hex);
        drawReservedFor(svg, hex);
        drawTowns(svg, hex);

        // The board's hexes are outlined in white, but a tile isn't (hasOutline: false): it's its
        // colour, and its track runs, right to its edges.
        if (hex.hasOutline !== false) {

            svg.appendChild(createSvgElement("polygon", {
                points: POINTS,
                fill: "none",
                stroke: "#fff",
                "stroke-width": 3,
                "stroke-linejoin": "round"
            }));
        }

        // Stations go over the outline, which London's run to the outer edge of, meeting the track
        // from the hexes round it; such a hex goes over those hexes, so their outlines don't cover
        // its stations.
        drawLargeStations(svg, hex);
        drawValueCircles(svg, hex);
        drawTileCode(svg, hex);
        drawTileLabels(svg, hex);
        drawTexts(svg, hex);

        return svg;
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

    // A value circle on a tile, of each colour: black on yellow tiles, and white, a little larger,
    // on the others, as on the board.
    const TILE_VALUE_STYLES = {
        Yellow: { colour: "Black", size: 20 },
        Green: { colour: "White", size: 22 },
        Russet: { colour: "White", size: 22 }
    };

    // A city's station circle on a tile, as across as it is on the tiles: two fifths of the tile's
    // width, larger than the board's.
    const TILE_STATION_SIZE = 48;

    // A city's station circle on a green tile, a little smaller, as two can sit side by side.
    const GREEN_TILE_STATION_SIZE = 44;

    // The size of a town's circle on a green tile, its white edging included.
    const GREEN_TILE_TOWN_SIZE = 16;

    // A city's station circle on a russet tile, and on London's, whose six sit round its edge.
    const RUSSET_TILE_STATION_SIZE = 42;
    const LONDON_TILE_STATION_SIZE = 36;

    // A tile's code, printed small along its bottom-left edge (its bottom edge, held with a flat
    // edge down, as the tiles are printed), running along it, and how far it is from the tile's
    // centre, in the board's units.  Along the edge, it's at the angle its type gives (codeAngle), in
    // degrees clockwise from the hex's right, clear of its track, or else at the edge's middle.
    const TILE_CODE_FONT_SIZE = 9;
    const TILE_CODE_COLOUR = "#3d3200";
    const TILE_CODE_DISTANCE = 52;
    const TILE_CODE_EDGE_ANGLE = 120;

    /**
     * Gets the label of a tile's code, turned with the tile by the given rotation, in sixths of a
     * turn clockwise, as it's printed on it: its place, in the board's units, and its angle, in
     * degrees clockwise, running along its edge.
     */
    const getTileCodeLabel = (tileType, turns) => {

        const angle = ((tileType.codeAngle ?? TILE_CODE_EDGE_ANGLE) + 60 * turns) * Math.PI / 180;

        return {
            text: tileType.code,
            x: TILE_CODE_DISTANCE * Math.cos(angle) * WIDTH_SCALE,
            y: TILE_CODE_DISTANCE * Math.sin(angle),
            rotation: TILE_CODE_EDGE_ANGLE - 90 + 60 * turns
        };
    };

    /**
     * The tiles, by their code, each with its colour and how many of it there are, and its track
     * and stations, unrotated, as a board hex has them (see getTrackPaths): its joins, from side to
     * side or from a side to a large station (a city), any of which may have a town on it (see
     * drawTownsOnTrack) or bridge over the others (over: true, see drawTrack), and its
     * largeStations.  Each of its values is drawn in a circle, placed
     * by its angle, in degrees clockwise from the hex's right, and its distance from the hex's
     * centre, in the board's units (a hex is 112 across), as is each of its labels, such as London's
     * name, which is also turned by its rotation.  Each is as the tile is printed, held with a flat
     * edge, the one its code is printed along, at the bottom, turned a twelfth of a turn clockwise,
     * to the board's hexes' shape, with a point at the bottom: so that edge is its bottom-left one.
     */
    const TILE_TYPES = [
        {
            code: "8",
            colour: "Yellow",
            count: 8,
            codeAngle: 140,
            joins: [{ start: "BottomLeft", end: "Right" }]
        },
        {
            code: "9",
            colour: "Yellow",
            count: 7,
            codeAngle: 140,
            joins: [{ start: "TopRight", end: "BottomLeft" }]
        },
        {
            code: "7",
            colour: "Yellow",
            count: 2,
            codeAngle: 140,
            joins: [{ start: "BottomLeft", end: "BottomRight" }]
        },
        {
            code: "4",
            colour: "Yellow",
            count: 3,
            codeAngle: 140,
            joins: [{ start: "TopRight", end: "BottomLeft", town: true }],
            values: [{ value: 10, angle: -26, distance: 44 }]
        },
        {
            code: "3",
            colour: "Yellow",
            count: 1,
            // Inside the curve.
            codeAngle: 136,
            joins: [{ start: "Left", end: "BottomLeft", town: true }],
            values: [{ value: 10, angle: -147, distance: 41 }]
        },
        {
            code: "5",
            colour: "Yellow",
            count: 2,
            codeAngle: 140,
            joins: [{ start: "BottomLeft", endStation: 0 }, { start: "BottomRight", endStation: 0 }],
            largeStations: [{ id: 0, x: 0, y: 0, size: TILE_STATION_SIZE }],
            values: [{ value: 20, angle: 85, distance: 48 }]
        },
        {
            code: "6",
            colour: "Yellow",
            count: 2,
            codeAngle: 140,
            joins: [{ start: "BottomLeft", endStation: 0 }, { start: "Right", endStation: 0 }],
            largeStations: [{ id: 0, x: 0, y: 0, size: TILE_STATION_SIZE }],
            values: [{ value: 20, angle: -43, distance: 44 }]
        },
        {
            code: "1",
            colour: "Yellow",
            count: 1,
            codeAngle: 103,
            // Two gentle curves bowing towards each other, each town towards a different end, so
            // they're clear of each other.
            joins: [
                { start: "TopRight", end: "Left", town: true, townAt: 0.7 },
                { start: "Right", end: "BottomLeft", town: true, townAt: 0.25 }
            ],
            values: [{ value: 10, angle: -28, distance: 48 }, { value: 10, angle: 149, distance: 48 }]
        },
        {
            code: "56",
            colour: "Yellow",
            count: 1,
            codeAngle: 107,
            // Two gentle curves, one bridging over the other below the centre, each town near the
            // end it starts from.
            joins: [
                { start: "Left", end: "BottomRight", town: true, townAt: 0.2, over: true },
                { start: "Right", end: "BottomLeft", town: true, townAt: 0.2 }
            ],
            values: [{ value: 10, angle: -128, distance: 24 }, { value: 10, angle: -48, distance: 26 }]
        },
        {
            code: "55",
            colour: "Yellow",
            count: 1,
            codeAngle: 103,
            // Two straights, one bridging over the other at the centre, each town near the end it
            // starts from, with the values between them.
            joins: [
                { start: "TopRight", end: "BottomLeft", town: true, townAt: 0.17 },
                { start: "BottomRight", end: "TopLeft", town: true, townAt: 0.15, over: true }
            ],
            values: [{ value: 10, angle: -20, distance: 45 }, { value: 10, angle: 20, distance: 45 }]
        },
        {
            code: "2",
            colour: "Yellow",
            count: 1,
            // A straight, its town near the end it starts from, and a tight curve beside it.
            joins: [
                { start: "TopRight", end: "BottomLeft", town: true, townAt: 0.27 },
                { start: "Right", end: "BottomRight", town: true }
            ],
            values: [{ value: 10, angle: -110, distance: 41 }, { value: 10, angle: 88, distance: 43 }],
            codeAngle: 137
        },
        {
            code: "12",
            colour: "Green",
            count: 2,
            codeAngle: 139,
            joins: [
                { start: "BottomRight", endStation: 0 },
                { start: "BottomLeft", endStation: 0 },
                { start: "Left", endStation: 0 }
            ],
            largeStations: [{ id: 0, size: GREEN_TILE_STATION_SIZE }],
            values: [{ value: 30, angle: 35, distance: 47 }]
        },
        {
            code: "13",
            colour: "Green",
            count: 1,
            codeAngle: 132,
            joins: [
                { start: "BottomLeft", endStation: 0 },
                { start: "Right", endStation: 0 },
                { start: "TopLeft", endStation: 0 }
            ],
            largeStations: [{ id: 0, size: GREEN_TILE_STATION_SIZE }],
            values: [{ value: 30, angle: 90, distance: 47 }]
        },
        {
            code: "14",
            colour: "Green",
            count: 2,
            codeAngle: 132,
            // A double city, its circles side by side, with track from it to four sides.
            hasDoubleStation: true,
            joins: [
                { start: "TopLeft", endStation: 0 },
                { start: "TopRight", endStation: 1 },
                { start: "BottomLeft", endStation: 0 },
                { start: "BottomRight", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: 180, distance: 22, size: GREEN_TILE_STATION_SIZE },
                { id: 1, angle: 0, distance: 22, size: GREEN_TILE_STATION_SIZE }
            ],
            values: [{ value: 30, angle: 87, distance: 47 }]
        },
        {
            code: "15",
            colour: "Green",
            count: 2,
            codeAngle: 132,
            // A double city, slanting up from its left, with track from it to four sides.
            hasDoubleStation: true,
            joins: [
                { start: "BottomLeft", endStation: 0 },
                { start: "Left", endStation: 0 },
                { start: "TopLeft", endStation: 0 },
                { start: "TopRight", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: 210, distance: 22, size: GREEN_TILE_STATION_SIZE },
                { id: 1, angle: 30, distance: 22, size: GREEN_TILE_STATION_SIZE }
            ],
            values: [{ value: 30, angle: 145, distance: 47 }]
        },
        {
            code: "16",
            colour: "Green",
            count: 1,
            codeAngle: 132,
            // Two gentle curves, one bridging over the other below the centre.
            joins: [
                { start: "Left", end: "BottomRight", over: true },
                { start: "Right", end: "BottomLeft" }
            ]
        },
        {
            code: "19",
            colour: "Green",
            count: 1,
            codeAngle: 132,
            // A straight, with a gentle curve bridging over it below the centre.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "Left", end: "BottomRight", over: true }
            ]
        },
        {
            code: "20",
            colour: "Green",
            count: 1,
            codeAngle: 135,
            // Two straights, one bridging over the other at the centre.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "Right", end: "Left", over: true }
            ]
        },
        {
            code: "23",
            colour: "Green",
            count: 3,
            codeAngle: 140,
            // A straight, with a gentle curve branching off it from the same side.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "BottomLeft", end: "Right" }
            ]
        },
        {
            code: "24",
            colour: "Green",
            count: 3,
            codeAngle: 138,
            // A straight, with a gentle curve branching off it from the same side the other way to
            // No. 23's.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "BottomLeft", end: "TopLeft" }
            ]
        },
        {
            code: "25",
            colour: "Green",
            count: 1,
            codeAngle: 132,
            // Two gentle curves from the same side, one each way.
            joins: [
                { start: "BottomLeft", end: "TopLeft" },
                { start: "BottomLeft", end: "Right" }
            ]
        },
        {
            code: "26",
            colour: "Green",
            count: 1,
            codeAngle: 136,
            // A straight, with a tight curve branching off it from the same side to the right.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "BottomLeft", end: "BottomRight" }
            ]
        },
        {
            code: "27",
            colour: "Green",
            count: 1,
            codeAngle: 140,
            // A straight, with a tight curve branching off it from the same side to the left.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "BottomLeft", end: "Left" }
            ]
        },
        {
            code: "28",
            colour: "Green",
            count: 1,
            codeAngle: 137,
            // A gentle curve and a tight curve from the same side, both to the right.
            joins: [
                { start: "BottomLeft", end: "Right" },
                { start: "BottomLeft", end: "BottomRight" }
            ]
        },
        {
            code: "29",
            colour: "Green",
            count: 1,
            codeAngle: 139,
            // A gentle curve and a tight curve from the same side, both to the left.
            joins: [
                { start: "BottomLeft", end: "TopLeft" },
                { start: "BottomLeft", end: "Left" }
            ]
        },
        {
            code: "87",
            colour: "Green",
            count: 1,
            codeAngle: 139,
            // A town at the centre, with track from it to four sides next to each other.
            joins: [
                { start: "BottomLeft", endStation: 0 },
                { start: "Left", endStation: 0 },
                { start: "TopLeft", endStation: 0 },
                { start: "TopRight", endStation: 0 }
            ],
            largeStations: [{ id: 0, isTown: true, size: GREEN_TILE_TOWN_SIZE }],
            values: [{ value: 10, angle: 31, distance: 30 }]
        },
        {
            code: "52",
            colour: "Green",
            count: 2,
            codeAngle: 137,
            // Two cities apart, to the left of the centre, each with a short track to a side.
            joins: [
                { start: "BottomLeft", endStation: 0 },
                { start: "TopLeft", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: 100, distance: 28, size: GREEN_TILE_STATION_SIZE },
                { id: 1, angle: -100, distance: 28, size: GREEN_TILE_STATION_SIZE }
            ],
            values: [{ value: 40, angle: 29, distance: 40 }, { value: 40, angle: -29, distance: 40 }]
        },
        {
            code: "88",
            colour: "Green",
            count: 1,
            codeAngle: 136,
            // A town at the centre, where two straights cross.
            joins: [
                { start: "TopLeft", endStation: 0 },
                { start: "TopRight", endStation: 0 },
                { start: "BottomRight", endStation: 0 },
                { start: "BottomLeft", endStation: 0 }
            ],
            largeStations: [{ id: 0, isTown: true, size: GREEN_TILE_TOWN_SIZE }],
            values: [{ value: 10, angle: -8, distance: 29 }]
        },
        {
            code: "32",
            colour: "Russet",
            count: 1,
            codeAngle: 149,
            // London: a city by each side, notched where track from the side runs into it, with
            // its name and value between them.
            joins: SIDES.map((side, index) => ({ start: side, endStation: index })),
            largeStations: SIDES.map((_side, index) => ({
                id: index,
                angle: -120 + 60 * index,
                distance: 41,
                size: LONDON_TILE_STATION_SIZE
            })),
            values: [{ value: 70, angle: -159, distance: 7 }],
            labels: [{ text: "London", angle: 32, distance: 13, rotation: -60, size: 13, serif: true }]
        },
        {
            code: "34",
            colour: "Russet",
            count: 1,
            codeAngle: 135,
            // BGM: three cities, one with track straight through it.
            joins: [
                { start: "Right", endStation: 0 },
                { start: "TopRight", endStation: 1 },
                { start: "BottomLeft", endStation: 1 },
                { start: "TopLeft", endStation: 2 }
            ],
            largeStations: [
                { id: 0, angle: 37, distance: 35, size: RUSSET_TILE_STATION_SIZE },
                { id: 1, angle: -52, distance: 32, size: RUSSET_TILE_STATION_SIZE },
                { id: 2, angle: -148, distance: 31.5, size: RUSSET_TILE_STATION_SIZE }
            ],
            values: [{ value: 50, angle: 90, distance: 49 }],
            labels: [{ text: "BGM", angle: -85, distance: 47, rotation: 180, size: 11, bold: true, colour: "White" }]
        },
        {
            code: "38",
            colour: "Russet",
            count: 2,
            codeAngle: 138,
            // A double city, slanting down from its left, with track from it to four sides.
            hasDoubleStation: true,
            joins: [
                { start: "BottomLeft", endStation: 0 },
                { start: "TopLeft", endStation: 0 },
                { start: "TopRight", endStation: 1 },
                { start: "Right", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: -146.5, distance: 21.5, size: GREEN_TILE_STATION_SIZE },
                { id: 1, angle: 33.5, distance: 21.5, size: GREEN_TILE_STATION_SIZE }
            ],
            values: [{ value: 40, angle: -29, distance: 48 }]
        },
        {
            code: "41",
            colour: "Russet",
            count: 1,
            codeAngle: 135,
            // A straight, with a tight curve and a gentle curve from its ends meeting each other.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "Right", end: "TopRight" },
                { start: "Right", end: "BottomLeft" }
            ]
        },
        {
            code: "42",
            colour: "Russet",
            count: 1,
            codeAngle: 136,
            // No. 41's mirror image.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "TopLeft", end: "TopRight" },
                { start: "BottomLeft", end: "TopLeft" }
            ]
        },
        {
            code: "45",
            colour: "Russet",
            count: 1,
            codeAngle: 134,
            // A straight, a gentle curve and a tight curve from its ends, and a gentle curve
            // between those bridging over the straight.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "BottomLeft", end: "Right" },
                { start: "TopRight", end: "TopLeft" },
                { start: "Right", end: "TopLeft", over: true }
            ]
        },
        {
            code: "46",
            colour: "Russet",
            count: 1,
            codeAngle: 133,
            // No. 45's mirror image.
            joins: [
                { start: "TopRight", end: "BottomLeft" },
                { start: "Right", end: "TopRight" },
                { start: "TopLeft", end: "BottomLeft" },
                { start: "Right", end: "TopLeft", over: true }
            ]
        },
        {
            code: "47",
            colour: "Russet",
            count: 1,
            codeAngle: 134,
            // Two straights, one bridging over the other, and a gentle curve between each pair of
            // their ends.
            joins: [
                { start: "BottomLeft", end: "TopLeft" },
                { start: "BottomRight", end: "TopRight" },
                { start: "BottomLeft", end: "TopRight" },
                { start: "BottomRight", end: "TopLeft", over: true }
            ]
        },
        {
            code: "64",
            colour: "Russet",
            count: 1,
            codeAngle: 106,
            // Two cities apart, each with track to two sides.
            joins: [
                { start: "BottomLeft", endStation: 0 },
                { start: "TopLeft", endStation: 0 },
                { start: "TopRight", endStation: 1 },
                { start: "Right", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: 153, distance: 20, size: RUSSET_TILE_STATION_SIZE },
                { id: 1, angle: -31, distance: 30, size: RUSSET_TILE_STATION_SIZE }
            ],
            values: [{ value: 50, angle: -157, distance: 51 }, { value: 50, angle: 27, distance: 44 }]
        },
        {
            code: "65",
            colour: "Russet",
            count: 1,
            codeAngle: 109,
            // Two cities apart, each with track to two sides: No. 64's mirror image.
            joins: [
                { start: "BottomLeft", endStation: 0 },
                { start: "TopLeft", endStation: 0 },
                { start: "BottomRight", endStation: 1 },
                { start: "Right", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: -155, distance: 17.5, size: RUSSET_TILE_STATION_SIZE },
                { id: 1, angle: 28.6, distance: 30.5, size: RUSSET_TILE_STATION_SIZE }
            ],
            values: [{ value: 50, angle: 152, distance: 51 }, { value: 50, angle: -35.5, distance: 42 }]
        },
        {
            code: "66",
            colour: "Russet",
            count: 1,
            codeAngle: 105,
            // Two cities apart, one with track straight through it.
            joins: [
                { start: "Left", endStation: 0 },
                { start: "TopLeft", endStation: 0 },
                { start: "BottomLeft", endStation: 1 },
                { start: "TopRight", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: -150, distance: 31.6, size: RUSSET_TILE_STATION_SIZE },
                { id: 1, angle: -37, distance: 21.6, size: RUSSET_TILE_STATION_SIZE }
            ],
            values: [{ value: 50, angle: 158, distance: 42 }, { value: 50, angle: 33, distance: 39.5 }]
        },
        {
            code: "67",
            colour: "Russet",
            count: 1,
            codeAngle: 104,
            // Two cities side by side, the track into one bridging over the track into the other.
            joins: [
                { start: "BottomLeft", endStation: 0, over: true },
                { start: "Right", endStation: 0 },
                { start: "BottomRight", endStation: 1 },
                { start: "TopLeft", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: -17, distance: 35, size: RUSSET_TILE_STATION_SIZE },
                { id: 1, angle: -123, distance: 26, size: RUSSET_TILE_STATION_SIZE }
            ],
            values: [{ value: 50, angle: 163, distance: 41 }, { value: 50, angle: -63, distance: 47 }]
        },
        {
            code: "68",
            colour: "Russet",
            count: 1,
            codeAngle: 106,
            // Two cities side by side, the tracks into them from below crossing, one bridging over
            // the other.
            joins: [
                { start: "BottomRight", endStation: 0 },
                { start: "TopLeft", endStation: 0 },
                { start: "BottomLeft", endStation: 1, over: true },
                { start: "TopRight", endStation: 1 }
            ],
            largeStations: [
                { id: 0, angle: -136, distance: 29, size: RUSSET_TILE_STATION_SIZE },
                { id: 1, angle: -44, distance: 29, size: RUSSET_TILE_STATION_SIZE }
            ],
            values: [{ value: 50, angle: 170, distance: 42 }, { value: 50, angle: 25, distance: 42 }]
        }
    ];

    const getTileType = (code) => TILE_TYPES.find(tileType => tileType.code === String(code));

    /**
     * Gets the side the given one is turned to by the given rotation, in sixths of a turn
     * clockwise, or undefined for none.
     */
    const rotateSide = (side, rotation) => side
        ? SIDES[(getSideIndex(side) + rotation) % 6]
        : undefined;

    /**
     * Gets a tile, of the given type, turned by the given rotation, in sixths of a turn clockwise,
     * as a board hex's settings, to draw it as one (see createHexDrawing).  Its values stay upright.
     */
    const getTileHex = (tileType, rotation) => {

        const turns = ((rotation ?? 0) % 6 + 6) % 6;

        return {
            colour: tileType.colour,
            hasOutline: false,
            joins: (tileType.joins ?? []).map(join => Object.assign({}, join, {
                start: rotateSide(join.start, turns),
                end: rotateSide(join.end, turns)
            })),
            hasDoubleStation: tileType.hasDoubleStation,
            // A station away from the centre is placed by its angle and distance, as a value is, in
            // the app's units (see getStationCentre).
            largeStations: (tileType.largeStations ?? []).map(station => {

                if (station.angle === undefined) return Object.assign({ x: 0, y: 0 }, station);

                const angle = (station.angle + 60 * turns) * Math.PI / 180;
                const { angle: _angle, distance: _distance, ...rest } = station;

                return Object.assign(rest, {
                    x: station.distance * Math.cos(angle) / WIDTH_SCALE,
                    y: station.distance * Math.sin(angle) / APP_TO_REGULAR_Y
                });
            }),
            // Labels, such as a city's name, are placed as the code is (see getTileCodeLabel).
            tileLabels: (tileType.labels ?? []).map(label => {

                const angle = (label.angle + 60 * turns) * Math.PI / 180;

                return Object.assign({}, label, {
                    x: label.distance * Math.cos(angle) * WIDTH_SCALE,
                    y: label.distance * Math.sin(angle),
                    rotation: (label.rotation ?? 0) + 60 * turns
                });
            }),
            // Value circles are placed in the app's units (see drawValueCircles).
            valueCircles: (tileType.values ?? []).map(value => {

                const angle = (value.angle + 60 * turns) * Math.PI / 180;
                const style = TILE_VALUE_STYLES[tileType.colour] ?? TILE_VALUE_STYLES.Green;

                return {
                    value: value.value,
                    colour: style.colour,
                    size: style.size,
                    x: value.distance * Math.cos(angle),
                    y: value.distance * Math.sin(angle) / APP_TO_REGULAR_Y
                };
            }),
            codeLabel: getTileCodeLabel(tileType, turns)
        };
    };

    // The tile tray's tabs, one for each colour of tile, holding the tiles of that colour.
    const TILE_TRAY_TABS = ["Yellow", "Green", "Russet"];

    /**
     * Creates the tile tray, shown in a popup window (isPopup): a tabbed module with a tab for
     * each colour of tile, holding the tiles of that colour that aren't on the board, each where
     * it's been put in the tab.  Each tab is one of the tray's slots for the tiles it contains
     * (containerSlot, its colour).
     */
    const createTileTray = (_tabularData, visualisation) => {

        // The tray's popup window's content, which is the tray's visualisation's element.
        visualisation.element?.classList.add("board-game-1825-tile-tray-popup");

        const tray = document.createElement("div");
        tray.classList.add("board-game-1825-tile-tray");

        const tabIdPrefix = Ren.TextUtils.cleanForCssClassName(visualisation.visualisationId ?? "board-game-1825-tiles");

        const { element: tabbedModule } = Ren.CreateTabbedModule(null, {
            tabs: TILE_TRAY_TABS.map(colour => ({
                tabId: tabIdPrefix + "-" + colour.toLowerCase(),
                headerHtml: "<h2>" + colour + "</h2>",
                contentHtml: "",
                tabContentGuid: Ren.RandomUtils.generateRandomClassName("tab-content")
            }))
        });

        tabbedModule.classList.add("board-game-1825-tile-tray__tabs");
        tray.appendChild(tabbedModule);

        const contents = tabbedModule.querySelectorAll(":scope > .ren-tabbed-module__tab > .ren-tabbed-module__tab-content");
        const headers = tabbedModule.querySelectorAll(":scope > .ren-tabbed-module__tab > .ren-tabbed-module__tab-header");

        TILE_TRAY_TABS.forEach((colour, index) => {

            // Each tab's header in its tiles' colour.
            headers[index]?.classList.add("board-game-1825-tile-tray__tab-header");
            headers[index]?.style.setProperty("--tile-tray-tab-colour", HEX_COLOURS[colour]);

            contents[index].classList.add("board-game-1825-tile-tray__tiles", "board-game-1825-tile-tray__tiles--" + colour.toLowerCase());

            Ren.VisualisationContainers.registerChildrenElement(visualisation, contents[index], colour);
        });

        tray.addEventListener("mousedown", event => dragTrayWindow(tray, event));

        return {
            element: tray
        };
    };

    /**
     * Moves the tile tray's popup window, from a press of the main mouse button on the tray's
     * background (not on a tile, a tab's header or a scrollbar).
     */
    const dragTrayWindow = (tray, event) => {

        if (event.button !== 0) return;

        const target = event.target;
        const isBackground = target === tray ||
            target.classList.contains("board-game-1825-tile-tray__tabs") ||
            target.classList.contains("board-game-1825-tile-tray__tiles");

        if (!isBackground) return;

        // Not on a scrollbar of a tab's tiles, which is outside its client area.
        if (event.offsetX > target.clientWidth || event.offsetY > target.clientHeight) return;

        dragPopupWindow(tray, event);
    };

    /**
     * Moves the popup window the given element is in, from a press of the mouse on the element, by
     * handing the press to the window's title bar, so that Ren drags, places and saves it as it
     * does from there.
     */
    const dragPopupWindow = (element, event) => {

        const dragHandle = element.closest(".ren-report-popup-window")
            ?.querySelector(":scope > .ren-report-popup-window__title-bar .ren-report-popup-window__title-bar-drag-handle");

        if (!dragHandle) return;

        event.preventDefault();

        dragHandle.dispatchEvent(new MouseEvent("mousedown", {
            bubbles: true,
            cancelable: true,
            view: window,
            button: 0,
            buttons: 1,
            clientX: event.clientX,
            clientY: event.clientY,
            screenX: event.screenX,
            screenY: event.screenY
        }));
    };

    /**
     * Gets a value indicating whether the tile is on the board, at a column and row of it, rather
     * than in the tile tray.
     */
    const isTileOnBoard = (visualisation) =>
        Number.isFinite(visualisation.column) && Number.isFinite(visualisation.row);

    /**
     * Positions the tile's element: on the board, over the hex at its column and row, as the
     * board's hexes are positioned, or in its tab of the tile tray, at trayX and trayY, in pixels
     * from the tab's top left.
     */
    const applyTilePosition = (visualisation) => {

        const element = visualisation.element;
        const onBoard = isTileOnBoard(visualisation);

        element.classList.toggle("board-game-1825__hex", onBoard);
        element.classList.toggle("board-game-1825__hex--draggable", onBoard);
        element.classList.toggle("board-game-1825-tile--on-board", onBoard);
        element.classList.toggle("board-game-1825-tile--in-tray", !onBoard);

        if (onBoard) {

            const centre = getHexCentre(visualisation.column, visualisation.row);

            element.style.setProperty("--hex-x", String(centre.x));
            element.style.setProperty("--hex-y", String(centre.y));
            element.style.removeProperty("--tray-x");
            element.style.removeProperty("--tray-y");
        }
        else {

            element.style.setProperty("--tray-x", String(visualisation.trayX ?? 0));
            element.style.setProperty("--tray-y", String(visualisation.trayY ?? 0));
            element.style.removeProperty("--hex-x");
            element.style.removeProperty("--hex-y");
        }
    };

    /**
     * Draws the tile, turned by its rotation, in the given element, or else its own element's
     * drawing.  A tile of no known type is a plain grey hex.
     */
    const drawTile = (visualisation, drawing = visualisation.element.querySelector(".board-game-1825-tile__drawing")) => {

        const tileType = getTileType(visualisation.tileCode);

        if (!drawing) return;

        drawing.replaceChildren(createHexDrawing(tileType
            ? getTileHex(tileType, visualisation.rotation)
            : { colour: "Grey" }));
    };

    /**
     * Gets the board hex, other than a cell of sea, whose centre is nearest the given point on the
     * screen, if the point is over it, with the board the hex is on; or null for none.
     */
    const getBoardHexAt = (clientX, clientY) => {

        // The board only where it's uppermost, not under the tile tray's window, say.
        const boardElement = document.elementFromPoint(clientX, clientY)?.closest(".board-game-1825");

        if (!boardElement || !boardsByElement.has(boardElement)) return null;

        const board = boardsByElement.get(boardElement);
        const hexesRect = boardElement.querySelector(".board-game-1825__hexes").getBoundingClientRect();
        const edges = getBoardEdges(board);

        // The point, in the board's units.
        const x = edges.left + (clientX - hexesRect.left) / hexesRect.width * (edges.right - edges.left);
        const y = edges.top + (clientY - hexesRect.top) / hexesRect.height * (edges.bottom - edges.top);

        let nearest = null;
        let nearestDistance = Infinity;

        for (const hex of Ren.VisualisationContainers.getChildren(board)) {

            if (hex.visualisationTypeName !== "BoardGame1825Hex" || hex.colour === "Sea") continue;

            const centre = getHexCentre(hex.column, hex.row);
            const distance = Math.hypot(x - centre.x, y - centre.y);

            if (distance < nearestDistance) {

                nearest = hex;
                nearestDistance = distance;
            }
        }

        // Within the hex: the circle inside it reaches to the middles of its sides.
        if (!nearest || nearestDistance > HEX_WIDTH / 2) return null;

        return { board, hex: nearest };
    };

    /**
     * Gets the tile tray tab under the given point on the screen, with the tray, or null for none.
     */
    const getTrayTabAt = (clientX, clientY) => {

        const tiles = document.elementFromPoint(clientX, clientY)?.closest(".board-game-1825-tile-tray__tiles");

        if (!tiles) return null;

        const tray = Ren.VisualisationContainers.getVisualisationById(
            tiles.getAttribute(Ren.VisualisationContainers.CHILDREN_ATTRIBUTE_NAME)
        );

        return tray ? { tray, tiles } : null;
    };

    /**
     * Puts the tile in the given container, its slot (if it has slots) and its place in it, on
     * top of the others there, and saves it.
     */
    const moveTile = (visualisation, container, slot, place) => {

        for (const key of ["column", "row", "trayX", "trayY", "containerSlot"]) {
            delete visualisation[key];
        }

        Object.assign(visualisation, place);

        if (slot) visualisation.containerSlot = slot;

        visualisation.containerVisualisationId = container.visualisationId;

        const orders = Ren.VisualisationContainers.getChildren(container)
            .filter(child => child !== visualisation && Number.isFinite(child.containerOrder))
            .map(child => child.containerOrder);

        visualisation.containerOrder = Math.max(0, ...orders) + 1;

        Ren.VisualisationContainers.placeChild(visualisation);
        applyTilePosition(visualisation);

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
    };

    /**
     * Drops the tile, dragged to where its top left corner is at the given point on the screen:
     * on the board, onto the hex under its centre, or into the tile tray, at that point in the tab
     * it's dropped in, whatever its colour.  Dropped anywhere else, it stays where it was.
     */
    const dropTile = (visualisation, left, top, width, height) => {

        const centreX = left + width / 2;
        const centreY = top + height / 2;

        const boardHex = getBoardHexAt(centreX, centreY);

        if (boardHex) {

            moveTile(visualisation, boardHex.board, null, { column: boardHex.hex.column, row: boardHex.hex.row });
            return;
        }

        const trayTab = getTrayTabAt(centreX, centreY);

        if (trayTab) {

            const tilesRect = trayTab.tiles.getBoundingClientRect();

            // The tab it was dropped in, even if that isn't its colour's.
            const slot = trayTab.tiles.getAttribute(Ren.VisualisationContainers.SLOT_ATTRIBUTE_NAME);

            moveTile(visualisation, trayTab.tray, slot, {
                trayX: Math.round(left - tilesRect.left + trayTab.tiles.scrollLeft),
                trayY: Math.round(top - tilesRect.top + trayTab.tiles.scrollTop)
            });
        }
    };

    // How far, in pixels, the pointer must move with a tile pressed for it to be dragged.
    const TILE_DRAG_THRESHOLD = 4;

    /**
     * Drags the tile, from a press of the main mouse button (or a touch or pen) on it: once the
     * pointer has moved a little, a copy of it follows the pointer, over everything, while the
     * tile itself is hidden, and on release the tile is dropped where the copy is (see dropTile).
     */
    const dragTile = (visualisation, downEvent) => {

        if (downEvent.button !== 0) return;

        // Not the board's drag, nor Ren's press-and-hold to move a container's children.
        downEvent.preventDefault();
        downEvent.stopPropagation();

        const element = visualisation.element;
        const startRect = element.getBoundingClientRect();

        let copy = null;
        let left = startRect.left;
        let top = startRect.top;

        element.setPointerCapture(downEvent.pointerId);

        const onPointerMove = moveEvent => {

            const dx = moveEvent.clientX - downEvent.clientX;
            const dy = moveEvent.clientY - downEvent.clientY;

            if (!copy) {

                if (Math.hypot(dx, dy) < TILE_DRAG_THRESHOLD) return;

                copy = document.createElement("div");
                copy.classList.add("board-game-1825-tile-copy");
                copy.style.width = startRect.width + "px";
                copy.style.height = startRect.height + "px";
                // Drawn afresh rather than cloned, so its clip is its own: a clone's would be the
                // hidden tile's, which clips away everything, track and all.
                const drawing = document.createElement("div");
                drawing.classList.add("board-game-1825-hex");
                drawTile(visualisation, drawing);
                copy.appendChild(drawing);

                document.body.appendChild(copy);
                element.classList.add("board-game-1825-tile--dragged");
            }

            left = startRect.left + dx;
            top = startRect.top + dy;

            copy.style.left = left + "px";
            copy.style.top = top + "px";
        };

        const onEnd = endEvent => {

            element.removeEventListener("pointermove", onPointerMove);
            element.removeEventListener("pointerup", onEnd);
            element.removeEventListener("pointercancel", onEnd);

            if (!copy) return;

            copy.remove();
            element.classList.remove("board-game-1825-tile--dragged");

            if (endEvent.type === "pointerup") dropTile(visualisation, left, top, startRect.width, startRect.height);
        };

        element.addEventListener("pointermove", onPointerMove);
        element.addEventListener("pointerup", onEnd);
        element.addEventListener("pointercancel", onEnd);
    };

    /**
     * Turns the tile a sixth of a turn clockwise, as a right-click does, and saves it.
     */
    const rotateTile = (visualisation) => {

        visualisation.rotation = ((visualisation.rotation ?? 0) + 1) % 6;

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation, () => drawTile(visualisation));
    };

    // The tiles' elements whose dragging and turning have been set up.
    const tileElementsSetUp = new WeakSet();

    /**
     * Creates a tile: a hex of its type (tileCode), turned by its rotation, which is dragged with
     * the main mouse button, onto the board or within the tile tray, and turned a sixth of a turn
     * clockwise by a right-click, which shows no menu.  It's contained by the board, positioned
     * by the column and row of the hex it's on, or by the tile tray, in the slot of its colour,
     * at trayX and trayY (see applyTilePosition).  Its position and rotation are set on the
     * visualisation, so Ctrl+S saves them in the report's settings.
     */
    const createTile = (_tabularData, visualisation) => {

        const element = visualisation.element;

        element.classList.add("board-game-1825-tile", Ren.ContextMenuRegistry.SUPPRESSED_CLASS_NAME);

        if (!tileElementsSetUp.has(element)) {

            tileElementsSetUp.add(element);

            element.addEventListener("pointerdown", downEvent => dragTile(visualisation, downEvent));

            element.addEventListener("contextmenu", event => {

                event.preventDefault();
                rotateTile(visualisation);
            });
        }

        const tile = document.createElement("div");
        tile.classList.add("board-game-1825-hex", "board-game-1825-tile__drawing");

        applyTilePosition(visualisation);
        drawTile(visualisation, tile);

        return {
            element: tile
        };
    };

    // A private company's card, in the units it's drawn in, in the shape of the real cards, which are
    // 63mm by 41mm: where its top is, the column its price is in, up to a double line, and the middle
    // of the rest, which its name is centred on.
    const PRIVATE_COMPANY_WIDTH = 300;
    const PRIVATE_COMPANY_HEIGHT = PRIVATE_COMPANY_WIDTH * 41 / 63;
    const PRIVATE_COMPANY_TOP = 3;
    const PRIVATE_COMPANY_PRICE_X = 37;
    const PRIVATE_COMPANY_LINES_X = [72, 76];
    const PRIVATE_COMPANY_NAME_X = 186;

    const PRIVATE_COMPANY_INK = "#15151c";
    const PRIVATE_COMPANY_FONT = "Clarendon, 'Clarendon BT', 'Bookman Old Style', Rockwell, Georgia, serif";
    const PRIVATE_COMPANY_SMALL_FONT = "Verdana, Arial, sans-serif";
    const PRIVATE_COMPANY_REVENUE_FONT = "Optima, Candara, 'Gill Sans MT', sans-serif";

    // The private companies, by the code a card names its company by (companyCode), measured from
    // photos of the cards.  Each has its price and revenue, in pounds, the lines of its name, with
    // their widths and baselines, and its picture, as SVG markup in the card's units, drawn in
    // outline.  "and" is a small line of its own in the names that spell it out.
    const PRIVATE_COMPANIES = [
        {
            code: "SwanseaAndMumbles",
            name: "Swansea and Mumbles Railway",
            price: 30,
            revenue: 5,
            revenueX: 134,
            lines: [
                { text: "Swansea", y: 41, width: 166 },
                { text: "and", y: 55, isSmall: true },
                { text: "Mumbles", y: 84, width: 160 },
                { text: "Railway", y: 101, isSmall: true }
            ],
            // A horse in harness, walking to the left.
            picture: `
                <path d="M128 168 H262" stroke-width="1.8" />
                <path d="M168 145 L160 150 L161 159 L156 162 L154 149 L163 141" />
                <path d="M209 145 L204 155 L207 167 H201 L199 155 L202 146" />
                <path d="M219 127 C227 132 225 146 229 159 C223 155 222 147 220 139" fill="#15151c" />
                <path fill="#fff" d="M146 110 L149 115 C158 116 166 121 174 125 C184 128 199 121 210 123
                    C218 125 221 133 220 140 C219 147 223 150 221 156 L223 167 H216 L215 156
                    C213 150 209 148 206 145 C196 149 184 149 176 146 L176 156 L178 167 H171 L170 155
                    L167 146 C162 143 160 138 158 134 C156 130 154 129 152 128 L146 135
                    C142 137 139 134 140 130 L143 117 Z" />
                <path d="M146 110 L149 115 C158 116 166 121 174 125 C166 125 158 123 151 118 Z" fill="#15151c" />
                <circle cx="146.5" cy="120" r="0.9" fill="#15151c" />
                <path d="M141.5 125 L149 128 L150 117 M148 128 C158 125 170 125 184 127" stroke-width="0.9" />
                <path d="M167 122 C163 129 163 138 168 145" stroke-width="2.4" />
                <path d="M166 134 L246 138 M184 126 L183 148 M205 122 L207 145 M184 127 L219 128" />`
        },
        {
            code: "CromfordAndHighPeak",
            name: "Cromford and High Peak Railway",
            price: 75,
            revenue: 12,
            revenueX: 84,
            lines: [
                { text: "Cromford", y: 41, width: 206 },
                { text: "and", y: 55, isSmall: true },
                { text: "High Peak", y: 84, width: 200 },
                { text: "Railway", y: 101, isSmall: true }
            ],
            // A mill, with its chimney, and its waterwheel over a stream.
            picture: `
                <path d="M82 158 C92 153 100 156 110 153 L136 152 M196 157 L214 160 M90 161 L104 159 M112 160 L132 157 M146 159 L176 158" />
                <path d="M115 153 L118 90 H125 L128 153 Z M116.5 90 H126.5 M117.5 95 H125.5" fill="#fff" />
                <path d="M136 122 V154 H196 V122 Z" fill="#fff" />
                <path d="M133 122 L139 107 H193 L199 122 Z" fill="#fff" />
                <path d="M139 110.5 H193 M137 115 H196" stroke-width="0.6" />
                <path d="M144 128 H150 V135 H144 Z M157 128 H163 V135 H157 Z M170 128 H176 V135 H170 Z M183 128 H188 V135 H183 Z" />
                <path d="M152 154 V146 C152 140 161 140 161 146 V154 Z" fill="#15151c" />
                <circle cx="207" cy="144" r="16" fill="#fff" />
                <circle cx="207" cy="144" r="12.5" />
                <circle cx="207" cy="144" r="2" fill="#15151c" />
                <path d="M207 128 V160 M191 144 H223 M195.7 132.7 L218.3 155.3 M218.3 132.7 L195.7 155.3" stroke-width="0.9" />
                <path d="M218 158 C230 163 244 162 256 168 C268 173 276 174 288 177 M214 162 C226 168 236 170 246 176 C256 181 266 182 280 185" />
                <path d="M228 165 L240 168 M244 170 L256 174 M258 176 L272 179" stroke-width="0.8" />`
        },
        {
            code: "CanterburyAndWhitstable",
            name: "Canterbury and Whitstable Railway",
            price: 130,
            revenue: 20,
            revenueX: 124,
            lines: [
                { text: "Canterbury", y: 41, width: 212 },
                { text: "and", y: 55, isSmall: true },
                { text: "Whitstable", y: 84, width: 198 },
                { text: "Railway", y: 101, isSmall: true }
            ],
            // The locomotive Invicta, with its chimney at the left, and its tender.
            picture: `
                <path d="M114 172 H260" stroke-width="1.6" />
                <path d="M133 130 H192 V151 H133 Z" fill="#fff" />
                <path d="M124 94 H131 V148 H124 Z M122.5 94 H132.5" fill="#fff" />
                <path d="M124 148 H133 M186 130 V151 M160 130 V151 M128 152 H198 V156 H128 Z" />
                <path d="M172 130 V125 H178 V130 M183 130 C183 124 189 124 189 130" />
                <path d="M137 122 L143 118 L156 142 L150 146 Z" fill="#fff" />
                <path d="M140 120 L134 110 M134 110 L152 124 M153 144 L172 159" />
                <circle cx="144" cy="159" r="13" />
                <circle cx="144" cy="159" r="10.5" />
                <circle cx="173" cy="159" r="13" />
                <circle cx="173" cy="159" r="10.5" />
                <path d="M144 146 V172 M131 159 H157 M134.8 149.8 L153.2 168.2 M153.2 149.8 L134.8 168.2
                    M173 146 V172 M160 159 H186 M163.8 149.8 L182.2 168.2 M182.2 149.8 L163.8 168.2" stroke-width="0.7" />
                <path d="M144 163 H173" stroke-width="2" />
                <path d="M198 154 H204 M192 156 V164 H199 V156" />
                <path d="M204 141 H257 V157 H204 Z M232 141 V133 H257 V141 M235 136 H254" fill="#fff" />
                <circle cx="243" cy="162" r="10" fill="#fff" />
                <circle cx="243" cy="162" r="7.5" />
                <circle cx="243" cy="162" r="1.5" fill="#15151c" />
                <circle cx="215" cy="162" r="10" fill="#fff" />
                <circle cx="215" cy="162" r="7.5" />
                <circle cx="215" cy="162" r="1.5" fill="#15151c" />`
        },
        {
            code: "LiverpoolAndManchester",
            name: "Liverpool & Manchester Railway",
            price: 210,
            revenue: 30,
            revenueX: 130,
            lines: [
                { text: "Liverpool &", y: 42, width: 200 },
                { text: "Manchester", y: 77, width: 198 },
                { text: "Railway", y: 95, isSmall: true }
            ],
            // The locomotive Rocket, with its chimney at the left, and its tender, with its barrel.
            picture: `
                <path d="M120 171 H264" stroke-width="1.6" />
                <path d="M141 123 H181 V142 H141 Z" fill="#fff" />
                <path d="M130 90 H135 V124 L142 128 V144 H130 Z" fill="#fff" />
                <path d="M128 90 L126.5 84 L130 87 L132.5 83 L135 87 L138.5 84 L137 90 Z" fill="#fff" />
                <path d="M134 108 L146 123 M151 123 V142 M171 123 V142" stroke-width="0.8" />
                <path d="M155 123 V117 H160 V123 M165 123 C165 117 171 117 171 123" />
                <path d="M181 120 H193 V151 H181 Z" fill="#fff" />
                <path d="M132 146 H196 V150 H132 Z" fill="#fff" />
                <circle cx="147" cy="155" r="16" />
                <circle cx="147" cy="155" r="13.5" />
                <path d="M147 139 V171 M131 155 H163 M135.7 143.7 L158.3 166.3 M158.3 143.7 L135.7 166.3" stroke-width="0.7" />
                <circle cx="147" cy="155" r="2" fill="#15151c" />
                <path d="M190 117 L195 124 L178 136 L173 129 Z" fill="#fff" />
                <path d="M175.5 132.5 L150 152" stroke-width="2" />
                <circle cx="187" cy="163" r="8" fill="#fff" />
                <circle cx="187" cy="163" r="5.5" />
                <path d="M196 149 H204" />
                <path d="M204 142 H256 V153 H204 Z M221 142 V153 M239 142 V153" fill="#fff" />
                <circle cx="230" cy="130" r="12" fill="#fff" />
                <circle cx="230" cy="130" r="9" />
                <circle cx="216" cy="162" r="9" fill="#fff" />
                <circle cx="216" cy="162" r="6.5" />
                <circle cx="216" cy="162" r="1.5" fill="#15151c" />
                <circle cx="244" cy="162" r="9" fill="#fff" />
                <circle cx="244" cy="162" r="6.5" />
                <circle cx="244" cy="162" r="1.5" fill="#15151c" />`
        }
    ];

    // The cards, such as the private companies' and share certificates, by their elements: each one's
    // visualisation, and its shape, as its width over its height, for its resized window.
    const cardsByElement = new WeakMap();

    // The narrowest, in pixels, a card's window can be resized to.
    const CARD_MIN_WINDOW_WIDTH = 60;

    /**
     * Keeps a card's popup window in the card's shape as it's resized, which Ren reports each step
     * of: dragging a side sets the height from the width, dragging the top or bottom the width from
     * the height, and dragging the corner both, from whichever is larger for the shape.  Setting
     * them through the popup saves them too.  Other windows are ignored.
     */
    const keepCardShape = (popupWindow, resizeType) => {

        const { visualisation, ratio } = cardsByElement.get(popupWindow.querySelector(".board-game-1825-card")) ?? {};
        const popup = visualisation?.popup;

        if (!popup) return;

        // The window's borders, if it has any, which aren't part of the card.
        const borderX = popupWindow.offsetWidth - popupWindow.clientWidth;
        const borderY = popupWindow.offsetHeight - popupWindow.clientHeight;

        // Its layout size, not its size on the screen, which its zoom would scale.
        const widthFromWidth = popupWindow.offsetWidth - borderX;
        const widthFromHeight = (popupWindow.offsetHeight - borderY) * ratio;

        const width = Math.max(
            CARD_MIN_WINDOW_WIDTH,
            resizeType === "width" ? widthFromWidth
                : resizeType === "height" ? widthFromHeight
                : Math.max(widthFromWidth, widthFromHeight)
        );

        popup.setWidth(width + borderX);
        popup.setHeight(width / ratio + borderY);
    };

    Ren.Messages.Events.popupManuallyResized.handle(keepCardShape);

    /**
     * Creates a blank card, and the SVG it's drawn in, of the given width and height, in the card's
     * units, from its top, if that isn't 0.  It's shown in a popup window (isPopup), which it fills
     * the width of, is dragged by, and keeps in its shape.  The label describes it to screen readers.
     */
    const createCard = (visualisation, { width, height, top = 0, cssClass, label }) => {

        // The card's popup window's content, which is the card's visualisation's element.
        visualisation.element?.classList.add("board-game-1825-card-popup");

        const card = document.createElement("div");
        card.classList.add("board-game-1825-card", cssClass);
        cardsByElement.set(card, { visualisation, ratio: width / height });

        const svg = createSvgElement("svg", {
            viewBox: "0 " + top + " " + width + " " + height,
            class: "board-game-1825-card__drawing",
            role: "img",
            "aria-label": label
        });

        card.appendChild(svg);

        card.addEventListener("mousedown", event => {

            if (event.button === 0) dragPopupWindow(card, event);
        });

        return { card, svg };
    };

    /**
     * Creates a private company's card, for the company with its companyCode, shown in a popup
     * window of its own (see createCard): its price, at the left of a double line, and its name,
     * picture and revenue at the right.  A card of no known company is blank.
     */
    const createPrivateCompany = (_tabularData, visualisation) => {

        const company = PRIVATE_COMPANIES.find(candidate => candidate.code === visualisation.companyCode);

        const { card, svg } = createCard(visualisation, {
            width: PRIVATE_COMPANY_WIDTH,
            height: PRIVATE_COMPANY_HEIGHT,
            top: PRIVATE_COMPANY_TOP,
            cssClass: "board-game-1825-private-company",
            label: company
                ? company.name + ", price \u00a3" + company.price + ", revenue \u00a3" + company.revenue
                : "Private company"
        });

        if (!company) return { element: card };

        const addLabel = (text, x, y, attributes) => {

            const label = createSvgElement("text", Object.assign({
                x,
                y,
                fill: PRIVATE_COMPANY_INK,
                "font-family": PRIVATE_COMPANY_FONT,
                "font-weight": "bold",
                "text-anchor": "middle"
            }, attributes));

            // Lining figures, as some serifs, such as Georgia, have numbers that drop below the line.
            label.style.fontVariantNumeric = "lining-nums";
            label.textContent = text;
            svg.appendChild(label);
        };

        for (const x of PRIVATE_COMPANY_LINES_X) {

            svg.appendChild(createSvgElement("line", {
                x1: x,
                y1: PRIVATE_COMPANY_TOP,
                x2: x,
                y2: PRIVATE_COMPANY_TOP + PRIVATE_COMPANY_HEIGHT,
                stroke: PRIVATE_COMPANY_INK,
                "stroke-width": 1.5
            }));
        }

        addLabel("\u00a3", PRIVATE_COMPANY_PRICE_X, 156, { "font-size": 29 });
        addLabel(String(company.price), PRIVATE_COMPANY_PRICE_X, 187, { "font-size": 28 });

        for (const line of company.lines) {

            addLabel(line.text, PRIVATE_COMPANY_NAME_X, line.y, line.isSmall
                ? { "font-family": PRIVATE_COMPANY_SMALL_FONT, "font-size": 10.5, "letter-spacing": 1.2 }
                // Stretched to its width on the card, whichever font it's in.
                : { "font-size": 32, textLength: line.width, lengthAdjust: "spacingAndGlyphs" });
        }

        const picture = createSvgElement("g", {
            fill: "none",
            stroke: PRIVATE_COMPANY_INK,
            "stroke-width": 1.2,
            "stroke-linecap": "round",
            "stroke-linejoin": "round"
        });

        picture.innerHTML = company.picture;
        svg.appendChild(picture);

        addLabel("REVENUE", company.revenueX, 189, {
            "font-family": PRIVATE_COMPANY_REVENUE_FONT,
            "font-size": 14.5,
            "font-weight": "normal",
            "text-anchor": "start",
            textLength: 76,
            lengthAdjust: "spacingAndGlyphs"
        });

        addLabel("\u00a3 " + company.revenue, company.revenueX + 94, 189, { "font-size": 18, "text-anchor": "start" });

        return {
            element: card
        };
    };

    // A share certificate, in the units it's drawn in, five to a millimetre of the real ones, which
    // are 64mm by 41mm.  Its band is down its left, and the rest is measured from photos of them.
    const SHARE_CERTIFICATE_WIDTH = 320;
    const SHARE_CERTIFICATE_HEIGHT = 205;
    const SHARE_CERTIFICATE_SHARES_X = 82;
    const SHARE_CERTIFICATE_PRICE_RIGHT = 303;
    const SHARE_CERTIFICATE_BOTTOM_BASELINE = 190;
    const SHARE_CERTIFICATE_FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

    // The railway companies, by their initials, which a certificate names its company by
    // (companyCode): the price of one share, in pounds, the colours of the text and of the stripes
    // of the band, each from one x to another, where the text is centred, the width of the initials
    // and their baseline, and the lines of the name, with their widths and baselines.
    const SHARE_COMPANIES = [
        {
            code: "LNWR",
            price: 100,
            colour: "#b8254f",
            stripes: [
                { from: 0, to: 64, colour: "#16121a" },
                { from: 48.5, to: 52.5, colour: "#b8254f" },
                { from: 56, to: 59.5, colour: "#fff" }
            ],
            numberX: 30,
            centreX: 198,
            initialsWidth: 178,
            initialsY: 68,
            lines: [
                { text: "London & North Western", y: 94, width: 206 },
                { text: "Railway Company", y: 117, width: 143 }
            ]
        },
        {
            code: "GWR",
            price: 90,
            colour: "#12553a",
            stripes: [{ from: 0, to: 48 }, { from: 53, to: 65 }],
            numberX: 30,
            centreX: 197,
            initialsWidth: 162,
            initialsY: 70,
            lines: [{ text: "Great Western Railway Co.", y: 96, width: 216 }]
        },
        {
            code: "GER",
            price: 76,
            colour: "#3556c9",
            stripes: [{ from: 0, to: 57 }, { from: 60.5, to: 64 }],
            numberX: 38,
            centreX: 196,
            initialsWidth: 131,
            initialsY: 67,
            lines: [{ text: "Great Eastern Railway Co.", y: 95, width: 211 }]
        },
        {
            code: "LSWR",
            price: 76,
            colour: "#0d8f2f",
            stripes: [{ from: 0, to: 51.5 }, { from: 55, to: 70 }],
            numberX: 29,
            centreX: 188,
            initialsWidth: 184,
            initialsY: 64,
            lines: [
                { text: "London & South Western", y: 85, width: 206 },
                { text: "Railway Company", y: 108, width: 143 }
            ]
        },
        {
            code: "SECR",
            price: 71,
            colour: "#12836e",
            stripes: [{ from: 0, to: 43 }, { from: 62, to: 69 }],
            numberX: 25,
            centreX: 201,
            initialsWidth: 189,
            initialsY: 65,
            lines: [
                { text: "South Eastern & Chatham", y: 91, width: 216 },
                { text: "Railway", y: 113, width: 61 }
            ]
        },
        {
            code: "LBSC",
            price: 67,
            colour: "#b9622a",
            stripes: [{ from: 0, to: 62 }, { from: 65, to: 68.5 }],
            numberX: 36,
            centreX: 194,
            initialsWidth: 159,
            initialsY: 64,
            lines: [
                { text: "London Brighton & South", y: 91, width: 212 },
                { text: "Coast Railway Company", y: 112, width: 195 }
            ]
        }
    ];

    /**
     * Creates a share certificate, of the company with its companyCode, shown in a popup window of
     * its own (see createCard): the company's band, initials and name, and the certificate's price.
     * A certificate is of one share, or, if it's the director's (isDirector), of two, with a 2 on
     * its band.  One of no known company is blank.
     */
    const createShareCertificate = (_tabularData, visualisation) => {

        const company = SHARE_COMPANIES.find(candidate => candidate.code === visualisation.companyCode);
        const isDirector = visualisation.isDirector === true;
        const price = company ? company.price * (isDirector ? 2 : 1) : 0;

        const { card, svg } = createCard(visualisation, {
            width: SHARE_CERTIFICATE_WIDTH,
            height: SHARE_CERTIFICATE_HEIGHT,
            cssClass: "board-game-1825-share-certificate",
            label: company
                ? company.code + (isDirector ? " director's certificate, 2 shares" : ", 1 share") + ", \u00a3" + price
                : "Share certificate"
        });

        if (!company) return { element: card };

        // Text of medium weight, between Arial's normal and bold, has an outline to thicken it.
        const addLabel = (text, x, y, size, attributes) => {

            const label = createSvgElement("text", Object.assign({
                x,
                y,
                fill: company.colour,
                stroke: company.colour,
                "stroke-width": 0.4,
                "font-family": SHARE_CERTIFICATE_FONT,
                "font-size": size,
                "text-anchor": "middle",
                lengthAdjust: attributes?.textLength ? "spacingAndGlyphs" : undefined
            }, attributes));

            label.textContent = text;
            svg.appendChild(label);
        };

        for (const stripe of company.stripes) {

            svg.appendChild(createSvgElement("rect", {
                x: stripe.from,
                y: 0,
                width: stripe.to - stripe.from,
                height: SHARE_CERTIFICATE_HEIGHT,
                fill: stripe.colour ?? company.colour
            }));
        }

        // The initials, each centred on an x of its own, evenly spaced.  The first and last are
        // about half a letter in from the ends of the initials' width.
        const letterWidth = 30;
        const firstX = company.centreX - (company.initialsWidth - letterWidth) / 2;
        const spacing = (company.initialsWidth - letterWidth) / (company.code.length - 1);
        const initialsX = [...company.code].map((_letter, index) => firstX + spacing * index).join(" ");

        addLabel(company.code, initialsX, company.initialsY, 42, { "stroke-width": 1.4 });

        for (const line of company.lines) {

            addLabel(line.text, company.centreX, line.y, 16.5, { textLength: line.width });
        }

        if (isDirector) {

            addLabel("DIRECTOR", company.centreX, company.lines.length > 1 ? 141 : 126, 21, { textLength: 108 });
            addLabel("2", company.numberX, SHARE_CERTIFICATE_BOTTOM_BASELINE - 1, 40, { fill: "#fff", stroke: "#fff", "stroke-width": 0.8 });
        }

        addLabel(
            isDirector ? "SHARES" : "1 SHARE",
            SHARE_CERTIFICATE_SHARES_X,
            SHARE_CERTIFICATE_BOTTOM_BASELINE,
            20,
            { "text-anchor": "start", textLength: isDirector ? 85 : 95 }
        );

        const priceText = "\u00a3" + price;

        addLabel(priceText, SHARE_CERTIFICATE_PRICE_RIGHT, SHARE_CERTIFICATE_BOTTOM_BASELINE, 38, {
            "font-weight": "bold",
            "text-anchor": "end",
            textLength: priceText.length > 3 ? 104 : 81
        });

        return {
            element: card
        };
    };

    // The page opens in edit mode, once Ren has put its Edit switch in the report's header, which
    // it does as the page loads, before this, as Ren's handler was added first.
    Ren.Messages.Events.pageLoaded.handle(() => {

        if (!Ren.ReportEditModeModule.getIsEditMode()) Ren.ReportEditModeModule.toggleEditMode();
    });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825TileTray",
            tagName: "ren-board-game-1825-tile-tray",
            renderImmediately: true,
            availableOptions: {},
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createTileTray
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825Tile",
            tagName: "ren-board-game-1825-tile",
            renderImmediately: true,
            availableOptions: {
                tileCode: "String",
                rotation: "Number",
                column: "Number",
                row: "Number",
                trayX: "Number",
                trayY: "Number"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createTile
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825PrivateCompany",
            tagName: "ren-board-game-1825-private-company",
            renderImmediately: true,
            availableOptions: {
                companyCode: "String"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createPrivateCompany
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825ShareCertificate",
            tagName: "ren-board-game-1825-share-certificate",
            renderImmediately: true,
            availableOptions: {
                companyCode: "String",
                isDirector: "Boolean"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createShareCertificate
        },
        { selfClosing: true });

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
