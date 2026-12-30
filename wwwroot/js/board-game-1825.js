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
 *   Russet), holding the tiles that aren't on the board, and one for the share price index.
 * - BoardGame1825SharePriceIndex, the share price index, contained by the tile tray.
 * - BoardGame1825TokenTray, a popup window holding the companies' tokens that aren't in use.
 * - BoardGame1825Token, one token, of one of the companies in SHARE_COMPANIES, which is dragged
 *   from the token tray onto a station on the board, or the share price index.  It's contained by
 *   whichever it's on.
 * - BoardGame1825Tile, one tile, of a type in TILE_TYPES, which is dragged from the tray onto a
 *   hex on the board, and turned by right-clicking it.  It's contained by the tray or the board.
 * - BoardGame1825PrivateCompany, the card of one of the private companies in PRIVATE_COMPANIES, in
 *   a popup window of its own.
 * - BoardGame1825ShareCertificate, a share certificate of one of the railway companies in
 *   SHARE_COMPANIES, its director's or an ordinary one, also in a popup window of its own.
 * - BoardGame1825TrainCard, the card of one of the trains in TRAINS, also in a popup window of its
 *   own.
 * - BoardGame1825Bank, the bank's money and company credits, which are shown going down as it pays
 *   (the moneyShown message), and up as payments reach it (moneyReceived).
 * - BoardGame1825PaymentAnimation, which is hidden until money is transferred, by anyone to anyone
 *   (the moneySent message), when it shows the amount going from one to the other, and then sends
 *   moneyReceived.
 * - BoardGame1825GameState, the stage the game is at, whose turn it is, and what can be done now,
 *   in a popup window.  It isn't the game status diagram, which is only printing.
 * - BoardGame1825PassButton, the button a player passes with, in a popup window that's shown only
 *   while shares are being dealt in (the gameStateChanged message), which sends turnPassed, or,
 *   once all the players have passed in a row, the allPlayersPassed event.
 * - BoardGame1825CompanyTurn, whose turn it is to operate, of the companies, and which part of the
 *   turn it's at, with the buttons that go on to the next (companyTurnPartFinished), in a popup
 *   window in the pass button's place, that's shown only while companies are operating.  While it's
 *   to run its trains, it has them too, with what each earns, and their routes are chosen by
 *   clicking stations on the board, which shows them (the trainRoutesChanged message, see
 *   routePlan).
 * - BoardGame1825Players, a popup window with a panel for each player, which the cards they hold
 *   are laid out over, by the cards' playerNumber and ownerCompanyCode, and which contains the
 *   tokens given to companies' directors (see arrangePlayers).  It also has the companies that have
 *   been formed, with their company credits (companies), which are shown with their directors'.
 *
 * Hexes have their points at the top and bottom, and odd rows sit half a hex to the left of even
 * ones.  The hexes' contents are positioned as in the 1825_01 app's XML layouts, in its pixels,
 * which these drawings scale to regular hexes.
 */
(() => {

    // The game's own messages on Ren's message bus.  Money has been sent, as a transfer says (see
    // transferMoney), then the amount covers where it's from, so what the payer has left is to be
    // shown, and then, once it's been shown getting there, the payee is to have it.  The bank is
    // also to give out an amount, for the players' starting money.  A player is also to have the
    // Priority Deal, and a player's state is to be updated with the given changes, such as {
    // isTheirTurn: true }.  The game state has changed, to the one given, and the player whose turn
    // it is has passed, or has bought a card and paid for it.  A part of the operating company's
    // turn has finished, and the next is as given, or null if that's the end of the turn.  The
    // routes its trains are to run on have changed, to those of the given plan, or null for none
    // (see routePlan), or the trains have been run on them, and have earned the given amount.
    const GAME_MESSAGES = {
        moneySent: Ren.MessageBus.createMessageType(["transfer"]),
        moneyShown: Ren.MessageBus.createMessageType(["transfer"]),
        moneyReceived: Ren.MessageBus.createMessageType(["transfer"]),
        bankMoneyGiven: Ren.MessageBus.createMessageType(["amount"]),
        setPriorityDeal: Ren.MessageBus.createMessageType(["playerNumber"]),
        updatePlayer: Ren.MessageBus.createMessageType(["playerNumber", "changes"]),
        gameStateChanged: Ren.MessageBus.createMessageType(["gameState"]),
        turnPassed: Ren.MessageBus.createMessageType([]),
        cardBought: Ren.MessageBus.createMessageType(["playerNumber"]),
        companyTurnPartFinished: Ren.MessageBus.createMessageType(["turnPart", "nextTurnPart"]),
        trainRoutesChanged: Ren.MessageBus.createMessageType(["plan"]),
        trainsRun: Ren.MessageBus.createMessageType(["earnings"])
    };

    Object.assign(Ren.Messages.Requests, GAME_MESSAGES);
    Ren.MessageBus.populateMessageNames(GAME_MESSAGES);

    // The game's own events: all the players have passed, one after another, in share dealing.
    const GAME_EVENTS = {
        allPlayersPassed: Ren.MessageBus.createMessageType([])
    };

    Object.assign(Ren.Messages.Events, GAME_EVENTS);
    Ren.MessageBus.populateMessageNames(GAME_EVENTS);

    const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

    // A hex's size, in the board's units: a regular hex as wide as the app's, widened very slightly
    // (WIDTH_SCALE).  Everything across a hex is widened with it, but circles and text keep their
    // shape.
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

    // The share price index, and its tab in the tile tray.
    const SPI_COLOUR = "#001490";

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
     * Replaces an element's children with those listed.  The list may be long, so it isn't spread
     * into a call to the element's own replaceChildren.
     */
    const replaceChildren = (element, children) => {

        const fragment = document.createDocumentFragment();

        for (const child of children) {
            fragment.appendChild(child);
        }

        element.replaceChildren(fragment);
    };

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

            if (value !== undefined && value !== null) {
                element.setAttribute(attribute, String(value));
            }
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

            return {
                x: r * Math.cos(theta) * WIDTH_SCALE,
                y: r * Math.sin(theta) * APP_TO_REGULAR_Y
            };
        }

        if (station.x !== undefined) {

            const r = station.radius;

            if (r === undefined) {
                return { x: station.x * WIDTH_SCALE, y: station.y * APP_TO_REGULAR_Y };
            }

            const theta = Math.atan2(station.y, station.x);

            return {
                x: r * Math.cos(theta) * WIDTH_SCALE,
                y: r * Math.sin(theta) * APP_TO_REGULAR_Y
            };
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

        return {
            centre: { x: corner1.x + corner2.x, y: corner1.y + corner2.y },
            radius: 1.5 * SIDE_LENGTH
        };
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
                point: {
                    x: start.x + (end.x - start.x) * fraction,
                    y: start.y + (end.y - start.y) * fraction
                },
                across: { x: -(end.y - start.y) / length, y: (end.x - start.x) / length }
            };
        }

        // Worked out on the regular hex, where the arc is a circle's, the short way round it.
        const angleTo = point =>
            Math.atan2(point.y - arc.centre.y, (point.x - arc.centre.x) / WIDTH_SCALE);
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
     * Gets the SVG path of track from one side of the hex to another. Track leaves each side square
     * on, at its middle: straight across to the opposite side, and otherwise as an arc about the
     * point where the lines of the two sides meet - a corner of the hex for a tight curve between
     * neighbouring sides, and for a gentle one, a point outside the hex beyond the side between
     * them.
     */
    const getSideToSidePath = (startSide, endSide) => {

        const start = SIDE_MIDDLES[startSide];
        const end = SIDE_MIDDLES[endSide];
        const move = "M " + start.x + " " + start.y;

        const arc = getSideToSideArc(startSide, endSide);

        if (!arc) return move + " L " + end.x + " " + end.y;

        const { centre, radius } = arc;

        // Sweeps the way that keeps the arc inside the hex.
        const cross = (start.x - centre.x) * (end.y - centre.y) -
            (start.y - centre.y) * (end.x - centre.x);
        const sweep = cross > 0 ? 1 : 0;

        return move + " A " + radius * WIDTH_SCALE + " " + radius + " 0 0 " + sweep + " " + end.x +
            " " + end.y;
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

        return move + " A " + radius + " " + radius + " 0 0 " + sweep + " " + point.x + " " +
            point.y;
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
            point: {
                x: centre.x + radius * Math.cos(angle),
                y: centre.y + radius * Math.sin(angle)
            },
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
     * track, the direction square to it there and the fraction of the way along it that is, or null
     * if they don't cross.  Track that shares an end with the bridging track, such as a side or a
     * station, runs beside it from there rather than under it, so isn't crossed.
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

        return Object.assign(
            getJoinPoint(hex, overJoin, nearestFraction),
            { fraction: nearestFraction });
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

            group.appendChild(createSvgElement(
                "path",
                {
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

                group.appendChild(createSvgElement(
                    "path",
                    {
                        d: path,
                        stroke: "#fff",
                        "stroke-width": TRACK_EDGING_WIDTH
                    }));
            }
        }

        for (const { path } of tracks) {

            group.appendChild(createSvgElement(
                "path",
                {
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

                group.appendChild(createSvgElement(
                    "path",
                    {
                        d: over.path,
                        pathLength: 1,
                        stroke: HEX_COLOURS[hex.colour] ?? HEX_COLOURS.Buff,
                        "stroke-width": TRACK_WIDTH + 2 * BRIDGE_GAP,
                        "stroke-dasharray": (to - from) + " 2",
                        "stroke-dashoffset": -from
                    }));
            }

            drawTrackPaths(group, hex, [over]);

            for (const crossing of crossings) {
                drawBridgeBrackets(group, crossing);
            }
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

            svg.appendChild(createSvgElement(
                "line",
                {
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
        const across = {
            x: -(second.y - first.y) / length * radius,
            y: (second.x - first.x) / length * radius
        };
        const point = (centre, side) => (centre.x + across.x * side) + " " +
            (centre.y + across.y * side);
        const circle = (centre, attributes) => createSvgElement(
            "circle",
            Object.assign({ cx: centre.x, cy: centre.y, r: radius }, attributes));

        svg.appendChild(createSvgElement(
            "path",
            {
                d: "M " + point(first, -1) + " L " + point(second, -1) + " L " + point(second, 1) +
                    " L " + point(first, 1) + " Z",
                fill: "#fff"
            }));

        svg.appendChild(circle(first, { fill: "#fff" }));
        svg.appendChild(circle(second, { fill: "#fff" }));

        for (const side of [-1, 1]) {

            svg.appendChild(createSvgElement(
                "path",
                {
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

                svg.appendChild(
                    createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 8, fill: "#fff" }));
                svg.appendChild(
                    createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 6, fill: "#000" }));
            }
            else if (station.isTown) {

                // A town on a tile: a small white circle in a thick black ring, edged in white.
                svg.appendChild(
                    createSvgElement("circle", { cx: centre.x, cy: centre.y, r: 8, fill: "#fff" }));
                svg.appendChild(createSvgElement(
                    "circle",
                    {
                        cx: centre.x,
                        cy: centre.y,
                        r: 6.7,
                        fill: "#000"
                    }));
                svg.appendChild(createSvgElement(
                    "circle",
                    {
                        cx: centre.x,
                        cy: centre.y,
                        r: 4.2,
                        fill: "#fff"
                    }));
            }
            else if (station.hollow) {

                svg.appendChild(createSvgElement(
                    "circle",
                    {
                        cx: centre.x,
                        cy: centre.y,
                        r: size / 2 - 1,
                        fill: "none",
                        stroke: "#000",
                        "stroke-width": 2
                    }));
            }
            else {

                svg.appendChild(createSvgElement(
                    "circle",
                    {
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
            const station = (hex.largeStations ?? [])
                .find(candidate => candidate.id === join.endStation);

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
            const point = (r, a) => (centre.x + r * Math.cos(a)) + " " +
                (centre.y + r * Math.sin(a));

            svg.appendChild(createSvgElement(
                "path",
                {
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

        const element = createSvgElement(
            "text",
            Object.assign(
                {
                    x,
                    y,
                    "dominant-baseline": "text-before-edge"
                },
                attributes));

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

            svg.appendChild(createSvgElement(
                "circle",
                {
                    cx: x,
                    cy: y,
                    r: 5.5,
                    fill: "none",
                    stroke: "#000",
                    "stroke-width": 1
                }));
            svg.appendChild(createSvgElement("circle", { cx: x, cy: y, r: 3.5, fill: "#000" }));

            addText(
                svg,
                town.name,
                town.nameX * APP_SCALE_X * WIDTH_SCALE,
                town.nameY * APP_TO_REGULAR_Y,
                {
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

        const label = createSvgElement(
            "text",
            {
                x: hex.codeLabel.x,
                y: hex.codeLabel.y,
                "text-anchor": "middle",
                "dominant-baseline": "central",
                "font-family": "Arial, sans-serif",
                "font-size": TILE_CODE_FONT_SIZE,
                fill: TILE_CODE_COLOUR,
                transform: "rotate(" + hex.codeLabel.rotation + " " + hex.codeLabel.x + " " +
                    hex.codeLabel.y + ")"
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

            const element = createSvgElement(
                "text",
                {
                    x: label.x,
                    y: label.y,
                    "text-anchor": "middle",
                    "dominant-baseline": "central",
                    "font-family": label.serif
                        ? "Georgia, 'Times New Roman', serif"
                        : "Arial, sans-serif",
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

            svg.appendChild(createSvgElement(
                "circle",
                {
                    cx: x,
                    cy: y,
                    r: circle.size / 2,
                    fill: "none",
                    stroke: colour,
                    "stroke-width": 2
                }));

            const value = createSvgElement(
                "text",
                {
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
                "font-family": text.fontFamily
                    ? "'" + text.fontFamily + "', serif"
                    : "Arial, sans-serif",
                "font-style": text.fontStyle,
                "font-size": text.fontSize * 4 / 3,
                fill: (text.colour ?? "Black").toLowerCase()
            };

            const base = stations.find(station => station.startingBase === text.text);

            if (base) {

                const centre = getStationCentre(base);

                addText(
                    svg,
                    text.text,
                    centre.x,
                    centre.y,
                    Object.assign(
                        attributes,
                        {
                            "font-weight": "bold",
                            "text-anchor": "middle",
                            "dominant-baseline": "central"
                        }));
            }
            else {

                addText(
                    svg,
                    text.text,
                    text.x * APP_SCALE_X * WIDTH_SCALE,
                    text.y * APP_SCALE_Y * APP_TO_REGULAR_Y,
                    attributes);
            }
        }
    };

    const drawMountain = (svg, hex) => {

        if (!hex.mountain) return;

        const k = APP_TO_REGULAR_Y;

        svg.appendChild(createSvgElement(
            "polygon",
            {
                points: "0," + (-16 * k) + " -12," + (4 * k) + " 12," + (4 * k),
                fill: "none",
                stroke: "#fff",
                "stroke-width": 3,
                "stroke-linejoin": "round"
            }));
    };

    const drawReservedFor = (svg, hex) => {

        if (!hex.reservedFor) return;

        const text = createSvgElement(
            "text",
            {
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

        board.style.width = Number.isFinite(visualisation.boardWidth)
            ? visualisation.boardWidth + "px"
            : "";
        board.style.left = Number.isFinite(visualisation.boardLeft)
            ? visualisation.boardLeft + "px"
            : "";
        board.style.top = Number.isFinite(visualisation.boardTop)
            ? visualisation.boardTop + "px"
            : "";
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

        const onPointerMove = moveEvent =>
            onMove(moveEvent.clientX - downEvent.clientX, moveEvent.clientY - downEvent.clientY);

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

        followDrag(
            element,
            downEvent,
            (dx, dy) => {

                visualisation.boardLeft = Math.round(left + dx);
                visualisation.boardTop = Math.round(top + dy);

                applyBoardSizeAndPosition(board, visualisation);
            },
            grabbedClass);
    };

    /**
     * Lets the board be moved by dragging it anywhere, on the sea or on a hex, apart from its
     * resize handles and any hex that's draggable itself (board-game-1825__hex--draggable), such as
     * one put on the board from the box, which is moved rather than the board.  The position is
     * set on the visualisation, so Ctrl+S saves it in the report's settings.
     */
    const makeBoardMovable = (board, visualisation) => {

        board.addEventListener("pointerdown", downEvent => {

            if (downEvent.target.closest(
                ".board-game-1825__handle, .board-game-1825__hex--draggable")) {

                return;
            }

            followBoardMove(board, "board-game-1825--grabbed", downEvent, board, visualisation);
        });
    };

    /**
     * Adds invisible handles to the board's edges.  Those on its top and left edges move it when
     * dragged, as the rest of it does.  Those on its right and bottom edges and bottom-right corner
     * resize it, keeping its shape: dragging an edge sets its width (its height follows), and
     * dragging the corner scales it to the point on its diagonal nearest the pointer. Once resized,
     * the board keeps the width it's given rather than fitting its space.  The size is set on the
     * visualisation, so Ctrl+S saves it in the report's settings.
     */
    const addHandles = (board, visualisation) => {

        ["top", "left", "right", "bottom", "corner"].forEach(edge => {

            const handle = document.createElement("div");
            handle.classList.add("board-game-1825__handle", "board-game-1825__handle--" + edge);

            handle.addEventListener("pointerdown", downEvent => {

                if (edge === "top" || edge === "left") {

                    followBoardMove(
                        handle,
                        "board-game-1825__handle--grabbed",
                        downEvent,
                        board,
                        visualisation);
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

                        newWidth = width * ((width + dx) * width + (height + dy) * height) /
                            (width * width + height * height);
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
     * Gets the edges of the board, in the board's units. The board is cut at the outer sides of the
     * even rows' first and last hexes, so the odd rows' first hexes are cut in half, and at the top
     * halfway between the first row and the one before it, so slivers of that row, from the board
     * above, show.  Only the bottom has sea round it.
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

        // The trains' routes, over the hexes and tiles, and the stations they're chosen by, over
        // the tokens too, both drawn in the board's units.
        const [routes, routeStations] = ["routes", "route-stations"].map(name => createSvgElement(
            "svg",
            {
                viewBox: left + " " + top + " " + (right - left) + " " + (bottom - top),
                class: "board-game-1825__" + name
            }));

        Ren.Messages.Requests.trainRoutesChanged.handle(plan =>
            drawRoutes(routes, routeStations, plan));

        board.append(hexes, routes, routeStations);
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

        const path = areas.map(area =>
            "M " + area.map(point => point[0] + " " + point[1]).join(" L ") + " Z").join(" ");

        svg.appendChild(createSvgElement(
            "path",
            {
                d: path,
                fill: colour,
                "fill-rule": "evenodd",
                "clip-path": "url(#" + clipId + ")"
            }));
    };

    /**
     * Creates a hex, positioned on the board by its column and row. A hex coloured Sea is a cell of
     * the board's sea, not a hex: it has no fill or outline, only its areas and texts.  Any hex may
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
        visualisation.element.classList.toggle(
            "board-game-1825__hex--sea",
            visualisation.colour === "Sea");
        visualisation.element.classList.toggle(
            "board-game-1825__hex--over-neighbours",
            getJoinsHiddenByStations(visualisation).length > 0);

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

        const svg = createSvgElement(
            "svg",
            {
                viewBox: (-HEX_WIDTH / 2) + " " + (-SIDE_LENGTH) + " " + HEX_WIDTH + " " +
                    (2 * SIDE_LENGTH),
                class: "board-game-1825-hex__drawing"
            });

        const clipId = "board-game-1825-hex-clip-" + Ren.RandomUtils.generateRandomClassName("hex");
        const clipPath = createSvgElement("clipPath", { id: clipId });

        clipPath.appendChild(createSvgElement("polygon", { points: POINTS }));
        svg.appendChild(createSvgElement("defs")).appendChild(clipPath);

        const isSea = hex.colour === "Sea";

        if (!isSea) {

            svg.appendChild(createSvgElement(
                "polygon",
                {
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

            svg.appendChild(createSvgElement(
                "polygon",
                {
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
    const GAME_STATUS_FONT =
        "'Century Schoolbook', 'New Century Schoolbook', Century, Georgia, serif";

    /**
     * Creates the game status diagram: GAME STATUS over a table of a game's rounds, share dealing
     * and then railway operation's rounds 1, 2 and 3, printed in white on the sea.  It's placed on
     * the board by its top left corner (x, y), in the board's units.  A white counter on it goes to
     * the round the game is at (the gameStateChanged message), starting on share dealing. It can be
     * dragged to another, which doesn't change the game state, and stays there (counterRound, which
     * is saved with the game) until the game goes on to another round.
     */
    const createGameStatus = (_tabularData, visualisation) => {

        const x = visualisation.x ?? 0;
        const y = visualisation.y ?? 0;

        visualisation.element.classList.add("board-game-1825__piece");
        visualisation.element.style.setProperty("--viewbox-x", String(x));
        visualisation.element.style.setProperty("--viewbox-y", String(y));
        visualisation.element.style.setProperty("--viewbox-width", String(GAME_STATUS_WIDTH));
        visualisation.element.style.setProperty("--viewbox-height", String(GAME_STATUS_HEIGHT));

        const svg = createSvgElement(
            "svg",
            {
                viewBox: "0 0 " + GAME_STATUS_WIDTH + " " + GAME_STATUS_HEIGHT,
                class: "board-game-1825-game-status",
                fill: "none",
                stroke: "#fff",
                "stroke-width": 0.7
            });

        const addLine = (x1, y1, x2, y2) =>
            svg.appendChild(createSvgElement("line", { x1, y1, x2, y2 }));

        const addLabel = (text, textX, textY, fontSize, textLength) => {

            const label = createSvgElement(
                "text",
                {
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

            // Lining figures, as some serifs, such as Georgia, have numbers that drop below the
            // line.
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
        svg.appendChild(createSvgElement(
            "rect",
            {
                x: innerLeft,
                y: innerTop,
                width: innerRight - innerLeft,
                height: innerBottom - innerTop
            }));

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

        // A little smaller than railway operation's rounds' columns, which are very slightly
        // narrower than share dealing's: 5 units across, which is about 4 pixels at the board's
        // usual size.
        const counter = createSvgElement(
            "circle",
            {
                r: (roundWidth - 5) / 2 - 0.5,
                class: "board-game-1825-game-status__counter"
            });

        // The middles of the columns: share dealing's, and then railway operation's rounds'.
        const centreY = (innerTop + innerBottom) / 2;

        const centresX = [
            (innerLeft + shareDealingRight) / 2,
            ...[1, 2, 3].map(round => shareDealingRight + (round - 0.5) * roundWidth)
        ];

        const placeCounterAt = (centreX) => {
            counter.style.transform = "translate(" + centreX + "px, " + centreY + "px)";
        };

        // The round the game is at, as the counter's columns are numbered: 0 for share dealing.
        let gameRound = null;

        const showRound = ({ stage, roundNumber }) => {

            if (stage === GAME_STAGES.GameOver) return;

            const round = stage === GAME_STAGES.RailwayOperation
                ? Math.min(3, Math.max(1, roundNumber ?? 1))
                : 0;

            // The game state also says when something else about it has changed.
            if (round === gameRound) return;

            // Where it was dragged to is kept as the page loads, but not once the game goes on.
            if (gameRound !== null) delete visualisation.counterRound;

            gameRound = round;
            placeCounterAt(centresX[visualisation.counterRound ?? round]);
        };

        counter.addEventListener("pointerdown", downEvent => {

            if (downEvent.button !== 0) return;

            // Not the board's drag.
            downEvent.preventDefault();
            downEvent.stopPropagation();

            const startRound = visualisation.counterRound ?? gameRound ?? 0;
            const unitsPerPixel = GAME_STATUS_WIDTH / svg.getBoundingClientRect().width;
            let centreX = centresX[startRound];

            counter.setPointerCapture(downEvent.pointerId);
            counter.classList.add("board-game-1825-game-status__counter--dragged");

            // Along the row of columns, from the first to the last.
            const onPointerMove = moveEvent => {

                const x = centresX[startRound] +
                    (moveEvent.clientX - downEvent.clientX) * unitsPerPixel;

                centreX = Math.min(centresX.at(-1), Math.max(centresX[0], x));
                placeCounterAt(centreX);
            };

            // Into the nearest column, or back to where it was if the drag was interrupted.
            const onEnd = endEvent => {

                counter.removeEventListener("pointermove", onPointerMove);
                counter.removeEventListener("pointerup", onEnd);
                counter.removeEventListener("pointercancel", onEnd);
                counter.classList.remove("board-game-1825-game-status__counter--dragged");

                const distances = centresX.map(columnX => Math.abs(columnX - centreX));
                const round = endEvent.type === "pointerup"
                    ? distances.indexOf(Ren.ArrayUtils.minValue(distances))
                    : startRound;

                placeCounterAt(centresX[round]);

                if (round === startRound) return;

                // Left out where the game has it, as it is to begin with.
                if (round === (gameRound ?? 0)) {
                    delete visualisation.counterRound;
                }
                else {
                    visualisation.counterRound = round;
                }

                Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
            };

            counter.addEventListener("pointermove", onPointerMove);
            counter.addEventListener("pointerup", onEnd);
            counter.addEventListener("pointercancel", onEnd);
        });

        placeCounterAt(centresX[visualisation.counterRound ?? 0]);
        svg.appendChild(counter);

        Ren.Messages.Requests.gameStateChanged.handle(showRound);

        // The game state, if it was created first, may already have said what it is.
        refreshGameState?.();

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
    // centre, in the board's units.  Along the edge, it's at the angle its type gives (codeAngle),
    // in degrees clockwise from the hex's right, clear of its track, or else at the edge's middle.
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
     * largeStations.  Each of its values is drawn in a circle, placed by its angle, in degrees
     * clockwise from the hex's right, and its distance from the hex's centre, in the board's units
     * (a hex is 112 across), as is each of its labels, such as London's name, which is also turned
     * by its rotation.  Each is as the tile is printed, held with a flat edge, the one its code is
     * printed along, at the bottom, turned a twelfth of a turn clockwise, to the board's hexes'
     * shape, with a point at the bottom: so that edge is its bottom-left one.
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
            joins: [
                { start: "BottomLeft", endStation: 0 }, { start: "BottomRight", endStation: 0 }
            ],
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
            values: [
                { value: 10, angle: -28, distance: 48 }, { value: 10, angle: 149, distance: 48 }
            ]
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
            values: [
                { value: 10, angle: -128, distance: 24 }, { value: 10, angle: -48, distance: 26 }
            ]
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
            values: [
                { value: 10, angle: -20, distance: 45 }, { value: 10, angle: 20, distance: 45 }
            ]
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
            values: [
                { value: 10, angle: -110, distance: 41 }, { value: 10, angle: 88, distance: 43 }
            ],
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
            values: [
                { value: 40, angle: 29, distance: 40 }, { value: 40, angle: -29, distance: 40 }
            ]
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
            labels: [
                { text: "London", angle: 32, distance: 13, rotation: -60, size: 13, serif: true }
            ]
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
            labels: [{
                text: "BGM",
                angle: -85,
                distance: 47,
                rotation: 180,
                size: 11,
                bold: true,
                colour: "White"
            }]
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
            values: [
                { value: 50, angle: -157, distance: 51 }, { value: 50, angle: 27, distance: 44 }
            ]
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
            values: [
                { value: 50, angle: 152, distance: 51 }, { value: 50, angle: -35.5, distance: 42 }
            ]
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
            values: [
                { value: 50, angle: 158, distance: 42 }, { value: 50, angle: 33, distance: 39.5 }
            ]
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
            values: [
                { value: 50, angle: 163, distance: 41 }, { value: 50, angle: -63, distance: 47 }
            ]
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
            values: [
                { value: 50, angle: 170, distance: 42 }, { value: 50, angle: 25, distance: 42 }
            ]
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
     * as a board hex's settings, to draw it as one (see createHexDrawing). Its values stay upright.
     */
    const getTileHex = (tileType, rotation) => {

        const turns = ((rotation ?? 0) % 6 + 6) % 6;

        return {
            colour: tileType.colour,
            hasOutline: false,
            joins: (tileType.joins ?? []).map(join => Object.assign(
                {},
                join,
                {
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

                return Object.assign(
                    rest,
                    {
                        x: station.distance * Math.cos(angle) / WIDTH_SCALE,
                        y: station.distance * Math.sin(angle) / APP_TO_REGULAR_Y
                    });
            }),
            // Labels, such as a city's name, are placed as the code is (see getTileCodeLabel).
            tileLabels: (tileType.labels ?? []).map(label => {

                const angle = (label.angle + 60 * turns) * Math.PI / 180;

                return Object.assign(
                    {},
                    label,
                    {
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

    // Its tab for the share price index, at the right of the others, also the name of its slot.
    const TILE_TRAY_SPI_TAB = "SPI";

    /**
     * Creates the tile tray, shown in a popup window (isPopup): a tabbed module with a tab for
     * each colour of tile, holding the tiles of that colour that aren't on the board, each where
     * it's been put in the tab, and one for the share price index.  Each tab is one of the tray's
     * slots for what it contains (containerSlot, its colour, or SPI).
     */
    const createTileTray = (_tabularData, visualisation) => {

        // The tray's popup window's content, which is the tray's visualisation's element.
        visualisation.element?.classList.add("board-game-1825-tile-tray-popup");

        const tray = document.createElement("div");
        tray.classList.add("board-game-1825-tile-tray");

        const tabIdPrefix = Ren.TextUtils.cleanForCssClassName(
            visualisation.visualisationId ?? "board-game-1825-tiles");

        const { element: tabbedModule } = Ren.CreateTabbedModule(
            null,
            {
                tabs: [...TILE_TRAY_TABS, TILE_TRAY_SPI_TAB].map(name => ({
                    tabId: tabIdPrefix + "-" + name.toLowerCase(),
                    tabAttributes: name === TILE_TRAY_SPI_TAB
                        ? [{ name: "class", value: "board-game-1825-tile-tray__tab--spi" }]
                        : [],
                    headerHtml: "<h2>" + name + "</h2>",
                    contentHtml: "",
                    tabContentGuid: Ren.RandomUtils.generateRandomClassName("tab-content")
                }))
            });

        tabbedModule.classList.add("board-game-1825-tile-tray__tabs");
        tray.appendChild(tabbedModule);

        const contents = tabbedModule.querySelectorAll(
            ":scope > .ren-tabbed-module__tab > .ren-tabbed-module__tab-content");
        const headers = tabbedModule.querySelectorAll(
            ":scope > .ren-tabbed-module__tab > .ren-tabbed-module__tab-header");

        [...TILE_TRAY_TABS, TILE_TRAY_SPI_TAB].forEach((name, index) => {

            const isSpi = name === TILE_TRAY_SPI_TAB;

            // Each tab's header in its tiles' colour, or the share price index's.
            headers[index]?.classList.add("board-game-1825-tile-tray__tab-header");
            headers[index]?.style.setProperty(
                "--tile-tray-tab-colour",
                isSpi ? SPI_COLOUR : HEX_COLOURS[name]);

            // Only the tabs for tiles have the class that lets tiles be dropped in them (see
            // getTrayTabAt).
            contents[index].classList.add("board-game-1825-tile-tray__tab-content");

            if (!isSpi) {

                contents[index].classList.add(
                    "board-game-1825-tile-tray__tiles",
                    "board-game-1825-tile-tray__tiles--" + name.toLowerCase());
            }

            Ren.VisualisationContainers.registerChildrenElement(
                visualisation,
                contents[index],
                name);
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
            target.classList.contains("board-game-1825-tile-tray__tab-content");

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
            ?.querySelector(
                ":scope > .ren-report-popup-window__title-bar " +
                ".ren-report-popup-window__title-bar-drag-handle");

        if (!dragHandle) return;

        event.preventDefault();

        dragHandle.dispatchEvent(new MouseEvent(
            "mousedown",
            {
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
    const drawTile = (
        visualisation,
        drawing = visualisation.element.querySelector(".board-game-1825-tile__drawing")) => {

        const tileType = getTileType(visualisation.tileCode);

        if (!drawing) return;

        drawing.replaceChildren(createHexDrawing(tileType
            ? getTileHex(tileType, visualisation.rotation)
            : { colour: "Grey" }));
    };

    /**
     * Gets the board under the given point on the screen, with the point, in the board's units, or
     * null for none.
     */
    const getBoardPointAt = (clientX, clientY) => {

        // The board only where it's uppermost, not under the tile tray's window, say.
        const boardElement = document.elementFromPoint(clientX, clientY)
            ?.closest(".board-game-1825");

        if (!boardElement || !boardsByElement.has(boardElement)) return null;

        const board = boardsByElement.get(boardElement);
        const hexesRect = boardElement.querySelector(".board-game-1825__hexes")
            .getBoundingClientRect();
        const edges = getBoardEdges(board);

        // The point, in the board's units.
        const x = edges.left +
            (clientX - hexesRect.left) / hexesRect.width * (edges.right - edges.left);
        const y = edges.top +
            (clientY - hexesRect.top) / hexesRect.height * (edges.bottom - edges.top);

        return { board, x, y };
    };

    /**
     * Gets the board's hex, other than a cell of sea, that the given point, in the board's units,
     * is over, or null for none.
     */
    const getHexAtBoardPoint = (board, x, y) => {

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
        return nearestDistance <= HEX_WIDTH / 2 ? nearest : null;
    };

    /**
     * Gets the board hex, other than a cell of sea, under the given point on the screen, with the
     * board the hex is on, or null for none.
     */
    const getBoardHexAt = (clientX, clientY) => {

        const point = getBoardPointAt(clientX, clientY);
        const hex = point && getHexAtBoardPoint(point.board, point.x, point.y);

        return hex ? { board: point.board, hex } : null;
    };

    /**
     * Gets the tile tray tab under the given point on the screen, with the tray, or null for none.
     */
    const getTrayTabAt = (clientX, clientY) => {

        const tiles = document.elementFromPoint(clientX, clientY)
            ?.closest(".board-game-1825-tile-tray__tiles");

        if (!tiles) return null;

        const tray = Ren.VisualisationContainers.getVisualisationById(
            tiles.getAttribute(Ren.VisualisationContainers.CHILDREN_ATTRIBUTE_NAME)
        );

        return tray ? { tray, tiles } : null;
    };

    /**
     * Puts the piece, a tile or a token, in the given container, its slot (if it has slots) and its
     * place in it, on top of the others there, positions it by applyPosition, and saves it.
     */
    const movePiece = (visualisation, container, slot, place, applyPosition) => {

        for (const key of [
            "column", "row", "trayX", "trayY", "boardX", "boardY", "spiX", "spiY", "playerNumber",
            "containerSlot"
        ]) {

            delete visualisation[key];
        }

        Object.assign(visualisation, place);

        if (slot) visualisation.containerSlot = slot;

        visualisation.containerVisualisationId = container.visualisationId;

        const orders = Ren.VisualisationContainers.getChildren(container)
            .filter(child => child !== visualisation && Number.isFinite(child.containerOrder))
            .map(child => child.containerOrder);

        visualisation.containerOrder = Math.max(0, Ren.ArrayUtils.maxValue(orders)) + 1;

        Ren.VisualisationContainers.placeChild(visualisation);
        applyPosition(visualisation);

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);

        // A token may have been given to a player, or taken from one.
        if (isToken(visualisation)) arrangePlayers();

        // A company's share price doesn't matter to its trains, but the track and bases do.
        if (!Number.isFinite(visualisation.spiX)) restartRoutePlan();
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

            const place = { column: boardHex.hex.column, row: boardHex.hex.row };

            movePiece(visualisation, boardHex.board, null, place, applyTilePosition);
            return;
        }

        const trayTab = getTrayTabAt(centreX, centreY);

        if (trayTab) {

            const tilesRect = trayTab.tiles.getBoundingClientRect();

            // The tab it was dropped in, even if that isn't its colour's.
            const slot =
                trayTab.tiles.getAttribute(Ren.VisualisationContainers.SLOT_ATTRIBUTE_NAME);

            const place = {
                trayX: Math.round(left - tilesRect.left + trayTab.tiles.scrollLeft),
                trayY: Math.round(top - tilesRect.top + trayTab.tiles.scrollTop)
            };

            movePiece(visualisation, trayTab.tray, slot, place, applyTilePosition);
        }
    };

    // How far, in pixels, the pointer must move with a tile or token pressed for it to be dragged.
    const PIECE_DRAG_THRESHOLD = 4;

    /**
     * Drags the piece, a tile or a token, from a press of the main mouse button (or a touch or pen)
     * on it: once the pointer has moved a little, a copy of it, whose drawing createDrawing
     * creates, follows the pointer, over everything, while the piece itself is hidden, and on
     * release it's dropped where the copy is, by drop (see dropTile and dropToken).
     */
    const dragPiece = (visualisation, downEvent, createDrawing, drop) => {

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

                if (Math.hypot(dx, dy) < PIECE_DRAG_THRESHOLD) return;

                copy = document.createElement("div");
                copy.classList.add("board-game-1825-dragged-copy");
                copy.style.width = startRect.width + "px";
                copy.style.height = startRect.height + "px";
                copy.appendChild(createDrawing());

                document.body.appendChild(copy);
                element.classList.add("board-game-1825-dragged");
            }

            left = startRect.left + dx;
            top = startRect.top + dy;

            copy.style.left = left + "px";
            copy.style.top = top + "px";

            if (isToken(visualisation)) {
                highlightPlayerPanelAt(left + startRect.width / 2, top + startRect.height / 2);
            }
        };

        const onEnd = endEvent => {

            element.removeEventListener("pointermove", onPointerMove);
            element.removeEventListener("pointerup", onEnd);
            element.removeEventListener("pointercancel", onEnd);

            if (!copy) return;

            copy.remove();
            element.classList.remove("board-game-1825-dragged");
            highlightPlayerPanelAt();

            if (endEvent.type === "pointerup") {
                drop(visualisation, left, top, startRect.width, startRect.height);
            }
        };

        element.addEventListener("pointermove", onPointerMove);
        element.addEventListener("pointerup", onEnd);
        element.addEventListener("pointercancel", onEnd);
    };

    /**
     * Creates the drawing of the tile's copy while it's dragged.  It's drawn afresh rather than
     * cloned, so its clip is its own: a clone's would be the hidden tile's, which clips away
     * everything, track and all.
     */
    const createTileCopyDrawing = (visualisation) => {

        const drawing = document.createElement("div");
        drawing.classList.add("board-game-1825-hex");
        drawTile(visualisation, drawing);

        return drawing;
    };

    /**
     * Turns the tile a sixth of a turn clockwise, as a right-click does, and saves it.
     */
    const rotateTile = (visualisation) => {

        visualisation.rotation = ((visualisation.rotation ?? 0) + 1) % 6;

        Ren.VisualisationSettingsSynchroniser.commitChange(
            visualisation,
            () => drawTile(visualisation));

        restartRoutePlan();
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

        element.classList.add(
            "board-game-1825-tile",
            Ren.ContextMenuRegistry.SUPPRESSED_CLASS_NAME);

        if (!tileElementsSetUp.has(element)) {

            tileElementsSetUp.add(element);

            element.addEventListener(
                "pointerdown",
                downEvent =>
                    dragPiece(
                        visualisation,
                        downEvent,
                        () => createTileCopyDrawing(visualisation),
                        dropTile));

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

    // A private company's card, in the units it's drawn in, in the shape of the real cards, which
    // are 63mm by 41mm: where its top is, the column its price is in, up to a double line, and the
    // middle of the rest, which its name is centred on.
    const PRIVATE_COMPANY_WIDTH = 300;
    const PRIVATE_COMPANY_HEIGHT = PRIVATE_COMPANY_WIDTH * 41 / 63;
    const PRIVATE_COMPANY_TOP = 3;
    const PRIVATE_COMPANY_PRICE_X = 37;
    const PRIVATE_COMPANY_LINES_X = [72, 76];
    const PRIVATE_COMPANY_NAME_X = 186;

    // Unlike the real cards, the revenue is large, so it can be read when a player holds the card,
    // and the picture, drawn the size it is on them, is smaller, about the point at the middle of
    // its top, to make room for it underneath.
    const PRIVATE_COMPANY_PICTURE_TOP = 100;
    const PRIVATE_COMPANY_PICTURE_SCALE = 0.78;
    const PRIVATE_COMPANY_REVENUE_LABEL_X = 108;
    const PRIVATE_COMPANY_REVENUE_X = 194;
    const PRIVATE_COMPANY_REVENUE_BASELINE = 192;

    const PRIVATE_COMPANY_INK = "#15151c";
    const PRIVATE_COMPANY_FONT =
        "Clarendon, 'Clarendon BT', 'Bookman Old Style', Rockwell, Georgia, serif";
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

    // The cards, such as the private companies' and share certificates, by their elements: each
    // one's visualisation, and its shape, as its width over its height, for its resized window.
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

        const { visualisation, ratio } =
            cardsByElement.get(popupWindow.querySelector(".board-game-1825-card")) ?? {};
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
     * the width of, is dragged by, and keeps in its shape.  The label describes it to screen
     * readers.
     */
    const createCard = (visualisation, { width, height, top = 0, cssClass, label }) => {

        // The card's popup window's content, which is the card's visualisation's element.
        visualisation.element?.classList.add("board-game-1825-card-popup");

        const card = document.createElement("div");
        card.classList.add("board-game-1825-card", cssClass);
        cardsByElement.set(card, { visualisation, ratio: width / height });

        const svg = createSvgElement(
            "svg",
            {
                viewBox: "0 " + top + " " + width + " " + height,
                class: "board-game-1825-card__drawing",
                role: "img",
                "aria-label": label
            });

        card.appendChild(svg);

        card.addEventListener("mousedown", event => {

            if (event.button === 0) dragPopupWindow(card, event);
        });

        // Put with the others its player holds, if it's held.
        if (isHeld(visualisation)) arrangePlayers();

        return { card, svg };
    };

    /**
     * Creates a private company's card, for the company with its companyCode, shown in a popup
     * window of its own (see createCard): its price, at the left of a double line, and its name,
     * picture and revenue at the right.  A card of no known company is blank.
     */
    const createPrivateCompany = (_tabularData, visualisation) => {

        const company = PRIVATE_COMPANIES.find(
            candidate => candidate.code === visualisation.companyCode);

        const { card, svg } = createCard(
            visualisation,
            {
                width: PRIVATE_COMPANY_WIDTH,
                height: PRIVATE_COMPANY_HEIGHT,
                top: PRIVATE_COMPANY_TOP,
                cssClass: "board-game-1825-private-company",
                label: company
                    ? company.name + ", price \u00a3" + company.price + ", revenue \u00a3" +
                        company.revenue
                    : "Private company"
            });

        if (!company) return { element: card };

        const addLabel = (text, x, y, attributes) => {

            const label = createSvgElement(
                "text",
                Object.assign(
                    {
                        x,
                        y,
                        fill: PRIVATE_COMPANY_INK,
                        "font-family": PRIVATE_COMPANY_FONT,
                        "font-weight": "bold",
                        "text-anchor": "middle"
                    },
                    attributes));

            // Lining figures, as some serifs, such as Georgia, have numbers that drop below the
            // line.
            label.style.fontVariantNumeric = "lining-nums";
            label.textContent = text;
            svg.appendChild(label);
        };

        for (const x of PRIVATE_COMPANY_LINES_X) {

            svg.appendChild(createSvgElement(
                "line",
                {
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
                ? {
                    "font-family": PRIVATE_COMPANY_SMALL_FONT,
                    "font-size": 10.5,
                    "letter-spacing": 1.2
                }
                // Stretched to its width on the card, whichever font it's in.
                : { "font-size": 32, textLength: line.width, lengthAdjust: "spacingAndGlyphs" });
        }

        const picture = createSvgElement(
            "g",
            {
                fill: "none",
                stroke: PRIVATE_COMPANY_INK,
                "stroke-width": 1.2,
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
                transform: "translate(" + PRIVATE_COMPANY_NAME_X + " " +
                    PRIVATE_COMPANY_PICTURE_TOP + ") " +
                    "scale(" + PRIVATE_COMPANY_PICTURE_SCALE + ") " +
                    "translate(" + -PRIVATE_COMPANY_NAME_X + " " + -PRIVATE_COMPANY_PICTURE_TOP +
                        ")"
            });

        picture.innerHTML = company.picture;
        svg.appendChild(picture);

        addLabel(
            "REVENUE",
            PRIVATE_COMPANY_REVENUE_LABEL_X,
            PRIVATE_COMPANY_REVENUE_BASELINE,
            {
                "font-family": PRIVATE_COMPANY_REVENUE_FONT,
                "font-size": 14.5,
                "font-weight": "normal",
                "text-anchor": "start",
                textLength: 76,
                lengthAdjust: "spacingAndGlyphs"
            });

        addLabel(
            "\u00a3" + company.revenue,
            PRIVATE_COMPANY_REVENUE_X,
            PRIVATE_COMPANY_REVENUE_BASELINE,
            {
                "font-size": 35,
                "text-anchor": "start"
            });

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
    // and their baseline, and the lines of the name, with their widths and baselines.  The colours
    // of its tokens, which are the rulebook's, needn't be its certificates'.
    const SHARE_COMPANIES = [
        {
            code: "LNWR",
            tokenColour: "#1b1820",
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
            tokenColour: "#0f5237",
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
            tokenColour: "#1d3fb5",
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
            tokenColour: "#1f9c3d",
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
            tokenColour: "#f5cf1f",
            tokenTextColour: "#000",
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
            tokenColour: "#e2731a",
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

        const company = SHARE_COMPANIES.find(
            candidate => candidate.code === visualisation.companyCode);
        const isDirector = visualisation.isDirector === true;
        const price = company ? company.price * (isDirector ? 2 : 1) : 0;

        const { card, svg } = createCard(
            visualisation,
            {
                width: SHARE_CERTIFICATE_WIDTH,
                height: SHARE_CERTIFICATE_HEIGHT,
                cssClass: "board-game-1825-share-certificate",
                label: company
                    ? company.code +
                        (isDirector ? " director's certificate, 2 shares" : ", 1 share") +
                        ", \u00a3" + price
                    : "Share certificate"
            });

        if (!company) return { element: card };

        // Text of medium weight, between Arial's normal and bold, has an outline to thicken it.
        const addLabel = (text, x, y, size, attributes) => {

            const label = createSvgElement(
                "text",
                Object.assign(
                    {
                        x,
                        y,
                        fill: company.colour,
                        stroke: company.colour,
                        "stroke-width": 0.4,
                        "font-family": SHARE_CERTIFICATE_FONT,
                        "font-size": size,
                        "text-anchor": "middle",
                        lengthAdjust: attributes?.textLength ? "spacingAndGlyphs" : undefined
                    },
                    attributes));

            label.textContent = text;
            svg.appendChild(label);
        };

        for (const stripe of company.stripes) {

            svg.appendChild(createSvgElement(
                "rect",
                {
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
        const initialsX = [...company.code]
            .map((_letter, index) => firstX + spacing * index)
            .join(" ");

        addLabel(company.code, initialsX, company.initialsY, 42, { "stroke-width": 1.4 });

        for (const line of company.lines) {
            addLabel(line.text, company.centreX, line.y, 16.5, { textLength: line.width });
        }

        if (isDirector) {

            addLabel(
                "DIRECTOR",
                company.centreX,
                company.lines.length > 1 ? 141 : 126,
                21,
                { textLength: 108 });
            addLabel(
                "2",
                company.numberX,
                SHARE_CERTIFICATE_BOTTOM_BASELINE - 1,
                40,
                {
                    fill: "#fff",
                    stroke: "#fff",
                    "stroke-width": 0.8
                });
        }

        addLabel(
            isDirector ? "SHARES" : "1 SHARE",
            SHARE_CERTIFICATE_SHARES_X,
            SHARE_CERTIFICATE_BOTTOM_BASELINE,
            20,
            {
                "text-anchor": "start",
                textLength: isDirector ? 85 : 95
            }
        );

        const priceText = "\u00a3" + price;

        addLabel(
            priceText,
            SHARE_CERTIFICATE_PRICE_RIGHT,
            SHARE_CERTIFICATE_BOTTOM_BASELINE,
            38,
            {
                "font-weight": "bold",
                "text-anchor": "end",
                textLength: priceText.length > 3 ? 104 : 81
            });

        return {
            element: card
        };
    };

    // A train card, in the units it's drawn in, 18 to a millimetre of the real ones, which are 52mm
    // by 38mm.
    const TRAIN_CARD_WIDTH = 936;
    const TRAIN_CARD_HEIGHT = 684;
    const TRAIN_CARD_INK = "#17151f";
    const TRAIN_CARD_FONT = "Futura, 'Century Gothic', 'Trebuchet MS', Arial, sans-serif";
    const TRAIN_CARD_CAPTION_FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

    // The trains, by their numbers, which a card names its train by (trainNumber), measured from
    // photos of the cards: the price, in pounds, where the number, price and caption are, as their
    // left ends, widths and baselines, and the picture of the train, as SVG markup.  A picture's y
    // is 0 at the rails, which are at railsY, and negative above them.  Its shapes are solid, other
    // than those in its groups of black lines, such as its wheels, and of white ones, over them.
    const TRAINS = [
        {
            number: 2,
            price: 180,
            caption: "MATTHEW KIRTLEY, 1856",
            numberPlace: { x: 112, y: 255, width: 117 },
            pricePlace: { x: 622, y: 163, width: 240 },
            captionPlace: { x: 222, y: 614, width: 577 },
            railsY: 522,
            picture: `
                <g fill="none" stroke="#17151f" stroke-width="2.5">
                    <path d="M155 0 H868" stroke-width="3" />
                    <circle cx="255" cy="-34" r="33" /><circle cx="391" cy="-53" r="52" /><circle cx="519" cy="-34" r="33" />
                    <circle cx="627" cy="-33" r="32" /><circle cx="717" cy="-33" r="32" /><circle cx="804" cy="-33" r="32" />
                    <path d="M342 -193 H384 L387 -135 M470 -150 V-168 H507 V-143 M500 -176 H520 M255 -36 H519 M582 -24 H830" />
                </g>
                <path d="M226 -207 H252 V-196 H249 L251 -143 H262 V-70 H222 C208 -80 206 -118 214 -138 L229 -143 V-196 H226 Z" />
                <path d="M268 -136 H427 V-146 H458 V-160 H472 V-146 H510 V-70 H268 Z" />
                <path d="M327 -134 V-168 C327 -184 334 -186 337 -193 H349 C352 -186 360 -184 360 -168 V-134 Z" />
                <path d="M465 -117 H557 V-70 H465 Z" />
                <path d="M170 -64 H562 V-50 H170 Z M170 -80 H180 V-64 H170 Z" />
                <path d="M234 -50 H276 L262 -22 H248 Z M498 -50 H540 L526 -22 H512 Z M352 -64 C362 -82 420 -82 430 -64 L402 -36 H380 Z" />
                <path d="M577 -126 L584 -134 H832 V-70 H577 Z M762 -146 H817 V-133 H762 Z" />
                <path d="M572 -71 H866 V-55 H572 Z" />
                <path d="M577 -55 H846 C834 -50 826 -40 820 -18 H790 C784 -48 741 -48 733 -18 H701 C695 -48 652 -48 643 -18 H611 C605 -38 592 -44 577 -46 Z" />
                <g fill="none" stroke="#fff" stroke-width="3">
                    <path d="M265 -142 V-72 M222 -76 C245 -68 262 -70 272 -76 L502 -141 M464 -70 V-118 H557 M427 -136 V-118" />
                    <path d="M338 -68 C350 -108 428 -112 446 -68" />
                    <path d="M577 -121 H832 M608 -84 H648 L640 -76 H616 Z M696 -84 H736 L728 -76 H704 Z M782 -84 H822 L814 -76 H790 Z" />
                </g>`
        },
        {
            number: 3,
            price: 300,
            caption: "PATRICK STIRLING, 1870",
            numberPlace: { x: 88, y: 294, width: 120 },
            pricePlace: { x: 572, y: 192, width: 275 },
            captionPlace: { x: 204, y: 656, width: 576 },
            railsY: 566,
            picture: `
                <g fill="none" stroke="#17151f" stroke-width="2.5">
                    <path d="M92 0 H897" stroke-width="3" />
                    <circle cx="132" cy="-30" r="29" /><circle cx="240" cy="-30" r="29" /><circle cx="512" cy="-35" r="33" />
                    <circle cx="630" cy="-26" r="25" /><circle cx="732" cy="-26" r="25" /><circle cx="832" cy="-26" r="25" />
                    <path d="M92 -66 H560 M582 -150 V-165 H886 V-150 M666 -165 V-150 M736 -165 V-150 M806 -165 V-150" />
                    <path d="M92 -34 C98 -64 160 -66 172 -44 C184 -22 202 -22 214 -44 C226 -66 264 -66 276 -18" stroke-width="7" />
                </g>
                <path d="M171 -216 H196 V-206 H192 L194 -158 H209 V-52 H162 V-132 C162 -150 166 -156 174 -158 L176 -206 H171 Z" />
                <path d="M212 -156 H452 C460 -164 463 -176 464 -190 L461 -198 H478 L475 -190 C476 -176 480 -164 490 -156 V-76 H212 Z" />
                <path d="M495 -184 H534 V-118 H547 V-70 H495 Z M492 -76 H547 V-66 H492 Z" />
                <path d="M126 -66 L160 -84 V-60 Z M64 -62 H70 V-58 H94 V-50 H70 V-46 H64 Z M530 -64 H548 L562 -20 H540 Z" />
                <circle cx="372" cy="-62" r="61" fill="#fff" stroke="#17151f" stroke-width="3" />
                <path d="M317 -88 C335 -134 409 -134 427 -88 C404 -116 340 -116 317 -88 Z" />
                <path d="M272 -62 L370 -55" fill="none" stroke="#17151f" stroke-width="6" />
                <path d="M362 -70 C372 -76 382 -70 381 -60 C380 -50 366 -48 362 -54 Z" />
                <path d="M574 -142 L584 -150 H884 V-64 H574 Z" />
                <path d="M569 -60 H888 V-56 H904 V-46 H886 L872 -14 H814 C808 -50 756 -50 750 -14 H714 C708 -50 656 -50 650 -14 H569 Z" />
                <g fill="none" stroke="#fff" stroke-width="3.5">
                    <path d="M210 -154 V-74 H300 M302 -74 C308 -158 436 -158 442 -74 H545 M280 -76 V-118 H318 M428 -118 H492 M493 -150 V-76 M581 -140 V-70" />
                </g>`
        },
        {
            number: 4,
            price: 430,
            caption: "FRANCIS WEBB, 1891",
            numberPlace: { x: 85, y: 283, width: 130 },
            pricePlace: { x: 560, y: 197, width: 287 },
            captionPlace: { x: 250, y: 648, width: 472 },
            railsY: 550,
            picture: `
                <g fill="none" stroke="#17151f" stroke-width="2.5">
                    <path d="M167 0 H820" stroke-width="3" />
                    <circle cx="245" cy="-27" r="26" />
                    <circle cx="602" cy="-26" r="25" /><circle cx="695" cy="-26" r="25" /><circle cx="785" cy="-26" r="25" />
                    <path d="M602 -26 H785 M625 -110 V-123 H817 V-110 M680 -123 V-110 M735 -123 V-110 M402 -165 H450" />
                </g>
                <path d="M207 -198 H230 C234 -194 234 -190 230 -187 H207 C203 -190 203 -194 207 -198 Z M209 -183 H228 L230 -138 H207 Z" />
                <path d="M200 -135 H235 V-70 H200 Z M194 -106 H200 V-98 H194 Z M241 -135 H445 V-60 H241 Z" />
                <path d="M290 -137 V-170 C290 -188 321 -188 321 -170 V-137 Z" />
                <path d="M402 -137 C402 -146 408 -148 408 -154 L404 -166 H426 L421 -154 C421 -148 428 -146 428 -137 Z" />
                <path d="M447 -168 H489 V-161 H478 C470 -146 474 -126 488 -113 H447 Z" />
                <path d="M425 -111 H530 V-60 H425 Z" />
                <path d="M167 -60 H535 V-52 H167 Z M207 -52 H214 L211 -12 H207 Z M200 -70 H300 V-64 H200 Z" />
                <circle cx="351" cy="-49" r="48" fill="#fff" stroke="#17151f" stroke-width="3" />
                <circle cx="473" cy="-49" r="48" fill="#fff" stroke="#17151f" stroke-width="3" />
                <path d="M307 -68 C318 -108 384 -108 395 -68 H374 C368 -82 334 -82 328 -68 Z M429 -68 C440 -108 506 -108 517 -68 H496 C490 -82 456 -82 450 -68 Z" />
                <path d="M303 -60 H399 M425 -60 H521" fill="none" stroke="#17151f" stroke-width="5" />
                <path d="M351 -46 H473" fill="none" stroke="#17151f" stroke-width="6" />
                <circle cx="351" cy="-49" r="8" /><circle cx="473" cy="-49" r="8" />
                <path d="M542 -96 L556 -108 H815 V-58 H542 Z M567 -129 H613 V-115 H567 Z M572 -115 H608 V-108 H572 Z" />
                <path d="M533 -57 H835 V-52 L822 -47 H533 Z" />
                <g fill="none" stroke="#fff" stroke-width="3.5">
                    <path d="M238 -138 V-74 M297 -66 C304 -114 398 -114 405 -66 M446 -138 V-112 M424 -64 V-112 H530 M419 -66 C426 -112 520 -112 527 -66" />
                </g>`
        },
        {
            number: 5,
            price: 550,
            caption: "JOHN McINTOSH, 1900",
            numberPlace: { x: 95, y: 270, width: 119 },
            pricePlace: { x: 551, y: 194, width: 297 },
            captionPlace: { x: 232, y: 652, width: 499 },
            railsY: 554,
            picture: `
                <g fill="none" stroke="#17151f" stroke-width="2.5">
                    <path d="M43 0 H848" stroke-width="3" />
                    <circle cx="101" cy="-26" r="25" /><circle cx="193" cy="-26" r="25" />
                    <circle cx="565" cy="-23" r="22" /><circle cx="643" cy="-23" r="22" />
                    <circle cx="721" cy="-23" r="22" /><circle cx="798" cy="-23" r="22" />
                    <path d="M66 -62 V-84 M495 -172 V-62" />
                </g>
                <path d="M136 -190 H163 L158 -176 V-157 H164 L170 -148 V-66 H126 V-120 C126 -140 130 -154 141 -157 V-176 Z" />
                <path d="M176 -151 H423 V-62 H340 V-86 H176 Z" />
                <path d="M256 -152 L260 -178 C262 -190 281 -190 283 -178 L287 -152 Z M386 -152 L390 -178 C392 -186 404 -186 406 -178 L410 -152 Z" />
                <path d="M403 -179 H498 V-172 H403 Z M425 -168 H495 V-160 C470 -158 460 -146 464 -134 C468 -120 480 -114 495 -114 V-60 H425 Z" />
                <path d="M60 -63 H498 V-56 H60 Z M42 -62 H48 V-60 H60 V-54 H48 V-52 H42 Z M130 -31 H162 V-23 H130 Z M231 -57 H244 V-32 H231 Z M480 -56 H495 V-20 H478 L486 -34 Z" />
                <circle cx="303" cy="-48" r="47" fill="#fff" stroke="#17151f" stroke-width="3" />
                <circle cx="438" cy="-48" r="47" fill="#fff" stroke="#17151f" stroke-width="3" />
                <path d="M258 -62 C266 -110 340 -110 348 -62 H324 C318 -76 288 -76 282 -62 Z M394 -62 C402 -106 474 -106 482 -62 H459 C453 -76 423 -76 417 -62 Z" />
                <path d="M258 -60 H348 M393 -60 H483" fill="none" stroke="#17151f" stroke-width="5" />
                <path d="M303 -43 H438" fill="none" stroke="#17151f" stroke-width="7" />
                <circle cx="303" cy="-48" r="9" /><circle cx="438" cy="-48" r="9" />
                <path d="M538 -132 H840 V-123 H538 Z M528 -120 H836 V-58 H513 V-112 H528 Z" />
                <path d="M515 -56 H528 L524 -26 L514 -32 Z M836 -50 H852 V-42 H836 Z" />
                <path d="M540 -55 H682 L672 -42 L660 -18 H642 C628 -38 582 -38 568 -18 H552 L546 -42 Z M696 -55 H838 L828 -42 L816 -18 H798 C784 -38 738 -38 724 -18 H708 L702 -42 Z" />
                <g fill="none" stroke="#fff" stroke-width="3.5">
                    <path d="M173 -150 V-84 H256 M250 -64 C256 -116 350 -116 356 -64 M386 -64 C390 -90 404 -98 423 -104 V-168 M528 -121 H838" />
                    <circle cx="565" cy="-25" r="7" /><circle cx="643" cy="-25" r="7" /><circle cx="721" cy="-25" r="7" /><circle cx="798" cy="-25" r="7" />
                </g>`
        }
    ];

    /**
     * Creates a train card, for the train with its trainNumber, shown in a popup window of its own
     * (see createCard): the number, which is how many stations the train can run to, its price, and
     * the locomotive's picture over its designer's name and year.  A card of no known train is
     * blank.
     */
    const createTrainCard = (_tabularData, visualisation) => {

        const train = TRAINS.find(
            candidate => candidate.number === Number(visualisation.trainNumber));

        const { card, svg } = createCard(
            visualisation,
            {
                width: TRAIN_CARD_WIDTH,
                height: TRAIN_CARD_HEIGHT,
                cssClass: "board-game-1825-train-card",
                label: train
                    ? train.number + " train, \u00a3" + train.price + ", " + train.caption
                    : "Train card"
            });

        if (!train) return { element: card };

        // Text from its place's left end, stretched to its width, whichever font it's in, with an
        // outline of the given width to thicken it.
        const addLabel = (text, place, size, outlineWidth, fontFamily) => {

            const label = createSvgElement(
                "text",
                {
                    x: place.x,
                    y: place.y,
                    fill: TRAIN_CARD_INK,
                    stroke: TRAIN_CARD_INK,
                    "stroke-width": outlineWidth,
                    "font-family": fontFamily,
                    "font-size": size,
                    textLength: place.width,
                    lengthAdjust: "spacingAndGlyphs"
                });

            label.textContent = text;
            svg.appendChild(label);
        };

        addLabel(String(train.number), train.numberPlace, 246, 9, TRAIN_CARD_FONT);
        addLabel("\u00a3" + train.price, train.pricePlace, 114, 2, TRAIN_CARD_FONT);
        addLabel(train.caption, train.captionPlace, 43, 0, TRAIN_CARD_CAPTION_FONT);

        const picture = createSvgElement(
            "g",
            {
                fill: TRAIN_CARD_INK,
                transform: "translate(0 " + train.railsY + ")"
            });

        picture.innerHTML = train.picture;
        svg.appendChild(picture);

        // It's not shown once it's out of the game, which depends on the phase, as a game that's
        // opened may be in another.  Its popup window may not be there yet.
        const showWhetherInGame = () =>
            getCardWindow(visualisation)?.classList.toggle(
                "board-game-1825-out-of-game",
                isTrainOutOfGame(visualisation));

        Ren.Messages.Requests.gameStateChanged.handle(showWhetherInGame);
        setTimeout(showWhetherInGame);

        return {
            element: card
        };
    };

    // The share price index, in the units it's drawn in, ten to a millimetre of the real one, which
    // is 290mm by 102mm.  It's drawn as it's read, with its long sides at the top and bottom, and
    // then turned a quarter clockwise, to stand on end.
    const SPI_LENGTH = 2900;
    const SPI_BREADTH = 1020;
    const SPI_MARGIN = 25;

    // The share price index's lettering, which was drawn by a plotter: the characters it uses of
    // the Hershey Fonts' serif medium italic, each as its advance and the SVG path of its pen
    // strokes, in units of which its capitals and figures are 662 high, with y upwards from the
    // baseline.
    //
    // The Hershey Fonts were originally created by Dr.  A.  V.  Hershey while working at the U.  S.
    // National Bureau of Standards.  The format of the font data in the distribution these were
    // converted from was originally created by James Hurt, Cognition, Inc., 900 Technology Park
    // Drive, Billerica, MA 01821 (mit-eddie!ci-dandelion!hurt).
    const PLOTTER_CAP_HEIGHT = 662;
    const PLOTTER_GLYPHS = {
        "0": {
            advance: 662,
            path: "M378 662L284 630L220 567L158 472L126 378L94.5 252L94.5 158L126 63L158 31.5L220 0L284 0L378 31.5L441 94.5L504 189L536 284L567 410L567 504L536 598L504 630L441 662L378 662M378 662L315 630L252 567L189 472L158 378L126 252L126 158L158 63L220 0M284 0L346 31.5L410 94.5L472 189L504 284L536 410L536 504L504 598L441 662"
        },
        "1": {
            advance: 662,
            path: "M378 536L220 0M441 662L252 0M441 662L346 567L252 504L189 472M410 567L284 504L189 472"
        },
        "2": {
            advance: 662,
            path: "M220 536L252 504L220 472L189 504L189 536L220 598L252 630L346 662L441 662L536 630L567 567L567 504L536 441L472 378L378 315L252 252L158 189L94.5 126L31.5 0M441 662L504 630L536 567L536 504L504 441L441 378L252 252M63 63L94.5 94.5L158 94.5L315 31.5L410 31.5L472 63L504 126M158 94.5L315 0L410 0L472 31.5L504 126"
        },
        "3": {
            advance: 662,
            path: "M220 536L252 504L220 472L189 504L189 536L220 598L252 630L346 662L441 662L536 630L567 567L567 504L536 441L441 378L346 346M441 662L504 630L536 567L536 504L504 441L441 378M284 346L346 346L441 315L472 284L504 220L504 126L472 63L441 31.5L346 0L220 0L126 31.5L94.5 63L63 126L63 158L94.5 189L126 158L94.5 126M346 346L410 315L441 284L472 220L472 126L441 63L410 31.5L346 0"
        },
        "4": { advance: 662, path: "M504 630L315 0M536 662L346 0M536 662L63 189L567 189" },
        "5": {
            advance: 662,
            path: "M284 662L126 346M284 662L598 662M284 630L441 630L598 662M126 346L158 378L252 410L346 410L441 378L472 346L504 284L504 189L472 94.5L410 31.5L315 0L220 0L126 31.5L94.5 63L63 126L63 158L94.5 189L126 158L94.5 126M346 410L410 378L441 346L472 284L472 189L441 94.5L378 31.5L315 0"
        },
        "6": {
            advance: 662,
            path: "M536 567L504 536L536 504L567 536L567 567L536 630L472 662L378 662L284 630L220 567L158 472L126 378L94.5 252L94.5 126L126 63L158 31.5L220 0L315 0L410 31.5L472 94.5L504 158L504 252L472 315L441 346L378 378L284 378L220 346L158 284L126 220M378 662L315 630L252 567L189 472L158 378L126 252L126 94.5L158 31.5M315 0L378 31.5L441 94.5L472 158L472 284L441 346"
        },
        "7": {
            advance: 662,
            path: "M189 662L126 472M598 662L567 567L504 472L346 284L284 189L252 126L220 0M504 472L315 284L252 189L220 126L189 0M158 567L252 662L315 662L472 567M189 598L252 630L315 630L472 567L536 567L567 598L598 662"
        },
        "8": {
            advance: 662,
            path: "M346 662L252 630L220 598L189 536L189 441L220 378L284 346L378 346L504 378L536 410L567 472L567 567L536 630L441 662L346 662M346 662L284 630L252 598L220 536L220 441L252 378L284 346M378 346L472 378L504 410L536 472L536 567L504 630L441 662M284 346L158 315L94.5 252L63 189L63 94.5L94.5 31.5L189 0L315 0L441 31.5L472 63L504 126L504 220L472 284L441 315L378 346M284 346L189 315L126 252L94.5 189L94.5 94.5L126 31.5L189 0M315 0L410 31.5L441 63L472 126L472 252L441 315"
        },
        "9": {
            advance: 662,
            path: "M536 441L504 378L441 315L378 284L284 284L220 315L189 346L158 410L158 504L189 567L252 630L346 662L441 662L504 630L536 598L567 536L567 410L536 284L504 189L441 94.5L378 31.5L284 0L189 0L126 31.5L94.5 94.5L94.5 126L126 158L158 126L126 94.5M220 315L189 378L189 504L220 567L284 630L346 662M504 630L536 567L536 410L504 284L472 189L410 94.5L346 31.5L284 0"
        },
        "B": {
            advance: 756,
            path: "M284 662L94.5 0M315 662L126 0M189 662L536 662L630 630L662 567L662 504L630 410L598 378L504 346M536 662L598 630L630 567L630 504L598 410L567 378L504 346M220 346L504 346L567 315L598 252L598 189L567 94.5L504 31.5L378 0L0 0M504 346L536 315L567 252L567 189L536 94.5L472 31.5L378 0"
        },
        "C": {
            advance: 662,
            path: "M567 598L598 598L630 662L598 472L598 536L567 598L536 630L472 662L378 662L284 630L220 567L158 472L126 378L94.5 252L94.5 158L126 63L158 31.5L252 0L346 0L410 31.5L472 94.5L504 158M378 662L315 630L252 567L189 472L158 378L126 252L126 158L158 63L189 31.5L252 0"
        },
        "E": {
            advance: 724,
            path: "M284 662L94.5 0M315 662L126 0M441 472L378 220M189 662L662 662L630 472L630 662M220 346L410 346M0 0L472 0L536 158L441 0"
        },
        "G": {
            advance: 693,
            path: "M567 598L598 598L630 662L598 472L598 536L567 598L536 630L472 662L378 662L284 630L220 567L158 472L126 378L94.5 252L94.5 158L126 63L158 31.5L252 0L315 0L410 31.5L472 94.5L536 220M378 662L315 630L252 567L189 472L158 378L126 252L126 158L158 63L189 31.5L252 0M315 0L378 31.5L441 94.5L504 220M410 220L630 220"
        },
        "L": {
            advance: 630,
            path: "M284 662L94.5 0M315 662L126 0M189 662L410 662M0 0L472 0L536 189L441 0"
        },
        "N": {
            advance: 788,
            path: "M284 662L94.5 0M284 662L504 94.5M284 567L504 0M693 662L504 0M189 662L284 662M598 662L788 662M0 0L189 0"
        },
        "R": {
            advance: 756,
            path: "M284 662L94.5 0M315 662L126 0M189 662L536 662L630 630L662 567L662 504L630 410L598 378L504 346L220 346M536 662L598 630L630 567L630 504L598 410L567 378L504 346M378 346L441 315L472 284L504 31.5L536 0L598 0L630 63L630 94.5M472 284L536 63L567 31.5L598 31.5L630 63M0 0L220 0"
        },
        "S": {
            advance: 724,
            path: "M598 598L630 598L662 662L630 472L630 536L598 598L567 630L472 662L346 662L252 630L189 567L189 504L220 441L252 410L472 284L536 220M189 504L252 441L472 315L504 284L536 220L536 126L504 63L472 31.5L378 0L252 0L158 31.5L126 63L94.5 126L94.5 189L63 0L94.5 63L126 63"
        },
        "W": {
            advance: 819,
            path: "M252 662L189 0M284 662L220 63M504 662L189 0M504 662L441 0M536 662L472 63M756 662L441 0M158 662L378 662M662 662L850 662"
        }
    };

    // The width of the plotter's pen, and the heights of the prices and the companies' initials.
    const SPI_PEN_WIDTH = 3;
    const SPI_PRICE_HEIGHT = 59;
    const SPI_INITIALS_HEIGHT = 34;

    // Its prices, in pounds, row by row, each row going on from the end of the one before.  The
    // first square holds two, 0 and 5, either side of a diagonal line.
    const SPI_PRICES = [
        [[0, 5], 10, 16, 24, 34, 42, 49, 55, 61],
        [67, 71, 76, 82, 90, 100, 112, 126, 142],
        [160, 180, 205, 230, 255, 280, 300, 320, 340]
    ];

    const SPI_COLUMN_WIDTH = (SPI_LENGTH - 2 * SPI_MARGIN) / SPI_PRICES[0].length;
    const SPI_ROW_HEIGHT = (SPI_BREADTH - 2 * SPI_MARGIN) / SPI_PRICES.length;

    // Its prices in order along the band, which is one long one (the rulebook's section 6.3).
    const SPI_STEPS = SPI_PRICES.flat(2);

    const isInSquare = (square, price) => square === price ||
        (Array.isArray(square) && square.includes(price));

    /**
     * Gets where a token goes on the share price index at the price, in the given place among those
     * there: under the price, two side by side, and any more on top of those, a little up and to
     * the right of them.  In the first square, 0 is to the left and 5 to the right, so its places
     * for 0 are the even ones, and for 5, the odd ones.
     */
    const getSpiPlace = (price, place) => {

        const row = SPI_PRICES.findIndex(prices =>
            prices.some(square => isInSquare(square, price)));
        const column = SPI_PRICES[row].findIndex(square => isInSquare(square, price));
        const layer = Math.floor(place / 2);

        const x = SPI_MARGIN + column * SPI_COLUMN_WIDTH + 85 + 146 * (place % 2) + 24 * layer;
        const y = SPI_MARGIN + row * SPI_ROW_HEIGHT + 250 - 24 * layer;

        // Turned a quarter clockwise, as the index is.
        return { spiX: Math.round(SPI_BREADTH - y), spiY: Math.round(x) };
    };

    /**
     * Gets where the company's token goes on the share price index at par, the price its shares
     * start at: under the price in its square, next to the tokens of any others that start at the
     * same.
     */
    const getParPlace = ({ code, price }) => getSpiPlace(
        price,
        SHARE_COMPANIES.filter(company => company.price === price)
            .findIndex(company => company.code === code));

    /**
     * Gets the share price that the token is at on the share price index: that of the square its
     * centre is in, or the nearest square, if it's been put in the margin.  In the first square,
     * it's 0 in the left half, and 5 in the right.
     */
    const getSpiPrice = ({ spiX, spiY }) => {

        // Turned back a quarter, as the index is turned.
        const x = spiY - SPI_MARGIN;
        const y = SPI_BREADTH - spiX - SPI_MARGIN;

        const column =
            Math.min(Math.max(Math.floor(x / SPI_COLUMN_WIDTH), 0), SPI_PRICES[0].length - 1);
        const row = Math.min(Math.max(Math.floor(y / SPI_ROW_HEIGHT), 0), SPI_PRICES.length - 1);
        const square = SPI_PRICES[row][column];

        return Array.isArray(square)
            ? square[x - column * SPI_COLUMN_WIDTH < SPI_COLUMN_WIDTH / 2 ? 0 : 1]
            : square;
    };

    /**
     * Gets the price that a company's shares go to from the given one, after it's earned the given
     * amount and paid it as a dividend or not (the rulebook's section 6.3).  Without one, they go
     * down a step.  With one, they go up a step if it's more than half the price, and a step more
     * for each time it's the price over once, up to four steps; otherwise they stay where they are.
     * They go no further than either end of the index.
     */
    const getNextSharePrice = (price, earnings, isPaid) => {

        const steps = !isPaid || !earnings ? -1
            : earnings > price / 2 ? Math.min(Math.max(Math.floor(earnings / price), 1), 4)
            : 0;

        const index = SPI_STEPS.indexOf(price) + steps;

        return SPI_STEPS[Math.min(Math.max(index, 0), SPI_STEPS.length - 1)];
    };

    /**
     * Creates the share price index, which fills the tile tray's tab for it, as large as fits with
     * its shape: a square for each price, with the initials of the companies whose shares start at
     * that price (see SHARE_COMPANIES).
     */
    const createSharePriceIndex = (_tabularData, visualisation) => {

        visualisation.element.classList.add("board-game-1825-share-price-index");

        const element = document.createElement("div");
        element.classList.add("board-game-1825-share-price-index__content");
        element.style.setProperty("--spi-breadth", String(SPI_BREADTH));
        element.style.setProperty("--spi-length", String(SPI_LENGTH));

        // The index itself, in its shape, which holds the tokens on it.
        const space = document.createElement("div");
        space.classList.add("board-game-1825-share-price-index__space");
        element.appendChild(space);

        const svg = createSvgElement(
            "svg",
            {
                viewBox: "0 0 " + SPI_BREADTH + " " + SPI_LENGTH,
                class: "board-game-1825-share-price-index__drawing",
                role: "img",
                "aria-label": "Share price index"
            });

        space.appendChild(svg);
        Ren.VisualisationContainers.registerChildrenElement(visualisation, space);

        const index =
            createSvgElement("g", { transform: "translate(" + SPI_BREADTH + " 0) rotate(90)" });
        svg.appendChild(index);

        index.appendChild(
            createSvgElement("rect", { width: SPI_LENGTH, height: SPI_BREADTH, fill: SPI_COLOUR }));

        const columnWidth = SPI_COLUMN_WIDTH;
        const rowHeight = SPI_ROW_HEIGHT;
        const right = SPI_LENGTH - SPI_MARGIN;
        const bottom = SPI_BREADTH - SPI_MARGIN;

        const addLine = (x1, y1, x2, y2) => index.appendChild(createSvgElement(
            "line",
            {
                x1,
                y1,
                x2,
                y2,
                stroke: "#fff",
                "stroke-width": 8
            }));

        // Text in the plotter's lettering, of the given height, from the left end of its baseline.
        const addLabel = (text, x, y, height) => {

            const scale = height / PLOTTER_CAP_HEIGHT;

            const label = createSvgElement(
                "g",
                {
                    transform: "translate(" + x + " " + y + ") scale(" + scale + " " + -scale + ")",
                    fill: "none",
                    stroke: "#fff",
                    "stroke-width": SPI_PEN_WIDTH / scale,
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round"
                });

            let glyphX = 0;

            for (const character of text) {

                const glyph = PLOTTER_GLYPHS[character];

                if (!glyph) continue;

                label.appendChild(createSvgElement(
                    "path",
                    {
                        d: glyph.path,
                        transform: "translate(" + glyphX + " 0)"
                    }));
                glyphX += glyph.advance;
            }

            index.appendChild(label);
        };

        for (let column = 1; column < SPI_PRICES[0].length; column++) {

            addLine(
                SPI_MARGIN + column * columnWidth,
                SPI_MARGIN,
                SPI_MARGIN + column * columnWidth,
                bottom);
        }

        for (let row = 1; row < SPI_PRICES.length; row++) {
            addLine(SPI_MARGIN, SPI_MARGIN + row * rowHeight, right, SPI_MARGIN + row * rowHeight);
        }

        index.appendChild(createSvgElement(
            "rect",
            {
                x: SPI_MARGIN,
                y: SPI_MARGIN,
                width: right - SPI_MARGIN,
                height: bottom - SPI_MARGIN,
                fill: "none",
                stroke: "#fff",
                "stroke-width": 13
            }));

        SPI_PRICES.forEach((prices, row) => prices.forEach((price, column) => {

            const x = SPI_MARGIN + column * columnWidth;
            const y = SPI_MARGIN + row * rowHeight;

            if (Array.isArray(price)) {

                addLine(x, y + rowHeight, x + columnWidth, y);
                addLabel(String(price[0]), x + 32, y + 190, SPI_PRICE_HEIGHT);
                addLabel(String(price[1]), x + 222, y + 190, SPI_PRICE_HEIGHT);
                return;
            }

            addLabel(String(price), x + 33, y + 190, SPI_PRICE_HEIGHT);

            SHARE_COMPANIES.filter(company => company.price === price)
                .forEach((company, line) =>
                    addLabel(company.code, x + 30, y + 53 + 50 * line, SPI_INITIALS_HEIGHT));
        }));

        return {
            element
        };
    };

    /**
     * Creates the token tray, shown in a popup window (isPopup), which is dragged by the tray's
     * background: it holds the companies' tokens that aren't in use, each where it's been put.
     */
    const createTokenTray = (_tabularData, visualisation) => {

        // The tray's popup window's content, which is the tray's visualisation's element.
        visualisation.element?.classList.add("board-game-1825-token-tray-popup");

        const tray = document.createElement("div");
        tray.classList.add("board-game-1825-token-tray");

        Ren.VisualisationContainers.registerChildrenElement(visualisation, tray);

        tray.addEventListener("mousedown", event => {

            if (event.button === 0 && event.target === tray) dragPopupWindow(tray, event);
        });

        return {
            element: tray
        };
    };

    // The money the bank starts with, in pounds, before the players are given theirs from it.
    const STARTING_BANK_BALANCE = 5000;

    // All the company credits there are, in pounds, which the bank has until companies are given
    // some.  It's what came with Unit 1, by fwtwr.com's inventory of it, as the rulebook doesn't
    // say.
    const TOTAL_COMPANY_CREDITS = 2600;

    // The bank, as the payer or payee of a transfer.  A player is their number, and a company its
    // initials.
    const BANK = "Bank";

    // The bank's company credits, as the payer or payee of a transfer.  They're a separate kind of
    // money, which only companies and the bank have, so they have a balance of their own.
    const CREDITS_SUPPLY = "Credits";

    const isPlayerNumber = (payerOrPayee) => Number.isFinite(payerOrPayee);

    const isCompanyCode = (payerOrPayee) =>
        SHARE_COMPANIES.some(company => company.code === payerOrPayee);

    // The transfers of money whose payer isn't yet shown without it, and whose payee isn't yet
    // shown with it.  The money itself has moved already, so that the game can go on, and be saved,
    // while it's shown moving.
    const transfersNotShown = new Set();
    const transfersNotReceived = new Set();

    // Before the bank and the players show their money, as these are added first.
    Ren.Messages.Requests.moneyShown.handle(transfer => transfersNotShown.delete(transfer));

    Ren.Messages.Requests.moneyReceived.handle(transfer => {

        // It's not been shown at all if it couldn't be.
        transfersNotShown.delete(transfer);
        transfersNotReceived.delete(transfer);
    });

    /**
     * Gets the money to show the payer or payee with, who has the given amount: what they had
     * before any transfers that are still to be shown.
     */
    const getMoneyToShow = (payerOrPayee, money) => {

        for (const { payer, amount } of transfersNotShown) {
            if (payer === payerOrPayee) money += amount;
        }

        for (const { payee, amount } of transfersNotReceived) {
            if (payee === payerOrPayee) money -= amount;
        }

        return money;
    };

    // The bank, as it was last created, which payments are shown going to and from.
    let bankElement = null;
    let bankCreditsElement = null;

    /**
     * Creates the bank, shown in a small popup window (isPopup), which is dragged by it: the money
     * the bank has, which goes up by each payment it receives, and down by what it pays.  It's
     * the visualisation's balance, so is saved with the game.  Under it are the company credits it
     * has, which are all those that the companies don't, so aren't saved themselves.
     */
    const createBank = (_tabularData, visualisation) => {

        visualisation.balance ??= STARTING_BANK_BALANCE;

        // The bank's popup window's content, which is the bank's visualisation's element.
        visualisation.element?.classList.add("board-game-1825-bank-popup");

        const bank = document.createElement("div");
        bank.classList.add("board-game-1825-bank");

        const money = document.createElement("div");
        money.classList.add("board-game-1825-bank__money");

        const credits = document.createElement("div");
        credits.classList.add(
            "board-game-1825-bank__money",
            "board-game-1825-bank__money--credits");
        credits.title = "The bank's company credits";

        bank.append(money, credits);

        const showBalance = () => {

            const companies = playersVisualisation?.companies ?? [];
            const creditsHeld = companies.reduce((total, company) => total + company.credits, 0);

            money.textContent = "Bank " + formatPounds(getMoneyToShow(BANK, visualisation.balance));
            credits.textContent = "Credits " +
                formatPounds(getMoneyToShow(CREDITS_SUPPLY, TOTAL_COMPANY_CREDITS - creditsHeld));
        };

        showBalance();

        Ren.Messages.Requests.moneySent.handle(({ payer, payee, amount }) => {

            if (payer === BANK) visualisation.balance -= amount;
            if (payee === BANK) visualisation.balance += amount;
        });

        Ren.Messages.Requests.moneyShown.handle(showBalance);
        Ren.Messages.Requests.moneyReceived.handle(showBalance);

        // The players, who have the companies, may be created after the bank, which sends this.
        Ren.Messages.Requests.gameStateChanged.handle(showBalance);

        Ren.Messages.Requests.bankMoneyGiven.handle(amount => {

            visualisation.balance -= amount;
            showBalance();
        });

        bank.addEventListener("mousedown", event => {

            if (event.button === 0) dragPopupWindow(bank, event);
        });

        bankElement = money;
        bankCreditsElement = credits;

        return {
            element: bank
        };
    };

    // The times, in milliseconds, that a payment takes to appear, waits there, and takes to go to
    // the payee, and waits there before it disappears.
    const PAYMENT_APPEAR_TIME = 250;
    const PAYMENT_PAUSE = 450;
    const PAYMENT_MOVE_TIME = 400;
    const PAYMENT_END_PAUSE = 500;

    /**
     * Gets the element showing the money that the payer or payee of a transfer has, or null for
     * none.
     */
    const getMoneyElement = (payerOrPayee) =>
        payerOrPayee === BANK ? bankElement
            : payerOrPayee === CREDITS_SUPPLY ? bankCreditsElement
            : isCompanyCode(payerOrPayee) ? getCompanyCreditsElement(payerOrPayee)
            : getPlayerMoneyElement(payerOrPayee);

    /**
     * Creates the payment animation, which is hidden until money is transferred (see
     * transferMoney). Then it appears over the payer's money, or the card that's the reason for the
     * payment, as the amount, goes to the payee's, and is hidden again, and the payee is told
     * they've received it.  Payments made together are shown one after another.  One between a
     * company and the bank's company credits is shown as those, rather than as money.
     */
    const createPaymentAnimation = () => {

        // A popover, as that's shown over everything, including Ren's popup windows, wherever it is
        // in the page.
        const element = document.createElement("div");
        element.classList.add("board-game-1825-payment");
        element.popover = "manual";

        const showPayment = async (transfer) => {

            const { payer, payee, amount, card } = transfer;
            const isCredits = [payer, payee].includes(CREDITS_SUPPLY);
            const source = (card && getCardWindow(card)) ?? getMoneyElement(payer);

            // Centred on the middle of the element it's over, at the given scale.
            const getFrame = (target, scale, opacity) => {

                const rect = target.getBoundingClientRect();

                return {
                    transform: "translate(" + (rect.left + rect.width / 2) + "px, " +
                        (rect.top + rect.height / 2) + "px) " +
                        "translate(-50%, -50%) scale(" + scale + ")",
                    opacity
                };
            };

            try {
                if (!source?.isConnected || !getMoneyElement(payee)?.isConnected) return;

                element.textContent = formatPounds(amount) + (isCredits ? " company credits" : "");
                element.classList.toggle("board-game-1825-payment--credits", isCredits);
                element.showPopover();

                const appearance = animateMove(
                    element,
                    [getFrame(source, 0.5, 0), getFrame(source, 1, 1)],
                    PAYMENT_APPEAR_TIME);
                await appearance.finished;

                Ren.Messages.Requests.moneyShown.notify(transfer);
                await wait(PAYMENT_PAUSE);

                // Found now, as the players may have been arranged again since it appeared.
                const destination = getMoneyElement(payee);

                if (!destination?.isConnected) {

                    element.hidePopover();
                    appearance.cancel();
                    return;
                }

                const move = animateMove(
                    element,
                    [getFrame(source, 1, 1), getFrame(destination, 1, 1)],
                    PAYMENT_MOVE_TIME);
                await move.finished;
                await wait(PAYMENT_END_PAUSE);

                element.hidePopover();
                appearance.cancel();
                move.cancel();
            }
            finally {
                // Whether or not it could be shown, as it's been paid.
                Ren.Messages.Requests.moneyReceived.notify(transfer);
            }
        };

        let lastPayment = Promise.resolve();

        Ren.Messages.Requests.moneySent.handle(transfer => {
            lastPayment = lastPayment.catch(() => {})
                .then(() => transfer.startAfter)
                .catch(() => {})
                .then(() => showPayment(transfer));
        });

        return {
            element
        };
    };

    // The stages of the game.  It starts with the private companies, which are shuffled, dealt to
    // the players and paid for (the rulebook's section 3.1), and then has rounds of share dealing
    // and railway operation in turn, until it's over.
    const GAME_STAGES = Object.freeze({
        PrivateCompanies: "PrivateCompanies",
        ShareDealing: "ShareDealing",
        RailwayOperation: "RailwayOperation",
        GameOver: "GameOver"
    });

    // The game's phases, which set the tiles and trains in use.  The first 3 train bought starts
    // Phase Two, and the first 5 train Phase Three (the rulebook's section 4.7).
    const GAME_PHASES = Object.freeze({
        One: "One",
        Two: "Two",
        Three: "Three"
    });

    // The parts of a turn, by the stage they're in.  A share dealing turn has only the one, as
    // players sell and buy in it in any order. Railway operation starts with the private companies'
    // revenue, and then forming any companies that can be, and then each company's turn has the
    // other parts, in this order (the rulebook's section 4), which has trains bought last, so that
    // they can't run until the company's next turn.
    const TURN_PARTS = Object.freeze({

        // Private companies.
        ShuffleAndDeal: "ShuffleAndDeal",
        BuyPrivateCompany: "BuyPrivateCompany",
        // Share dealing.
        DealShares: "DealShares",
        // Railway operation.
        PayPrivateCompanies: "PayPrivateCompanies",
        FormCompanies: "FormCompanies",
        BuildRailway: "BuildRailway",
        BuildBase: "BuildBase",
        RunTrains: "RunTrains",
        DecideDividend: "DecideDividend",
        PayDividend: "PayDividend",
        BuyTrains: "BuyTrains"
    });

    const GAME_STAGE_NAMES = {
        [GAME_STAGES.PrivateCompanies]: "Private companies",
        [GAME_STAGES.ShareDealing]: "Share dealing",
        [GAME_STAGES.RailwayOperation]: "Operating round",
        [GAME_STAGES.GameOver]: "Game over"
    };

    const TURN_PART_NAMES = {
        [TURN_PARTS.ShuffleAndDeal]: "Shuffle and deal",
        [TURN_PARTS.BuyPrivateCompany]: "Buy private companies",
        [TURN_PARTS.DealShares]: "Share dealing",
        [TURN_PARTS.PayPrivateCompanies]: "Private companies' revenue",
        [TURN_PARTS.FormCompanies]: "Form companies",
        [TURN_PARTS.BuildRailway]: "Lay track",
        [TURN_PARTS.BuildBase]: "Build a base",
        [TURN_PARTS.RunTrains]: "Run trains",
        [TURN_PARTS.DecideDividend]: "Decide dividend",
        [TURN_PARTS.PayDividend]: "Pay dividend",
        [TURN_PARTS.BuyTrains]: "Buy trains"
    };

    // The parts of a company's turn, in order.
    const COMPANY_TURN_PARTS = [
        TURN_PARTS.BuildRailway,
        TURN_PARTS.BuildBase,
        TURN_PARTS.RunTrains,
        TURN_PARTS.DecideDividend,
        TURN_PARTS.PayDividend,
        TURN_PARTS.BuyTrains
    ];

    /**
     * Gets what's to be done in the part of the company's turn, as a prompt, and the buttons that
     * finish it, each with its text and the part that's next, or null for the end of the turn.
     * Running trains isn't one of them, as it has its own (see createCompanyTurn). The earnings are
     * what its trains have earned this turn, or null if that isn't known, as in a game saved before
     * it was.
     */
    const getCompanyTurnPart = (turnPart, companyCode, earnings) => {

        switch (turnPart) {

            case TURN_PARTS.BuildRailway: return {
                prompt: "Lay up to two tiles.",
                buttons: [{ text: "Done", next: TURN_PARTS.BuildBase }]
            };

            case TURN_PARTS.BuildBase: return {
                prompt: "Put a token on another station?",
                buttons: [
                    { text: "Done", next: TURN_PARTS.RunTrains },
                    { text: "Skip", next: TURN_PARTS.RunTrains }
                ]
            };

            case TURN_PARTS.DecideDividend: {

                const price = getSharePrice(companyCode);

                return {
                    prompt: (earnings ? "It earned " + formatPounds(earnings) + ". " : "") +
                        "Pay a dividend?" + (price === null ? "" :
                            " If so, its shares " + describeSharePriceChange(
                                price,
                                getNextSharePrice(price, earnings ?? 0, true)) +
                            "; if not, they " +
                                describeSharePriceChange(
                                    price,
                                    getNextSharePrice(price, earnings ?? 0, false)) +
                                "."),
                    buttons: [
                        { text: "Pay dividend", next: TURN_PARTS.PayDividend },
                        { text: "Keep earnings", next: TURN_PARTS.BuyTrains }
                    ]
                };
            }

            // It's paid as this is finished.
            case TURN_PARTS.PayDividend: {

                const dividends = getDividends(companyCode, earnings ?? 0);
                const total = dividends.reduce((sum, { amount }) => sum + amount, 0);

                return {
                    prompt: total
                        ? formatPounds(earnings / SHARES_PER_COMPANY) + " a share: " + dividends
                            .map(({ playerNumber, amount }) =>
                                getPlayerName(playerNumber) + " " + formatPounds(amount))
                            .join(", ")
                        : "There's nothing to pay.",
                    buttons: [{
                        text: total ? "Pay " + formatPounds(total) : "Done",
                        next: TURN_PARTS.BuyTrains
                    }]
                };
            }

            default: return {
                prompt: getBuyTrainsPrompt(companyCode),
                buttons: [{ text: "Done", next: null }]
            };
        }
    };

    /**
     * Gets the cards that are for sale (the rulebook's sections 3.2 and 5.1): the cheapest private
     * company, until they've all been bought, and then each company's director's certificate, until
     * that's been bought, or one of its ordinary shares.  Companies' shares are sold in order of
     * price, the dearest first. Where companies have the same price, they're sold together, and the
     * next are for sale too once all of any one of them's have been bought.
     */
    const getCardsForSale = () => {

        const unsold = Ren.VisualisationCollection.getVisualisations()
            .filter(piece => (isPrivateCompany(piece) || isShare(piece)) && !isHeld(piece));

        const privateCompanies = unsold
            .filter(isPrivateCompany)
            .sort((first, second) => getCardPrice(first) - getCardPrice(second));

        if (privateCompanies.length) return [privateCompanies[0]];

        const cards = [];
        const prices = Array.from(new Set(SHARE_COMPANIES.map(company => company.price)))
            .sort((first, second) => second - first);

        for (const price of prices) {

            const unsoldByCompany = SHARE_COMPANIES
                .filter(company => company.price === price)
                .map(company =>
                    unsold.filter(piece => isShare(piece) && piece.companyCode === company.code));

            for (const shares of unsoldByCompany) {

                if (shares.length) {
                    cards.push(shares.find(share => share.isDirector === true) ?? shares[0]);
                }
            }

            if (unsoldByCompany.every(shares => shares.length)) break;
        }

        return cards;
    };

    /**
     * Gets what a private company or share certificate is called where it's for sale, which is
     * short, to fit in the hint.
     */
    const getCardName = (card) => isPrivateCompany(card)
        ? PRIVATE_COMPANIES.find(company => company.code === card.companyCode)
            .name.replace(/ Railway$/, "")
        : card.companyCode + (card.isDirector === true ? " director's" : "");

    /**
     * Gets the hint for the share dealing round of the given number: what's for sale, in the first.
     * Nothing can be sold by players in that, and only one thing at a time bought in any (the
     * rulebook's section 5).
     */
    const getShareDealingHint = (roundNumber) => {

        const cards = getCardsForSale();

        if (roundNumber !== 1) {

            return "Sell any shares, and buy a " +
                (cards.some(isPrivateCompany) ? "private company" : "share") + " or pass.";
        }

        if (!cards.length) return "There's nothing left to buy, so pass.";

        // With its price if there's only one, as there isn't room for more.
        return "Buy " + cards.map(getCardName).join(" or ") +
            (cards.length === 1 ? " (" + formatPounds(getCardPrice(cards[0])) + ")" : "") +
                ", or pass.";
    };

    /**
     * Gets the hint for the state the game is in: what can be done now, or an empty string for a
     * part of a turn that can't be played yet.
     */
    const getHint = ({ turnPart, roundNumber, companyCode, playerNumber }) => {

        switch (turnPart) {

            case TURN_PARTS.ShuffleAndDeal: return "Start a game, or load a saved one.";
            case TURN_PARTS.BuyPrivateCompany:
                return "Wait while the private companies are paid for.";
            case TURN_PARTS.DealShares: return getShareDealingHint(roundNumber);
            case TURN_PARTS.PayPrivateCompanies: return "The private companies pay their owners.";

            case TURN_PARTS.FormCompanies:
                return companyCode ? companyCode + " is being formed." : "";

            default: return COMPANY_TURN_PARTS.includes(turnPart) && companyCode && playerNumber
                ? getPlayerName(playerNumber) + " is in charge of " + companyCode +
                    ", as its director."
                : "";
        }
    };

    /**
     * Creates the state of a new game: the private companies are about to be shuffled and dealt, so
     * it's no player's turn yet, and no one has the Priority Deal until they've been paid for.
     */
    // How many operating rounds there are between share dealing rounds in each phase.  A new phase
    // changes that only after the share dealing round that follows it, as it's set as the operating
    // rounds start (the rulebook's sections 4.7 and 6.1).
    const OPERATING_ROUND_COUNTS = Object.freeze({
        [GAME_PHASES.One]: 1,
        [GAME_PHASES.Two]: 2,
        [GAME_PHASES.Three]: 3
    });

    const createNewGameState = () => ({
        stage: GAME_STAGES.PrivateCompanies,
        // How many rounds of share dealing there have been, with the one it's in.  A game saved
        // before these were counted doesn't have it.
        shareDealingRoundCount: null,
        phase: GAME_PHASES.One,
        // Which round of share dealing or railway operation it is: share dealing's are counted from
        // the start of the game, and railway operation's since the last share dealing.
        roundNumber: null,
        // How many operating rounds there are between this share dealing round and the next, which
        // is set by the phase as they start (see OPERATING_ROUND_COUNTS).  A game saved before it
        // was has only one.
        operatingRoundCount: null,
        // Whose turn it is, and which part of it.  In railway operation, it's a company's turn,
        // which the player takes as its director or receiver.
        playerNumber: null,
        companyCode: null,
        turnPart: TURN_PARTS.ShuffleAndDeal,
        // What the operating company's trains have earned this turn, once they've been run.
        companyEarnings: null,
        // The player who goes first in the next share dealing round: the one with the cheapest
        // private company, and then, after each round, the one at the left of the last to buy.
        priorityDealPlayerNumber: null
    });

    const getPlayerName = (playerNumber) =>
        playersVisualisation?.players[playerNumber - 1]?.name ?? "Player " + playerNumber;

    // The times, in milliseconds, that the cards take to gather in a pack, and to turn half over,
    // and each time they're shuffled, and how many times that is. Then the times each card takes to
    // be dealt, and between one being dealt and the next.
    const GATHER_TIME = 800;
    const HALF_TURN_TIME = 180;
    const SHUFFLE_TIME = 520;
    const SHUFFLE_COUNT = 3;
    const DEAL_TIME = 550;
    const DEAL_INTERVAL = 150;

    // Once they're dealt, the time until the players are put in order, and the times their panels
    // take to rise, wait there, and go to their new places, in milliseconds, and how much later
    // each player's goes there than the one before.
    const REORDER_DELAY = 1000;
    const REORDER_RISE_TIME = 400;
    const REORDER_PAUSE = 500;
    const REORDER_MOVE_TIME = 300;
    const REORDER_MOVE_INTERVAL = 150;

    // The z-index of what's moving in these animations, over Ren's popup windows.
    const MOVING_Z_INDEX = 2147483000;

    const wait = (time) => new Promise(resolve => window.setTimeout(resolve, time));

    /**
     * Animates the element between the keyframes, after the delay, if any, staying at the last
     * until the animation is cancelled.  It does so even if the browser asks for reduced motion, as
     * it does wherever Windows has its animations off, such as over Remote Desktop, as these show
     * what's happening in the game.
     */
    const animateMove = (element, keyframes, duration, delay = 0) => element.animate(
        keyframes,
        {
            duration,
            delay,
            easing: "ease-in-out",
            fill: "both"
        });

    // The animation each card's popup window was last moved by, which holds it where it went.
    const movesByWindow = new WeakMap();

    /**
     * Lets the card's popup window go back to where it's laid out, from where it was moved to.
     */
    const releaseWindow = (popupWindow) => {

        movesByWindow.get(popupWindow)?.cancel();
        movesByWindow.delete(popupWindow);
    };

    /**
     * Moves the card's popup window between the keyframes, and holds it at the last, in place of
     * where it was last moved to.
     */
    const moveWindow = (popupWindow, keyframes, duration) => {

        releaseWindow(popupWindow);

        const animation = animateMove(popupWindow, keyframes, duration);
        movesByWindow.set(popupWindow, animation);

        return animation.finished;
    };

    /**
     * Shows the back of the card in the popup window, which is blank, or its face.
     */
    const setFaceDown = (popupWindow, isFaceDown) => {

        popupWindow.querySelector(".board-game-1825-card-back")?.remove();

        if (!isFaceDown) return;

        const back = document.createElement("div");
        back.classList.add("board-game-1825-card-back");

        popupWindow.appendChild(back);
    };

    /**
     * Turns the card in the popup window face down, by narrowing it to its edge and widening it
     * again.  getFrame gets its keyframe for the part of its width that shows.
     */
    const turnFaceDown = async (popupWindow, getFrame) => {

        await moveWindow(popupWindow, [getFrame(1), getFrame(0)], HALF_TURN_TIME);
        setFaceDown(popupWindow, true);
        await moveWindow(popupWindow, [getFrame(0), getFrame(1)], HALF_TURN_TIME);
    };

    /**
     * Asks for the number of players and their names, in a dialog over the page, starting with the
     * players there are.  Returns their names, or null if it's cancelled.  A player whose name is
     * left blank is given their number.
     */
    const askForPlayers = () => new Promise(resolve => {

        const { players } = playersVisualisation;
        const getDefaultName = index => "Player " + (index + 1);

        // Players who hold something, such as in a game saved with the page, can't be left out.
        const highestHolder = Ren.ArrayUtils.maxValue(
            getHeldPieces().map(piece => piece.playerNumber || 0));
        const fewestPlayers = Math.max(MIN_PLAYERS, highestHolder);

        const dialog = document.createElement("dialog");
        dialog.classList.add("board-game-1825-new-game");
        dialog.setAttribute("aria-label", "Start game");

        const form = document.createElement("form");
        form.method = "dialog";
        form.classList.add("board-game-1825-new-game__form");

        const title = document.createElement("h2");
        title.classList.add("board-game-1825-new-game__title");
        title.textContent = "Start game";

        const counts = document.createElement("fieldset");
        counts.classList.add("board-game-1825-new-game__counts");

        const legend = document.createElement("legend");
        legend.textContent = "Number of players";
        counts.appendChild(legend);

        const names = document.createElement("div");
        names.classList.add("board-game-1825-new-game__names");

        const nameInputs = Array.from({ length: MAX_PLAYERS }, (_item, index) => {

            const label = document.createElement("label");
            label.classList.add("board-game-1825-new-game__name");

            const text = document.createElement("span");
            text.textContent = getDefaultName(index);

            const input = document.createElement("input");
            input.type = "text";
            input.maxLength = 30;
            input.spellcheck = false;
            input.autocomplete = "off";
            input.placeholder = "Name";

            // A name that's only a player's number is left to be filled in.
            const name = players[index]?.name ?? "";
            input.value = /^Player \d+$/.test(name) ? "" : name;

            label.append(text, input);
            names.appendChild(label);

            return input;
        });

        // The names of players beyond the number chosen are hidden, but keep their space, so the
        // dialog stays the same size, and what's in them, in case the number is raised again.
        const showNames = (playerCount) => nameInputs.forEach((input, index) => {

            input.disabled = index >= playerCount;
            input.parentElement.style.visibility = input.disabled ? "hidden" : "";
        });

        const startingCount = Math.min(MAX_PLAYERS, Math.max(fewestPlayers, players.length));

        for (let playerCount = MIN_PLAYERS; playerCount <= MAX_PLAYERS; playerCount++) {

            const label = document.createElement("label");
            label.classList.add("board-game-1825-new-game__count");

            const input = document.createElement("input");
            input.type = "radio";
            input.name = "playerCount";
            input.value = String(playerCount);
            input.checked = playerCount === startingCount;
            input.disabled = playerCount < fewestPlayers;

            if (input.disabled) label.title = "Players who are holding anything can't be left out";

            input.addEventListener("change", () => showNames(playerCount));

            label.append(input, String(playerCount));
            counts.appendChild(label);
        }

        const buttons = document.createElement("div");
        buttons.classList.add("board-game-1825-new-game__buttons");

        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.classList.add("board-game-1825-new-game__button");
        cancelButton.textContent = "Cancel";
        cancelButton.addEventListener("click", () => dialog.close());

        const startButton = document.createElement("button");
        startButton.value = "start";
        startButton.classList.add(
            "board-game-1825-new-game__button",
            "board-game-1825-new-game__button--start");
        startButton.textContent = "Shuffle and deal";

        buttons.append(startButton, cancelButton);
        form.append(title, counts, names, buttons);
        dialog.appendChild(form);

        // Closed by either button, Enter or Escape.
        dialog.addEventListener("close", () => {

            dialog.remove();

            resolve(dialog.returnValue !== "start" ? null : nameInputs
                .filter(input => !input.disabled)
                .map((input, index) => input.value.trim() || getDefaultName(index)));
        });

        showNames(startingCount);
        document.body.appendChild(dialog);
        dialog.showModal();
        nameInputs[0].focus();
    });

    /**
     * Sets the players to those with the given names.
     */
    const setPlayers = (names) => {

        playersVisualisation.players =
            names.map((name, index) => ({ ...playersVisualisation.players[index], name }));

        showPlayers();
        refreshGameState?.();

        Ren.VisualisationSettingsSynchroniser.commitChange(playersVisualisation);
    };

    /**
     * Gets an array's items in a random order, each order as likely as any other.
     */
    const getShuffled = (items) => {

        const shuffled = items.slice();

        for (let index = shuffled.length - 1; index > 0; index--) {

            const other = Math.floor(Math.random() * (index + 1));
            [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
        }

        return shuffled;
    };

    /**
     * Gets the cards dealt at the start of the game, one for each player, cheapest first: the
     * private companies, and then, for a fifth player, the LNWR's director's certificate.
     */
    const getCardsToDeal = (playerCount) => {

        const visualisations = Ren.VisualisationCollection.getVisualisations();

        return [
            ...PRIVATE_COMPANIES
                .toSorted((first, second) => first.price - second.price)
                .map(company => visualisations.find(piece => isPrivateCompany(piece) &&
                    piece.companyCode === company.code)),
            visualisations.find(piece => isShare(piece) && piece.isDirector === true &&
                piece.companyCode === "LNWR")
        ].filter(Boolean).slice(0, playerCount);
    };

    /**
     * Arranges what the players hold now, rather than shortly, so it's where it's going.
     */
    const arrangePlayersAtOnce = () => {

        window.clearTimeout(arrangeTimer);
        arrangePlayersNow();
    };

    /**
     * Gathers the cards from where they are into a pack in the centre of the browser's window,
     * turns them face down, and shuffles them, over the page, which is dimmed.  They're left there,
     * held by their animations, to be dealt.  Returns them in the order they're to be dealt, from
     * the top.
     */
    const shuffleCards = async (cards) => {

        // Any that are held, as in a game saved with the page, are taken back, so they aren't laid
        // out again as others are dealt.  The rest are the size they go back to when they're no
        // longer held (see dropCard).
        cards.forEach(card => {

            if (isHeld(card)) {
                delete card.playerNumber;
            }
            else {
                card.bankWidth = getCardWindow(card).clientWidth;
            }
        });

        arrangePlayersAtOnce();

        const rects =
            new Map(cards.map(card => [card, getCardWindow(card).getBoundingClientRect()]));
        const packWidth = Ren.ArrayUtils.maxValue(
            Array.from(rects.values(), rect => rect.width));

        // A card's keyframe in the pack, at its index from the bottom, or to a side of it (-1 or
        // 1).  It's turned and scaled about its centre, as Ren sets its popup windows to be about
        // their top left.
        const getPackFrame = (card, index, { side = 0, shownWidth = 1 } = {}) => {

            const rect = rects.get(card);
            const x = window.innerWidth / 2 - (rect.left + rect.width / 2) + index +
                side * packWidth * 0.62;
            const y = window.innerHeight / 2 - (rect.top + rect.height / 2) - index * 1.5;
            const scale = packWidth / rect.width;

            return {
                transform: "translate(" + x + "px, " + y + "px) rotate(" + side * 7 + "deg) " +
                    "scale(" + scale * shownWidth + ", " + scale + ")",
                transformOrigin: "50% 50%",
                zIndex: MOVING_Z_INDEX + index
            };
        };

        const shuffle = document.createElement("div");
        shuffle.classList.add("board-game-1825-shuffle");

        document.body.appendChild(shuffle);

        try {
            animateMove(shuffle, [{ opacity: 0 }, { opacity: 1 }], GATHER_TIME);

            await Promise.all(cards.map((card, index) => moveWindow(
                getCardWindow(card),
                [
                    {
                        transform: "translate(0px, 0px) rotate(0deg) scale(1, 1)",
                        transformOrigin: "50% 50%",
                        zIndex: MOVING_Z_INDEX + index
                    },
                    getPackFrame(card, index)
                ],
                GATHER_TIME)));

            await Promise.all(cards.map((card, index) =>
                turnFaceDown(
                    getCardWindow(card),
                    shownWidth => getPackFrame(card, index, { shownWidth }))));

            // Each time, alternate cards go to each side, and back into the pack in another order.
            let pack = cards;

            for (let count = 0; count < SHUFFLE_COUNT; count++) {

                const newPack = getShuffled(pack);

                await Promise.all(pack.map((card, index) => {

                    const side = index % 2 ? 1 : -1;
                    const newIndex = newPack.indexOf(card);

                    return moveWindow(
                        getCardWindow(card),
                        [
                            getPackFrame(card, index),
                            { ...getPackFrame(card, index, { side }), offset: 0.42 },
                            { ...getPackFrame(card, newIndex, { side }), offset: 0.55 },
                            getPackFrame(card, newIndex)
                        ],
                        SHUFFLE_TIME);
                }));

                pack = newPack;
            }

            return pack.toReversed();
        }
        finally {
            shuffle.remove();
        }
    };

    /**
     * Deals the card to the player, shown going face down from the pack to its place in their
     * panel, where its face is shown at once.
     */
    const dealCard = async (card, playerNumber) => {

        const popupWindow = getCardWindow(card);
        const startRect = popupWindow.getBoundingClientRect();

        releaseWindow(popupWindow);

        card.playerNumber = playerNumber;

        Ren.VisualisationSettingsSynchroniser.commitChange(card);
        arrangePlayersAtOnce();

        const rect = popupWindow.getBoundingClientRect();

        // Over the rest of the pack.
        const zIndex = MOVING_Z_INDEX + MAX_PLAYERS;

        await moveWindow(
            popupWindow,
            [
                {
                    transform: "translate(" + (startRect.left - rect.left) + "px, " +
                        (startRect.top - rect.top) + "px) " +
                        "scale(" + startRect.width / rect.width + ")",
                    transformOrigin: "0 0",
                    zIndex
                },
                { transform: "translate(0px, 0px) scale(1)", transformOrigin: "0 0", zIndex }
            ],
            DEAL_TIME);

        setFaceDown(popupWindow, false);
        releaseWindow(popupWindow);
    };

    /**
     * Puts the players in the given order, of their numbers, with what they hold.  Their panels are
     * shown rising until they're in line with the bottom of the board, and then, after a pause,
     * going to their new places.  As the players' window would cut them off, copies of the panels
     * are what move, with the cards over them, which are windows of their own.
     */
    const reorderPlayers = async (order) => {

        const panelsElement = playersElement.querySelector(".board-game-1825-players__panels");
        const getPanels = () =>
            Array.from(panelsElement.querySelectorAll(".board-game-1825-player"));
        const pieces = getHeldPieces();

        const movers = getPanels().map((panel, index) => {

            const rect = panel.getBoundingClientRect();

            const copy = panel.cloneNode(true);
            copy.classList.add("board-game-1825-player--moving");
            copy.style.left = rect.left + window.scrollX + "px";
            copy.style.top = rect.top + window.scrollY + "px";
            copy.style.width = rect.width + "px";
            copy.style.height = rect.height + "px";

            return {
                copy,
                rect,
                newIndex: order.indexOf(index + 1),
                windows: pieces
                    .filter(piece => !isToken(piece) && piece.playerNumber === index + 1)
                    .map(getCardWindow)
                    .filter(Boolean),
                // Each panel is over the one before, and under its own cards.
                zIndex: MOVING_Z_INDEX + index * 2
            };
        });

        // Up to the bottom of the board, or, if that isn't above theirs, by their own height, but
        // not off the top of the browser's window.
        const { top, bottom, height } = movers[0].rect;
        const boardBottom = document.querySelector(".board-game-1825")
            ?.getBoundingClientRect().bottom ??
            bottom;
        const boardRise = bottom - boardBottom;
        const rise = Math.max(0, Math.min(boardRise > 0 ? boardRise : height, top));
        const risen = "translate(0px, " + -rise + "px)";

        try {
            movers.forEach(({ copy }) => document.body.appendChild(copy));
            panelsElement.style.visibility = "hidden";

            const rises = movers.flatMap(({ copy, windows, zIndex }) =>
                [copy].concat(windows).map(element => {

                    const layer = element === copy ? zIndex : zIndex + 1;

                    return animateMove(
                        element,
                        [
                            { transform: "translate(0px, 0px)", zIndex: layer },
                            { transform: risen, zIndex: layer }
                        ],
                        REORDER_RISE_TIME);
                }));

            await Promise.all(rises.map(animation => animation.finished));
            await wait(REORDER_PAUSE);

            // Where the cards are now, risen, to go from there to where they're laid out next.
            const startRects = new Map(movers.flatMap(({ windows }) =>
                windows.map(popupWindow => [popupWindow, popupWindow.getBoundingClientRect()])));

            const { players } = playersVisualisation;
            playersVisualisation.players = order.map(playerNumber => players[playerNumber - 1]);

            pieces.forEach(piece => {

                const newIndex = order.indexOf(piece.playerNumber);

                if (newIndex < 0) return;

                piece.playerNumber = newIndex + 1;
                Ren.VisualisationSettingsSynchroniser.commitChange(piece);
            });

            Ren.VisualisationSettingsSynchroniser.commitChange(playersVisualisation);

            rises.forEach(animation => animation.cancel());
            showPlayers();
            arrangePlayersAtOnce();

            const newRects = getPanels().map(panel => panel.getBoundingClientRect());

            const moves = movers.flatMap(({ copy, rect, newIndex, windows, zIndex }) => {

                const copyMove = animateMove(
                    copy,
                    [
                        { transform: risen, zIndex },
                        {
                            transform: "translate(" + (newRects[newIndex].left - rect.left) +
                                "px, 0px)",
                            zIndex
                        }
                    ],
                    REORDER_MOVE_TIME,
                    newIndex * REORDER_MOVE_INTERVAL);

                const windowMoves = windows.map(popupWindow => {

                    const startRect = startRects.get(popupWindow);
                    const newRect = popupWindow.getBoundingClientRect();
                    const x = startRect.left - newRect.left;
                    const y = startRect.top - newRect.top;

                    return animateMove(
                        popupWindow,
                        [
                            {
                                transform: "translate(" + x + "px, " + y + "px)",
                                zIndex: zIndex + 1
                            },
                            { transform: "translate(0px, 0px)", zIndex: zIndex + 1 }
                        ],
                        REORDER_MOVE_TIME,
                        newIndex * REORDER_MOVE_INTERVAL);
                });

                return [copyMove].concat(windowMoves);
            });

            await Promise.all(moves.map(animation => animation.finished));
            moves.forEach(animation => animation.cancel());
        }
        finally {
            panelsElement.style.visibility = "";
            movers.forEach(({ copy }) => copy.remove());
        }
    };

    /**
     * Shuffles the private companies and deals them, one card to each player in turn, and then puts
     * the players in order of their cards' values, cheapest first, as that's who goes first.
     * Returns the cards, in the order of the players who have them.
     */
    const dealPrivateCompanies = async () => {

        const cards = getCardsToDeal(playersVisualisation.players.length);

        // Nothing can be moved or changed until it's done.
        document.body.inert = true;

        try {
            for (const [index, card] of (await shuffleCards(cards)).entries()) {

                if (index) await wait(DEAL_INTERVAL);

                await dealCard(card, index + 1);
            }

            await wait(REORDER_DELAY);

            const order = cards.map(card => card.playerNumber);

            if (order.some((playerNumber, index) => playerNumber !== index + 1)) {
                await reorderPlayers(order);
            }
        }
        finally {
            // However it ended, no card is left face down or away from its place.
            cards.map(getCardWindow).filter(Boolean).forEach(popupWindow => {

                releaseWindow(popupWindow);
                setFaceDown(popupWindow, false);
            });

            document.body.inert = false;
        }

        return cards;
    };

    // The time, in milliseconds, between the players getting their starting money and the first of
    // them paying, and between one paying and the next.
    const STARTING_MONEY_PAUSE = 1000;
    const PAYMENT_INTERVAL = 200;

    /**
     * Gets the price of a private company or share certificate, in pounds: a director's certificate
     * is two shares.
     */
    const getCardPrice = (card) => {

        const companies = isPrivateCompany(card) ? PRIVATE_COMPANIES : SHARE_COMPANIES;
        const { price } = companies.find(company => company.code === card.companyCode);

        return isShare(card) && card.isDirector === true ? price * 2 : price;
    };

    /**
     * Transfers money: it moves at once, and is then shown moving, after any other that's still
     * being shown.  Waits until it's been shown being received, which the game needn't.  A transfer
     * has the payer and the payee, each the BANK, a player's number, the CREDITS_SUPPLY or a
     * company's initials, the amount, in pounds, and, if it isn't to be shown coming from the
     * payer's money, the card it's shown coming from, such as a private company's.  If something
     * else is to be shown first, it also has the promise of that (startAfter).
     */
    const transferMoney = (transfer) => new Promise(resolve => {

        const listener = Ren.Messages.Requests.moneyReceived.handle(received => {

            if (received !== transfer) return;

            Ren.MessageBus.removeListener(listener);
            resolve();
        });

        transfersNotShown.add(transfer);
        transfersNotReceived.add(transfer);

        // At once, so that what the payer has left is right for whatever's done next.
        Ren.Messages.Requests.moneySent.notifyImmediately(transfer);
    });

    /**
     * Has the bank pay each private company's revenue to the player who has it, if any, the
     * cheapest company's first, shown coming from its card (the rulebook's section 4.1.1).  Waits
     * until they've all been shown.
     */
    const payPrivateCompanies = () => Promise.all(getHeldPieces()
        .filter(isPrivateCompany)
        .sort((first, second) => getCardPrice(first) - getCardPrice(second))
        .map(card => {

            const { revenue } =
                PRIVATE_COMPANIES.find(company => company.code === card.companyCode);

            return transferMoney({ payer: BANK, payee: card.playerNumber, amount: revenue, card });
        }));

    // How many of a company's ten shares must have been bought for it to be formed.
    const SHARES_TO_FORM = 6;
    const SHARES_PER_COMPANY = 10;

    /**
     * Gets how many shares the certificates are of: a director's is two.
     */
    const countShares = (certificates) =>
        certificates.reduce(
            (total, certificate) => total + (certificate.isDirector === true ? 2 : 1),
            0);

    /**
     * Gets what each shareholder is due of the company's earnings, if they're paid as a dividend: a
     * tenth for each share they have (the rulebook's section 1.6). It starts with the director, and
     * goes clockwise from there.  Shares that haven't been bought are paid nothing, so the bank
     * keeps that.
     */
    const getDividends = (companyCode, earnings) => {

        const shares = getHeldPieces()
            .filter(piece => isShare(piece) && piece.companyCode === companyCode);
        const directorNumber = getDirectorNumber(companyCode, shares) ?? 1;
        const players = playersVisualisation?.players ?? [];

        return players
            .map((_player, index) => (directorNumber - 1 + index) % players.length + 1)
            .map(playerNumber => ({
                playerNumber,
                amount: countShares(shares.filter(share => share.playerNumber === playerNumber)) *
                    earnings / SHARES_PER_COMPANY
            }))
            .filter(({ amount }) => amount > 0);
    };

    /**
     * Has the bank pay the company's earnings to its shareholders, as a dividend.  It's paid at
     * once, and then shown, one shareholder after another, which the game needn't wait for.
     */
    const payDividend = (companyCode, earnings) => {

        for (const { playerNumber, amount } of getDividends(companyCode, earnings)) {
            transferMoney({ payer: BANK, payee: playerNumber, amount });
        }
    };

    /**
     * Gets the company's token on the share price index, or undefined if it's not there.
     */
    const getIndexToken = (companyCode) => Ren.VisualisationCollection.getVisualisations()
        .find(piece => isToken(piece) && piece.companyCode === companyCode &&
            Number.isFinite(piece.spiX) && Number.isFinite(piece.spiY));

    /**
     * Gets the company's share price, from where its token is on the share price index, or null if
     * it's not there.
     */
    const getSharePrice = (companyCode) => {

        const token = getIndexToken(companyCode);

        return token ? getSpiPrice(token) : null;
    };

    /**
     * Moves the company's token on the share price index to where its earnings, paid as a dividend
     * or not, take it (see getNextSharePrice), into the first place in its square that no other
     * token's in.  It moves at once, so a game saved meanwhile is right, and is then shown moving,
     * with the index's tab shown while it does. Returns the promise of its having been shown, which
     * the game needn't wait for.  The price staying the same isn't shown.
     */
    const changeSharePrice = (companyCode, earnings, isPaid) => {

        const token = getIndexToken(companyCode);
        const index = findVisualisation("BoardGame1825SharePriceIndex");

        if (!token || !index) return Promise.resolve();

        const price = getSpiPrice(token);
        const nextPrice = getNextSharePrice(price, earnings, isPaid);

        if (nextPrice === price) return Promise.resolve();

        const others = Ren.VisualisationCollection.getVisualisations().filter(piece =>
            piece !== token && isToken(piece) && Number.isFinite(piece.spiX) &&
                Number.isFinite(piece.spiY));

        // In the first square, the places for 0 are the even ones, and for 5 the odd ones.
        const square = SPI_PRICES.flat().find(candidate => isInSquare(candidate, nextPrice));
        const step = Array.isArray(square) ? 2 : 1;
        let place = Array.isArray(square) ? square.indexOf(nextPrice) : 0;

        const isTaken = () => {

            const { spiX, spiY } = getSpiPlace(nextPrice, place);

            return others.some(other =>
                Math.hypot(other.spiX - spiX, other.spiY - spiY) < TOKEN_SPI_SIZE / 2);
        };

        while (isTaken()) {
            place += step;
        }

        // The tab first, so the token's showing where it's shown moving from.
        showTabOf(index);
        const cover = coverTokens([token]);

        movePiece(token, index, null, getSpiPlace(nextPrice, place), applyTokenPosition);

        return (async () => {

            try {
                await wait(TOKEN_PAUSE);
                await cover.show(token);
                await wait(SHARE_PRICE_PAUSE);
            }
            finally {
                cover.finish();
            }
        })();
    };

    /**
     * Shows the tile tray's tab for yellow tiles, if it's not showing already.
     */
    const showYellowTiles = () => {

        const header = document.querySelector(".board-game-1825-tile-tray__tiles--yellow")
            ?.closest(".ren-tabbed-module__tab")
            ?.querySelector(":scope > .ren-tabbed-module__tab-header");

        if (header &&
            !header.parentElement.classList.contains("ren-tabbed-module__tab--selected")) {

            header.click();
        }
    };

    /**
     * Describes how the shares go from one price to the next, as "go up to £112", for example.
     */
    const describeSharePriceChange = (price, nextPrice) =>
        (nextPrice > price ? "go up to " : nextPrice < price ? "go down to " : "stay at ") +
            formatPounds(nextPrice);

    // The times, in milliseconds, that a token takes to go to its place as a company is formed, and
    // waits there, and between each of those going to the director setting off.
    const TOKEN_MOVE_TIME = 900;
    const TOKEN_PAUSE = 400;
    const TOKEN_INTERVAL = 120;

    // How long, in milliseconds, a company's token waits on the share price index once it's been
    // shown moving on it.
    const SHARE_PRICE_PAUSE = 1200;

    const findVisualisation = (typeName) =>
        Ren.VisualisationCollection.getVisualisations()
            .find(visualisation => visualisation.visualisationTypeName === typeName);

    const getFormedCompany = (companyCode) =>
        playersVisualisation?.companies?.find(company => company.code === companyCode);

    /**
     * Gets the companies that have been formed in the order they operate, which doesn't change
     * during the game: by the price on their share certificates, the dearest first, and then, for
     * those with the same, in the order they were formed (the rulebook's section 4.1.3).
     */
    const getOperatingOrder = () => (playersVisualisation?.companies ?? [])
        .map(({ code }) => SHARE_COMPANIES.find(company => company.code === code))
        .filter(Boolean)
        .sort((first, second) => second.price - first.price);

    /**
     * Gets the companies that are to be formed, the dearest first: those that have a director, have
     * had enough shares bought, and haven't been formed already (the rulebook's section 4.1.2).
     */
    const getCompaniesToForm = () => {

        const shares = getHeldPieces().filter(isShare);

        return SHARE_COMPANIES
            .filter(({ code }) => !getFormedCompany(code) && getDirectorNumber(code, shares) &&
                countShares(shares.filter(share => share.companyCode === code)) >= SHARES_TO_FORM)
            .sort((first, second) => second.price - first.price);
    };

    /**
     * Gets where the company's token goes on the board for its initial base: the station marked
     * with its initials, or that of a tile that's been laid there.
     */
    const getInitialBasePlace = (board, companyCode) => {

        for (const hex of Ren.VisualisationContainers.getChildren(board)) {

            const station = (hex.largeStations ?? [])
                .find(candidate => candidate.startingBase === companyCode);

            if (!station) continue;

            const hexCentre = getHexCentre(hex.column, hex.row);
            const centre = getStationCentre(station);

            return getTokenPlaceOnBoard(
                board,
                hexCentre.x + centre.x,
                hexCentre.y + centre.y,
                Infinity);
        }

        return null;
    };

    /**
     * Shows the tile tray's tab that the visualisation is in.  Returns the header of the tab that
     * was showing instead, or null if it was already.
     */
    const showTabOf = (visualisation) => {

        const tab = visualisation.element.closest(".ren-tabbed-module__tab");
        const selected =
            tab?.parentElement.querySelector(":scope > .ren-tabbed-module__tab--selected");

        if (!tab || tab === selected) return null;

        tab.querySelector(":scope > .ren-tabbed-module__tab-header")?.click();

        return selected?.querySelector(":scope > .ren-tabbed-module__tab-header") ?? null;
    };

    /**
     * Covers for the tokens while they're shown moving: each is hidden, with a copy of it left
     * where it is, so it can be moved at once, and then shown going there by show, given the token,
     * and how long to wait first.  Finish shows any tokens that haven't been.
     */
    const coverTokens = (tokens) => {

        const copies = new Map();

        for (const token of tokens) {

            const rect = token.element.getBoundingClientRect();

            // Not showing, such as if its window's minimised, so there's nowhere to show it going
            // from.
            if (!rect.width) continue;

            const copy = document.createElement("div");
            copy.classList.add("board-game-1825-dragged-copy");
            copy.style.left = rect.left + "px";
            copy.style.top = rect.top + "px";
            copy.style.width = rect.width + "px";
            copy.style.height = rect.height + "px";
            copy.style.transformOrigin = "0 0";
            copy.appendChild(createTokenDrawing(token));

            document.body.appendChild(copy);
            token.element.classList.add("board-game-1825-dragged");
            copies.set(token, { copy, rect });
        }

        const reveal = (token) => {

            copies.get(token)?.copy.remove();
            copies.delete(token);
            token.element.classList.remove("board-game-1825-dragged");
        };

        return {
            show: async (token, delay = 0) => {

                const cover = copies.get(token);

                if (!cover) return;

                await wait(delay);

                const { copy, rect } = cover;
                const target = token.element.getBoundingClientRect();

                if (target.width) {

                    await animateMove(
                        copy,
                        [
                            { transform: "none" },
                            {
                                transform: "translate(" + (target.left - rect.left) + "px, " +
                                    (target.top - rect.top) + "px) " +
                                    "scale(" + target.width / rect.width + ")"
                            }
                        ],
                        TOKEN_MOVE_TIME).finished;
                }

                reveal(token);
            },
            finish: () => Array.from(copies.keys()).forEach(reveal)
        };
    };

    /**
     * Forms the company (the rulebook's section 4.1.2): one of its tokens goes on the share price
     * index at par, one on its initial base, and the rest to its director, and it's given company
     * credits for the price of all ten of its shares, even if they haven't all been bought.  It's
     * all done at once, so a game saved meanwhile is right, and then shown, one thing after
     * another.  Waits until it's been shown.
     */
    const formCompany = async (company) => {

        const { code, price } = company;
        const index = findVisualisation("BoardGame1825SharePriceIndex");
        const board = findVisualisation("BoardGame1825");
        const directorNumber = getDirectorNumber(code);
        const basePlace = getInitialBasePlace(board, code);

        const tokens = Ren.VisualisationCollection.getVisualisations()
            .filter(piece => isToken(piece) && piece.companyCode === code);

        // Any that have been put on the index or the board by hand are used for those.
        const indexToken = tokens.find(token => Number.isFinite(token.spiX)) ??
            tokens.find(token => !Number.isFinite(token.boardX));

        const baseToken = tokens.find(token => token.boardX === basePlace?.boardX &&
            token.boardY === basePlace?.boardY) ??
            tokens.find(token => token !== indexToken && !Number.isFinite(token.boardX));

        const otherTokens = tokens.filter(token =>
            token !== indexToken && token !== baseToken && !Number.isFinite(token.boardX));

        const cover = coverTokens([indexToken, baseToken].concat(otherTokens).filter(Boolean));

        const showTokens = async () => {

            try {
                if (indexToken) await cover.show(indexToken);
                await wait(TOKEN_PAUSE);

                if (baseToken) await cover.show(baseToken);
                await wait(TOKEN_PAUSE);

                await Promise.all(
                    otherTokens.map((token, order) => cover.show(token, order * TOKEN_INTERVAL)));
                await wait(TOKEN_PAUSE);
            }
            finally {
                cover.finish();
            }
        };

        try {
            if (indexToken) {
                movePiece(indexToken, index, null, getParPlace(company), applyTokenPosition);
            }

            if (baseToken && basePlace) {
                movePiece(baseToken, board, null, basePlace, applyTokenPosition);
            }

            otherTokens.forEach(token =>
                movePiece(
                    token,
                    playersVisualisation,
                    null,
                    { playerNumber: directorNumber },
                    applyTokenPosition));

            (playersVisualisation.companies ??= []).push({ code, credits: 0 });

            // Now, so that the tokens and credits have their places to go to.
            arrangePlayersAtOnce();
        }
        catch (error) {

            cover.finish();
            throw error;
        }

        await transferMoney({
            payer: CREDITS_SUPPLY,
            payee: code,
            amount: price * SHARES_PER_COMPANY,
            startAfter: showTokens()
        });
    };

    /**
     * Waits until everything that's needed to form companies is on the page, as it may not be yet
     * when a saved game has just been opened.  Returns a value indicating whether it is, within a
     * few seconds.
     */
    const waitForPieces = async () => {

        for (let attempt = 0; attempt < 50; attempt++) {

            const index = findVisualisation("BoardGame1825SharePriceIndex");
            const board = findVisualisation("BoardGame1825");
            const tokens = Ren.VisualisationCollection.getVisualisations().filter(isToken);

            const isReady = playersElement?.offsetWidth > 0 && bankElement?.isConnected &&
                index?.element?.isConnected && board?.element?.isConnected &&
                tokens.length > 0 && tokens.every(token =>
                    token.element?.querySelector(".board-game-1825-token__drawing")) &&
                getHeldPieces().every(piece => isToken(piece) ||
                    (piece.popup?.setLeftPos &&
                        getCardWindow(piece)?.querySelector(".board-game-1825-card")));

            if (isReady) return true;

            await wait(200);
        }

        return false;
    };

    // Shows the game state again, for a change to what it shows that isn't its own, such as a
    // player's name.
    let refreshGameState = null;

    // Gets a value indicating whether the game is being started, when it can't be saved, as cards
    // and payments are on their way.
    let isStartingGame = false;

    // The game's state, which is the game state's, as it was last created.
    let currentGameState = null;

    /**
     * Creates the game state, shown in a small popup window (isPopup), which is dragged by it: the
     * stage the game is at, whose turn it is, which part of it, and a hint of what can be done,
     * with a button that starts the game, while that's to be done, by asking who's playing,
     * shuffling and dealing the private companies, and having the players pay for them, and one
     * that loads a saved game, at any time but then.  Once the game has been started, another saves
     * it.  Then, or while a saved game is open, another goes back to the initial setup, for a new
     * one.  Its state is the visualisation's gameState, so is saved with the game. What each player
     * has isn't part of it.
     */
    const createGameState = (_tabularData, visualisation) => {

        const state = { ...createNewGameState(), ...visualisation.gameState };
        visualisation.gameState = state;
        currentGameState = state;

        // The popup window's content, which is the visualisation's element.
        visualisation.element?.classList.add("board-game-1825-game-state-popup");

        const element = document.createElement("div");
        element.classList.add("board-game-1825-game-state");

        const summary = document.createElement("dl");
        summary.classList.add("board-game-1825-game-state__summary");

        const hint = document.createElement("p");
        hint.classList.add("board-game-1825-game-state__hint");

        const dealButton = document.createElement("button");
        dealButton.type = "button";
        dealButton.classList.add("board-game-1825-game-state__button");
        dealButton.textContent = "Start game";

        const loadButton = document.createElement("button");
        loadButton.type = "button";
        loadButton.classList.add(
            "board-game-1825-game-state__button",
            "board-game-1825-game-state__button--load");
        loadButton.textContent = "Load game";

        const saveButton = document.createElement("button");
        saveButton.type = "button";
        saveButton.classList.add(
            "board-game-1825-game-state__button",
            "board-game-1825-game-state__button--save");
        saveButton.textContent = "Save game";

        const newButton = document.createElement("button");
        newButton.type = "button";
        newButton.classList.add(
            "board-game-1825-game-state__button",
            "board-game-1825-game-state__button--new");
        newButton.textContent = "New game";

        const buttons = document.createElement("div");
        buttons.classList.add("board-game-1825-game-state__buttons");
        buttons.append(loadButton, saveButton, dealButton, newButton);

        element.append(summary, hint, buttons);

        const isPlaying = () => state.turnPart !== TURN_PARTS.ShuffleAndDeal;

        loadButton.addEventListener("click", () => showLoadDialog(isPlaying()));
        saveButton.addEventListener("click", () => showSaveDialog());
        newButton.addEventListener("click", () => startAfresh(isPlaying()));

        const showState = () => {

            const {
                stage,
                phase,
                roundNumber,
                operatingRoundCount,
                playerNumber,
                companyCode,
                turnPart
            } = state;

            const turn = [companyCode, playerNumber && getPlayerName(playerNumber)]
                .filter(Boolean)
                .join(", ");

            const rows = [
                ["Stage", GAME_STAGE_NAMES[stage] + (roundNumber ? " " + roundNumber : "") +
                    (stage === GAME_STAGES.RailwayOperation && operatingRoundCount > 1
                        ? " of " + operatingRoundCount
                        : "")],
                ["Phase", phase],
                ["Turn", turn || "No one yet"],
                ["Part", TURN_PART_NAMES[turnPart] ?? ""]
            ];

            hint.textContent = getHint(state);
            hint.hidden = !hint.textContent;

            dealButton.hidden = turnPart !== TURN_PARTS.ShuffleAndDeal;

            // There's nothing to save until the game has been started.
            saveButton.hidden = !isPlaying();

            // Takes the place of the Start game button once the game has been started. A saved game
            // that hasn't been also has the initial setup to go back to.
            newButton.hidden = !isPlaying() && !getOpenGameName();

            replaceChildren(
                summary,
                rows.flatMap(([name, value]) => {

                    const term = document.createElement("dt");
                    term.textContent = name;

                    const description = document.createElement("dd");
                    description.textContent = value;

                    return [term, description];
                }));

            // The players' panels show whose turn it is too.
            playersVisualisation?.players.forEach((_player, index) =>
                Ren.Messages.Requests.updatePlayer.notify(
                    index + 1,
                    { isTheirTurn: index + 1 === playerNumber }));

            Ren.Messages.Requests.gameStateChanged.notify({ ...state });
        };

        refreshGameState = showState;
        showState();

        Ren.Messages.Requests.setPriorityDeal.handle(playerNumber => {

            state.priorityDealPlayerNumber = playerNumber;
            showState();
        });

        // The player on the left of the one whose turn it is, as play goes clockwise.
        const getNextPlayerNumber = () => state.playerNumber % playersVisualisation.players.length +
            1;

        const startNextTurn = () => {

            if (state.stage !== GAME_STAGES.ShareDealing || !playersVisualisation) return;

            state.playerNumber = getNextPlayerNumber();
            showState();
        };

        Ren.Messages.Requests.turnPassed.handle(startNextTurn);
        Ren.Messages.Requests.cardBought.handle(startNextTurn);

        // The share dealing round is over, and the first operating round starts, with the private
        // companies' revenue, which is no player's turn.
        Ren.Messages.Events.allPlayersPassed.handle(() => {

            if (state.stage !== GAME_STAGES.ShareDealing || !playersVisualisation) return;

            // The Priority Deal goes to the player on the left of the last to buy (the rulebook's
            // section 3.2), who's next now, as everyone has passed since, ending with that buyer.
            // If no one bought anything, it's whoever started the round.
            Ren.Messages.Requests.setPriorityDeal.notify(getNextPlayerNumber());

            state.stage = GAME_STAGES.RailwayOperation;
            state.operatingRoundCount = OPERATING_ROUND_COUNTS[state.phase] ?? 1;
            startOperatingRound(1);
        });

        /**
         * Starts the operating round of the given number, with the private companies' revenue,
         * which is no player's turn, and then any companies' forming, before the first company's
         * turn (the rulebook's section 4).
         */
        const startOperatingRound = (roundNumber) => {

            state.roundNumber = roundNumber;
            state.playerNumber = null;
            state.companyCode = null;
            state.companyEarnings = null;
            state.turnPart = TURN_PARTS.PayPrivateCompanies;
            showState();

            payPrivateCompanies().then(formCompanies);
        };

        const startShareDealing = (playerNumber) => {

            // Before they were counted, there was only ever one.
            const roundCount = state.shareDealingRoundCount ??
                (state.stage === GAME_STAGES.PrivateCompanies ? 0 : 1);

            state.stage = GAME_STAGES.ShareDealing;
            state.shareDealingRoundCount = roundCount + 1;
            state.roundNumber = state.shareDealingRoundCount;
            state.playerNumber = playerNumber;
            state.companyCode = null;
            state.companyEarnings = null;
            state.turnPart = TURN_PARTS.DealShares;
            showState();
        };

        /**
         * Starts the turn of the company to operate after the one given, or of the first, for null,
         * which its director takes.  After the last, the operating round is over, and the next
         * starts, if there are more in this set of them, or else the next share dealing round, with
         * the player who has the Priority Deal (the rulebook's section 6.1).
         */
        const startNextCompanyTurn = (companyCode) => {

            const codes = getOperatingOrder().map(company => company.code);
            const nextCode = codes[codes.indexOf(companyCode) + 1];

            if (!nextCode) {

                const roundNumber = state.roundNumber ?? 1;

                if (roundNumber < (state.operatingRoundCount ?? 1)) {
                    startOperatingRound(roundNumber + 1);
                }
                else {
                    startShareDealing(state.priorityDealPlayerNumber ?? 1);
                }

                return;
            }

            state.companyCode = nextCode;
            state.companyEarnings = null;
            state.playerNumber = getDirectorNumber(nextCode) ?? null;
            [state.turnPart] = COMPANY_TURN_PARTS;
            showState();

            // Ready for laying track, which the turn starts with.
            showYellowTiles();
        };

        // It's shown with the next part of the turn, which comes straight after.
        Ren.Messages.Requests.trainsRun.handle(earnings => {
            state.companyEarnings = earnings;
        });

        Ren.Messages.Requests.companyTurnPartFinished.handle((turnPart, nextTurnPart) => {

            // It's already gone on, if a button was clicked twice.
            if (state.stage !== GAME_STAGES.RailwayOperation || state.turnPart !== turnPart) return;

            if (!nextTurnPart) {

                startNextCompanyTurn(state.companyCode);
                return;
            }

            // The earnings are paid out, or to the company, and its share price changes, as it goes
            // on to buy trains (the rulebook's sections 4.5.9 and 4.5.10), with the turn going on
            // at once, so that a game saved from now on has that done only once.  Without trains
            // run, there were no earnings, so no dividend.
            if (nextTurnPart === TURN_PARTS.BuyTrains) {

                const { companyCode } = state;
                const earnings = turnPart === TURN_PARTS.RunTrains ? 0 : state.companyEarnings ?? 0;
                const isPaid = turnPart === TURN_PARTS.PayDividend;

                if (isPaid) {
                    payDividend(companyCode, earnings);
                }
                else if (earnings) {
                    transferMoney({ payer: CREDITS_SUPPLY, payee: companyCode, amount: earnings });
                }

                changeSharePrice(companyCode, earnings, isPaid);
            }

            state.turnPart = nextTurnPart;
            showState();
        });

        let isFormingCompanies = false;

        /**
         * Forms any companies that can be, one after another, and then starts the turn of the first
         * to operate.
         */
        const formCompanies = async () => {

            if (isFormingCompanies) return;

            isFormingCompanies = true;
            let previousTabHeader = null;

            try {
                if (!await waitForPieces()) return;

                state.turnPart = TURN_PARTS.FormCompanies;

                for (const company of getCompaniesToForm()) {

                    state.companyCode = company.code;
                    state.playerNumber = getDirectorNumber(company.code);
                    showState();

                    previousTabHeader ??=
                        showTabOf(findVisualisation("BoardGame1825SharePriceIndex"));
                    await formCompany(company);
                }

                if (!getOperatingOrder().length) {

                    Ren.PopupSuccessMessage("No company has had " + SHARES_TO_FORM +
                        " shares bought, so it's share dealing again");
                }

                startNextCompanyTurn(null);
            }
            finally {

                // Unless a company's turn has started, with the yellow tiles shown for it.
                if (!COMPANY_TURN_PARTS.includes(state.turnPart)) previousTabHeader?.click();

                isFormingCompanies = false;
            }
        };

        // A game saved while the private companies were paying, which they'd done, or while
        // companies were being formed, goes on from there.
        if ([TURN_PARTS.PayPrivateCompanies, TURN_PARTS.FormCompanies].includes(state.turnPart)) {
            formCompanies();
        }

        dealButton.addEventListener("click", async () => {

            if (!playersVisualisation) return;

            dealButton.disabled = true;
            loadButton.disabled = true;
            saveButton.disabled = true;
            newButton.disabled = true;
            isStartingGame = true;

            try {
                const names = await askForPlayers();

                if (!names) return;

                setPlayers(names);
                const cards = await dealPrivateCompanies();

                // Each player pays for their card, the player with the cheapest first, as they're
                // now in that order.
                state.playerNumber = 1;
                state.turnPart = TURN_PARTS.BuyPrivateCompany;
                showState();

                playerMoney.giveStartingMoney();
                await wait(STARTING_MONEY_PAUSE);

                for (const [index, card] of cards.entries()) {

                    if (index) await wait(PAYMENT_INTERVAL);

                    state.playerNumber = index + 1;
                    showState();

                    await transferMoney(
                        { payer: index + 1, payee: BANK, amount: getCardPrice(card) });
                }

                // The first share dealing round starts with the player with the cheapest.
                Ren.Messages.Requests.setPriorityDeal.notify(1);

                startShareDealing(1);
            }
            finally {
                dealButton.disabled = false;
                loadButton.disabled = false;
                saveButton.disabled = false;
                newButton.disabled = false;
                isStartingGame = false;
            }
        });

        element.addEventListener("mousedown", event => {

            if (event.button === 0 && !event.target.closest("button")) {
                dragPopupWindow(element, event);
            }
        });

        return {
            element
        };
    };

    /**
     * Creates the button that the player whose turn it is passes with, in a small popup window
     * (isPopup), which is dragged by the button's surround.  It's hidden, with its window, except
     * while shares are being dealt in, which is once the private companies have been paid for.
     * It counts the passes since a card was last bought, and once all the players have passed, it
     * says so (allPlayersPassed).  The count is the visualisation's passCount, so is saved with the
     * game.
     */
    const createPassButton = (_tabularData, visualisation) => {

        visualisation.element?.classList.add("board-game-1825-pass-popup");

        const element = document.createElement("div");
        element.classList.add("board-game-1825-pass", "board-game-1825-pass--hidden");

        const button = document.createElement("button");
        button.type = "button";
        button.classList.add("board-game-1825-pass__button");
        button.textContent = "PASS";

        button.addEventListener("click", () => {

            if (!playersVisualisation) return;

            visualisation.passCount = (visualisation.passCount ?? 0) + 1;

            if (visualisation.passCount < playersVisualisation.players.length) {

                Ren.Messages.Requests.turnPassed.notify();
                return;
            }

            visualisation.passCount = 0;
            Ren.Messages.Events.allPlayersPassed.notify();
        });

        Ren.Messages.Requests.cardBought.handle(() => {
            visualisation.passCount = 0;
        });

        element.appendChild(button);

        element.addEventListener("mousedown", event => {

            if (event.button === 0 && !event.target.closest("button")) {
                dragPopupWindow(element, event);
            }
        });

        Ren.Messages.Requests.gameStateChanged.handle(({ stage }) =>
            element.classList.toggle(
                "board-game-1825-pass--hidden",
                stage !== GAME_STAGES.ShareDealing));

        // The game state, if it was created first, may already have said what it is.
        refreshGameState?.();

        return {
            element
        };
    };

    /**
     * Gets a key for the given side of a hex, which is the same for the hex on the other side of
     * it: its middle's place, counted in quarters of a hex across, and halves of a row down.
     */
    const getSideKey = (hex, sideIndex) => {

        const centre = getHexCentre(hex.column, hex.row);
        const middle = SIDE_MIDDLES[sideIndex];

        return Math.round((centre.x + middle.x) / (HEX_WIDTH / 4)) + "," +
            Math.round((centre.y + middle.y) / (ROW_SPACING / 2));
    };

    // How many pieces a length of track is drawn in, for a train's route along it.
    const ROUTE_STEPS = 12;

    /**
     * Gets the railways on the board, as they're laid now: its stations, each with the track from
     * it, and the sides of hexes that track runs to, each with the track to it, from either side. A
     * length of track joins two ends, each a station or a side, within a hex.  A town on track from
     * side to side is a station too, with a length of track either way.  A double station is one
     * station, with room for two tokens.
     */
    const getRailways = (board) => {

        const stations = [];
        const tracksBySide = new Map();

        for (const hex of Ren.VisualisationContainers.getChildren(board)) {

            if (hex.visualisationTypeName !== "BoardGame1825Hex" || hex.colour === "Sea") continue;

            const laidHex = getLaidHex(board, hex);
            const hexKey = hex.column + "," + hex.row;
            const hexCentre = getHexCentre(hex.column, hex.row);
            const toBoard = point => ({ x: hexCentre.x + point.x, y: hexCentre.y + point.y });

            // All the stations on a hex have the same value (the rulebook's section 1.10).
            const value = laidHex.valueCircles?.[0]?.value ?? 0;

            const addStation = (centre, details) => {

                const station = {
                    hexKey,
                    value,
                    capacity: 1,
                    companyCodes: [],
                    tracks: [],
                    ...toBoard(centre),
                    ...details
                };

                stations.push(station);
                return station;
            };

            const addTrack = (join, startFraction, endFraction, ...ends) => {

                const points = Array.from({ length: ROUTE_STEPS + 1 }, (_item, step) => {

                    const fraction = startFraction +
                        (endFraction - startFraction) * step / ROUTE_STEPS;
                    return toBoard(getJoinPoint(laidHex, join, fraction).point);
                });

                const track = { hexKey, ends, points };

                for (const end of ends) {

                    if (typeof end !== "string") {
                        end.tracks.push(track);
                    }
                    else if (tracksBySide.has(end)) {
                        tracksBySide.get(end).push(track);
                    }
                    else {
                        tracksBySide.set(end, [track]);
                    }
                }
            };

            const { largeStations = [] } = laidHex;
            const stationsById = new Map();

            if (laidHex.hasDoubleStation) {

                const station = addStation(
                    {
                        x: 0,
                        y: 0
                    },
                    {
                        isLarge: true,
                        capacity: largeStations.length,
                        radius: 40
                    });

                largeStations.forEach(({ id }) => stationsById.set(id, station));
            }
            else {

                for (const station of largeStations) {

                    const isLarge = !station.isTown && !station.dot;

                    stationsById.set(
                        station.id,
                        addStation(
                            getStationCentre(station),
                            {
                                isLarge,
                                radius: isLarge ? (station.size ?? 38) / 2 : TOWN_BAR_LENGTH / 2
                            }));
                }
            }

            for (const join of laidHex.joins ?? []) {

                if (!getJoinPoint(laidHex, join, 0)) continue;

                const [startSide, endSide] = [join.start, join.end]
                    .map(side => getSideIndex(side))
                    .map(sideIndex => sideIndex >= 0 ? getSideKey(hex, sideIndex) : null);

                if (!startSide || !endSide) {

                    addTrack(
                        join,
                        0,
                        1,
                        startSide ?? endSide,
                        stationsById.get(startSide
                            ? join.endStation
                            : join.startStation));
                }
                else if (join.town) {

                    const townAt = join.townAt ?? 0.5;

                    const town = addStation(
                        getJoinPoint(laidHex, join, townAt).point,
                        {
                            isLarge: false,
                            radius: TOWN_BAR_LENGTH / 2
                        });

                    addTrack(join, 0, townAt, startSide, town);
                    addTrack(join, townAt, 1, town, endSide);
                }
                else {
                    addTrack(join, 0, 1, startSide, endSide);
                }
            }
        }

        // Each token is on the nearest large station on its hex, however far it is, as a company's
        // first token may have been put there before a tile with the station was laid.
        for (const token of Ren.VisualisationContainers.getChildren(board).filter(isToken)) {

            const hex = getHexAtBoardPoint(board, token.boardX, token.boardY);
            const getDistance = station =>
                Math.hypot(station.x - token.boardX, station.y - token.boardY);

            const [station] = stations
                .filter(({ hexKey, isLarge }) => isLarge && hex &&
                    hexKey === hex.column + "," + hex.row)
                .sort((first, second) => getDistance(first) - getDistance(second));

            station?.companyCodes.push(token.companyCode);
        }

        return { stations, tracksBySide };
    };

    /**
     * Gets the ways from a station to the next along each line from it, the shortest first, other
     * than by the sides of hexes already used: each with the station, the sides it uses, and its
     * points.  Track that meets at a junction runs to the same side of a hex, so using each side
     * only once keeps routes from sharing track or a junction, and from reversing at one (the
     * rulebook's sections 4.5.3 and 4.5.7).
     */
    const getWaysFrom = ({ tracksBySide }, station, usedSides) => {

        const ways = [];

        const follow = (track, startIndex, sides, points) => {

            const end = track.ends[1 - startIndex];
            const pointsToEnd = points.concat(
                startIndex === 0 ? track.points : track.points.toReversed());

            if (typeof end !== "string") {

                ways.push({ station: end, sides, points: pointsToEnd });
                return;
            }

            if (usedSides.has(end) || sides.includes(end)) return;

            // On into the next hex, by any track there from the same side.
            for (const next of tracksBySide.get(end)) {

                if (next.hexKey !== track.hexKey) {
                    follow(next, next.ends.indexOf(end), sides.concat(end), pointsToEnd);
                }
            }
        };

        station.tracks.forEach(track => follow(track, track.ends.indexOf(station), [], []));

        return ways.sort((first, second) => first.sides.length - second.sides.length);
    };

    /**
     * Gets a value indicating whether the run is of a whole route: one from a large station to
     * another, by way of one of the company's bases, or from or to it (the rulebook's section
     * 4.5.2).
     */
    const isRoute = ({ stops }, companyCode) =>
        stops.length > 1 && stops[0].isLarge && stops.at(-1).isLarge &&
        stops.some(station => station.companyCodes.includes(companyCode));

    const addStop = (run, way) => Object.assign(
        {},
        run,
        {
            stops: run.stops.concat(way.station),
            ways: run.ways.concat(way)
        });

    /**
     * Gets the ways a run can go on from its last station, such that it can end up as a route: to
     * no more stations than the train's number, no more than one on any hex, and not beyond one
     * that's full of other companies' tokens (the rulebook's sections 4.5.2 to 4.5.4).
     */
    const getNextWays = (plan, run, sidesUsedByOthers) => {

        const { stops, size } = run;
        const last = stops.at(-1);

        const isBlocked = last.companyCodes.length >= last.capacity &&
            !last.companyCodes.includes(plan.companyCode);

        if (stops.length >= size || (stops.length > 1 && isBlocked)) return [];

        const usedSides = new Set(sidesUsedByOthers);

        for (const { sides } of run.ways) {

            for (const side of sides) {
                usedSides.add(side);
            }
        }

        return getWaysFrom(plan.railways, last, usedSides)
            .filter(way => !stops.some(stop => stop.hexKey === way.station.hexKey))
            .filter(way => canBecomeRoute(plan, addStop(run, way), sidesUsedByOthers));
    };

    /**
     * Gets the stations the run can go on to, the next ones or any beyond them, each with the ways
     * there, through the fewest stations, which it stops at too.
     */
    const getStationsAhead = (plan, run, sidesUsedByOthers) => {

        const waysByStation = new Map();
        let runs = [run];

        // All that can be reached with one more stop, and then with another, and so on.
        while (runs.length) {

            runs = runs.flatMap(reached =>
                getNextWays(plan, reached, sidesUsedByOthers).map(way => addStop(reached, way)));

            for (const { stops, ways } of runs) {

                const station = stops.at(-1);

                if (!waysByStation.has(station)) {
                    waysByStation.set(station, ways.slice(run.ways.length));
                }
            }
        }

        return Array.from(waysByStation, ([station, ways]) => ({ station, ways }));
    };

    const canBecomeRoute = (plan, run, sidesUsedByOthers) =>
        isRoute(run, plan.companyCode) || getNextWays(plan, run, sidesUsedByOthers).length > 0;

    const getRunEarnings = (run, companyCode) => isRoute(run, companyCode)
        ? run.stops.reduce((total, station) => total + station.value, 0)
        : 0;

    // The colours of the trains' routes, in order, which show up on every colour of tile.
    const ROUTE_COLOURS = ["#e6007e", "#0079ff", "#ff5a00", "#8a2be2", "#00a08a"];

    const getRouteColour = (index) => ROUTE_COLOURS[index % ROUTE_COLOURS.length];

    // The routes the operating company's trains are being run on, as they're chosen, or null while
    // none are: its railways, once they've been worked out, and a run for each train, with the
    // stations it stops at, in order, and the ways between them, of which one is selected.  The
    // stations that can be chosen next for that, each with the ways there (see getStationsAhead),
    // or none for its first, are its choices, and the ways it could have gone to its last station
    // are its lastWays.  They're not saved with the game, only what they earn.
    let routePlan = null;

    /**
     * Works out what can be chosen next in the route plan, and has it shown, on the board and in
     * the company's turn.
     */
    const showRoutePlan = () => {

        if (routePlan?.railways) {

            const { runs, selectedIndex, railways } = routePlan;
            const run = runs[selectedIndex];

            routePlan.choices = [];
            routePlan.lastWays = [];

            if (run && routePlan.isChoosing) {

                const sidesUsedByOthers = runs
                    .filter(other => other !== run)
                    .flatMap(other => other.ways.flatMap(way => way.sides));

                if (!run.stops.length) {

                    routePlan.choices = railways.stations
                        .filter(station => station.isLarge &&
                            canBecomeRoute(
                                routePlan,
                                {
                                    ...run,
                                    stops: [station]
                                },
                                sidesUsedByOthers))
                        .map(station => ({ station, ways: [] }));
                }
                else {

                    routePlan.choices = getStationsAhead(routePlan, run, sidesUsedByOthers);

                    if (run.ways.length) {

                        const previous = {
                            ...run,
                            stops: run.stops.slice(0, -1),
                            ways: run.ways.slice(0, -1)
                        };

                        routePlan.lastWays = getNextWays(routePlan, previous, sidesUsedByOthers)
                            .filter(way => way.station === run.stops.at(-1));
                    }
                }
            }
        }

        Ren.Messages.Requests.trainRoutesChanged.notify(routePlan);
    };

    const createRun =
        (trainNumber) => ({ trainNumbers: [trainNumber], size: trainNumber, stops: [], ways: [] });

    /**
     * Starts choosing routes for the company's trains, once the board and the trains are on the
     * page.
     */
    const startRoutePlan = async (companyCode) => {

        const plan = {
            companyCode,
            isChoosing: true,
            railways: null,
            runs: [],
            selectedIndex: 0,
            choices: [],
            lastWays: []
        };

        routePlan = plan;
        showRoutePlan();

        await waitForPieces();

        // The turn has gone on, or the choosing has started again, meanwhile.
        if (routePlan !== plan) return;

        plan.runs = getHeldPieces()
            .filter(piece => isTrain(piece) && piece.ownerCompanyCode === companyCode)
            .map(train => Number(train.trainNumber))
            .sort((first, second) => first - second)
            .map(createRun);

        plan.railways = getRailways(findVisualisation("BoardGame1825"));
        showRoutePlan();
    };

    /**
     * Starts choosing the routes again, if they're being chosen, as the track, bases or trains have
     * been changed by hand, so they may not be possible any more.
     */
    const restartRoutePlan = () => {
        if (routePlan?.isChoosing) startRoutePlan(routePlan.companyCode);
    };

    /**
     * Keeps the route plan to the state the game is in: it's started as the company's trains are to
     * be run, its routes still show while the dividend is decided on and paid, and then they're
     * gone.
     */
    const updateRoutePlan = ({ turnPart, companyCode }) => {

        const isSameCompany = routePlan !== null && routePlan.companyCode === companyCode;

        if (turnPart === TURN_PARTS.RunTrains) {

            if (!isSameCompany || !routePlan.isChoosing) startRoutePlan(companyCode);
        }
        else if (isSameCompany &&
            [TURN_PARTS.DecideDividend, TURN_PARTS.PayDividend].includes(turnPart)) {

            if (!routePlan.isChoosing) return;

            routePlan.isChoosing = false;
            showRoutePlan();
        }
        else if (routePlan) {

            routePlan = null;
            showRoutePlan();
        }
    };

    const changeSelectedRun = (changes) => {

        Object.assign(routePlan.runs[routePlan.selectedIndex], changes);
        showRoutePlan();
    };

    /**
     * Chooses the station for the selected train: its first, or one to go on to, with any stops on
     * the way.  If it's already its last, the train goes there another way, if there is one, and if
     * it's an earlier one, its route is taken back to there.
     */
    const chooseStation = (station) => {

        const { runs, selectedIndex, choices, lastWays } = routePlan;
        const run = runs[selectedIndex];
        const stopIndex = run.stops.indexOf(station);

        if (stopIndex < 0) {

            const choice = choices.find(candidate => candidate.station === station);

            if (choice) {

                changeSelectedRun(run.stops.length
                    ? choice.ways.reduce(addStop, run)
                    : { stops: [station] });
            }

            return;
        }

        if (stopIndex < run.stops.length - 1) {

            changeSelectedRun(
                { stops: run.stops.slice(0, stopIndex + 1), ways: run.ways.slice(0, stopIndex) });
            return;
        }

        if (lastWays.length < 2) return;

        const getSides = way => way.sides.join(" ");
        const wayIndex = lastWays.findIndex(way => getSides(way) === getSides(run.ways.at(-1)));

        const nextWay = lastWays[(wayIndex + 1) % lastWays.length];

        changeSelectedRun({ ways: run.ways.slice(0, -1).concat(nextWay) });
    };

    const isSingle2Train = (run) => run.size === 2;

    /**
     * Joins the selected 2 train with another, to run together as a 3 train (the rulebook's section
     * 4.5.5), on the route it has so far.
     */
    const joinSelectedTrain = () => {

        const { runs, selectedIndex } = routePlan;
        const run = runs[selectedIndex];
        const otherIndex = runs.findIndex(other => other !== run && isSingle2Train(other));

        Object.assign(run, { trainNumbers: [2, 2], size: 3 });
        runs.splice(otherIndex, 1);
        routePlan.selectedIndex = runs.indexOf(run);
        showRoutePlan();
    };

    const splitSelectedTrain = () => {

        routePlan.runs.splice(routePlan.selectedIndex, 1, createRun(2), createRun(2));
        showRoutePlan();
    };

    /**
     * Draws the trains' routes on the board, in the element for them, and, in the one over the
     * tokens, the stations that can be clicked: those on the selected train's route, ringed in its
     * colour, and those it can go to next, whose rings are dashed.
     */
    const drawRoutes = (routesElement, stationsElement, plan) => {

        replaceChildren(routesElement, (plan?.runs ?? []).flatMap((run, index) => {

            if (!run.ways.length) return [];

            const points = run.ways.flatMap(way => way.points)
                .map(point => point.x + "," + point.y)
                .join(" ");

            // Edged in white.
            return [["#fff", TRACK_WIDTH + 4], [getRouteColour(index), TRACK_WIDTH - 1]]
                .map(([stroke, width]) =>
                    createSvgElement(
                        "polyline",
                        {
                            points,
                            fill: "none",
                            stroke,
                            "stroke-width": width,
                            "stroke-linecap": "round",
                            "stroke-linejoin": "round"
                        }));
        }));

        const run = plan?.isChoosing ? plan.runs[plan.selectedIndex] : null;

        if (!run) {

            stationsElement.replaceChildren();
            return;
        }

        const choices = new Set(plan.choices.map(choice => choice.station));

        replaceChildren(
            stationsElement,
            run.stops.concat(Array.from(choices)).map(station => {

                const { x, y, radius, value } = station;
                const isChoice = choices.has(station);

                const group = createSvgElement(
                    "g",
                    {
                        class: "board-game-1825__route-station" +
                            (isChoice ? " board-game-1825__route-station--choice" : "")
                    });

                const title = createSvgElement("title", {});
                title.textContent = formatPounds(value);

                const ring = createSvgElement(
                    "circle",
                    {
                        cx: x,
                        cy: y,
                        r: radius + 2,
                        fill: "none",
                        stroke: getRouteColour(plan.selectedIndex),
                        "stroke-width": 5
                    });

                if (isChoice) ring.setAttribute("stroke-dasharray", "9 5");

                group.append(
                    title,
                    createSvgElement(
                        "circle",
                        {
                            cx: x,
                            cy: y,
                            r: radius + 2,
                            fill: "transparent",
                            stroke: "#fff",
                            "stroke-width": 8
                        }),
                    ring
                );

                // Not the board's drag, which would take the click.
                group.addEventListener("pointerdown", event => event.stopPropagation());
                group.addEventListener("click", () => chooseStation(station));

                return group;
            }));
    };

    /**
     * Gets what's to be done for the selected train's route, as a prompt.
     */
    const getRoutePrompt = ({ companyCode, runs, selectedIndex, choices, lastWays }) => {

        const run = runs[selectedIndex];
        const train = "the " + run.trainNumbers.join("+") + " train";

        if (!run.stops.length) {

            if (choices.length) return "Click the station " + train + " starts from.";

            return "There's no " + (runs.some(other => other.stops.length) ? "other " : "") +
                "route for " + train + ".";
        }

        // Only offered stations it can make a route by, so one that can't go on is one.
        const next = !choices.length ? "That's as far as it can go."
            : isRoute(run, companyCode) ? "Click another station, or stop there."
            : "Click where it goes to, or a stop on the way.";

        return next + (lastWays.length > 1 ? " Click the last again to go another way." : "");
    };

    /**
     * Creates the company's turn, shown in a small popup window (isPopup), which is dragged by it:
     * the company that's operating, on a band of its colour, with its director's name, the parts of
     * its turn, with the one it's at marked, and what's to be done in that, with a button or two
     * that go on to the next. While it's to run its trains, they're on its band, each with what its
     * route earns, to select the one to choose a route for (see routePlan).  It's hidden, with its
     * window, except while a company is operating.
     */
    const createCompanyTurn = (_tabularData, visualisation) => {

        visualisation.element?.classList.add("board-game-1825-company-turn-popup");

        const element = document.createElement("div");
        element.classList.add(
            "board-game-1825-company-turn",
            "board-game-1825-company-turn--hidden");

        const company = document.createElement("div");
        company.classList.add("board-game-1825-company-turn__company");

        const companyName = document.createElement("span");
        companyName.classList.add("board-game-1825-company-turn__name");

        const trains = document.createElement("div");
        trains.classList.add("board-game-1825-company-turn__trains");

        const director = document.createElement("span");

        company.append(companyName, trains, director);

        const parts = document.createElement("ol");
        parts.classList.add("board-game-1825-company-turn__parts");

        const partItems = COMPANY_TURN_PARTS.map(turnPart => {

            const item = document.createElement("li");
            item.classList.add("board-game-1825-company-turn__part");
            item.textContent = TURN_PART_NAMES[turnPart];
            return item;
        });

        replaceChildren(parts, partItems);

        const actions = document.createElement("div");
        actions.classList.add("board-game-1825-company-turn__actions");

        element.append(company, parts, actions);

        element.addEventListener("mousedown", event => {

            if (event.button === 0 && !event.target.closest("button")) {
                dragPopupWindow(element, event);
            }
        });

        /**
         * Shows what's to be done, as a prompt, with buttons, each with its text, what clicking it
         * does, and whether it can't be clicked yet (isDisabled).
         */
        const showActions = (prompt, buttons) => {

            const promptElement = document.createElement("span");
            promptElement.classList.add("board-game-1825-company-turn__prompt");
            promptElement.textContent = prompt;

            const buttonElements = buttons.map(({ text, onClick, isDisabled = false }) => {

                const button = document.createElement("button");
                button.type = "button";
                button.classList.add("board-game-1825-company-turn__button");
                button.textContent = text;
                button.disabled = isDisabled;
                button.addEventListener("click", onClick);

                return button;
            });

            replaceChildren(actions, [promptElement].concat(buttonElements));
        };

        const showTrains = (plan) =>
            replaceChildren(trains, (plan?.runs ?? []).map((run, index) => {

                const name = run.trainNumbers.join("+");
                const earnings = getRunEarnings(run, plan.companyCode);
                const isSelected = plan.isChoosing && index === plan.selectedIndex;

                const train = document.createElement("button");
                train.type = "button";
                train.classList.add("board-game-1825-company-turn__train");
                train.classList.toggle("board-game-1825-company-turn__train--selected", isSelected);
                train.style.setProperty("--route-colour", getRouteColour(index));
                train.textContent = name + (earnings ? ": " + formatPounds(earnings) : "");
                train.title = "Choose the " + name + " train's route";
                train.disabled = !plan.isChoosing;

                train.addEventListener("click", () => {

                    plan.selectedIndex = index;
                    showRoutePlan();
                });

                return train;
            }));

        /**
         * Shows what's to be done to run the trains: choose the selected one's route, and then go
         * on, once every route that's been started is a whole one.  A train needn't be run. Without
         * any earnings, there's no dividend to decide on.
         */
        const showRunningActions = (plan) => {

            const skipButton = {
                text: "Skip",
                onClick: () => Ren.Messages.Requests.companyTurnPartFinished.notify(
                    TURN_PARTS.RunTrains,
                    TURN_PARTS.BuyTrains)
            };

            if (!plan.runs.length) {

                showActions(
                    plan.railways ? "It has no trains to run." : "Looking at the railways.",
                    [skipButton]);
                return;
            }

            const { companyCode, runs, selectedIndex } = plan;
            const run = runs[selectedIndex];
            const buttons = [];

            if (run.stops.length) {

                buttons.push({
                    text: "Undo",
                    onClick: () => changeSelectedRun(
                        { stops: run.stops.slice(0, -1), ways: run.ways.slice(0, -1) })
                });
            }

            if (run.trainNumbers.length > 1) {
                buttons.push({ text: "Split", onClick: splitSelectedTrain });
            }
            else if (isSingle2Train(run) && runs.filter(isSingle2Train).length > 1) {
                buttons.push({ text: "Join 2+2", onClick: joinSelectedTrain });
            }

            const startedRuns = runs.filter(candidate => candidate.stops.length);
            const earnings = runs.reduce(
                (total, candidate) => total + getRunEarnings(candidate, companyCode),
                0);

            buttons.push(!startedRuns.length ? skipButton : {
                text: "Done" + (earnings ? ": " + formatPounds(earnings) : ""),
                isDisabled: !startedRuns.every(candidate => isRoute(candidate, companyCode)),
                onClick: () => {

                    Ren.Messages.Requests.trainsRun.notify(earnings);
                    Ren.Messages.Requests.companyTurnPartFinished.notify(
                        TURN_PARTS.RunTrains,
                        TURN_PARTS.DecideDividend);
                }
            });

            showActions(getRoutePrompt(plan), buttons);
        };

        Ren.Messages.Requests.trainRoutesChanged.handle(plan => {

            // It may have changed again since.
            if (plan !== routePlan) return;

            showTrains(plan);

            if (plan?.isChoosing) showRunningActions(plan);
        });

        Ren.Messages.Requests.gameStateChanged.handle(
            ({ stage, turnPart, companyCode, playerNumber, companyEarnings }) => {

                updateRoutePlan({ turnPart, companyCode });

                const partIndex = COMPANY_TURN_PARTS.indexOf(turnPart);
                const isOperating = stage === GAME_STAGES.RailwayOperation && partIndex >= 0 &&
                    Boolean(companyCode);

                element.classList.toggle("board-game-1825-company-turn--hidden", !isOperating);

                if (!isOperating) return;

                const { tokenColour, tokenTextColour } = SHARE_COMPANIES.find(candidate =>
                    candidate.code === companyCode);

                company.style.background = tokenColour;
                company.style.color = tokenTextColour ?? "#fff";
                companyName.textContent = companyCode;
                director.textContent = playerNumber ? getPlayerName(playerNumber) : "";

                partItems.forEach((item, index) => {

                    item.classList.toggle(
                        "board-game-1825-company-turn__part--past",
                        index < partIndex);
                    item.classList.toggle(
                        "board-game-1825-company-turn__part--current",
                        index === partIndex);

                    if (index === partIndex) {
                        item.setAttribute("aria-current", "step");
                    }
                    else {
                        item.removeAttribute("aria-current");
                    }
                });

                if (turnPart === TURN_PARTS.RunTrains) {

                    showRunningActions(routePlan);
                    return;
                }

                const { prompt, buttons } =
                    getCompanyTurnPart(turnPart, companyCode, companyEarnings);

                showActions(
                    prompt,
                    buttons.map(({ text, next }) => ({
                        text,
                        onClick: () =>
                            Ren.Messages.Requests.companyTurnPartFinished.notify(turnPart, next)
                    })));
            });

        // The game state, if it was created first, may already have said what it is.
        refreshGameState?.();

        return {
            element
        };
    };

    // How near, in the board's units, a token must be dropped to a station's centre to go on it.
    const TOKEN_SNAP_DISTANCE = 24;

    /**
     * Positions the token's element by where it is: on the board, with its centre at boardX and
     * boardY, in the board's units; on the share price index, with its centre at spiX and spiY, in
     * the index's units; or in the token tray, at trayX and trayY, in pixels from its top left. One
     * given to a player is placed with what they hold (see arrangePlayer).
     */
    const applyTokenPosition = (visualisation) => {

        const { element, boardX, boardY, spiX, spiY, trayX, trayY } = visualisation;
        const onBoard = Number.isFinite(boardX) && Number.isFinite(boardY);
        const onIndex = !onBoard && Number.isFinite(spiX) && Number.isFinite(spiY);
        const isWithPlayer = isHeld(visualisation);

        element.classList.toggle("board-game-1825-token--on-board", onBoard);
        element.classList.toggle("board-game-1825-token--on-index", onIndex);
        element.classList.toggle("board-game-1825-token--with-player", isWithPlayer);
        element.classList.toggle(
            "board-game-1825-token--in-tray",
            !onBoard && !onIndex && !isWithPlayer);

        if (isWithPlayer) {

            arrangePlayers();
            return;
        }

        element.style.setProperty(
            "--token-x",
            String(onBoard ? boardX : onIndex ? spiX : trayX ?? 0));
        element.style.setProperty(
            "--token-y",
            String(onBoard ? boardY : onIndex ? spiY : trayY ?? 0));
    };

    /**
     * Gets the hex as it's been laid: the uppermost tile on it, turned as it is, as a board hex's
     * settings (see getTileHex), or the hex itself if it has none.
     */
    const getLaidHex = (board, hex) => {

        const tile = Ren.VisualisationContainers.getChildren(board)
            .filter(child => child.visualisationTypeName === "BoardGame1825Tile" &&
                child.column === hex.column && child.row === hex.row)
            .pop();

        const tileType = tile && getTileType(tile.tileCode);

        return tileType ? getTileHex(tileType, tile.rotation) : hex;
    };

    /**
     * Gets where a token dropped at the given point on the board, in its units, goes: the centre of
     * the nearest station, on the hex there or the uppermost tile on it, or of the hex, if it's
     * near enough, within the snap distance, and otherwise the point itself.
     */
    const getTokenPlaceOnBoard = (board, x, y, snapDistance = TOKEN_SNAP_DISTANCE) => {

        let place = { x, y };
        const hex = getHexAtBoardPoint(board, x, y);

        if (hex) {

            const { largeStations = [] } = getLaidHex(board, hex);
            const hexCentre = getHexCentre(hex.column, hex.row);

            const centres = largeStations
                .filter(station => !station.isTown && !station.dot)
                .map(getStationCentre);

            // Nearest to the token, of the stations, or of the hex's centre if it has none.
            let nearestDistance = snapDistance;

            for (const centre of centres.length ? centres : [{ x: 0, y: 0 }]) {

                const centreX = hexCentre.x + centre.x;
                const centreY = hexCentre.y + centre.y;
                const distance = Math.hypot(x - centreX, y - centreY);

                if (distance < nearestDistance) {

                    place = { x: centreX, y: centreY };
                    nearestDistance = distance;
                }
            }
        }

        // To a tenth of a unit, which is finer than a pixel.
        return { boardX: Math.round(place.x * 10) / 10, boardY: Math.round(place.y * 10) / 10 };
    };

    /**
     * Gets the element of the given class under the given point on the screen that holds a
     * container's children, with the container, or null for none.
     */
    const getContainerAt = (clientX, clientY, className) => {

        const element = document.elementFromPoint(clientX, clientY)?.closest("." + className);

        const container = element && Ren.VisualisationContainers.getVisualisationById(
            element.getAttribute(Ren.VisualisationContainers.CHILDREN_ATTRIBUTE_NAME)
        );

        return container ? { element, container } : null;
    };

    /**
     * Drops the token, dragged to where its top left corner is at the given point on the screen: on
     * the board, where it goes onto a station it's near, on the share price index, in the token
     * tray, or on its company's director's panel (see giveTokenToPlayer). Dropped anywhere else, it
     * stays where it was.
     */
    const dropToken = (visualisation, left, top, width, height) => {

        const centreX = left + width / 2;
        const centreY = top + height / 2;

        const playerNumber = getPlayerNumberAt(centreX, centreY);

        if (playerNumber !== null) {

            giveTokenToPlayer(visualisation, playerNumber);
            return;
        }

        const point = getBoardPointAt(centreX, centreY);

        if (point) {

            const place = getTokenPlaceOnBoard(point.board, point.x, point.y);

            movePiece(visualisation, point.board, null, place, applyTokenPosition);
            return;
        }

        const index = getContainerAt(centreX, centreY, "board-game-1825-share-price-index__space");

        if (index) {

            const rect = index.element.getBoundingClientRect();

            const place = {
                spiX: Math.round((centreX - rect.left) / rect.width * SPI_BREADTH),
                spiY: Math.round((centreY - rect.top) / rect.height * SPI_LENGTH)
            };

            movePiece(visualisation, index.container, null, place, applyTokenPosition);
            return;
        }

        const tray = getContainerAt(centreX, centreY, "board-game-1825-token-tray");

        if (tray) {

            // In the tray's own pixels, which its window's zoom scales, by the token's centre, as
            // tokens are different sizes on the board.
            const rect = tray.element.getBoundingClientRect();
            const scale = rect.width / tray.element.offsetWidth || 1;

            const place = {
                trayX: Math.round((centreX - rect.left) / scale - TOKEN_TRAY_SIZE / 2),
                trayY: Math.round((centreY - rect.top) / scale - TOKEN_TRAY_SIZE / 2)
            };

            movePiece(visualisation, tray.container, null, place, applyTokenPosition);
        }
    };

    // A token's width, in pixels in the token tray, and in the board's and the share price index's
    // units on those: on the board, it's a little smaller than a station.
    const TOKEN_TRAY_SIZE = 34;
    const TOKEN_BOARD_SIZE = 34;
    const TOKEN_SPI_SIZE = 122;

    /**
     * Creates a token's drawing: a disc in its company's colour, with the company's initials.
     */
    const createTokenDrawing = (visualisation) => {

        const company = SHARE_COMPANIES.find(
            candidate => candidate.code === visualisation.companyCode);

        const drawing = document.createElement("div");
        drawing.classList.add("board-game-1825-token__drawing");

        const svg = createSvgElement(
            "svg",
            {
                viewBox: "0 0 100 100",
                class: "board-game-1825-token__disc",
                role: "img",
                "aria-label": (company ? company.code + " " : "") + "token"
            });

        svg.appendChild(createSvgElement(
            "circle",
            {
                cx: 50,
                cy: 50,
                r: 48,
                fill: company?.tokenColour ?? "#888",
                stroke: "rgba(0, 0, 0, 0.45)",
                "stroke-width": 3
            }));

        if (company) {

            const initials = createSvgElement(
                "text",
                {
                    x: 50,
                    y: 60,
                    fill: company.tokenTextColour ?? "#fff",
                    "font-family": SHARE_CERTIFICATE_FONT,
                    "font-weight": "bold",
                    "font-size": 28,
                    "text-anchor": "middle",
                    textLength: company.code.length > 3 ? 78 : 66,
                    lengthAdjust: "spacingAndGlyphs"
                });

            initials.textContent = company.code;
            svg.appendChild(initials);
        }

        drawing.appendChild(svg);

        return drawing;
    };

    // The tokens' elements whose dragging has been set up.
    const tokenElementsSetUp = new WeakSet();

    /**
     * Creates a token, of the company with its companyCode, which is dragged with the main mouse
     * button between the token tray, the board, the share price index and the players, and
     * contained by whichever it's on, so moves with it (see applyTokenPosition).  Its position is
     * set on it, so Ctrl+S saves it in the report's settings.
     */
    const createToken = (_tabularData, visualisation) => {

        const element = visualisation.element;

        element.classList.add(
            "board-game-1825-token",
            Ren.ContextMenuRegistry.SUPPRESSED_CLASS_NAME);
        element.style.setProperty("--token-tray-size", String(TOKEN_TRAY_SIZE));
        element.style.setProperty("--token-board-size", String(TOKEN_BOARD_SIZE));
        element.style.setProperty("--token-spi-size", String(TOKEN_SPI_SIZE));
        element.style.setProperty("--token-held-size", String(HELD_TOKEN_SIZE));

        if (!tokenElementsSetUp.has(element)) {

            tokenElementsSetUp.add(element);

            element.addEventListener(
                "pointerdown",
                downEvent =>
                    dragPiece(
                        visualisation,
                        downEvent,
                        () => createTokenDrawing(visualisation),
                        dropToken));

            // No menu, as for a tile, rather than the browser's.
            element.addEventListener("contextmenu", event => event.preventDefault());
        }

        applyTokenPosition(visualisation);

        return {
            element: createTokenDrawing(visualisation)
        };
    };

    // The most and fewest players the game, Unit 1, is for, and for each number of them, the money
    // each starts with, in pounds, and the most certificates each may hold, private companies'
    // included (the rulebook's tables 1 and 3).
    const MIN_PLAYERS = 2;
    const MAX_PLAYERS = 5;
    const STARTING_MONEY = { 2: 1200, 3: 830, 4: 630, 5: 504 };
    const CERTIFICATE_LIMITS = { 2: 24, 3: 16, 4: 12, 5: 10 };

    // The real cards' widths, in millimetres, by their types, which keep their sizes in proportion
    // when a player holds them.
    const CARD_MILLIMETRES = {
        BoardGame1825PrivateCompany: 63,
        BoardGame1825ShareCertificate: 64,
        BoardGame1825TrainCard: 52
    };

    // How a player's holdings are laid out, in pixels: the most a millimetre of a card is, which is
    // less when that's needed to fit them in, the part of each card in a fan that shows beyond the
    // one over it, in millimetres, and the sizes of tokens, labels and the gaps between them.  A
    // share certificate's is its band, the widest of which is 14mm, and a little more.
    const HELD_PIXELS_PER_MILLIMETRE = 1.6;
    const HELD_MIN_PIXELS_PER_MILLIMETRE = 0.4;
    const HELD_CERTIFICATE_STEP = 16;
    const HELD_PRIVATE_COMPANY_STEP = 16;
    const HELD_TRAIN_STEP = 16;
    const HELD_TOKEN_SIZE = 28;
    const HELD_TOKEN_STEP = 17;
    const HELD_LABEL_HEIGHT = 15;
    const HELD_LABEL_MIN_WIDTH = 72;
    const HELD_LABEL_WITH_CREDITS_MIN_WIDTH = 124;
    const HELD_GAP = 4;
    const HELD_GROUP_GAP = 10;

    // How far the border round the operating company's certificates is outside them.
    const HELD_BORDER_GAP = 4;

    const isPlayers = (visualisation) =>
        visualisation?.visualisationTypeName === "BoardGame1825Players";
    const isShare = (visualisation) =>
        visualisation.visualisationTypeName === "BoardGame1825ShareCertificate";
    const isPrivateCompany = (visualisation) =>
        visualisation.visualisationTypeName === "BoardGame1825PrivateCompany";
    const isTrain = (visualisation) =>
        visualisation.visualisationTypeName === "BoardGame1825TrainCard";
    const isToken = (visualisation) => visualisation.visualisationTypeName === "BoardGame1825Token";

    /**
     * Gets a value indicating whether the piece is in the players' section: a certificate or
     * private company a player holds, a train a company owns, or a token given to its company's
     * director.
     */
    const isHeld = (visualisation) =>
        isToken(visualisation) ? isPlayers(Ren.VisualisationContainers.getContainer(visualisation))
            : isTrain(visualisation) ? Boolean(visualisation.ownerCompanyCode)
            : (isShare(visualisation) || isPrivateCompany(visualisation)) &&
                Number.isFinite(visualisation.playerNumber);

    const getHeldPieces = () => Ren.VisualisationCollection.getVisualisations().filter(isHeld);

    /**
     * Gets the code of the company that the train or token belongs to.
     */
    const getOwnerCode = (visualisation) =>
        isTrain(visualisation) ? visualisation.ownerCompanyCode : visualisation.companyCode;

    /**
     * Gets the number of the player who's the company's director, holding its director's
     * certificate, or undefined for none.
     */
    const getDirectorNumber = (companyCode, pieces = getHeldPieces()) => pieces
        .find(piece => isShare(piece) && piece.isDirector === true &&
            piece.companyCode === companyCode)
        ?.playerNumber;

    // The players' section, as it was last created: its visualisation, its element, and where each
    // player's companies are in it, by player number, for trains dropped on them.
    let playersVisualisation = null;
    let playersElement = null;

    // Shows the players' panels again, for a change to who they are or their order.
    let showPlayers = null;

    // The players' money, which is the state of their section: giveStartingMoney gives each of them
    // what they start with, and isGiven gets a value indicating whether they've had it.
    let playerMoney = null;

    const formatPounds = (amount) => "\u00a3" + amount.toLocaleString("en-GB");

    /**
     * Gets the element showing the player's money, or null for none.
     */
    const getPlayerMoneyElement = (playerNumber) => playersElement?.querySelector(
        ".board-game-1825-player[data-player-number='" + playerNumber +
            "'] .board-game-1825-player__money") ?? null;

    /**
     * Gets the element showing the company's credits, with what its director holds, or null for
     * none.
     */
    const getCompanyCreditsElement = (companyCode) => playersElement?.querySelector(
        ".board-game-1825-player__credits[data-company-code='" + companyCode + "']") ?? null;

    const getCompanyCreditsToShow = (companyCode) =>
        getMoneyToShow(companyCode, getFormedCompany(companyCode)?.credits ?? 0);

    // The company whose turn it is to operate, or which is being formed, or null for none.
    let operatingCompanyCode = null;

    const companyPlacesByPlayer = new Map();

    // The number of the player who has the Priority Deal, whose panel shows its card, or null for
    // none.
    let priorityDealPlayerNumber = null;

    // The Priority Deal card's size, in its drawing's units, and its width in millimetres, which is
    // a share certificate's.
    const PRIORITY_DEAL_WIDTH = 366;
    const PRIORITY_DEAL_HEIGHT = 226;
    const PRIORITY_DEAL_MILLIMETRES = 64;
    const PRIORITY_DEAL_COLOUR = "#7b1f48";

    /**
     * Creates the Priority Deal card: its title and text, in a thick border with a thin one inside.
     */
    const createPriorityDealCard = () => {

        const svg = createSvgElement(
            "svg",
            {
                viewBox: "0 0 " + PRIORITY_DEAL_WIDTH + " " + PRIORITY_DEAL_HEIGHT,
                class: "board-game-1825-priority-deal",
                role: "img",
                "aria-label": "Priority Deal: the bearer is hereby authorised to deal first in " +
                    "the next share dealing round"
            });

        const addBorder = (inset, strokeWidth) => svg.appendChild(createSvgElement(
            "rect",
            {
                x: inset,
                y: inset,
                width: PRIORITY_DEAL_WIDTH - 2 * inset,
                height: PRIORITY_DEAL_HEIGHT - 2 * inset,
                fill: "none",
                stroke: PRIORITY_DEAL_COLOUR,
                "stroke-width": strokeWidth
            }));

        addBorder(13, 6);
        addBorder(23, 2);

        // Each line is fitted to its width on the card, whichever of its fonts there is.
        const addLine = (text, x, y, width, fontSize, fontFamily) => {

            const line = createSvgElement(
                "text",
                {
                    x,
                    y,
                    textLength: width,
                    lengthAdjust: "spacingAndGlyphs",
                    fill: PRIORITY_DEAL_COLOUR,
                    "font-size": fontSize,
                    "font-family": fontFamily
                });

            line.textContent = text;
            svg.appendChild(line);
        };

        const titleFont = "Optima, Candara, 'Gill Sans MT', Calibri, sans-serif";
        const textFont = "'Brush Script MT', 'Segoe Script', 'Lucida Handwriting', cursive";

        addLine("Priority Deal", 66, 64, 234, 46, titleFont);
        addLine("The Bearer is hereby authorised", 40, 112, 288, 29, textFont);
        addLine("to deal first in the next Share", 40, 143, 286, 29, textFont);
        addLine("Dealing Round.", 40, 174, 138, 29, textFont);

        return svg;
    };

    /**
     * Gets the player's panel under the given point on the screen, or null for none.
     */
    const getPlayerPanelAt = (clientX, clientY) =>
        document.elementsFromPoint(clientX, clientY)
            .find(element => element.classList.contains("board-game-1825-player")) ?? null;

    /**
     * Gets the number of the player whose panel is under the given point on the screen, or null for
     * none.
     */
    const getPlayerNumberAt = (clientX, clientY) => {

        const panel = getPlayerPanelAt(clientX, clientY);

        return panel ? Number(panel.dataset.playerNumber) : null;
    };

    /**
     * Highlights the player's panel under the given point on the screen, which what's being dragged
     * would be dropped on, and no other.  Without a point, none is.
     */
    const highlightPlayerPanelAt = (clientX, clientY) => {

        const target = clientX === undefined ? null : getPlayerPanelAt(clientX, clientY);

        playersElement?.querySelectorAll(".board-game-1825-player").forEach(panel =>
            panel.classList.toggle("board-game-1825-player--drop-target", panel === target));
    };

    const getCardWindow = (visualisation) =>
        visualisation.element?.closest(".ren-report-popup-window");

    /**
     * Sets the width of the card's popup window, without its borders, and its height to match.
     */
    const setCardWidth = (visualisation, popupWindow, width) => {

        const { ratio } = cardsByElement.get(popupWindow.querySelector(".board-game-1825-card"));
        const borderX = popupWindow.offsetWidth - popupWindow.clientWidth;
        const borderY = popupWindow.offsetHeight - popupWindow.clientHeight;

        visualisation.popup.setWidth(Math.round(width + borderX));
        visualisation.popup.setHeight(Math.round(width / ratio + borderY));
    };

    /**
     * Gets a player's holdings in the groups they're shown in, from left to right: the private
     * companies, and then each company the player has shares in, or runs, in the order the
     * companies operate, with its trains and tokens, if the player has those, and whether its
     * credits are shown there, as they are with its director once it's been formed.
     */
    const getHoldingGroups = (playerNumber, pieces) => {

        const theirs = pieces.filter(piece => piece.playerNumber === playerNumber);
        const groups = [];

        const getPrice = piece =>
            PRIVATE_COMPANIES.find(company => company.code === piece.companyCode)?.price ?? 0;
        const privateCompanies = theirs.filter(isPrivateCompany)
            .sort((first, second) => getPrice(first) - getPrice(second));

        if (privateCompanies.length) {

            groups.push({
                label: "Private",
                isPrivate: true,
                certificates: privateCompanies,
                trains: [],
                tokens: []
            });
        }

        for (const company of SHARE_COMPANIES) {

            // The director's certificate first, at the left of the fan.
            const certificates = theirs
                .filter(piece => isShare(piece) && piece.companyCode === company.code)
                .sort((first, second) =>
                    Number(second.isDirector === true) - Number(first.isDirector === true));

            const trains = theirs
                .filter(piece => isTrain(piece) && piece.ownerCompanyCode === company.code)
                .sort((first, second) => first.trainNumber - second.trainNumber);

            const tokens = theirs.filter(piece => isToken(piece) &&
                piece.companyCode === company.code);

            if (!certificates.length && !trains.length && !tokens.length) continue;

            const shares = certificates.reduce(
                (total, piece) => total + (piece.isDirector === true ? 2 : 1),
                0);

            const hasCredits = Boolean(getFormedCompany(company.code)) &&
                getDirectorNumber(company.code, pieces) === playerNumber;

            groups.push({
                company,
                label: company.code + " " + shares * 10 + "%",
                hasCredits,
                certificates,
                trains,
                tokens
            });
        }

        return groups;
    };

    const getFanWidth = (count, size, step) => count ? size + (count - 1) * step : 0;

    const getCertificateStep = (group) => group.isPrivate
        ? HELD_PRIVATE_COMPANY_STEP
        : HELD_CERTIFICATE_STEP;

    /**
     * Gets the width, in pixels, of the group of a player's holdings, with its cards at the given
     * scale, in pixels to a millimetre.
     */
    const getGroupWidth = (group, scale) => Math.max(
        group.hasCredits ? HELD_LABEL_WITH_CREDITS_MIN_WIDTH : HELD_LABEL_MIN_WIDTH,
        getFanWidth(
            group.certificates.length,
            CARD_MILLIMETRES.BoardGame1825ShareCertificate * scale,
            getCertificateStep(group) * scale),
        getFanWidth(
            group.trains.length,
            CARD_MILLIMETRES.BoardGame1825TrainCard * scale,
            HELD_TRAIN_STEP * scale),
        getFanWidth(group.tokens.length, HELD_TOKEN_SIZE, HELD_TOKEN_STEP)
    );

    /**
     * Lays out what the player holds in their panel, each group as a label over a fan of its
     * certificates, over its trains, over its tokens.  The cards are their own popup windows, which
     * are put over the panel, and the tokens are in the players' section.
     */
    const arrangePlayer = (panel, pieces) => {

        const playerNumber = Number(panel.dataset.playerNumber);
        const groups = getHoldingGroups(playerNumber, pieces);

        const certificateCount =
            groups.reduce((total, group) => total + group.certificates.length, 0);
        const limit = CERTIFICATE_LIMITS[playersVisualisation.players.length];
        const count = panel.querySelector(".board-game-1825-player__certificates");

        count.textContent = certificateCount + "/" + limit + " certificates";
        count.classList.toggle(
            "board-game-1825-player__certificates--over-limit",
            certificateCount > limit);

        const holdings = panel.querySelector(".board-game-1825-player__holdings");
        const rect = holdings.getBoundingClientRect();
        const tokensRect = playersElement.querySelector(".board-game-1825-players__tokens")
            .getBoundingClientRect();

        holdings.replaceChildren();

        // As large as fits: three rows, of certificates, trains and tokens, whether or not the
        // player has them all, so cards are the same size in each panel until one's too full,
        // across its width.
        const certificateHeight = 41;
        const trainHeight = 38;

        let scale = Math.min(
            HELD_PIXELS_PER_MILLIMETRE,
            (rect.height - HELD_LABEL_HEIGHT - HELD_TOKEN_SIZE - 3 * HELD_GAP) /
                (certificateHeight + trainHeight)
        );

        // In the bottom right, under any cards or tokens that reach it.
        if (playerNumber === priorityDealPlayerNumber) {

            const card = createPriorityDealCard();
            card.style.width = PRIORITY_DEAL_MILLIMETRES * scale + "px";
            holdings.appendChild(card);
        }

        const getWidth = () =>
            groups.reduce((total, group) => total + getGroupWidth(group, scale), 0) +
            (groups.length - 1) * HELD_GROUP_GAP;

        while (scale > HELD_MIN_PIXELS_PER_MILLIMETRE && getWidth() > rect.width) {
            scale -= 0.02;
        }

        const trainTop = HELD_LABEL_HEIGHT + certificateHeight * scale + HELD_GAP;
        const tokenTop = trainTop + trainHeight * scale + HELD_GAP;

        // A fan of cards, from left to right, with the last on top, so each one's left side shows,
        // with its price or number, or a share certificate's band, with the director's 2 on it.
        const placeFan = (cards, left, top, step) => {

            cards.forEach((card, index) => {

                const popupWindow = getCardWindow(card);

                setCardWidth(
                    card,
                    popupWindow,
                    CARD_MILLIMETRES[card.visualisationTypeName] * scale);

                card.popup.setLeftPos(
                    Math.round(rect.left + window.scrollX + left + index * step * scale));
                card.popup.setTopPos(Math.round(rect.top + window.scrollY + top));

                popupWindow.classList.add("board-game-1825-held-card");
                Ren.PopupWindowOrder.sendToPageLayer(popupWindow);
            });
        };

        const places = [];
        let left = 0;

        for (const group of groups) {

            const width = getGroupWidth(group, scale);

            const label = document.createElement("div");
            label.classList.add("board-game-1825-player__label");
            label.textContent = group.label;
            label.style.left = left + "px";
            label.style.width = width + "px";

            if (group.company) {

                label.style.background = group.company.tokenColour;
                label.style.color = group.company.tokenTextColour ?? "#fff";
                places.push({ companyCode: group.company.code, centreX: left + width / 2 });
            }

            if (group.hasCredits) {

                const credits = document.createElement("span");
                credits.classList.add("board-game-1825-player__credits");
                credits.dataset.companyCode = group.company.code;
                credits.title = group.company.code + "'s company credits";
                credits.textContent = formatPounds(getCompanyCreditsToShow(group.company.code));
                label.appendChild(credits);
            }

            holdings.appendChild(label);

            // Round the certificates of the company whose turn it is, with its label, in its
            // director's panel.
            if (group.company && group.company.code === operatingCompanyCode &&
                getDirectorNumber(operatingCompanyCode, pieces) === playerNumber) {

                const border = document.createElement("div");
                border.classList.add("board-game-1825-player__operating-company");
                border.style.left = left - HELD_BORDER_GAP + "px";
                border.style.top = -HELD_BORDER_GAP + "px";
                border.style.width = width + 2 * HELD_BORDER_GAP + "px";
                border.style.height = HELD_LABEL_HEIGHT + certificateHeight * scale +
                    2 * HELD_BORDER_GAP + "px";
                holdings.appendChild(border);
            }

            placeFan(group.certificates, left, HELD_LABEL_HEIGHT, getCertificateStep(group));
            placeFan(group.trains, left, trainTop, HELD_TRAIN_STEP);

            group.tokens.forEach((token, index) => {

                token.element.style.setProperty(
                    "--token-x",
                    String(rect.left - tokensRect.left + left + index * HELD_TOKEN_STEP));
                token.element.style.setProperty(
                    "--token-y",
                    String(rect.top - tokensRect.top + tokenTop));
            });

            left += width + HELD_GROUP_GAP;
        }

        companyPlacesByPlayer.set(playerNumber, places);
    };

    let arrangeTimer = 0;
    let arrangeAttempts = 0;

    /**
     * Arranges what the players hold, shortly, and once for changes made together.
     */
    const arrangePlayers = () => {

        window.clearTimeout(arrangeTimer);
        arrangeTimer = window.setTimeout(arrangePlayersNow, 30);
    };

    const arrangePlayersNow = () => {

        if (!playersElement?.isConnected) return;

        const pieces = getHeldPieces();

        // As the page loads, some of the cards' windows may not have been set up yet.
        const isReady = playersElement.offsetWidth > 0 && pieces.every(piece =>
            isToken(piece)
                ? piece.element
                : piece.popup?.setLeftPos &&
                    getCardWindow(piece)?.querySelector(".board-game-1825-card"));

        if (!isReady) {

            if (arrangeAttempts++ < 50) arrangeTimer = window.setTimeout(arrangePlayersNow, 200);
            return;
        }

        arrangeAttempts = 0;

        // A company's trains and tokens go with its director.  While it has none, in receivership,
        // they stay with whoever had them.
        for (const piece of pieces) {

            if (isTrain(piece) || isToken(piece)) {

                piece.playerNumber = getDirectorNumber(getOwnerCode(piece), pieces) ??
                    piece.playerNumber;
            }
        }

        playersElement.querySelectorAll(".board-game-1825-player")
            .forEach(panel => arrangePlayer(panel, pieces));

        updatePlayerButtons(pieces);
    };

    /**
     * Gets why the player can't buy the card now, or null if they can.
     */
    const getReasonNotToBuy = (card, playerNumber) => {

        if (playerNumber !== currentGameState.playerNumber) {
            return "It's " + getPlayerName(currentGameState.playerNumber) + "'s turn.";
        }

        const cardsForSale = getCardsForSale();

        const isForSale = cardsForSale.some(cardForSale =>
            cardForSale.visualisationTypeName === card.visualisationTypeName &&
            cardForSale.companyCode === card.companyCode &&
            (cardForSale.isDirector === true) === (card.isDirector === true));

        if (!isForSale) {

            const getFullName = (cardForSale) => {

                const name = getCardName(cardForSale);

                if (!isShare(cardForSale)) return name;

                return name + (cardForSale.isDirector === true ? " certificate" : " share");
            };

            return "That isn't for sale yet. What's for sale is: " +
                cardsForSale.map(getFullName).join(" or ") + ".";
        }

        const name = getPlayerName(playerNumber);
        const price = getCardPrice(card);
        const cash = playersVisualisation.cash?.[playerNumber - 1] ?? 0;

        if (cash < price) {

            return "It costs " + formatPounds(price) + ", and " + name + " has only " +
                formatPounds(cash) + ".";
        }

        const limit = CERTIFICATE_LIMITS[playersVisualisation.players.length];

        const certificateCount = getHeldPieces().filter(piece =>
            (isShare(piece) || isPrivateCompany(piece)) &&
                piece.playerNumber === playerNumber).length;

        return certificateCount >= limit
            ? name + " already has " + limit + " certificates, the most allowed."
            : null;
    };

    /**
     * Makes the player the company's director if they now have more of its shares than its
     * director: they're given the director's certificate, in exchange for two ordinary shares (the
     * rulebook's section 5.3).  The company's trains and tokens go with it, as the players are
     * arranged.
     */
    const takeOverCompany = (companyCode, playerNumber) => {

        const shares = getHeldPieces()
            .filter(piece => isShare(piece) && piece.companyCode === companyCode);
        const directorsShare = shares.find(share => share.isDirector === true);
        const oldDirectorNumber = directorsShare?.playerNumber;

        if (!directorsShare || oldDirectorNumber === playerNumber) return;

        const getShareCount = (number) => shares
            .filter(share => share.playerNumber === number)
            .reduce((total, share) => total + (share.isDirector === true ? 2 : 1), 0);

        if (getShareCount(playerNumber) <= getShareCount(oldDirectorNumber)) return;

        const exchanged = shares.filter(share => share.playerNumber === playerNumber).slice(0, 2);

        exchanged.forEach(share => {
            share.playerNumber = oldDirectorNumber;
        });

        directorsShare.playerNumber = playerNumber;

        [directorsShare]
            .concat(exchanged)
            .forEach(share => Ren.VisualisationSettingsSynchroniser.commitChange(share));

        Ren.PopupSuccessMessage(
            Ren.HtmlUtils.escapeHtml(getPlayerName(playerNumber)) + " is now " + companyCode +
                "'s director",
            { centredYOffset: "-4rem" }
        );
    };

    /**
     * Has the player buy the card: it's theirs, and it's the next player's turn, at once, while the
     * bank is shown being paid for it.
     */
    const buyCard = (card, playerNumber) => {

        card.bankWidth = getCardWindow(card).clientWidth;
        card.playerNumber = playerNumber;

        Ren.VisualisationSettingsSynchroniser.commitChange(card);

        if (isShare(card)) takeOverCompany(card.companyCode, playerNumber);

        arrangePlayers();

        transferMoney({ payer: playerNumber, payee: BANK, amount: getCardPrice(card) });

        // At once, so that the next player can't be taken for this one.
        Ren.Messages.Requests.cardBought.notifyImmediately(playerNumber);
    };

    /**
     * Shows why a card can't go where it was dropped, with the given title, unless a message is
     * already showing.
     */
    const showReason = (reason, title) => {

        if (document.querySelector(".ren-popup-message")) return;

        Ren.PopupErrorMessage(Ren.HtmlUtils.escapeHtml(reason), { title });
    };

    // How many trains a company may own in each phase (the rulebook's section 4.7). One that has as
    // many can't buy another, not even the first 5 train, though that makes its 2 trains obsolete
    // (section 4.6.4).
    const TRAIN_LIMITS = Object.freeze({
        [GAME_PHASES.One]: 4,
        [GAME_PHASES.Two]: 4,
        [GAME_PHASES.Three]: 3
    });

    // The smallest of the trains that are new in each phase, as the trains are sold in order of
    // size, and one of a new size starts the phase (except for the 4 trains), so any smaller one
    // the bank has must have been given back to it (the rulebook's sections 4.6 and 4.7).
    const FIRST_NEW_TRAINS = Object.freeze({
        [GAME_PHASES.One]: 2,
        [GAME_PHASES.Two]: 3,
        [GAME_PHASES.Three]: 5
    });

    const getPhase = () => currentGameState?.phase ?? GAME_PHASES.One;

    const getTrainNumber = (card) => Number(card.trainNumber);

    const getTrainPrice = (card) =>
        TRAINS.find(train => train.number === getTrainNumber(card))?.price ?? 0;

    const getCompanyTrains = (companyCode) => Ren.VisualisationCollection.getVisualisations()
        .filter(piece => isTrain(piece) && piece.ownerCompanyCode === companyCode);

    /**
     * Gets a value indicating whether the train is out of the game: a 2 train in Phase Three, when
     * they're obsolete and have been removed (the rulebook's section 4.7.3).  None of them are the
     * bank's by then, as they'd all been bought before any 3 train could be.
     */
    const isTrainOutOfGame = (card) =>
        isTrain(card) && getTrainNumber(card) === 2 && !isHeld(card) &&
            getPhase() === GAME_PHASES.Three;

    /**
     * Gets the bank's trains that can be bought: all of the smallest size it has of those that are
     * new in this phase or later, and any smaller ones, which companies must have given back to it,
     * as they can be bought instead (the rulebook's sections 1.14, 4.6.1 and 6.3.4).
     */
    const getTrainsForSale = () => {

        const firstNew = FIRST_NEW_TRAINS[getPhase()];

        const banks = Ren.VisualisationCollection.getVisualisations()
            .filter(piece => isTrain(piece) && !isHeld(piece) && !isTrainOutOfGame(piece));

        const nextNew = Ren.ArrayUtils.minValue(
            banks.map(getTrainNumber).filter(number => number >= firstNew));

        return banks.filter(card => getTrainNumber(card) < firstNew ||
            getTrainNumber(card) === nextNew);
    };

    /**
     * Describes the trains as the sizes of them there are, with their prices, as "a 3 train (£300)
     * or a 5 train (£550)", for example.
     */
    const describeTrains = (cards) => Array.from(new Set(cards.map(getTrainNumber)))
        .sort((first, second) => first - second)
        .map(number =>
            "a " + number + " train (" + formatPounds(getTrainPrice({ trainNumber: number })) + ")")
        .join(" or ");

    /**
     * Gets why the company can't buy the bank's train now, or null if it can.  It can only buy at
     * the end of its turn, a train that's for sale, if it has fewer than its limit and the credits
     * for it (the rulebook's section 4.6).
     */
    const getReasonNotToBuyTrain = (card, companyCode) => {

        const state = currentGameState;

        if (state?.stage !== GAME_STAGES.RailwayOperation ||
            state.turnPart !== TURN_PARTS.BuyTrains) {

            return "Trains are only bought at the end of a company's turn, after it's run its " +
                "trains.";
        }

        if (companyCode !== state.companyCode) {
            return "It's " + state.companyCode + "'s turn to buy trains.";
        }

        const trainsForSale = getTrainsForSale();

        if (!trainsForSale.includes(card)) {

            return trainsForSale.length
                ? "That isn't for sale yet. What's for sale is " + describeTrains(trainsForSale) +
                    "."
                : "There are no trains left to buy.";
        }

        const limit = TRAIN_LIMITS[getPhase()];

        if (getCompanyTrains(companyCode).length >= limit) {

            return companyCode + " has " + limit +
                " trains already, which is as many as a company can have now.";
        }

        const price = getTrainPrice(card);
        const credits = getFormedCompany(companyCode)?.credits ?? 0;

        if (credits < price) {

            return "It costs " + formatPounds(price) + ", and " + companyCode + " has only " +
                formatPounds(credits) + ".";
        }

        return null;
    };

    /**
     * Gets what's to be done in the part of the company's turn where it buys trains.
     */
    const getBuyTrainsPrompt = (companyCode) => {

        const trainsForSale = getTrainsForSale();
        const credits = formatPounds(getFormedCompany(companyCode)?.credits ?? 0);

        if (!trainsForSale.length) return "There are no trains left to buy.";

        if (getCompanyTrains(companyCode).length >= TRAIN_LIMITS[getPhase()]) {
            return "It has as many trains as it can have.";
        }

        return "To buy " + describeTrains(trainsForSale) + ", drag it onto " + companyCode +
            ", which has " + credits + ".";
    };

    /**
     * Puts the train back with the bank's, on top of one of the same size, or of any other, a
     * little to the right and down, at the size it was there.
     */
    const returnTrainToBank = (card) => {

        const popupWindow = getCardWindow(card);
        const others = Ren.VisualisationCollection.getVisualisations()
            .filter(piece => piece !== card && isTrain(piece) && !isHeld(piece) &&
                !isTrainOutOfGame(piece));

        const other = others.find(piece => getTrainNumber(piece) === getTrainNumber(card)) ??
            others[0];

        delete card.ownerCompanyCode;
        delete card.playerNumber;

        if (popupWindow) {

            popupWindow.classList.remove("board-game-1825-held-card");

            if (card.bankWidth) setCardWidth(card, popupWindow, card.bankWidth);

            const rect = getCardWindow(other)?.getBoundingClientRect();

            if (rect) {

                card.popup.setLeftPos(Math.round(rect.left + window.scrollX + 8));
                card.popup.setTopPos(Math.round(rect.top + window.scrollY + 8));
                Ren.PopupWindowOrder.bringToFront(popupWindow);
            }
        }

        delete card.bankWidth;

        Ren.VisualisationSettingsSynchroniser.commitChange(card);
    };

    /**
     * Starts the phase that buying the train starts, if it's a later one than the game's in (the
     * rulebook's section 4.7).  In Phase Three, the 2 trains are removed from the game, and any
     * company with more trains than the limit gives its smallest back to the bank, which can sell
     * them again, without being paid for them (sections 4.7.3 and 6.3.4).
     */
    const startPhaseOf = (card) => {

        const phases = Object.values(GAME_PHASES);
        const phase = getTrainNumber(card) >= FIRST_NEW_TRAINS[GAME_PHASES.Three]
            ? GAME_PHASES.Three
            : getTrainNumber(card) >= FIRST_NEW_TRAINS[GAME_PHASES.Two] ? GAME_PHASES.Two
            : GAME_PHASES.One;

        if (phases.indexOf(phase) <= phases.indexOf(getPhase())) return;

        currentGameState.phase = phase;

        const news = ["Phase " + phase + " has started: " + (phase === GAME_PHASES.Two
            ? "green tiles can be laid now."
            : "russet tiles can be laid now, and the 2 trains are obsolete, so they're out of " +
                "the game.")];

        if (phase === GAME_PHASES.Three) {

            Ren.VisualisationCollection.getVisualisations()
                .filter(piece => isTrain(piece) && getTrainNumber(piece) === 2 && isHeld(piece))
                .forEach(piece => {

                    delete piece.ownerCompanyCode;
                    delete piece.playerNumber;
                    getCardWindow(piece)?.classList.remove("board-game-1825-held-card");
                    Ren.VisualisationSettingsSynchroniser.commitChange(piece);
                });

            const limit = TRAIN_LIMITS[phase];

            for (const { code } of playersVisualisation?.companies ?? []) {

                const surplus = getCompanyTrains(code)
                    .sort((first, second) => getTrainNumber(first) - getTrainNumber(second))
                    .slice(0, Math.max(getCompanyTrains(code).length - limit, 0));

                surplus.forEach(returnTrainToBank);

                if (surplus.length) {

                    news.push(code + " had more than " + limit + " trains, so it's given " +
                        surplus.map(train => "a " + getTrainNumber(train) + " train")
                            .join(" and ") + " back to the bank.");
                }
            }
        }

        Ren.PopupSuccessMessage(news.map(Ren.HtmlUtils.escapeHtml).join("<br>"));
    };

    /**
     * Has the company buy the bank's train, whose director is the given player: it's the company's,
     * and it pays the bank for it in company credits, at once, while that's shown, and any phase
     * that buying it starts starts.
     */
    const buyTrain = (card, companyCode, playerNumber) => {

        card.bankWidth = getCardWindow(card).clientWidth;
        card.ownerCompanyCode = companyCode;
        card.playerNumber = playerNumber;

        Ren.VisualisationSettingsSynchroniser.commitChange(card);

        transferMoney({ payer: companyCode, payee: CREDITS_SUPPLY, amount: getTrainPrice(card) });

        startPhaseOf(card);
        arrangePlayers();
        restartRoutePlan();
        refreshGameState?.();
    };

    /**
     * Gets the company whose place, on the player's panel, is nearest the given point on the
     * screen, of those they're the director of, or null if they're none's.
     */
    const getDirectedCompanyAt = (playerNumber, x, y) => {

        const holdings = getPlayerPanelAt(x, y)?.querySelector(".board-game-1825-player__holdings");

        if (!holdings) return null;

        const holdingsX = x - holdings.getBoundingClientRect().left;

        const [place] = (companyPlacesByPlayer.get(playerNumber) ?? [])
            .filter(({ companyCode }) => getDirectorNumber(companyCode) === playerNumber)
            .sort((first, second) =>
                Math.abs(first.centreX - holdingsX) - Math.abs(second.centreX - holdingsX));

        return place?.companyCode ?? null;
    };

    /**
     * Deals with a train dropped on the player's panel, or elsewhere, for null, with its centre at
     * the given point on the screen.  One of the bank's dropped on the panel is bought by the
     * company there that they're the director of, the nearest if there are several, if it can buy
     * it (see getReasonNotToBuyTrain), or else goes back to where it was.  Dropped elsewhere, it
     * stays there.  A company's goes back to it, as companies' trading trains between them isn't in
     * the game yet, and they can't give them back to the bank.
     */
    const dropTrain = (card, playerNumber, x, y, startLeft, startTop) => {

        const companyCode = playerNumber === null ? null : getDirectedCompanyAt(playerNumber, x, y);

        if (isHeld(card)) {

            arrangePlayers();

            if (companyCode === card.ownerCompanyCode) return;

            showReason(
                companyCode
                    ? "Companies can't sell trains to each other yet."
                    : "A company can't give its trains back to the bank.",
                "Can't be moved");

            return;
        }

        // One of the bank's can be put anywhere.
        if (playerNumber === null) return;

        const reason = companyCode
            ? getReasonNotToBuyTrain(card, companyCode)
            : getPlayerName(playerNumber) + " isn't the director of any company.";

        if (reason === null) {

            buyTrain(card, companyCode, playerNumber);
            return;
        }

        card.popup.setLeftPos(startLeft);
        card.popup.setTopPos(startTop);
        arrangePlayers();

        showReason(reason, "Can't be bought");
    };

    /**
     * Deals with a private company or share certificate dropped on the player's panel, or
     * elsewhere, for null, while shares are being dealt in.  One of the bank's is bought by the
     * player whose panel it is, if they can buy it, or else goes back to where it was, as does a
     * player's dropped anywhere but on their own panel, as they can't deal with each other, and
     * can't sell yet.
     */
    const dropCardInShareDealing = (card, playerNumber, startLeft, startTop) => {

        if (isHeld(card)) {

            arrangePlayers();

            if (playerNumber === card.playerNumber) return;

            showReason(
                playerNumber !== null ? "Players can't deal with each other, only with the bank."
                    : currentGameState.roundNumber === 1
                        ? "Nothing can be sold in the first share dealing round."
                    : "Selling isn't in the game yet.",
                "Can't be sold"
            );
            return;
        }

        // One of the bank's can be put anywhere.
        if (playerNumber === null) return;

        const reason = getReasonNotToBuy(card, playerNumber);

        if (reason === null) {

            buyCard(card, playerNumber);
            return;
        }

        card.popup.setLeftPos(startLeft);
        card.popup.setTopPos(startTop);

        // Back under its company's director's certificate, if that's still there, which being
        // dragged brought it over.
        const directorsShare = isShare(card) &&
            Ren.VisualisationCollection.getVisualisations().find(piece =>
                isShare(piece) && piece.isDirector === true &&
                    piece.companyCode === card.companyCode && !isHeld(piece));

        if (directorsShare) Ren.PopupWindowOrder.bringToFront(getCardWindow(directorsShare));

        showReason(reason, "Can't be bought");
    };

    /**
     * Puts a card dragged within or out of the players' section, or into it, where it was dropped:
     * a share certificate or private company dropped on a player's panel is theirs.  A card dropped
     * anywhere else is no one's, stays there, and is the size it was before it was held.  While
     * shares are being dealt in, certificates and private companies are bought instead (see
     * dropCardInShareDealing), and trains are only ever bought (see dropTrain).
     */
    const dropCard = (visualisation, popupWindow, startLeft, startTop) => {

        const rect = popupWindow.getBoundingClientRect();
        const centreX = rect.left + rect.width / 2;
        const centreY = rect.top + rect.height / 2;
        const playerNumber = getPlayerNumberAt(centreX, centreY);
        const wasHeld = isHeld(visualisation);

        if (currentGameState?.stage === GAME_STAGES.ShareDealing &&
            (isShare(visualisation) || isPrivateCompany(visualisation))) {

            dropCardInShareDealing(visualisation, playerNumber, startLeft, startTop);
            return;
        }

        if (isTrain(visualisation)) {

            dropTrain(visualisation, playerNumber, centreX, centreY, startLeft, startTop);
            return;
        }

        if (playerNumber === null) {

            if (!wasHeld) return;

            delete visualisation.playerNumber;
            delete visualisation.ownerCompanyCode;

            popupWindow.classList.remove("board-game-1825-held-card");

            if (visualisation.bankWidth) {

                setCardWidth(visualisation, popupWindow, visualisation.bankWidth);

                const newRect = popupWindow.getBoundingClientRect();

                visualisation.popup.setLeftPos(
                    Math.round(centreX - newRect.width / 2 + window.scrollX));
                visualisation.popup.setTopPos(
                    Math.round(centreY - newRect.height / 2 + window.scrollY));
            }

            delete visualisation.bankWidth;
        }
        else {

            visualisation.playerNumber = playerNumber;

            if (!wasHeld) visualisation.bankWidth = popupWindow.clientWidth;
        }

        Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
        arrangePlayers();

        // What's for sale may have changed.
        refreshGameState?.();
    };

    /**
     * Gives the token to the player, if they're its company's director, with the rest of the
     * company's tokens that are in the token tray, if it came from there.  Otherwise it stays where
     * it was.
     */
    const giveTokenToPlayer = (visualisation, playerNumber) => {

        if (getDirectorNumber(visualisation.companyCode) !== playerNumber) return;

        const container = Ren.VisualisationContainers.getContainer(visualisation);

        const tokens = container?.visualisationTypeName === "BoardGame1825TokenTray"
            ? Ren.VisualisationContainers.getChildren(container)
                .filter(child => isToken(child) && child.companyCode === visualisation.companyCode)
            : [visualisation];

        tokens.forEach(token =>
            movePiece(token, playersVisualisation, null, { playerNumber }, applyTokenPosition));
    };

    // Whether a card's window, or the players', is being dragged.  Ren drags them (see
    // dragPopupWindow), so what they're dropped on is found once it has finished.
    let isWindowBeingDragged = false;

    document.addEventListener(
        "mousedown",
        event => {

            // A press on a card is handed to its window's title bar, as another press, which is
            // ignored.
            if (event.button !== 0 || isWindowBeingDragged || !(event.target instanceof Element)) {
                return;
            }

            const popupWindow = event.target.closest(".ren-report-popup-window");
            const { visualisation } =
                cardsByElement.get(popupWindow?.querySelector(".board-game-1825-card")) ?? {};

            if (!visualisation && !popupWindow?.querySelector(".board-game-1825-players")) return;

            if (event.target.closest(
                ".ren-report-popup-window__resize-handle, " +
                ".ren-report-popup-window__window-buttons")) {

                return;
            }

            const startRect = popupWindow.getBoundingClientRect();
            const startLeft = startRect.left + window.scrollX;
            const startTop = startRect.top + window.scrollY;

            isWindowBeingDragged = true;

            const onMouseMove = () => {

                if (!visualisation) return;

                const rect = popupWindow.getBoundingClientRect();

                highlightPlayerPanelAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
            };

            const onMouseUp = () => {

                document.removeEventListener("mousemove", onMouseMove);
                document.removeEventListener("mouseup", onMouseUp, true);

                window.setTimeout(() => {

                    isWindowBeingDragged = false;
                    highlightPlayerPanelAt();

                    const rect = popupWindow.getBoundingClientRect();

                    const dx = rect.left + window.scrollX - startLeft;
                    const dy = rect.top + window.scrollY - startTop;
                    const hasMoved = Math.hypot(dx, dy) >= PIECE_DRAG_THRESHOLD;

                    // Pressed but not moved, a held card has been brought to the front of its fan,
                    // so is put back in it.
                    if (visualisation && hasMoved) {
                        dropCard(visualisation, popupWindow, startLeft, startTop);
                    }
                    else {
                        arrangePlayers();
                    }
                });
            };

            document.addEventListener("mousemove", onMouseMove);
            document.addEventListener("mouseup", onMouseUp, true);
        },
        true);

    // The cards go with the players' window as it's resized.
    Ren.Messages.Events.popupManuallyResized.handle(popupWindow => {

        if (popupWindow.querySelector(".board-game-1825-players")) arrangePlayers();
    });

    /**
     * Enables the buttons that add and remove a player for the number of players there are, until
     * they've been given their starting money, which is set by how many there are.  The last player
     * can be removed only with nothing held.
     */
    const updatePlayerButtons = (pieces) => {

        const { players } = playersVisualisation;
        const removeButton =
            playersElement.querySelector(".board-game-1825-players__button--remove");
        const addButton = playersElement.querySelector(".board-game-1825-players__button--add");
        const hasHoldings = pieces.some(piece => piece.playerNumber === players.length);

        addButton.disabled = playerMoney.isGiven() || players.length >= MAX_PLAYERS;
        removeButton.disabled = playerMoney.isGiven() || players.length <= MIN_PLAYERS ||
            hasHoldings;
        removeButton.title = hasHoldings
            ? "The last player can't be removed while holding anything"
            : "Remove the last player";
    };

    /**
     * Shows on a player's panel whether it's their turn.
     */
    const showTurn = (panel, player) =>
        panel.classList.toggle("board-game-1825-player--their-turn", player.isTheirTurn === true);

    /**
     * Creates a player's panel: their name, which can be edited, their money, how many certificates
     * they have of the most allowed, and the space for what they hold (see arrangePlayer).
     */
    const createPlayerPanel = (visualisation, player, playerNumber, cash) => {

        const panel = document.createElement("section");
        panel.classList.add("board-game-1825-player");
        panel.dataset.playerNumber = String(playerNumber);
        showTurn(panel, player);

        const header = document.createElement("div");
        header.classList.add("board-game-1825-player__header");

        const name = document.createElement("input");
        name.classList.add("board-game-1825-player__name");
        name.value = player.name;
        name.spellcheck = false;
        name.autocomplete = "off";
        name.setAttribute("aria-label", "Player " + playerNumber + "'s name");

        name.addEventListener("change", () => {

            player.name = name.value.trim() || "Player " + playerNumber;
            name.value = player.name;

            Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
            refreshGameState?.();
        });

        name.addEventListener("keydown", event => {

            if (event.key === "Enter") name.blur();
        });

        const money = document.createElement("span");
        money.classList.add("board-game-1825-player__money");
        money.textContent = formatPounds(cash);

        const certificates = document.createElement("span");
        certificates.classList.add("board-game-1825-player__certificates");
        certificates.title = "Certificates held, of the most allowed";

        const holdings = document.createElement("div");
        holdings.classList.add("board-game-1825-player__holdings");

        header.append(name, money, certificates);
        panel.append(header, holdings);

        return panel;
    };

    /**
     * Creates the players' section, shown in a popup window (isPopup), which is dragged by its
     * background: a panel for each of the players, two to five of them, side by side, always all
     * showing, so anything can be dragged to any of them at any time.  The players, each with their
     * name and whether it's their turn (isTheirTurn), their money (cash), who has the Priority
     * Deal, and the companies that have been formed, in that order, each with its code and its
     * credits (companies), are set on the visualisation, so are saved with the game.
     */
    const createPlayers = (_tabularData, visualisation) => {

        visualisation.element?.classList.add("board-game-1825-players-popup");
        visualisation.players ??= [];

        while (visualisation.players.length < MIN_PLAYERS) {
            visualisation.players.push({ name: "Player " + (visualisation.players.length + 1) });
        }

        const element = document.createElement("div");
        element.classList.add("board-game-1825-players");

        const panels = document.createElement("div");
        panels.classList.add("board-game-1825-players__panels");

        const buttons = document.createElement("div");
        buttons.classList.add("board-game-1825-players__buttons");

        // Over the panels, as tokens are given to the section, and placed in its panels.
        const tokens = document.createElement("div");
        tokens.classList.add("board-game-1825-players__tokens");

        // None until they're given what they start with.
        const getCashToShow = (playerNumber) =>
            getMoneyToShow(playerNumber, visualisation.cash?.[playerNumber - 1] ?? 0);

        const showPanels = () => {

            const { players } = visualisation;

            replaceChildren(
                panels,
                players.map((player, index) =>
                    createPlayerPanel(visualisation, player, index + 1, getCashToShow(index + 1))));

            arrangePlayers();
        };

        const addButton = (modifier, text, title, change) => {

            const button = document.createElement("button");
            button.type = "button";
            button.classList.add(
                "board-game-1825-players__button",
                "board-game-1825-players__button--" + modifier);
            button.textContent = text;
            button.title = title;

            button.addEventListener("click", () => {

                change(visualisation.players);
                showPanels();

                Ren.VisualisationSettingsSynchroniser.commitChange(visualisation);
            });

            buttons.appendChild(button);
        };

        addButton(
            "add",
            "+",
            "Add a player",
            players =>
                players.push({ name: "Player " + (players.length + 1) }));
        addButton("remove", "\u2212", "Remove the last player", players => players.pop());

        element.append(panels, buttons, tokens);

        element.addEventListener("mousedown", event => {

            if (event.button === 0 &&
                !event.target.closest("input, button, .board-game-1825-token")) {

                dragPopupWindow(element, event);
            }
        });

        playersVisualisation = visualisation;
        playersElement = element;
        priorityDealPlayerNumber = visualisation.priorityDealPlayerNumber ?? null;
        showPlayers = showPanels;

        const showMoney = (playerNumber) => {

            const money = getPlayerMoneyElement(playerNumber);

            if (money) money.textContent = formatPounds(getCashToShow(playerNumber));
        };

        const showCredits = (companyCode) => {

            const credits = getCompanyCreditsElement(companyCode);

            if (credits) credits.textContent = formatPounds(getCompanyCreditsToShow(companyCode));
        };

        const showPayerAndPayee = ({ payer, payee }) => {

            [payer, payee].filter(isPlayerNumber).forEach(showMoney);
            [payer, payee].filter(isCompanyCode).forEach(showCredits);
        };

        const addMoney = (payerOrPayee, amount) => {

            if (isPlayerNumber(payerOrPayee)) {
                visualisation.cash[payerOrPayee - 1] += amount;
            }
            else if (isCompanyCode(payerOrPayee)) {
                getFormedCompany(payerOrPayee).credits += amount;
            }
        };

        Ren.Messages.Requests.moneySent.handle(({ payer, payee, amount }) => {

            addMoney(payer, -amount);
            addMoney(payee, amount);
        });

        Ren.Messages.Requests.moneyShown.handle(showPayerAndPayee);
        Ren.Messages.Requests.moneyReceived.handle(showPayerAndPayee);

        Ren.Messages.Requests.setPriorityDeal.handle(playerNumber => {

            priorityDealPlayerNumber = playerNumber;
            visualisation.priorityDealPlayerNumber = playerNumber;
            arrangePlayers();
        });

        Ren.Messages.Requests.gameStateChanged.handle(({ companyCode }) => {

            if (companyCode === operatingCompanyCode) return;

            operatingCompanyCode = companyCode;
            arrangePlayers();
        });

        Ren.Messages.Requests.updatePlayer.handle((playerNumber, changes) => {

            const player = visualisation.players[playerNumber - 1];

            if (!player) return;

            Object.assign(player, changes);

            // Left out, as it is to begin with, so the game doesn't look as if it's changed.
            if (!player.isTheirTurn) delete player.isTheirTurn;

            const panel = panels.children[playerNumber - 1];

            if (panel) showTurn(panel, player);
        });

        playerMoney = {
            isGiven: () => Boolean(visualisation.cash),
            giveStartingMoney: () => {

                const { players } = visualisation;

                visualisation.cash = players.map(() => STARTING_MONEY[players.length]);
                showPanels();

                Ren.Messages.Requests.bankMoneyGiven.notify(
                    visualisation.cash.reduce((total, cash) => total + cash, 0));
            }
        };

        Ren.VisualisationContainers.registerChildrenElement(visualisation, tokens);
        showPanels();

        // The game state, if it was created first, has yet to say whose turn it is.
        refreshGameState?.();

        return {
            element
        };
    };

    // The report's own settings, which every new game starts from, as they're called in the dialog
    // that saves the game, and as the server calls them (see SavedGames.InitialSetupName).
    const INITIAL_SETUP_NAME = "Initial Setup";
    const SAVED_GAMES_URL = "/api/1825/games";
    const SAVE_INITIAL_SETUP_URL = "/api/report-settings/save?reportName=1825";

    const isInitialSetup = (name) => name.toLowerCase() === INITIAL_SETUP_NAME.toLowerCase();

    // The settings that change as the game is played: not where the board and windows are.
    const GAME_KEYS = [
        "column", "row", "rotation", "trayX", "trayY", "boardX", "boardY", "spiX", "spiY",
        "containerVisualisationId", "containerSlot", "playerNumber", "ownerCompanyCode",
        "players", "cash", "priorityDealPlayerNumber", "balance", "gameState", "passCount",
        "counterRound", "companies"
    ];

    /**
     * Gets a 53-bit hash of the text, as a number (the cyrb53 algorithm).  It's for telling whether
     * text has changed, not for security.
     */
    const getHash = (text) => {

        let high = 0xdeadbeef;
        let low = 0x41c6ce57;

        for (let index = 0; index < text.length; index++) {

            const code = text.charCodeAt(index);

            high = Math.imul(high ^ code, 2654435761);
            low = Math.imul(low ^ code, 1597334677);
        }

        high =
            Math.imul(high ^ (high >>> 16), 2246822507) ^ Math.imul(low ^ (low >>> 13), 3266489909);
        low =
            Math.imul(low ^ (low >>> 16), 2246822507) ^ Math.imul(high ^ (high >>> 13), 3266489909);

        return 4294967296 * (2097151 & low) + (high >>> 0);
    };

    /**
     * Gets a hash of the state of the game in the given visualisations' settings, which is the same
     * for the same state: whatever order the settings are in, and whether one is null or left out.
     */
    const getGameHash = (visualisations) => {

        const getSorted = (value) =>
            Array.isArray(value) ? value.map(getSorted)
                : value && typeof value === "object"
                    ? Object.fromEntries(Object.keys(value).sort()
                        .filter(key => (value[key] ?? null) !== null)
                        .map(key => [key, getSorted(value[key])]))
                : value;

        return getHash(
            JSON.stringify(getSorted(Object.fromEntries(visualisations.map(visualisation =>
                [
                    visualisation.visualisationId,
                    Object.fromEntries(GAME_KEYS.map(key => [key, visualisation[key]]))
                ])))));
    };

    const getCurrentHash = () => getGameHash(Ren.VisualisationsTransformer.transform(false));

    // The hash of the game as it was last saved: to begin with, as it is in the settings the page
    // came with.
    let savedHash = null;

    try {
        const settings =
            JSON.parse(document.querySelector("script.js-ren-report-settings").textContent);
        savedHash = getGameHash(settings.visualisations);
    }
    catch (error) {
        console.warn(
            "The game's settings couldn't be read, so it's taken to have unsaved changes.",
            error);
    }

    const hasUnsavedChanges = () => getCurrentHash() !== savedHash;

    /**
     * Posts the game as it is now to the given URL.  Returns the response's status, and, if it
     * failed, the server's reason.
     */
    const postGame = async (url) => {

        try {
            const hash = getCurrentHash();

            const response = await fetch(
                url,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        serializedReportSettings: Ren.ReportSerializer.serializeReportSettings()
                    })
                });

            if (response.ok) savedHash = hash;

            const details = response.ok ? null : await response.json().catch(() => null);

            return { ok: response.ok, status: response.status, error: details?.Error ?? "" };
        }
        catch (error) {

            console.error(error);

            return { ok: false, status: 0, error: "The game couldn't be sent to the site." };
        }
    };

    /**
     * Creates a dialog with a list of the saved games, over the page, and buttons, the last of
     * which cancels it.  Ren's questions are popup windows, which it's under, so it isn't a dialog
     * element, as those go over everything.
     */
    const createGamesDialog = (titleText) => {

        const overlay = document.createElement("div");
        overlay.classList.add("board-game-1825-games-dialog");

        const form = document.createElement("form");
        form.classList.add("board-game-1825-new-game", "board-game-1825-new-game__form");
        form.setAttribute("role", "dialog");
        form.setAttribute("aria-modal", "true");
        form.setAttribute("aria-label", titleText);

        const title = document.createElement("h2");
        title.classList.add("board-game-1825-new-game__title");
        title.textContent = titleText;

        const list = document.createElement("div");
        list.classList.add("board-game-1825-games-dialog__list");
        list.textContent = "Loading\u2026";

        const buttons = document.createElement("div");
        buttons.classList.add("board-game-1825-new-game__buttons");

        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.classList.add("board-game-1825-new-game__button");
        cancelButton.textContent = "Cancel";

        buttons.appendChild(cancelButton);
        form.append(title, list, buttons);
        overlay.appendChild(form);

        const close = () => overlay.remove();

        cancelButton.addEventListener("click", close);

        overlay.addEventListener("keydown", event => {

            // Escape is for Ren's question, if it's being asked.
            if (event.key === "Escape" && !document.querySelector(".ren-popup-message")) close();
        });

        return { overlay, form, list, buttons, cancelButton, close };
    };

    /**
     * Deletes the saved game from the site.  Returns whether it was, having said so if it wasn't.
     */
    const deleteGame = async (name) => {

        try {
            const response = await fetch(
                SAVED_GAMES_URL + "/delete?name=" + encodeURIComponent(name),
                { method: "POST" });

            if (!response.ok) throw new Error("Deleting the saved game failed: " + response.status);
        }
        catch (error) {

            console.error(error);
            Ren.PopupErrorMessage("The game couldn't be deleted.", { title: "Not deleted" });

            return false;
        }

        // The game that's open is no longer saved, and there's nothing at its address to reload.
        if (getOpenGameName()?.toLowerCase() === name.toLowerCase()) {

            savedHash = null;
            window.history.replaceState(null, "", window.location.pathname);
            refreshGameState?.();
        }

        return true;
    };

    /**
     * Creates the button that deletes a saved game, at the right of its row in a dialog's list,
     * with a drawing of a bin.  Ren asks first.
     */
    const createDeleteButton = (name, onDeleted) => {

        const button = document.createElement("button");
        button.type = "button";
        button.classList.add("board-game-1825-games-dialog__delete");
        button.title = "Delete this game";
        button.setAttribute("aria-label", "Delete " + name);

        const icon = createSvgElement(
            "svg",
            {
                viewBox: "0 0 16 16",
                width: 16,
                height: 16,
                "aria-hidden": "true"
            });

        // The lid and its handle, the bin, and the lines down it.
        icon.appendChild(createSvgElement(
            "path",
            {
                d: "M2.5 4h11M6 4V2.5h4V4M3.8 4l.7 9.5h7l.7-9.5M6.6 6.5v4.5M9.4 6.5v4.5",
                fill: "none",
                stroke: "currentColor",
                "stroke-width": 1.3,
                "stroke-linecap": "round",
                "stroke-linejoin": "round"
            }));

        button.appendChild(icon);

        button.addEventListener("click", () => {

            // It's already asking.
            if (document.querySelector(".ren-popup-message")) return;

            Ren.PopupConfirm(
                "Do you want to delete \u201c" + name + "\u201d? It can't be undone.",
                "Delete game",
                async () => {

                    if (button.disabled) return;

                    button.disabled = true;

                    if (await deleteGame(name)) {
                        onDeleted();
                    }
                    else {
                        button.disabled = false;
                    }
                }
            );
        });

        return button;
    };

    /**
     * Lists the saved games in a dialog's list, each a button that chooses it by its name, and one
     * that deletes it, except for the initial setup.  getNames gets the names to list from what the
     * server says.
     */
    const listGames = async (list, getNames, onChoose) => {

        const showIfEmpty = () => {

            if (!list.children.length) list.textContent = "No games have been saved yet.";
        };

        try {
            const response = await fetch(SAVED_GAMES_URL);

            if (!response.ok) throw new Error("Listing the saved games failed: " + response.status);

            const names = getNames(await response.json());

            replaceChildren(
                list,
                names.map(name => {

                    const button = document.createElement("button");
                    button.type = "button";
                    button.classList.add("board-game-1825-games-dialog__item");
                    button.classList.toggle(
                        "board-game-1825-games-dialog__item--initial-setup",
                        isInitialSetup(name));
                    button.textContent = name;
                    button.addEventListener("click", () => onChoose(name));

                    const row = document.createElement("div");
                    row.classList.add("board-game-1825-games-dialog__row");
                    row.appendChild(button);

                    if (!isInitialSetup(name)) {

                        row.appendChild(createDeleteButton(name, () => {

                            row.remove();
                            showIfEmpty();

                            // So that the dialog still has the keyboard, for Escape.
                            list.closest("form")
                                ?.querySelector("input, .board-game-1825-new-game__button")
                                ?.focus();
                        }));
                    }

                    return row;
                }));

            showIfEmpty();
        }
        catch (error) {

            console.error(error);
            list.textContent = "The saved games couldn't be listed.";
        }
    };

    /**
     * Gets the name of the saved game that's open, from the page's address, or null for none.
     */
    const getOpenGameName = () => new URLSearchParams(window.location.search).get("game") || null;

    const getGameUrl = (name) => window.location.pathname + "?game=" + encodeURIComponent(name);

    /**
     * Goes to the address of another game, or of the initial setup.  If a game is being played
     * (isPlaying), and has changed since it was saved, Ren asks the question first, as the changes
     * will be lost.
     */
    const leaveGame = (url, isPlaying, question, title) => {

        const leave = () => window.location.assign(url);

        if (!isPlaying || !hasUnsavedChanges()) {

            leave();
            return;
        }

        // It's already asking.
        if (document.querySelector(".ren-popup-message")) return;

        Ren.PopupConfirm(
            "Anything in this game that hasn't been saved will be lost. " + question,
            title,
            leave);
    };

    /**
     * Goes from the game that's open to the initial setup, for a new one.
     */
    const startAfresh = (isPlaying) =>
        leaveGame(
            window.location.pathname,
            isPlaying,
            "Do you want to go to a new game?",
            "New game");

    /**
     * Shows the dialog that loads a saved game, which opens the one that's clicked.  If a game is
     * being played (isPlaying), and has unsaved changes, Ren asks first.
     */
    const showLoadDialog = (isPlaying) => {

        const { overlay, list, cancelButton } = createGamesDialog("Load game");

        document.body.appendChild(overlay);
        cancelButton.focus();

        return listGames(
            list,
            games => games.names,
            name =>
                leaveGame(
                    getGameUrl(name),
                    isPlaying,
                    "Do you want to load \u201c" + name + "\u201d?",
                    "Load game"));
    };

    /**
     * Shows the dialog that saves the game: the saved games' names, to choose one to save over, and
     * a box for the name, which can be a new one.  A developer can also choose the initial setup.
     * Ren asks before anything is overwritten.
     */
    const showSaveDialog = async () => {

        const { overlay, form, list, buttons, close } = createGamesDialog("Save game");

        const label = document.createElement("label");
        label.classList.add("board-game-1825-new-game__name");

        const labelText = document.createElement("span");
        labelText.textContent = "Name";

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.required = true;
        nameInput.maxLength = 50;
        nameInput.spellcheck = false;
        nameInput.autocomplete = "off";
        nameInput.placeholder = "Choose a game, or enter a new name";

        // The game that's open, if it's been saved.
        nameInput.value = getOpenGameName() ?? "";

        label.append(labelText, nameInput);

        const saveButton = document.createElement("button");
        saveButton.classList.add(
            "board-game-1825-new-game__button",
            "board-game-1825-new-game__button--start");
        saveButton.textContent = "Save";

        buttons.before(label);
        buttons.prepend(saveButton);

        let canSaveInitialSetup = false;

        const markChosen = () => {

            const chosen = nameInput.value.trim().toLowerCase();

            list.querySelectorAll(".board-game-1825-games-dialog__item").forEach(button =>
                button.setAttribute(
                    "aria-pressed",
                    String(button.textContent.toLowerCase() === chosen)));
        };

        const showResult = ({ ok, error }, name) => {

            if (!ok) {

                Ren.PopupErrorMessage(
                    "The game couldn't be saved.\n\n" + Ren.HtmlUtils.escapeHtml(error),
                    { title: "Not saved" }
                );
                return;
            }

            close();

            // So that reloading the page, or coming back to its address, opens the saved game.
            if (!isInitialSetup(name)) {

                window.history.replaceState(null, "", getGameUrl(name));
                refreshGameState?.();
            }

            Ren.PopupSuccessMessage(
                isInitialSetup(name)
                    ? "Initial setup saved"
                    : "Game saved as " + Ren.HtmlUtils.escapeHtml(name),
                { centredYOffset: "-4rem" }
            );
        };

        const saveGame = async (name, overwrite) => {

            saveButton.disabled = true;

            const result = await postGame(
                SAVED_GAMES_URL + "?name=" + encodeURIComponent(name) + "&overwrite=" + overwrite);

            saveButton.disabled = false;

            // There's one of that name already.
            if (result.status === 409 && !overwrite) {

                Ren.PopupConfirm(
                    "There's already a saved game called \u201c" + name +
                        "\u201d. Do you want to overwrite it?",
                    "Overwrite game",
                    () => saveGame(name, true)
                );
                return;
            }

            showResult(result, name);
        };

        form.addEventListener("submit", event => {

            event.preventDefault();

            const name = nameInput.value.trim();

            // Not while Ren's question is being asked, either.
            if (!name || saveButton.disabled || document.querySelector(".ren-popup-message")) {
                return;
            }

            if (!isInitialSetup(name) || !canSaveInitialSetup) {

                saveGame(name, false);
                return;
            }

            Ren.PopupConfirm(
                "This overwrites the initial setup, which every new game starts from, with " +
                "everything as it is now, " +
                    "including the players and what they hold. Do you want to overwrite it?",
                "Overwrite initial setup",
                async () => showResult(await postGame(SAVE_INITIAL_SETUP_URL), name)
            );
        });

        nameInput.addEventListener("input", markChosen);

        document.body.appendChild(overlay);
        nameInput.focus();
        nameInput.select();

        await listGames(
            list,
            games => {

                canSaveInitialSetup = games.canSaveInitialSetup;

                return canSaveInitialSetup ? [INITIAL_SETUP_NAME].concat(games.names) : games.names;
            },
            name => {

                nameInput.value = name;
                markChosen();
            }
        );

        markChosen();
    };

    // Ctrl+S saves the game, by name, rather than the report's settings, as Ren would, or the page,
    // as the browser would.  It's caught before Ren gets it.
    window.addEventListener(
        "keydown",
        event => {

            if (event.key?.toLowerCase() !== "s" || !event.ctrlKey || event.altKey ||
                event.shiftKey) {

                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();

            if (!event.repeat && !isStartingGame &&
                !document.querySelector(".board-game-1825-games-dialog")) {

                showSaveDialog();
            }
        },
        true);

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825TokenTray",
            tagName: "ren-board-game-1825-token-tray",
            renderImmediately: true,
            availableOptions: {},
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createTokenTray
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825Bank",
            tagName: "ren-board-game-1825-bank",
            renderImmediately: true,
            availableOptions: {
                balance: "Number"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createBank
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825PaymentAnimation",
            tagName: "ren-board-game-1825-payment-animation",
            renderImmediately: true,
            availableOptions: {},
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createPaymentAnimation
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825GameState",
            tagName: "ren-board-game-1825-game-state",
            renderImmediately: true,
            availableOptions: {
                gameState: "Object"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createGameState
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825PassButton",
            tagName: "ren-board-game-1825-pass-button",
            renderImmediately: true,
            availableOptions: {
                passCount: "Number"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createPassButton
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825CompanyTurn",
            tagName: "ren-board-game-1825-company-turn",
            renderImmediately: true,
            availableOptions: {},
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createCompanyTurn
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825Players",
            tagName: "ren-board-game-1825-players",
            renderImmediately: true,
            availableOptions: {
                players: "Array",
                cash: "Array",
                companies: "Array",
                priorityDealPlayerNumber: "Number"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createPlayers
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825Token",
            tagName: "ren-board-game-1825-token",
            renderImmediately: true,
            availableOptions: {
                companyCode: "String",
                boardX: "Number",
                boardY: "Number",
                spiX: "Number",
                spiY: "Number",
                trayX: "Number",
                trayY: "Number",
                playerNumber: "Number"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createToken
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825SharePriceIndex",
            tagName: "ren-board-game-1825-share-price-index",
            renderImmediately: true,
            availableOptions: {},
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createSharePriceIndex
        },
        { selfClosing: true });

    Ren.Extensions.registerVisualisationType(
        {
            visualisationTypeName: "BoardGame1825TrainCard",
            tagName: "ren-board-game-1825-train-card",
            renderImmediately: true,
            availableOptions: {
                trainNumber: "Number",
                ownerCompanyCode: "String",
                playerNumber: "Number",
                bankWidth: "Number"
            },
            synchronisedOptions: {},
            defaultOptions: {
                suppressLoadingAnimation: true
            },
            getCreateFunction: () => createTrainCard
        },
        { selfClosing: true });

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
                companyCode: "String",
                playerNumber: "Number",
                bankWidth: "Number"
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
                isDirector: "Boolean",
                playerNumber: "Number",
                bankWidth: "Number"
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
                y: "Number",
                counterRound: "Number"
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
