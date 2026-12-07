/** Builds the page from loadOverview()'s result. Only textContent is used: org data never becomes HTML. */
import {
  sfLimit,
  resetInfo,
  resetShort,
  topLimits,
  seats,
  fmt,
  when
} from "./format.js";

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.setAttribute("style", v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const bar = (x) =>
  h(
    "div",
    { class: "bar", "aria-hidden": "true" },
    h("span", {
      class: `bar-fill bar_${x.status}`,
      style: `width:${x.barWidth}`
    })
  );

function card(l, reset) {
  const x = sfLimit(l);
  return h(
    "li",
    { class: `card card_${x.status}`, "data-key": l.key },
    h(
      "div",
      { class: "card-head" },
      h(
        "div",
        {},
        h("p", { class: "name" }, x.label),
        x.usedBy ? h("p", { class: "used-by" }, x.usedBy) : null
      ),
      h("span", { class: `badge badge_${x.status}` }, x.pctText)
    ),
    h(
      "div",
      { class: "meter" },
      h(
        "div",
        { class: "meter-line" },
        h("span", { class: "meter-big" }, x.usedText),
        h("span", { class: "meter-small" }, `of ${x.maxText}`)
      ),
      bar(x),
      h("p", { class: "today" }, x.leftText),
      reset ? h("p", { class: "reset" }, `↻ ${reset}`) : null
    )
  );
}

function seatCard(l) {
  const x = sfLimit(l);
  return h(
    "li",
    { class: "cap" },
    h(
      "div",
      { class: "cap-top" },
      h("span", { class: "cap-name" }, x.label),
      h("span", { class: "cap-num" }, `${seats(l)} · ${x.pctText}`)
    ),
    bar(x),
    x.usedBy ? h("p", { class: "used-by" }, x.usedBy) : null
  );
}

function moreList(title, rows) {
  return h(
    "details",
    { class: "more" },
    h("summary", {}, `${title} (${rows.length})`),
    h(
      "ul",
      { class: "more-list" },
      rows.map((r) =>
        h(
          "li",
          { class: "more-item" },
          h(
            "span",
            { class: "more-name" },
            r.label,
            r.note ? h("span", { class: "more-reset" }, r.note) : null
          ),
          h("span", { class: `more-num more_${r.status}` }, r.num)
        )
      )
    )
  );
}

function licenses(title, list) {
  if (!list.length) return [];
  const used = list.filter((l) => Number(l.used) > 0);
  return [
    h("h4", { class: "h4" }, title),
    used.length
      ? h("ul", { class: "caps" }, used.map(seatCard))
      : h("p", { class: "note" }, "None in use."),
    moreList(
      `All ${title.toLowerCase()}`,
      list.map((l) => ({ ...sfLimit(l), num: seats(l), note: l.usedBy }))
    )
  ];
}

/** The org line at the top: name, edition, sandbox, host. */
export function orgLine(o) {
  const g = o.org || {};
  return [g.name, g.edition, g.sandbox ? "Sandbox" : null, g.instance, g.host]
    .filter(Boolean)
    .join(" · ");
}

export function renderOverview(o, nowMs = Date.now()) {
  const out = [];
  const top = topLimits(o);
  if (top.length)
    out.push(
      h(
        "section",
        { class: "top", "aria-label": "Closest to the limit" },
        h("p", { class: "top-title" }, "Closest to the limit"),
        h(
          "ul",
          { class: "chips" },
          top.map((l) =>
            h(
              "li",
              { class: `chip chip_${l.status}` },
              h("span", { class: "chip-name" }, l.label),
              h(
                "span",
                { class: "chip-num" },
                `${l.pct}% · ${l.usedText} / ${l.maxText}`
              )
            )
          )
        )
      )
    );

  out.push(
    h("h3", { class: "h3" }, "Storage & daily limits"),
    h(
      "ul",
      { class: "grid" },
      o.main.map((l) => card(l, resetInfo(l.key, nowMs)))
    )
  );

  if (o.licenses.length || o.permLicenses.length) {
    const inUse = (xs) => xs.filter((x) => Number(x.used) > 0).length;
    out.push(
      h("h3", { class: "h3" }, "Licenses"),
      h(
        "p",
        { class: "note note_top" },
        `${inUse(o.licenses)} of ${o.licenses.length} user licenses and ${inUse(o.permLicenses)} of ${o.permLicenses.length} permission set licenses are in use.`
      ),
      ...licenses("User licenses", o.licenses),
      ...licenses("Permission set licenses", o.permLicenses)
    );
  }

  if (o.code.length)
    out.push(
      h("h3", { class: "h3" }, "Apex code, files & jobs"),
      h(
        "ul",
        { class: "grid" },
        o.code.map((l) => card(l, resetInfo("code")))
      )
    );

  if (o.fileLinks.length) {
    out.push(
      h("h3", { class: "h3" }, "Public file links (Content Delivery)"),
      h(
        "ul",
        { class: "stats" },
        o.fileLinks.map((s) =>
          h(
            "li",
            { class: "stat" },
            h("span", { class: "stat-num" }, fmt(s.used)),
            h("span", { class: "stat-label" }, s.label),
            h("span", { class: "used-by" }, s.usedBy)
          )
        )
      )
    );
    if (o.topLinks.length)
      out.push(
        h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "links" },
            h("caption", { class: "sr" }, "Most opened public file links"),
            h(
              "thead",
              {},
              h(
                "tr",
                {},
                h("th", { scope: "col" }, "Link"),
                h("th", { scope: "col", class: "num" }, "Views"),
                h("th", { scope: "col" }, "Last opened"),
                h("th", { scope: "col" }, "Expires")
              )
            ),
            h(
              "tbody",
              {},
              o.topLinks.map((l) =>
                h(
                  "tr",
                  {},
                  h("th", { scope: "row" }, l.name),
                  h("td", { class: "num" }, fmt(l.views)),
                  h(
                    "td",
                    {},
                    l.lastViewed
                      ? when(Date.parse(l.lastViewed))
                      : "Never opened"
                  ),
                  h("td", {}, l.expires ? when(Date.parse(l.expires)) : "Never")
                )
              )
            )
          )
        )
      );
  }

  if (o.more.length) {
    const rows = o.more
      .map((l) => ({
        ...sfLimit(l),
        note: resetShort(l.key) ? `↻ ${resetShort(l.key)}` : ""
      }))
      .sort((a, b) => b.pct - a.pct);
    out.push(
      moreList(
        "All other org limits",
        rows.map((r) => ({ ...r, num: `${r.usedText} / ${r.maxText}` }))
      )
    );
  }
  if (o.skipped.length)
    out.push(
      h(
        "p",
        { class: "note" },
        "Not shown (your user can't read it): ",
        o.skipped.map((s) => s.split(":")[0]).join(", "),
        "."
      )
    );
  out.push(
    h(
      "p",
      { class: "note" },
      "Read straight from Salesforce with your own login; nothing is sent anywhere else. Full details: Setup → Company Information and Setup → System Overview."
    )
  );
  return out;
}
