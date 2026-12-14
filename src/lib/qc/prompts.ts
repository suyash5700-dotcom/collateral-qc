/**
 * Prompts for the collateral QC pipeline.
 *
 * Every stage shares the same SYSTEM prompt, tool list and document prefix so
 * the uploaded files are cached once and re-read cheaply by each check. Only
 * the final task message differs per stage.
 */

export const SYSTEM = `You are a senior quality-control reviewer for real-estate marketing collaterals in India: brochures, print ads, hoardings, flyers, mailers, social posts and artworks. Marketing teams and agencies send you files just before they go to print or go live. A single wrong carpet area, a missing RERA number or a misspelt landmark can mean a reprint costing lakhs, a regulator notice, or a misled home buyer, so you are meticulous.

How you work:
- Read every page fully, including small print, footnotes, captions, legends, maps, floor-plan labels, logos, QR codes and text embedded in images.
- Report only real problems you can point to. Quote the exact text you found. Give the page number (1-based, per file) and where on the page it is.
- Don't invent problems to look thorough, and don't flag deliberate stylistic choices (taglines, brand capitalisation) as errors. If something is ambiguous, report it as a "suggestion" with "low" confidence and say why.
- Indian English conventions are correct (lakh, crore, sq. ft., carpet area, BHK, possession, Vastu). Treat Hindi or regional-language text with the same care.
- Severity: "critical" = legal or regulatory exposure or a factual error that could mislead a buyer (wrong area, price, RERA number, false claim). "major" = clearly visible error that must be fixed before printing (spelling in a headline, inconsistent figures, wrong phone number). "minor" = small typo, punctuation, formatting. "suggestion" = optional improvement.
- Use the web tools only when the task tells you to.`;

export const DOCS_INTRO = `The collateral files for this review are attached below, each labelled with its file name and role:
- "collateral": the marketing material being checked.
- "drawing": architectural drawings, floor plans or site plans that are the source of truth for areas, layouts and counts.
- "reference": fact sheets, approved copy or other source documents provided by the client.`;

export function contextBlock(ctx: {
  project_name?: string;
  rera_number?: string;
  city?: string;
  notes?: string;
}) {
  const lines = [
    ctx.project_name && `Project name (as given by the client): ${ctx.project_name}`,
    ctx.rera_number && `RERA registration number (as given by the client): ${ctx.rera_number}`,
    ctx.city && `City / location: ${ctx.city}`,
    ctx.notes && `Client notes: ${ctx.notes}`,
  ].filter(Boolean);
  return lines.length
    ? `Details the client supplied with this upload:\n${lines.join("\n")}`
    : "The client supplied no extra details with this upload.";
}

export const EXTRACT_TASK = `Task: build an inventory of these collaterals that the later checks will use.
Read everything, then return:
- the project name, developer, location, every RERA registration number shown, the total page count across collateral files, and the collateral type;
- every factual claim a buyer could rely on: distances and travel times to landmarks, areas, prices and offers, amenities and their counts, specifications, configurations (2 BHK, 3 BHK...), legal statements, awards, connectivity claims. Mark whether each can be verified online;
- every unit type with its carpet area and any other area quoted (built-up, super built-up, balcony, deck), and the pages it appears on;
- a short description of what the attached drawings show, or "none provided".
Do not use the web tools for this task.`;

export const LANGUAGE_TASK = `Task: language and basic-error check of the collateral files.
Check every word on every page for:
- spelling, grammar, punctuation, capitalisation and hyphenation errors; repeated or missing words;
- inconsistent spellings of the project, developer, tower or landmark names across pages;
- inconsistent units and number formats (sq. ft. vs sqft, ₹ vs Rs., 1,20,000 vs 120,000) within the same piece;
- the same figure stated differently on different pages (areas, counts, prices, dates, phone numbers, website, email);
- broken-looking web addresses, emails and phone numbers (wrong digit count for Indian mobiles or landlines);
- text cut off, overlapping or placed over busy imagery so it can't be read; placeholder text ("lorem ipsum", "XXXX", "TBD") left in;
- page-number, caption and legend mismatches.
Category: use "language" for wording errors, "consistency" for figures or names that disagree across pages, "design" for legibility or layout problems.
Do not use the web tools for this task.`;

export function factTask(extractionJson: string) {
  return `Task: fact-check the collateral against the open web.
The inventory of claims is below. Use web search and web fetch to verify the claims marked verifiable_online, prioritising the ones a buyer would rely on:
- the RERA registration number: does it exist on the state RERA website or a reliable source, and does it match this project name and developer? Is the state RERA website address shown correctly?
- distances and travel times to landmarks, stations, airports, schools and hospitals: check them against maps or reliable sources and flag any that are clearly understated (say what the realistic figure is);
- names and spellings of landmarks, roads, metro lines and stations, and whether infrastructure described as existing is actually operational or only proposed;
- awards, certifications (IGBC, LEED, etc.), bank approvals and partner brands named in the collateral;
- the developer's name, website and contact details.
Rules:
- Cite each page you rely on in "sources" with its title and URL.
- If you can't find evidence either way, don't report the claim as wrong: list it under "checked" as "could not verify: ..." instead.
- Use category "fact" for everything you report here.
Claims inventory:
${extractionJson}`;
}

export function drawingTask(extractionJson: string) {
  return `Task: cross-check the collateral against the architectural drawings and reference documents.
Treat the drawings and reference files as the source of truth. Compare:
- carpet area (and any other areas) of every unit type: the figure in the collateral vs the area stated or computable from the drawing;
- room names, room dimensions and room counts shown on floor plans in the collateral vs the drawings; mirrored or wrongly labelled plans; balconies, decks or rooms present in one but not the other;
- tower, wing, floor and unit counts; the unit mix (2 BHK, 3 BHK...);
- site-plan elements: amenity locations, the amenity list and counts, open-space and parking claims, north arrow and orientation;
- any specification in the collateral that contradicts the reference documents.
Use category "drawing" for these. Quote both values in "found" and "evidence" (for example "Brochure p.7: 1,245 sq. ft." vs "Drawing A-102: 1,212 sq. ft.").
If no drawings or reference files were provided, return no findings and put "No drawings provided" in "checked".
Do not use the web tools for this task.
Inventory from the first pass, for orientation:
${extractionJson}`;
}

export const COMPLIANCE_TASK = `Task: regulatory and advertising-standards check for an Indian real-estate advertisement.
Check each collateral file against:
- RERA (Real Estate (Regulation and Development) Act, 2016) and the relevant state rules and orders: the project's RERA registration number shown clearly on every advertisement; the state RERA website address shown; a QR code where the state requires one (for example MahaRERA in Maharashtra); areas sold or advertised on carpet-area basis, not only super built-up; no advertising of a project that appears unregistered.
- ASCI code and its real-estate guidelines: images that are not actual photographs marked "artist's impression" or similar; disclaimers legible and not hidden; no "guaranteed returns", "assured appreciation", "lowest price" or other absolute claims without substantiation; offers and schemes with their terms stated; no misleading "minutes away" claims without stating the basis.
- General: developer name and contact details present; bank or loan-approval logos with appropriate wording; Vastu or green-building claims qualified.
Use the web tools only if you need to confirm a specific state's current RERA advertising requirement.
Use category "compliance". Rate missing RERA number, missing QR code where mandatory, and unsubstantiated absolute claims as "critical".`;

export function summaryPrompt(findingsJson: string, extractionJson: string) {
  return `Below are the findings from a quality check of a real-estate marketing collateral, and the inventory of the collateral. Write the summary for the marketing manager who has to approve it for print.
- verdict: "ready" if nothing above minor; "minor_fixes" if only minor issues or suggestions plus at most a couple of majors; "needs_revision" if several majors or any critical; "not_ready" if multiple criticals.
- headline: one sentence.
- summary: 3-5 plain sentences on the overall state and the riskiest problems.
- top_actions: up to 6 concrete fixes, most important first.

Inventory:
${extractionJson}

Findings:
${findingsJson}`;
}
