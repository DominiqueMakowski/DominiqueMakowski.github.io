// The co-author network at the bottom of the page: a light version of
// https://dominiquemakowski.com/coauthors/, drawn from the data which that page publishes.
// Nothing is copied here, so rebuilding the network there updates it here too.
// If the data cannot be read, the figure is removed and the link to the full page stays.
(() => {
    "use strict";
    const DATA = "https://dominiquemakowski.com/coauthors/data/coauthors.json";
    const section = document.getElementById("coauthors");
    const figure = section.querySelector(".network");
    const svg = figure.querySelector("svg");
    const caption = section.querySelector(".caption");
    const legend = section.querySelector(".legend");

    // Same groups and colours (--net-* in style.css) as the full page, so that a person
    // looks the same on both. The first group a place fits in gives the colour.
    const GROUPS = [
        ["Paris", "paris", (p) => p.city === "Paris"],
        ["Singapore", "singapore", (p) => p.country === "SG"],
        ["Sussex", "sussex", (p) => p.country === "GB" && ["Brighton", "Chichester", "Eastbourne", "Worthing"].includes(p.city)],
        ["Rest of UK", "uk", (p) => p.country === "GB"],
        ["North America", "america", (p) => ["US", "CA"].includes(p.country)],
        ["Germany", "germany", (p) => p.country === "DE"],
        ["Italy", "italy", (p) => p.country === "IT"],
        ["Elsewhere", "elsewhere", () => true],
    ].map(([label, name, has]) => ({ label, color: `var(--net-${name})`, has }));

    function el(tag, attrs = {}, text = "") {
        const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
        node.textContent = text;
        return node;
    }

    // The group and the place where somebody wrote most of their papers with me
    function home(places) {
        const papers = new Map();
        for (const p of places) {
            const group = GROUPS.find((g) => g.has(p));
            papers.set(group, (papers.get(group) || 0) + (p.papers || 1));
        }
        const [group] = [...papers].sort((a, b) => b[1] - a[1])[0] || [null];
        return { group, place: places.find((p) => GROUPS.find((g) => g.has(p)) === group) };
    }

    // A small force simulation, run once and identical every time. I sit in the middle;
    // people who wrote together attract each other. It comes out wider than tall.
    function layout(nodes, links, root) {
        const movable = nodes.filter((n) => n !== root);
        const springs = links.filter((l) => l.a !== root && l.b !== root); // everybody is linked to me
        root.x = root.y = 0;
        movable.forEach((n, i) => {
            const angle = i * 2.39996;
            const radius = 60 + 34 * Math.sqrt(i);
            Object.assign(n, { x: radius * Math.cos(angle), y: radius * Math.sin(angle), vx: 0, vy: 0 });
        });
        const STEPS = 600;
        for (let step = 0; step < STEPS; step++) {
            const heat = 1 - step / STEPS;
            for (let i = 0; i < nodes.length; i++) {
                for (let j = i + 1; j < nodes.length; j++) {
                    const p = nodes[i];
                    const q = nodes[j];
                    const dx = q.x - p.x || 0.01;
                    const dy = q.y - p.y || 0.01;
                    const d = Math.hypot(dx, dy);
                    const gap = p.r + q.r + 14;
                    const push = (2500 / (d * d) + (d < gap ? (gap - d) * 0.5 : 0)) * (p === root || q === root ? 3 : 1);
                    if (p !== root) {
                        p.vx -= (dx / d) * push;
                        p.vy -= (dy / d) * push;
                    }
                    if (q !== root) {
                        q.vx += (dx / d) * push;
                        q.vy += (dy / d) * push;
                    }
                }
            }
            for (const { a, b, weight } of springs) {
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const d = Math.hypot(dx, dy) || 0.01;
                // Divided by the number of links, so that one long author list does not collapse to a point
                const pull = (((d - 45) / d) * 0.09 * Math.min(2, Math.sqrt(weight))) / Math.sqrt(Math.min(a.links.length, b.links.length));
                a.vx += dx * pull;
                a.vy += dy * pull;
                b.vx -= dx * pull;
                b.vy -= dy * pull;
            }
            for (const n of movable) {
                n.vx -= n.x * 0.006;
                n.vy -= n.y * 0.009;
                n.x += Math.max(-12, Math.min(12, n.vx)) * heat;
                n.y += Math.max(-12, Math.min(12, n.vy)) * heat;
                n.vx *= 0.6;
                n.vy *= 0.6;
            }
        }
    }

    function start(data) {
        const nodes = data.nodes.map((n) => ({
            ...n,
            ...home(n.places),
            r: 3.5 + 1.43 * Math.sqrt(n.h_index || 0), // the area follows the h-index; the smallest dot if unknown
        }));
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const root = byId.get(data.root);
        root.r = Math.max(...nodes.map((n) => n.r)); // mine is as large as the largest, whatever my h-index
        const links = data.links.map((l) => ({ a: byId.get(l.source), b: byId.get(l.target), weight: l.weight }));
        nodes.forEach((n) => {
            n.links = links.filter((l) => l.a === n || l.b === n);
            n.near = new Set([n, ...n.links.flatMap((l) => [l.a, l.b])]);
        });
        layout(nodes, links, root);

        // ---- draw ----
        const layers = ["links", "nodes", "labels"].map((name) => el("g", { class: name }));
        svg.replaceChildren(...layers);
        svg.setAttribute("aria-label", `Network of my ${nodes.length - 1} co-authors. The full network page lists them all in a table.`);
        // My own links go underneath: everybody has one, so they are only context
        const mine = (l) => l.a === root || l.b === root;
        for (const l of [...links].sort((p, q) => mine(q) - mine(p))) {
            l.line = el("line", {
                class: mine(l) ? "mine" : "",
                "stroke-width": Math.min(5, Math.sqrt(l.weight)).toFixed(2),
            });
            layers[0].append(l.line);
        }
        for (const n of nodes) {
            const color = n === root ? "var(--text)" : n.group && n.group.color;
            n.dot = el("circle", color ? { style: `fill: ${color}` } : { class: "unknown" });
            n.label = el("text", n === root ? { class: "me" } : {}, n.id);
            layers[1].append(n.dot);
            layers[2].append(n.label);
        }
        const present = GROUPS.filter((g) => nodes.some((n) => n.group === g));
        legend.replaceChildren(
            ...present.map((g) => {
                const item = document.createElement("li");
                item.style.setProperty("--c", g.color);
                item.textContent = g.label;
                return item;
            }),
        );

        let width = 0;
        let height = 0;
        let scale = 1;
        function draw() {
            width = figure.clientWidth;
            height = figure.clientHeight;
            if (!width || !height) return;
            const turned = width < height; // on a phone the network stands upright
            const at = (n) => (turned ? [n.y, n.x] : [n.x, n.y]);
            const xs = nodes.map((n) => at(n)[0]);
            const ys = nodes.map((n) => at(n)[1]);
            const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
            const pad = root.r + 2; // room for the largest dot
            const kx = (width - pad * 2) / (x1 - x0);
            const ky = (height - pad * 2) / (y1 - y0);
            // Each direction fills the figure, within reason, so that no room is lost
            const k = Math.min(kx, ky);
            scale = Math.max(0.5, Math.min(1, k * 1.15));
            for (const n of nodes) {
                const [x, y] = at(n);
                n.sx = width / 2 + (x - (x0 + x1) / 2) * Math.min(kx, k * 1.35);
                n.sy = height / 2 + (y - (y0 + y1) / 2) * Math.min(ky, k * 1.35);
                n.sr = n.r * scale;
                n.dot.setAttribute("cx", n.sx.toFixed(1));
                n.dot.setAttribute("cy", n.sy.toFixed(1));
                n.dot.setAttribute("r", n.sr.toFixed(1));
            }
            for (const l of links) {
                l.line.setAttribute("x1", l.a.sx.toFixed(1));
                l.line.setAttribute("y1", l.a.sy.toFixed(1));
                l.line.setAttribute("x2", l.b.sx.toFixed(1));
                l.line.setAttribute("y2", l.b.sy.toFixed(1));
            }
            drawLabels();
        }

        // Regular co-authors and the largest dots are named, those with the most papers first,
        // each on the least crowded side of the dot. Names never cover each other, and on a
        // phone only the first few may cover a dot. The others show when somebody they wrote
        // with is pointed at.
        const REGULAR = 3; // papers
        const LARGEST = 11; // dots, mine included
        const FIRST = 6; // people, me included
        const largest = new Set([...nodes].sort((p, q) => q.r - p.r).slice(0, LARGEST));
        let focus = null;
        function drawLabels() {
            const lit = nodes.filter((n) => !focus || focus.near.has(n)); // the dimmed dots may be covered
            const dots = lit.map((n) => [n.sx - n.sr, n.sy - n.sr, n.sx + n.sr, n.sy + n.sr]);
            const names = [];
            const overlap = (box, others) =>
                others.reduce((sum, t) => {
                    const w = Math.min(box[2], t[2]) - Math.max(box[0], t[0]);
                    const h = Math.min(box[3], t[3]) - Math.max(box[1], t[1]);
                    return w <= 0 || h <= 0 ? sum : sum + w * h;
                }, 0);
            const outside = (box) => Math.max(0, -box[0], box[2] - width) + Math.max(0, -box[1], box[3] - height);
            nodes.forEach((n) => n.label.classList.add("off"));
            lit.sort((p, q) => (q === focus) - (p === focus) || q.papers - p.papers || q.r - p.r);
            lit.forEach((n, rank) => {
                if (!focus && n.papers < REGULAR && !largest.has(n)) return;
                const size = Math.max(11, Math.min(16, 9 + 0.5 * n.sr));
                n.label.style.fontSize = `${size.toFixed(1)}px`;
                n.label.classList.remove("off");
                const w = n.label.getComputedTextLength();
                const gap = n.sr + 4;
                const spots = [
                    ["start", gap, size / 3, [n.sx + gap, n.sy - size / 2, n.sx + gap + w, n.sy + size / 2]],
                    ["end", -gap, size / 3, [n.sx - gap - w, n.sy - size / 2, n.sx - gap, n.sy + size / 2]],
                    ["middle", 0, gap + size * 0.75, [n.sx - w / 2, n.sy + gap - 2, n.sx + w / 2, n.sy + gap + size]],
                    ["middle", 0, -gap, [n.sx - w / 2, n.sy - gap - size, n.sx + w / 2, n.sy - gap + 2]],
                    // and the four corners
                    ...[-1, 1].flatMap((side) => {
                        const x = n.sx + 0.75 * gap;
                        const y = n.sy + side * (0.75 * n.sr + size / 2);
                        return [
                            ["start", x - n.sx, y - n.sy + size / 3, [x, y - size / 2, x + w, y + size / 2]],
                            ["end", n.sx - x, y - n.sy + size / 3, [2 * n.sx - x - w, y - size / 2, 2 * n.sx - x, y + size / 2]],
                        ];
                    }),
                ].map(([anchor, dx, dy, box]) => {
                    const blocked = overlap(box, names) + 100 * outside(box);
                    const covered = overlap(box, dots); // never its own dot, which the gap keeps clear
                    return { anchor, dx, dy, box, blocked, covered, crowding: 100 * blocked + covered };
                });
                const spot = spots.reduce((best, s) => (s.crowding < best.crowding ? s : best));
                const mayCover = focus ? n === focus : rank < FIRST || width >= 600;
                if (n !== focus && (spot.blocked > 0 || (spot.covered > 0 && !mayCover))) {
                    n.label.classList.add("off");
                    return;
                }
                names.push(spot.box);
                n.label.setAttribute("text-anchor", spot.anchor);
                n.label.setAttribute("x", (n.sx + spot.dx).toFixed(1));
                n.label.setAttribute("y", (n.sy + spot.dy).toFixed(1));
            });
        }

        // ---- point at (or tap) somebody to see who they have written with ----
        const countries = new Intl.DisplayNames(["en"], { type: "region" });
        function placeName({ city, country }) {
            const name = countries.of(country);
            return city === name ? name : `${city}, ${name}`;
        }
        function setFocus(n) {
            if (n === focus) return;
            focus = n;
            svg.classList.toggle("focus", Boolean(n));
            links.forEach((l) => l.line.classList.toggle("on", l.a === n || l.b === n));
            nodes.forEach((p) => p.dot.classList.toggle("on", Boolean(n) && n.near.has(p)));
            nodes.forEach((p) => p.label.classList.toggle("pointed", p === n)); // before the names are measured
            drawLabels();
            describe(n);
        }
        // The line under the figure, so that nothing covers the people pointed at
        function describe(n) {
            if (!n) return caption.replaceChildren(); // its height is kept, so that the legend stays put
            const name = document.createElement("strong");
            name.textContent = n.id;
            const details = [n.place && placeName(n.place), `${n.papers} paper${n.papers === 1 ? "" : "s"} with me`];
            caption.replaceChildren(name, ...details.filter(Boolean).map((detail) => ` · ${detail}`));
        }
        // The nearest dot within reach, so that small ones are easy to hit
        function point(e) {
            const box = svg.getBoundingClientRect();
            const reach = (n) => Math.hypot(n.sx - e.clientX + box.left, n.sy - e.clientY + box.top) - n.sr;
            const nearest = nodes.reduce((best, n) => (reach(n) < reach(best) ? n : best));
            setFocus(nearest !== root && reach(nearest) < 14 ? nearest : null);
        }
        svg.addEventListener("pointermove", point);
        svg.addEventListener("pointerdown", point);
        svg.addEventListener("pointerleave", (e) => {
            if (e.pointerType !== "touch") setFocus(null); // a tap stays until the next one
        });

        new ResizeObserver(() => {
            setFocus(null);
            draw();
        }).observe(figure);
    }

    // Most visitors come for the links above, so the data waits until they scroll near it
    figure.hidden = caption.hidden = legend.hidden = false;
    new IntersectionObserver(
        (entries, observer) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            observer.disconnect();
            fetch(DATA)
                .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
                .then(start)
                .catch((error) => {
                    console.warn("Co-author network not shown:", error);
                    figure.hidden = caption.hidden = legend.hidden = true;
                });
        },
        { rootMargin: "600px" },
    ).observe(section);
})();
