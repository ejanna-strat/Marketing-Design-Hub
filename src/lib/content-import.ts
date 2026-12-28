// CSV import of the Marketing content sheet into the Content Hub library
// (owner, Dec 28). Columns: Service, Asset Type, Industry, Year Published,
// Date Published, Content Title, Published Page Link, Link to Final Material,
// Project, Published on Site/YouTube, Editable File, Remarks.
// Value mapping as the owner confirmed, and the Project column sorted with
// the owner's review sheet ("Content Hub – Project column review").

import { isHttp } from "@/lib/content";

// A small CSV reader: commas, quoted values with commas, quotes ("") and
// line breaks inside quotes.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const ALL_SERVICES = ["AI", "Software Services", "QA", "Cloud", "Data"];
const SERVICE_MAP: Record<string, string[]> = {
  "ai/ml": ["AI"],
  "quality assurance": ["QA"],
  "cloud/data": ["Cloud", "Data"],
  corporate: ["General"],
  "multiple bus": ALL_SERVICES,
  "software services/cloud": ["Software Services", "Cloud"],
  "software services": ["Software Services"],
  cloud: ["Cloud"],
  data: ["Data"],
};
const INDUSTRY_MAP: Record<string, string> = {
  ".general": "General",
  general: "General",
  finance: "Banking, Financial Services",
  "e-commerce": "E-commerce",
};
const ASSET_MAP: Record<string, string> = { "team using bot": "Videos" };

type Tags = {
  campaign?: string;
  client?: string;
  partner?: string;
  format?: string;
  notes?: string;
  hidden?: boolean;
  event?: string;
  award?: string;
};
// Project value → library fields (owner's review sheet, Dec 28).
const PROJECT: Record<string, Tags> = {
  "2025 recruitment omnibus video": { campaign: "Recruitment 2025", format: "Omnibus video" },
  "about stratpoint/culture": { campaign: "Careers/Culture" },
  "agentic transformation 2026": { campaign: "Agentic Transformation 2026" },
  "agentic transformation 2026 - blog series": { campaign: "Agentic Transformation 2026", notes: "Blog Series" },
  agile: { campaign: "Agile" },
  "ai in devops campaign": { campaign: "AI in DevOps" },
  "ai-application evaluation": { campaign: "AI-Application Evaluation" },
  "ai-assisted delivery": { campaign: "AI-Assisted Delivery" },
  "ai-augmented qa campaign": { campaign: "AI-Augmented QA" },
  "asian technology excellence award": { campaign: "Company Award", award: "Asian Technology Excellence Award" },
  "aurora awards - articles": { campaign: "Aurora Awards" },
  "awards, channel asia": { campaign: "Company Award", award: "Channel Asia" },
  "aws partner of the year award": { campaign: "Company Award", partner: "AWS", award: "AWS Partner of the Year" },
  "careers/culture": { campaign: "Careers/Culture" },
  "careers/culture, francis kong": { campaign: "Careers/Culture", notes: "Francis Kong" },
  "careers/culture, google workspace": { campaign: "Careers/Culture", partner: "Google Workspace" },
  "cloud devops": { campaign: "Cloud DevOps" },
  "contact islands 2026, cebu (mr panelist) - stratpoint: leading the agentic transformation": {
    campaign: "Events",
    event: "Contact Islands 2026",
    notes: "MR as panelist",
  },
  "event - aicon ph 2026 avp": { campaign: "Events", format: "AVP", event: "AICON PH 2026" },
  "event - bfsi it summit 2026": { campaign: "Events", event: "BFSI IT Summit 2026" },
  "event - dcis 2025 avp": { campaign: "Events", format: "AVP", event: "DCIS 2025" },
  "event - sdrp 2025 avp": { campaign: "Events", format: "AVP", event: "SDRP 2025" },
  "event - sdrp 2025 blog": { campaign: "Events", event: "SDRP 2025" },
  "event - softcon 2025 avp": { campaign: "Events", format: "AVP", event: "Softcon 2025" },
  "globe devcon": { campaign: "Events", event: "Globe DevCon" },
  "journey campaign teaser 1": { campaign: "Journey", format: "Teaser" },
  "journey campaign teaser 2": { campaign: "Journey", format: "Teaser" },
  "journey campaign teaser 3": { campaign: "Journey", format: "Teaser" },
  "qa in autopilot campaign": { campaign: "QA in Autopilot" },
  "qa services": { campaign: "QA Services" },
  "quality management office": { campaign: "Quality Management Office" },
  "sales tools": { campaign: "Sales Tools" },
  "sdrp 2024": { campaign: "Events", event: "SDRP 2024" },
  "stratpoint's 28th anniversary": { campaign: "Anniversary 2026" },
  "we got you - omnibus": { campaign: "We Got You", format: "Omnibus video" },
  "we got you video": { campaign: "We Got You" },
  "apple x workday": { client: "Apple", partner: "Workday" },
  gcash: { client: "GCash" },
  "gcash (hidden page)": { client: "GCash", hidden: true },
  "google bellwether": { client: "Google X Bellwether" },
  "google x bellwether": { client: "Google X Bellwether" },
  "mark ryan to (sbc) targeted content": { notes: "Targeted content for Mark Ryan To" },
  "aws - video 1": { partner: "AWS", notes: "Video 1" },
  "aws - video 2": { partner: "AWS", notes: "Video 2" },
  "aws - video 3": { partner: "AWS", notes: "Video 3" },
  confluent: { partner: "Confluent" },
  outsystems: { partner: "OutSystems" },
  "animated video - carousel to video": { format: "Carousel to video", notes: "Animated" },
  "carousel to video": { format: "Carousel to video" },
  "case study video": { format: "Case study video" },
  "cloud services video - carousel to video": { format: "Carousel to video" },
  "event highlights - people video": { format: "People video", notes: "Event highlights" },
  "informercial video": { format: "Infomercial video" },
  "lyndon's tech talk": { format: "Tech talk", notes: "Lyndon" },
  "mr interview": { format: "Interview", notes: "MR Dela Cruz" },
  "paco interview": { format: "Interview", notes: "Paco Sandejas" },
  "partner page": { format: "Partner page" },
  "people video": { format: "People video" },
  "qa talk": {},
  "reco: hide": { hidden: true, notes: "Recommended to hide" },
  "service prices - carousel to video": { format: "Carousel to video", notes: "Service prices" },
  "stratizen speak - ai": { notes: "Stratizen Speaks" },
  "stratizen speaks": { notes: "Stratizen Speaks" },
  "stratizen speaks - people video": { notes: "Stratizen Speaks" },
  "tech talk": { notes: "Tech talk" },
  techtalk: { notes: "Tech talk" },
  "techtalk video": { notes: "Tech talk" },
  "ui/ux": { notes: "Topic: UI/UX" },
};
// Plain client names in the Project column.
const CLIENTS = [
  "Aboitiz InfraCapital",
  "ABS-CBN",
  "Aeroworx",
  "AllEasy Pay",
  "Asian Transmission Corporation",
  "Atlanta Industries",
  "AXA Philippines",
  "Beaconforce",
  "BoxCrush",
  "CDO",
  "Cebu Pacific",
  "Chelsea Logistics",
  "Denso",
  "ESSPI",
  "Gappify",
  "Globe",
  "Healthy Options",
  "Kodexa",
  "MPTC",
  "Nvidia",
  "OK Tedi Mining",
  "Security Bank Corp",
  "Singlife",
  "SM Digital Advantage Corp. (DAC)",
  "SM Supermalls",
  "Solaire",
  "Solutions30",
  "Summit Media",
  "UNDP COMELEC",
  "Yamaha",
];
for (const c of CLIENTS) PROJECT[c.toLowerCase()] = { client: c };

// "Partner page" rows: the partner comes from the title.
const PARTNERS: [RegExp, string][] = [
  [/^aws\b/i, "AWS"],
  [/^confluent\b/i, "Confluent"],
  [/^nops\b/i, "nOps"],
  [/^outsystems\b/i, "OutSystems"],
  [/^mongodb\b/i, "MongoDB"],
];

export type ImportRow = {
  title: string;
  services: string[];
  asset_type: string | null;
  industry: string | null;
  published_on: string | null;
  published_year: number | null;
  page_link: string | null;
  final_link: string | null;
  editable_link: string | null;
  campaign: string | null;
  client: string | null;
  partner: string | null;
  format: string | null;
  award_name: string | null;
  event_name: string | null;
  notes: string | null;
  writer?: string | null;
  approvers?: string | null;
  publicly_available: boolean;
  hidden: boolean;
  import_key: string;
};

export type ImportResult = {
  rows: ImportRow[];
  skipped: { line: number; reason: string }[];
  unmappedProjects: string[];
};

const clean = (v: string | undefined) => (v ?? "").replace(/\s+/g, " ").trim();

function usDate(v: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  if (!m) return null;
  const iso = `${m[3]}-${m[1]!.padStart(2, "0")}-${m[2]!.padStart(2, "0")}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

// The Content Hub's own CSV template for batch uploads (owner, Dec 28): one
// column per library field. Service takes several values separated by ";".
// Publicly Available and Hidden take Yes / No. Dates: YYYY-MM-DD or MM/DD/YYYY.
export const TEMPLATE_COLUMNS = [
  "Title",
  "Service",
  "Asset Type",
  "Industry",
  "Date Published",
  "Year Published",
  "Page Link",
  "Final Material",
  "Editable File",
  "Campaign",
  "Client",
  "Partner",
  "Format",
  "Event Name",
  "Award Name",
  "Writer",
  "Approvers",
  "Notes",
  "Publicly Available",
  "Hidden",
] as const;

export const TEMPLATE_GUIDE: Record<(typeof TEMPLATE_COLUMNS)[number], string> = {
  Title: "Required.",
  Service: "One or more of the Service list, separated by ; (e.g. Cloud; Data).",
  "Asset Type": "One of the asset types in Hub settings.",
  Industry: "One of the Industry list.",
  "Date Published": "YYYY-MM-DD or MM/DD/YYYY. Leave empty if you only know the year.",
  "Year Published": "Only when there's no exact date.",
  "Page Link": "The public page (http… link).",
  "Final Material": "The final file (http… link).",
  "Editable File": "The editable file (http… link).",
  Campaign: "Optional.",
  Client: "Optional.",
  Partner: "Optional.",
  Format: "Optional (e.g. video style).",
  "Event Name": "Optional.",
  "Award Name": "Optional.",
  Writer: "Optional.",
  Approvers: "Optional.",
  Notes: "Optional.",
  "Publicly Available": "Yes or No.",
  Hidden: "Yes or No. Hidden items stay out of general search.",
};

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

// Library rows as the template CSV (also used to produce a cleaned file).
export function toTemplateCsv(rows: ImportRow[]): string {
  const lines = [TEMPLATE_COLUMNS.join(",")];
  for (const r of rows)
    lines.push(
      [
        r.title,
        r.services.join("; "),
        r.asset_type ?? "",
        r.industry ?? "",
        r.published_on ?? "",
        r.published_on ? "" : (r.published_year?.toString() ?? ""),
        r.page_link ?? "",
        r.final_link ?? "",
        r.editable_link ?? "",
        r.campaign ?? "",
        r.client ?? "",
        r.partner ?? "",
        r.format ?? "",
        r.event_name ?? "",
        r.award_name ?? "",
        r.writer ?? "",
        r.approvers ?? "",
        r.notes ?? "",
        r.publicly_available ? "Yes" : "No",
        r.hidden ? "Yes" : "No",
      ]
        .map(csvCell)
        .join(","),
    );
  return lines.join("\n") + "\n";
}

function mapTemplate(all: string[][], headerAt: number): ImportResult {
  const header = all[headerAt]!.map((h) => clean(h).toLowerCase());
  const at = (name: string) => header.indexOf(name.toLowerCase());
  const get = (r: string[], name: string) => {
    const i = at(name);
    return i >= 0 ? clean(r[i]) : "";
  };
  const rows: ImportRow[] = [];
  const skipped: ImportResult["skipped"] = [];
  const seen = new Set<string>();
  all.slice(headerAt + 1).forEach((r, n) => {
    const line = headerAt + n + 2;
    const title = get(r, "Title");
    if (!title) {
      if (r.some((c) => clean(c))) skipped.push({ line, reason: "No title" });
      return;
    }
    const notes: string[] = [];
    const link = (v: string, label: string) => {
      if (!v || /^n\/?a$/i.test(v)) return null;
      if (isHttp(v)) return v;
      notes.push(`${label}: ${v}`);
      return null;
    };
    const dateRaw = get(r, "Date Published");
    const published_on = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : usDate(dateRaw);
    const yearRaw = Number(get(r, "Year Published"));
    const page_link = link(get(r, "Page Link"), "Page link");
    const final_link = link(get(r, "Final Material"), "Final material");
    const editable_link = link(get(r, "Editable File"), "Editable file");
    if (get(r, "Notes")) notes.unshift(get(r, "Notes"));
    const key = `${title.toLowerCase()}|${(page_link ?? final_link ?? "").toLowerCase()}`;
    if (seen.has(key)) {
      skipped.push({ line, reason: `Same title and link as an earlier row: ${title}` });
      return;
    }
    seen.add(key);
    const opt = (name: string) => get(r, name) || null;
    rows.push({
      title: title.slice(0, 300),
      services: get(r, "Service")
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean),
      asset_type: opt("Asset Type"),
      industry: opt("Industry"),
      published_on,
      published_year: published_on
        ? Number(published_on.slice(0, 4))
        : yearRaw >= 1990 && yearRaw <= 2100
          ? yearRaw
          : null,
      page_link,
      final_link,
      editable_link,
      campaign: opt("Campaign"),
      client: opt("Client"),
      partner: opt("Partner"),
      format: opt("Format"),
      award_name: opt("Award Name"),
      event_name: opt("Event Name"),
      writer: opt("Writer"),
      approvers: opt("Approvers"),
      notes: notes.join("\n").slice(0, 2000) || null,
      publicly_available: /^y(es)?$/i.test(get(r, "Publicly Available")),
      hidden: /^y(es)?$/i.test(get(r, "Hidden")),
      import_key: key,
    });
  });
  return { rows, skipped, unmappedProjects: [] };
}

export function mapContentCsv(text: string): ImportResult {
  const all = parseCsv(text.replace(/^\uFEFF/, ""));
  // The Content Hub template (has "Publicly Available"), else the old sheet.
  const templateAt = all.findIndex(
    (r) => r.some((c) => clean(c).toLowerCase() === "title") && r.some((c) => /publicly available/i.test(c)),
  );
  if (templateAt >= 0) return mapTemplate(all, templateAt);
  const headerAt = all.findIndex((r) => r.some((c) => /content title/i.test(c)));
  if (headerAt < 0) throw new Error('This file has no "Content Title" column.');
  const header = all[headerAt]!.map((h) => clean(h).toLowerCase());
  const col = (re: RegExp) => header.findIndex((h) => re.test(h));
  const at = {
    service: col(/^service/),
    asset: col(/^asset type/),
    industry: col(/^industry/),
    year: col(/^year published/),
    date: col(/^date published/),
    title: col(/content title|^title/),
    page: col(/page link/),
    final: col(/final material/),
    project: col(/^project/),
    published: col(/published on site/),
    editable: col(/editable file/),
    remarks: col(/^remarks/),
  };
  const get = (r: string[], i: number) => (i >= 0 ? clean(r[i]) : "");

  const rows: ImportRow[] = [];
  const skipped: ImportResult["skipped"] = [];
  const unmapped = new Set<string>();
  const seen = new Set<string>();

  all.slice(headerAt + 1).forEach((r, n) => {
    const line = headerAt + n + 2;
    const title = get(r, at.title);
    if (!title) {
      if (r.some((c) => clean(c))) skipped.push({ line, reason: "No title" });
      return;
    }
    const notes: string[] = [];
    const service = get(r, at.service);
    const services = service ? (SERVICE_MAP[service.toLowerCase()] ?? [service]) : [];
    const industryRaw = get(r, at.industry);
    const industry = industryRaw ? (INDUSTRY_MAP[industryRaw.toLowerCase()] ?? industryRaw) : null;
    const assetRaw = get(r, at.asset);
    const asset_type = assetRaw ? (ASSET_MAP[assetRaw.toLowerCase()] ?? assetRaw) : null;
    const published_on = usDate(get(r, at.date));
    const yearRaw = Number(get(r, at.year));
    const published_year = published_on
      ? Number(published_on.slice(0, 4))
      : yearRaw >= 1990 && yearRaw <= 2100
        ? yearRaw
        : null;

    const link = (v: string, label: string) => {
      if (!v || /^n\/?a$/i.test(v)) return null;
      if (isHttp(v)) return v;
      notes.push(`${label}: ${v}`);
      return null;
    };
    const page_link = link(get(r, at.page), "Page link");
    const final_link = link(get(r, at.final), "Final material");
    const editable_link = link(get(r, at.editable), "Editable file");

    const project = get(r, at.project);
    let tags: Tags = {};
    if (project) {
      if (isHttp(project)) {
        // A link pasted into Project by mistake: left out (owner's sheet).
      } else if (PROJECT[project.toLowerCase()]) tags = PROJECT[project.toLowerCase()]!;
      else {
        unmapped.add(project);
        notes.push(`Project: ${project}`);
      }
    }
    let partner = tags.partner ?? null;
    if (tags.format === "Partner page" && !partner) partner = PARTNERS.find(([re]) => re.test(title))?.[1] ?? null;
    if (tags.notes) notes.unshift(tags.notes);
    const remarks = get(r, at.remarks);
    if (remarks) notes.push(remarks);

    const key = `${title.toLowerCase()}|${(page_link ?? final_link ?? "").toLowerCase()}`;
    if (seen.has(key)) {
      skipped.push({ line, reason: `Same title and link as an earlier row: ${title}` });
      return;
    }
    seen.add(key);

    rows.push({
      title: title.slice(0, 300),
      services,
      asset_type,
      industry,
      published_on,
      published_year,
      page_link,
      final_link,
      editable_link,
      campaign: tags.campaign ?? null,
      client: tags.client ?? null,
      partner,
      format: tags.format ?? null,
      award_name: tags.award ?? null,
      event_name: tags.event ?? null,
      notes: notes.join("\n").slice(0, 2000) || null,
      publicly_available: /^yes$/i.test(get(r, at.published)),
      // Owner: "GCash (hidden page)", "Reco: Hide" and masked case studies.
      hidden: !!tags.hidden || /\bmasked\b/i.test(title),
      import_key: key,
    });
  });
  return { rows, skipped, unmappedProjects: [...unmapped].sort() };
}
