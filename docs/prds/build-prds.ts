#!/usr/bin/env bun
/**
 * Build docs/prds/prds.csv from saved Confluence CQL search results (the JSON the
 * Atlassian MCP `searchConfluence` tool returns).
 *
 *   docs/prds/build-prds.ts --out docs/prds/prds.csv \
 *     --prd prd-page1.json --prd prd-page2.json --tdd tdd-page1.json
 *
 * PRD search: type = page AND (title ~ "PRD" OR title ~ "product requirements")
 * TDD search: type = page AND (title ~ "TDD" OR title ~ "technical design"
 *             OR title ~ "tech design" OR title ~ "design doc")
 * PRD-to-TDD pairings and class overrides are curated by hand below.
 */
import { parseArgs } from "node:util";
import Papa from "papaparse";
import { fs } from "zx";

const base = "https://intuscare.atlassian.net/wiki";

type Hit = { id: string; title: string; space: string; url: string; modified: string };
const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
export async function load(files: string[]): Promise<Map<string, Hit>> {
  const out = new Map<string, Hit>();
  for (const f of files) {
    const json = JSON.parse(await fs.readFile(f, "utf8"));
    for (const r of json.data.results) {
      out.set(r.content.id, {
        id: r.content.id,
        title: decode(r.title),
        space: decode(r.resultGlobalContainer.title),
        url: base + r.content._links.webui,
        modified: r.lastModified.slice(0, 10),
      });
    }
  }
  return out;
}
// TDDs from the second page of the TDD search, which was not saved to a file.
const extraTdds: Hit[] = [
  { id: "3237478414", title: "Vitals TDD", space: "CareHub On MedPlum", url: `${base}/spaces/CHOMP/pages/3237478414/Vitals+TDD`, modified: "2026-08-13" },
  { id: "3296493573", title: "Weight Changes & Population BMI Reporting — TDD (DCA-2190)", space: "Data & Infrastructure", url: `${base}/spaces/IDI/pages/3296493573/Weight+Changes+Population+BMI+Reporting+TDD+DCA-2190`, modified: "2026-10-01" },
];

// Not PRDs: blank placeholders, templates, index pages, reviews, scratch pages.
const exclude = (h: Hit) =>
  h.title === "Product requirements" ||
  /Template|\[Feature Name\]|^PRDs$|^Analytics PRDs$|^Pep Tool PRDs$|Validation Schedule|Pre-PRD Research|^Scraps|^Engineering Review/.test(h.title);

// PRD id -> [TDD ids, how the pairing was established]
const pairs: Record<string, [string[], string]> = {
  "3517841927": [["3511484445"], "TDD cites PRD"],
  "3174170659": [["3250290692"], "TDD cites PRD"],
  "3553919090": [["3571843078"], "TDD cites PRD"],
  "3554672641": [["3570040853"], "TDD cites PRD"],
  "3089301524": [["3261366274"], "TDD cites PRD"],
  "3396730912": [["3480485892"], "TDD cites PRD"],
  "3048341510": [["3238100993"], "TDD cites PRD"],
  "3051159593": [["3131211779"], "TDD cites PRD"],
  "3022192641": [["3135569926"], "TDD cites PRD"],
  "3463086115": [["3572039734"], "TDD cites PRD"],
  "3464265788": [["3484155939"], "TDD cites PRD"],
  "3275489326": [["3301212179"], "TDD cites PRD"],
  "3276865584": [["3453059075"], "TDD cites PRD"],
  "3128557577": [["3237478414"], "TDD cites PRD"],
  "2954493962": [["3525967873"], "TDD cites PRD"],
  "3007414274": [["3296493573"], "TDD cites PRD"],
  "3439263748": [["3576987659"], "title match"],
  "2987982858": [["3436445714", "3355901953"], "title match"],
  "3078029552": [["3517841530", "3544285185"], "title match"],
  "2027061262": [["2061762561"], "title match"],
  "2432925701": [["2440200207"], "title match"],
  "3522822188": [["3564437601"], "title match"],
  "3217522698": [["3485106177"], "title match"],
  "2331049995": [["2521759745", "2408775698", "2653880415", "2591129629", "2741994335", "2512322561"], "title match"],
  "3393716242": [["3587178497"], "title match"],
  "2955706436": [["3194322965"], "title match"],
  "3407970344": [["3482190502"], "title match"],
  "2870673412": [["3014426656", "3426910365", "3559456771"], "title match"],
  "2064220166": [["2086993946"], "title match"],
  "2397470726": [["2572943369"], "title match"],
  "2658402305": [["2572943369"], "title match"],
  "1825243144": [["2067726337"], "inferred"],
  "2553249796": [["3435660724"], "inferred"],
};

const byId: Record<string, string> = {
  "3217522698": "Data Team", "2083487764": "Data Team", "2195947521": "Data Team",
  "3522822188": "Data Team", "1941995521": "Data Team", "2522742785": "Data Team",
  "948928600": "IRIS", "3553558606": "CHOMP/PaceEMR", "3470262276": "CHOMP/PaceEMR",
  "3021045764": "CHOMP/PaceEMR",
};
function classify(h: Hit): string {
  const override = byId[h.id];
  if (override) return override;
  if (h.space === "CareHub On MedPlum") return "CHOMP/PaceEMR";
  if (h.space === "Data & Infrastructure" || /DataHub/.test(h.title)) return "Data Team";
  if (/IRIS|\bRAF\b|Suspect|Pre-Encounter|Risk Adjustment/.test(h.title)) return "IRIS";
  return "CareHub";
}
function status(h: Hit): string {
  const t = h.title;
  if (h.space === "Carehub-prod-design-extracts") return "Copy";
  if (/ARCHIVED/i.test(t)) return "Archived";
  if (/DEPRECATED/i.test(t)) return "Deprecated";
  if (/^OLD/.test(t)) return "Old";
  if (/ON HOLD/.test(t)) return "On hold";
  if (/DRAFT|WIP|Draft/.test(t)) return "Draft";
  return "";
}

export function buildRows(prds: Map<string, Hit>, tdds: Map<string, Hit>) {
  for (const h of extraTdds) tdds.set(h.id, h);
  return [...prds.values()]
  .filter((h) => !exclude(h))
  .map((h) => {
    const [ids, basis] = pairs[h.id] ?? [[], ""];
    const t = ids.map((id) => {
      const tdd = tdds.get(id);
      if (!tdd) throw new Error(`TDD ${id} (paired with PRD ${h.id}) is not in the TDD results`);
      return tdd;
    });
    return {
      class: classify(h),
      prd_title: h.title,
      prd_url: h.url,
      prd_space: h.space,
      prd_status: status(h),
      prd_last_modified: h.modified,
      tdd_titles: t.map((x) => x.title).join("; "),
      tdd_urls: t.map((x) => x.url).join("; "),
      tdd_match: basis,
    };
  })
  .sort((a, b) => a.class.localeCompare(b.class) || a.prd_title.localeCompare(b.prd_title));
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      out: { type: "string" },
      prd: { type: "string", multiple: true },
      tdd: { type: "string", multiple: true },
    },
  });
  if (!values.out || !values.prd?.length || !values.tdd?.length) {
    console.error("usage: build-prds.ts --out <csv> --prd <json>... --tdd <json>...");
    process.exit(1);
  }
  const rows = buildRows(await load(values.prd), await load(values.tdd));
  await fs.writeFile(values.out, `${Papa.unparse(rows)}\n`);
  console.log(rows.length, "rows;", rows.filter((r) => r.tdd_urls).length, "with TDDs");
}
