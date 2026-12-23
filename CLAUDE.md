# Marketing Creative Hub (formerly Marketing Design Hub) — Business Plan & Build Spec

> **For Claude Code:** This file is the source of truth for the project. Save it as `CLAUDE.md` in the project root. Read it fully at the start of every session.
> Owner: Stratpoint Marketing (marketing-ai@stratpoint.com) · Version 1.0 · 2026-10-01

---

## 0. How to work with me (the owner)

- **I am a marketer, not a developer.** Explain every step in plain language. Before running anything that needs me (creating accounts, pasting keys, clicking in a dashboard), tell me exactly where to click and what to copy.
- Work **one phase at a time**, and within a phase **one step at a time**. After each step, tell me how to check it in the browser, then wait for my OK before moving on.
- **Never add features that belong to a later phase.** If I ask for something out of scope, put it in `BACKLOG.md` and tell me which phase it fits.
- Never put secrets (API keys, passwords) in code or commit them. Use `.env.local` and Vercel environment variables, and keep `.env.example` up to date.
- Commit to git after every working step with a clear message. Push to GitHub so Vercel deploys a preview.
- Keep `PROGRESS.md` updated with: what's done, what's next, and any open questions for me.
- When something breaks, explain what went wrong in one or two sentences before fixing it.

---

## 1. Business context

**Problem.** The Stratpoint Marketing Design team (Brand team) tracks design requests in a Google Sheet. Specifically:

1. Request details and status are hard to track; the Sheet feels overwhelming, especially when you're checking specifications.
2. The pipeline depends on Sheet formulas, so one accidental edit can break the tracker.
3. Adding or removing form fields means editing formulas by hand.
4. Productivity reports are tracked manually.

**Solution.** The Marketing Design Hub is an internal web app where Stratpoint staff submit design requests and track them. The design team reviews, assigns, works on and delivers each request in one pipeline, with automatic email notifications and reports.

**Success metrics** (these are what "done" means):

| # | Metric | How we'll know |
|---|---|---|
| 1 | Easier tracking of request details & status | Requesters and designers find any request in < 10 seconds via search/filter; all specs on one details page |
| 2 | Confident navigation & filtering of pipeline | No formulas; edits only through controlled fields; activity log of changes |
| 3 | Flexible request form fields | Admins add/edit/remove questions without code (stored in database; admin UI in Phase 5) |
| 4 | Automated productivity reports | Monthly analytics page generated from data, no manual tracking (Phase 4) |

**Start state:** fresh database. No data migration from the Google Sheet.

---

## 2. Users & roles

Everyone signs up and signs in with their **@stratpoint.com** email and a **password** (changed from email links on Oct 16). New accounts confirm their email once before they can sign in. Requests are tied to the signed-in email. Tell users to always use their main email (not an alias). Phase 5 adds an admin tool to merge duplicate accounts.

Roles updated Oct 16 (owner's role table). Every role can also file its own requests and share feedback.

| Role | People (initial) | Can do |
|---|---|---|
| **Lead Designer** | Jerome, Steve | Reviews new requests, approves or returns them, assigns/reassigns designers, manages members, gets new-request and declined-assignment emails, can do everything a Designer does, and appears in the Designer list |
| **Designer** | Sofia, interns | Appears in the Designer list, handles assigned requests, updates status, adds the output link, marks requests completed |
| **Super Admin** | The owner | Everything: reviews new requests (Accept & assign, Return), assigns and removes designers, members, all settings. Only Super Admins give, remove or change the Super Admin tag; one can step down once someone else has it (added Oct 22) |
| **Admin** | e.g. Riann | Sees everything and manages members (gives/removes the Admin tag); posts announcements when a Super Admin ticks them (Nov 23). Edits request details and the Link to Output, but doesn't change a request's status at all (no On hold or Cancel since Nov 20; before that On hold/Cancel only, Oct 30) and can't change the designer. Not in the Designer list unless also tagged Designer, which brings back the Designer's rights |
| **Requester** | Any other @stratpoint.com user (default role) | Submit requests, see **only their own** requests, view details, share feedback |

- A person can hold more than one tag (e.g. Admin + Designer).
- **Settings → Members** (`/settings/members`, Marketing Support Hub Settings since Nov 20; the old `/admin/settings/members` redirects) is the team list. Admins and Lead Designers add, edit or remove members there; only Admins can give or remove the Admin tag, and nobody can remove themselves. Removing a member makes them a Requester again.
- Two copy boxes on a member (Oct 30), in an "Email copies" section apart from the tags, locked until a tag is ticked: "Copy on Lead's email" (N1, New Request Reminder, N10; hidden for Lead Designers) and "Copy on requester's email" (N4, N6).
- **"Reviewers"** (who accept/return new requests) = Lead Designers and Super Admins (`is_manager()`; Admins no longer, Oct 22).
- **Marketing team exclusion:** feedback from requesters whose team is "Marketing" is excluded from feedback averages (Phase 3+).
- **One link for everyone.** After sign-in, the UI shows each user only the screens their role allows.

---

## 3. Tech stack (decided)

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | One codebase for screens + server logic |
| UI | **Tailwind CSS + shadcn/ui**, TanStack Table for data tables | Clean admin UI fast; good filtering/sorting tables |
| Database + Auth | **Supabase** (Postgres, Auth, Row Level Security) | Free tier, Google sign-in built in, secure per-row access |
| Login | **Supabase email + password** (8+ characters), email confirmed once at sign-up, "Forgot password?" by email; restricted to `@stratpoint.com` (checked server-side). Sessions last ~30 days. Changed from magic link + code on Oct 16 (owner decision) | Needs no IT approval. Google OAuth may be added later (optional, Phase 5) without data changes |
| Email | **Resend** + **React Email** templates; also set Resend as Supabase Auth's custom SMTP so login emails aren't rate-limited | Simple API, branded HTML emails. Needs one DNS record from IT; fallback: Stratpoint Workspace SMTP |
| Scheduled jobs (Phase 3) | **Vercel Cron** hitting protected API routes (or Supabase `pg_cron`) | Daily 8AM (Asia/Manila) reminders |
| Hosting | **Vercel** | Auto-deploy from GitHub, preview links per change |
| Charts (Phase 4) | Recharts | Dashboard & analytics |

**Conventions**
- Timezone: **Asia/Manila** for all displayed dates and scheduled jobs. Store timestamps in UTC.
- Date format shown to users: `Oct 7, 2026`.
- All database access is enforced by **Row Level Security** (requesters can only read their own requests).
- Branding: the app name is "Marketing Creative Hub" (renamed from "Marketing Design Hub" on Oct 27); the email footer reads "Marketing Creative Hub | Stratpoint Technologies" and "Automated notification | For internal use only". The primary accent color is blue `#0046bf` (changed from purple on Oct 17); keep it configurable in one theme file.

---

## 4. Core concepts

### 4.1 Request ID
- Format **`MDR-YY-NNNN`**, e.g. `MDR-26-0001`. YY = 2-digit year of the request date. NNNN resets every year.
- Generated in the database (sequence per year inside a transaction) so there are never duplicates.

### 4.2 Statuses (single source of truth: use the same labels in UI, filters and emails)

| Status | Meaning | Set by |
|---|---|---|
| New request | Submitted, not yet assigned/accepted by a designer | System on submit; also when a designer asks to reassign |
| Designer assigned (not yet started) | Designer accepted the task | Designer accept (Phase 2) / admin dropdown (MVP) |
| In progress | Designer working, including marketing review/revision rounds | Designer / admin |
| For review – 1st draft (`for_review`; was "For requester's review") | Output link shared; waiting for requester's approval | Designer / admin (requires Link to Output) |
| For review – V2 / For review – V3 (`for_review_v2/_v3`, Nov 26) | Next review rounds, in order after For revision; V3 is the last | Designer / admin (requires Link to Output) |
| For revision | Requester asked for revisions | Designer / admin |
| Completed | Final output approved and turned over | Designer / admin (requires Link to Output) |
| Rejected | Returned to requester by reviewer (shown to requester as "Returned") | Reviewer |
| Cancelled | Request cancelled | Admin |
| On hold | Paused | Admin |

- **Date Started** fills automatically the first time status becomes *In progress*; it shows "—" until then.
- **Date Completed** fills automatically when status becomes *Completed* (used for turnaround time).
- Every status/designer/link/date change is written to an **activity log** (who, what, old → new, when).

### 4.3 Reference lists (store in DB tables so admins can edit later)

**Business Unit / Team** (A–Z since Nov 4, `0028_business_units.sql`): AI/ML · Cloud & Data · Finance & Admin · Human Resources · ITX (was ITSM) · Management · Marketing · Product Strategy · Professional Service Management Office (PSMO) · Quality Assurance (QA) (was QA) · Sales · Software Services · Technology Governance Team (TGT). New units go in alphabetically (`sort_order`).

**Designers:** Jerome · Steve · Sofia

**Type of Design Request** (10):
1. Presentation Deck
2. Social Media Materials (static)
3. Social Media Materials (dynamic)
4. External Event Collaterals
5. Stratpoint Website Assets / Development
6. Newsletters / Emails
7. Internal Company / Holiday Event Material
8. Marketing Print and Digital Publications
9. New Merchandise Design
10. Others / Stratpoint Initiatives

---

## 5. Data model (Supabase / Postgres)

Use these tables (names can be adjusted, but keep the concepts):

- `profiles` — id (= auth user id), full_name, email, team_id, created_at
- `user_roles` — user_id, role (`admin` | `designer` | `requester`)
- `teams` — id, name, is_marketing (bool), sort_order, active
- `designers` — id, user_id, display_name, active
- `request_types` — id, name, sort_order, active
- `form_questions` — id, request_type_id (null = General section), label, help_text, field_type (`short_text` | `long_text` | `url` | `single_select` | `multi_select` | `date`), options (jsonb array), allow_other (bool, adds "Other: ___" text), required (bool), is_output_needed (bool — marks the question whose answer fills the pipeline's "Output Needed" column), sort_order, active
- `requests` — id, request_code (MDR-26-0001), title, requester_id, requester_name, requester_email, team_id, request_type_id, date_needed, final_approver_name, final_approver_email, status, assigned_designer_id, link_to_output, return_reason, reassign_reason, date_started, date_completed, created_at, updated_at
- `request_answers` — id, request_id, question_id, **question_label_snapshot**, value (jsonb). Snapshot the label so old requests still read correctly if a question is edited later.
- `activity_log` — id, request_id, actor_id, action, from_value, to_value, note, created_at
- `feedback` (Phase 3) — id, request_id, requester_id, process_rating (1–5), output_rating (1–5), comments, submitted_at
- `notifications_log` — id, request_id, notification_key (e.g. `N1_NEW_REQUEST`), recipients, sent_at, status. Use it to avoid double-sending and to drive daily repeats.

**Derived values (compute, don't store):**
- Overall feedback per request = (process_rating + output_rating) ÷ 2, e.g. 4.5 ⭐
- Process Average = total process points ÷ total responses; Output Average likewise; Overall rating = (Process Avg + Output Avg) ÷ 2 — **exclude requesters whose team is Marketing**.
- Turnaround time = working days (Mon–Fri) from when the dates were settled (`dates_settled_at`; request date for requests without one) to date completed (Dec 15).

**Editing questions safely:** never hard-delete a question that has answers; set `active = false` instead.

---

## 6. Request form questions (seed data)

Source: *"Marketing Design Request Form — Simplified Questions List as of Oct 14"* (final). Unless a question says **(select all that apply)** it is single-choice. "+ Other" means show an "Other: ___" short text option. Seed these into `form_questions`. Help text ("Description") is shown in grey under the label. Text fields that ask for links stay **open text** (people may paste several links or a note), not strict URL fields.

**Form intro** (show at the top of the New Design Request form; updated Oct 16):
> Welcome to the Marketing Team’s Design Request Form!
>
> Please allow us one working day to acknowledge receipt of your request. If you do not receive a response within this time, please follow up with Jerome Casupanan via Google Chat or email at jerome.casupanan@stratpoint.com.
>
> Please note: All requests are subject to review and approval. Submission does not mean work has started. Your request will only be considered in progress once you receive confirmation from one of our designers.
>
> Thank you!

Also show: *"Please submit a separate request for each design type."* and *"Reminder: Please review our SLAs to set expectations for request turnaround times."* Every "SLAs" in the app links to the Marketing Hub SLA page (`src/config/links.ts`, added Oct 16).

### 6.1 General Information (all requests, first part of the form, in this order)
| # | Question | Type | Required | Help text |
|---|---|---|---|---|
| 1 | Name | open text, pre-filled from login (editable) | yes | — |
| 2 | Email | pre-filled from login (read-only) | yes | — |
| 3 | Business Unit | dropdown, select one (Teams list) | yes | — |
| 4 | Request Title | open text | yes | "A short, descriptive title of your request (e.g. "Pitch Deck - GCash", "AICON Event Visual Identity", "Blog Launch: 5 Tips on How to Code")" |
| 5 | Date Needed | date picker (no past dates) | yes | "Select the date when you need the final design output delivered. For guidance on turnaround times, please refer to our SLAs." |
| 6 | Final Approver of the Design | dropdown, select one: **Myself (same as the requester)** · **Other** | yes | — |
| 6a | ↳ Approver Name + Approver Email | two open text fields, shown only when "Other" is picked; email must be a valid address | yes, if Other | — |
| 7 | Type of Design Request | dropdown, select one (10 types) — reveals that type's Request Specifications section (6.2–6.11) | yes | — |

Final Approver storage: if "Myself", save the requester's name and email into `final_approver_name` / `final_approver_email`; if "Other", save what was typed. Request Title, Date Needed and Final Approver are stored as columns on `requests` (not only as answers) because the pipeline, details page and reminders use them.

### 6.2 Presentation Deck
- Project Overview and Objective — long text — help: "Please provide a brief background of the project, its purpose, and the objective you want to achieve. This will help the Designers better understand the context and direction of your request."
- **Output Needed** ★ — select one: Deck Template - no content, design only · Deck Enhancement - already has content, need help to enhance the look — help: "Deck designs adhere to Stratpoint brand guidelines; off-brand elements will be removed"
- Link to existing deck — open text — help: "Content MUST be completed before sending. Otherwise, designers will only work on the currently existing slides."
- Mandatory graphics — long text — help: "Any element required in the template (e.g. logos). Please provide file links for any required logos or images. If irrelevant, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."

### 6.3 Social Media Materials (static)
- Target Audience — open text
- Platform/s — **select all that apply** — Facebook · LinkedIn · Twitter/X · Instagram · TikTok · YouTube
- **Type of social media material** ★ — select one + Other — Single artwork · Rectangle artwork (e.g. text-heavy infographic) · Multi-image tiles · Story post
- Copy — long text — help: "Place detailed text content or link to the document/slides file."
- Mandatory graphics — long text — help: "Any element required in the template (e.g. logos). Please provide file links for any required logos or images. If irrelevant, put N/A."
- Design pegs/graphics — long text — help: "You may suggest a specific design or provide links to existing assets. If not applicable, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."

### 6.4 Social Media Materials (dynamic)
- Target Audience — open text
- Platform/s — **select all that apply** — Facebook · LinkedIn · Twitter/X · Instagram · TikTok · YouTube
- **Type of social media material** ★ — select one + Other — GIF artwork · Video with static images · Video with stock videos · Full video production VI (for new video projects) · First cut of full video production (for Brand team) · Final cut of full video production · Video assets/supers · Reel/dynamic story · Minor video update/cutting
- Copy — long text — help: "Place detailed text content or link to the document/slides file."
- Mandatory video requirements — long text — help: "Any specifications required in the video (e.g. music, length of video, animations, video dimensions, etc.) Please provide file links for any required elements."
- Design pegs/graphics — long text — help: "You may suggest a specific design or provide links to existing assets. If irrelevant, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."

### 6.5 External Event Collaterals
- Target Audience — open text
- Event Type — select one — Physical · Virtual · Hybrid
- Specific event platform and/or location — open text
- **Material needed** ★ — select one + Other — Event video · Booth backdrop (physical) · Pull-up banner (physical) · Acrylic stand (physical) · Google form header · Virtual booth · Social media post · Presentation deck template — help: "For new merchandise requests, please fill out separate form/s with different Request Type."
- Detailed information about the materials — long text — help: "Place information about the requested material/s (e.g. dimensions for the platform/s, design and print specifications, length of video, background music, etc.)"
- Copy — long text — help: "Place detailed text content or link to the document/slides file."
- Mandatory graphics — long text — help: "Any element required in the template (e.g. logos). Please provide file links for any required elements. If irrelevant, put N/A."
- Design pegs/graphics — long text — help: "You may suggest a specific design or provide links to existing assets. If irrelevant, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."

### 6.6 Stratpoint Website Assets / Development
- Link to website content reference file — open text
- Link to wireframes — open text
- **Material/s needed** ★ — select one + Other — Landing page header · Icons · Images · Blog header · Wireframe · Wordpress blog page development · Wordpress landing page development
- Mandatory graphics — long text — help: "Any element required in the page (e.g. logos, specific imagery). Please provide file links for any required elements. If irrelevant, put N/A."

### 6.7 Newsletters / Emails
- Link to existing content reference file — open text
- **Material/s needed** ★ — select one + Other — Email layout · Marketing Hub page · LinkedIn newsletter article · Timesheet pop-ups · Wookie push notification · Wookie in-app notification · Email PDF · Email Header
- Mandatory graphics — long text — help: "Any element required in the template (e.g. logos). Please provide file links for any required elements. If irrelevant, put N/A."
- Design pegs/graphics — long text — help: "You may suggest a specific design or provide links to existing assets. If irrelevant, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."

### 6.8 Internal Company / Holiday Event Material
- Project Overview and Objective — long text — help: "Please provide a brief background of the project, its purpose, and the objective you want to achieve. This will help the Designers better understand the context and direction of your request."
- **Type of material** ★ — select one — Full visual identity · Event announcement card · Event slides · Event background
- Theme — long text — help: "You may also add a short description if relevant."
- Copy — long text — help: "Place detailed text content or link to the document/slides file."
- Mandatory graphics — long text — help: "Any element required in the template (e.g. logos). Please provide file links for any required elements. If irrelevant, put N/A."
- Design pegs/graphics — long text — help: "You may suggest a specific design or provide links to existing assets. If irrelevant, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."

### 6.9 Marketing Print and Digital Publications
- **Type of design material** ★ — select one + Other — HubSpot landing page · One-pager (print/PDF) · Brochures · Case study PDF · E-Book/White paper
- Copy/Content — long text — help: "Place detailed text content or link to the document/slides file."
- Mandatory graphics — long text — help: "Any element required in the template (e.g. logos). Please provide file links for any required elements. If irrelevant, put N/A."
- Design pegs/graphics — long text — help: "You may suggest a specific design or provide links to existing assets. If irrelevant, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."

### 6.10 New Merchandise Design
- **Type of merchandise material** ★ — select one + Other — Shirt · Stickers · Totebag · Cap · ID lace · Notebook · Ballpen — help: "ONE form per merchandise type. Kindly fill up a separate form for another merchandise design request."
- Detailed information about the material — long text — help: "Place information about the requested material (e.g. dimensions, design and print specifications, etc.)"
- Mandatory graphics — long text — help: "Any element required in the template (e.g. logos). Please provide file links for any required elements. If irrelevant, put N/A."
- Design pegs/graphics — long text — help: "You may suggest a specific design or provide links to existing assets. If irrelevant, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."

### 6.11 Others / Stratpoint Initiatives
- Project Overview and Objective — long text — help: "Please provide a brief background of the project, its purpose, and the objective you want to achieve. This will help the Designers better understand the context and direction of your request."
- Detailed information about the material — long text — help: "Place information about the requested material (e.g. dimensions for the platform, design and print specifications, etc.)"
- Copy — long text — help: "Place detailed text content or link to the document/slides file."
- Mandatory graphics — long text — help: "Any element required in the template (e.g. logos). Please provide file links for any required elements. If irrelevant, put N/A."
- Design pegs/graphics — long text — help: "You may suggest a specific design or provide links to existing assets. If irrelevant, put N/A."
- Other important information — long text — help: "If irrelevant, put N/A."
- (No ★ question; "Output Needed" shows "Others".)

★ = `is_output_needed = true` (its answer shows in the pipeline's **Output Needed** column). Required: all ★ questions, every "Project Overview and Objective", every "Copy" / "Copy/Content" / "Detailed information" question, and (since Oct 16) every "Mandatory graphics", "Design pegs/graphics" and "Other important information" question, where requesters can type N/A. Everything else is optional.

**Changes vs. the Oct 1 list** (apply to the database if the form is already built; old requests keep their answers via label snapshots):
1. Type #8 renamed: "Other Marketing Materials (Print & Digital Publications)" → **"Marketing Print and Digital Publications"**.
2. New question **Project Overview and Objective** (first question) in Presentation Deck, Internal Company / Holiday Event Material, and Others / Stratpoint Initiatives. In Internal Company it **replaces "Purpose"**.
3. Presentation Deck: questions reordered (Overview → Output Needed → Link to existing deck → …); Output Needed gets the brand-guidelines help text.
4. "Audience" renamed **"Target Audience"** (Static, Dynamic, External Event).
5. Help text updated: Mandatory graphics now asks for file links; Design pegs/graphics reworded; Mandatory video requirements adds "video dimensions" and file links.
6. Spelling: "Linkedin" → "LinkedIn", "Hubspot" → "HubSpot".
7. New form intro text at the top of the form.
8. General Information now includes Request Title, Date Needed and Final Approver of the Design (Myself / Other + name and email), placed before Type of Design Request.

---

## 7. Screens

### 7.1 Requester screens (the "Marketing Design Hub" home)
Home tagline: **"One place to submit design requests, track progress, and understand our design service timelines."**
Buttons: **New Design Request** · **Track My Request** · **Share Feedback** (Phase 3) · **See Design SLAs** (Phase 5). Buttons from later phases show as disabled "Coming soon" in the MVP.

1. **New Design Request** — form from §6. Picking a Type of Request expands that type's questions. Validate the required fields. Submit → create the request with status *New request*.
2. **Request Submitted!** — copy:
   > Please note that submitting a request does not mean it has been accepted or started. All requests are subject to review and approval by the Marketing Brand Team.
   > You will receive a separate notification once the assigned designer started working on your request.
   > You can track the status of your request anytime through Track My Requests.

   Buttons: **Track My Request** · **Submit Another Request**
3. **My Design Requests** — table of the signed-in user's requests only. Columns: Request ID · Request Date · Date Needed · Request Title · Type of Request · Output Needed · Status · Assigned Designer ("—" if none) · Link to Output (read-only) · Overall Feedback. Search bar + filters (status, type, date range). Clicking the Request ID opens the details.
   - Overall Feedback cell: not Completed → empty/locked · Completed + no feedback → **"Share feedback"** link (Phase 3) · feedback given → the rating, e.g. "4.5 ⭐".
4. **Request Details (requester)** — all General info + every spec answer, status, assigned designer, link to output, feedback. Read-only.
5. **Request was Returned (Phase 2)** — shows Status "Returned" and the **Reason for Return**, plus: "For any questions or clarifications, you may coordinate with (designer) that returned the request." Button: **Submit a New Design Request**.
6. **Feedback form (Phase 3)** — see §9.

### 7.2 Admin / Designer screens
Left menu bar: Dashboard (Phase 4) · Design Pipeline · Pendings (Phase 4) · Feedback (Phase 3) · Analytics (Phase 4) · Settings (Phase 5).

1. **Marketing Design Pipeline** (title: "Marketing Design Pipeline", subtitle: "Track all design requests"). Table columns: Request ID (click → details) · Request Date · Date Needed · Request Title · Type of Request · Output Needed · Status (inline dropdown) · Assigned Designer (inline dropdown, "—" if none) · Requester's Name · Requester's Team · Requester's Email · Link to Output (inline editable) · Overall Feedback. Search bar plus filters for status, designer, team, type and date range. Sort by any column; default sort is newest first.
   - Changing the **Type of Request** is not allowed; the requester must submit a new request (e.g. static → dynamic).
2. **Request Details window (admin)** — all fields from §5. Editable: Date Needed, Status, Assigned Designer, Link to Output. Shows Date Started (auto) and the activity log. Phase 2 adds the action buttons (Accept / Return / Reassign).
3. **Feedback page (Phase 3)** — "Feedback — xx Total feedback received (YTD)"; Process Average, Output Average and Overall rating as stars; % of completed requests with feedback; table of all feedback (Request ID, Title, Requester, Team, Designer, Process, Output, Overall, Comments, Date).
4. **Dashboard (Phase 4)** — "Marketing Design Pipeline 2026 YTD": request counts by status (bar), Pendings summary (each item clickable → Pendings page), Total requests per team, Top type of request, Overall Feedback (Process / Output / Overall), Average turnaround (days).
5. **Pendings page (Phase 4)** — "Pendings — xx Total Pending". Tabs with counts: New Requests · Not Started · In Progress · For Review · For Revision. Status, Assigned Designer and Link to Output editable here too.
6. **Analytics / Reports (Phase 4)** — Monthly with month-over-month comparison:
   - Brand Team Productivity: Total requests vs total accepted (bar) · Requests per team (pie) · Request type breakdown (pie) · Total vs completed vs open at month-end (open = not started + in progress) · Average turnaround (weekdays only) · Feedback overall rating
   - Designer Productivity: per designer — requests handled, completed, avg turnaround, feedback overall rating
   - Export CSV.

---

## 8. Workflow & notifications

### 8.1 Process (full version, Phase 2)
1. Requester submits → status **New request** → **N1** to Lead Designers + "Gets team emails" members (e.g. Riann).
2. Reviewer (Jerome/Steve) reviews:
   - **Accept** → pick designer (Jerome / Steve / Sofia) → **N3** to the assigned designer + Riann.
   - **Return** → reason (required) → status **Rejected** (requester sees "Returned") → **N2** to requester.
3. Assigned designer acknowledges:
   - **Accept** → status **Designer assigned (not yet started)** → **N4** to requester + Riann.
   - **Reassign** — Full plate / Other concerns + text → status back to **New request**, designer cleared. *(N5 to admins is marked DISREGARD in the plan: do not build N5 and do not send an email; just show it in Pendings → New Requests with the reason.)*
4. Admin reassigns to another designer (also possible mid-work) → **N6** to requester + new designer. Status stays as it was (*Designer assigned* or *In progress*).
5. Designer starts → **In progress** (Date Started auto-fills). Same status during marketing-team internal review and revisions.
6. Output ready → **For requester's review** (Link to Output required) → **N7** to requester.
7. Requester wants changes → **For revision** → back to In progress / For requester's review.
8. Approved → **Completed** (link to final file required) → **N8** to requester.
9. 5 days after N8 with no feedback → **N9** once (not sent to requesters on the Marketing team).
10. 3 days before Date Needed and not Completed/Cancelled/Rejected → **N10** once to Jerome + assigned designer.

### 8.2 Email templates
Every email uses one shared layout: a header with "Marketing Design Hub", a purple uppercase label (e.g. NEW DESIGN REQUEST), a message, a details block, a purple button, a footer line ("You're receiving this because …"), and "Marketing Design Hub | Stratpoint Technologies · Automated notification | For internal use only". Copy below is final unless I change it. Buttons link straight into the app.

**Footer variants**
- F-TEAM: "You're receiving this because you're on the Marketing Brand team."
- F-DESIGN: "You're receiving this because you're on the Marketing Design team."
- F-REQ: "You're receiving this because you filed a Design Request with the Marketing team."
- F-REMIND: "You're receiving this as a friendly reminder about an upcoming due date."

| Key | Phase | Trigger | To | Frequency |
|---|---|---|---|---|
| N1 | **1** (immediate) / 3 (daily repeat) | Request submitted | Lead Designers + "Gets team emails" members | On submit; from Phase 3, daily 8AM until a designer is assigned. If the assigned designer asks to reassign and nobody is reassigned by end of business day, restart the daily 8AM repeat the next morning |
| N2 | 2 | Request returned | Requester | Once |
| N3 | 2 / 3 (repeat) | Reviewer accepted + assigned | Assigned designer + Riann | On assign; from Phase 3, daily until the designer accepts/reassigns |
| N4 | 2 | Designer accepted | Requester + Riann | Once |
| N5 | — | **DISREGARD — do not build** | — | — |
| N6 | 2 | Task reassigned to another designer | Requester + new designer | Once (new designer then gets N3 daily until they respond) |
| N7 | 2 | Status → For requester's review | Requester | Once |
| N8 | **1** | Status → Completed | Requester | Once |
| N9 | 3 | 5 days after N8, no feedback, requester not Marketing | Requester | Once |
| N10 | 3 | 3 days before Date Needed, not Completed | Jerome + assigned designer | Once |

**N1 — New Design Request** · Subject: `New Design Request: {title}` · Label: NEW DESIGN REQUEST
> A new design request has been submitted and is ready for review.
> Request: {title} · Request ID: {code} · Requested by: {requester_name} · Team: {team} · Date Needed: {date_needed}
> Button: **View New Design Request** → admin Request Details · Footer: F-TEAM

**N2 — Design Request Returned** · Subject: `Design Request Returned: {title}` · Label: DESIGN REQUEST RETURNED
> Your design request has been returned because additional information or clarification is needed.
> Request: {title} · Request ID: {code} · Reason for return: {return_reason}
> Please review the comments and provide the requested information or updates before submitting a new request.
> For any questions or clarifications, you may reach out to {reviewer_name}.
> Button: **File a New Design Request** → New Design Request form · Footer: F-REQ

**N3 — New Design Request Assigned to You** · Subject: `New Design Request Assigned to You` · Label: NEW TASK ASSIGNED
> A new design request is now in the pipeline and has been assigned to you.
> Please review the request and respond to acknowledge the task.
> Request: {title} · Request ID: {code} · Requested by: {requester_name} · Requester's Team: {team} · Date needed: {date_needed}
> Button: **View My Pipeline** → pipeline filtered to the designer · Footer: F-DESIGN

**N4 — Design Request Accepted** · Subject: `Design Request Accepted: {title}` · Label: DESIGN REQUEST ACCEPTED
> Your design request has been accepted and assigned to {designer_name}.
> We will notify you once the designer starts working on your request.
> You can track the progress of your request through Track My Requests.
> Request: {title} · Request ID: {code}
> Button: **Track Request** → My Design Requests · Footer: F-REQ

**N6 — Design Request Reassigned** · Subject: `Design Request Reassigned: {title}` · Label: DESIGN REQUEST
> Your design request has been reassigned to a new designer.
> You can continue tracking the progress of your request through Track My Requests.
> Request: {title} · Request ID: {code} · New Designer: {designer_name}
> Button: **Track Request** → My Design Requests · Footer: F-REQ

**N7 — Initial Design Output Ready** · Subject: `Initial Design Output Ready: {title}` · Label: DESIGN OUTPUT FOR REVIEW
> The initial design output for your request is ready for review.
> Please coordinate with {designer_name} to review the output and provide any feedback or revisions needed.
> Request: {title} · Request ID: {code} · Designer: {designer_name} · Link to Output: Open Link ↗
> Thank you.
> Button: **View Request Output** → requester Request Details · Footer: F-REQ

**N8 — Final Design Output Ready** · Subject: `Final Design Output Ready: {title}` · Label: FINAL OUTPUT IS READY!
> The final design output for your request is ready!
> Request: {title} · Request ID: {code} · Designer: {designer_name} · Link to Final Output: Open Link ↗
> We would also appreciate it if you could spare a few minutes to share your feedback on your experience with the Marketing Brand Team. Your feedback will help us improve our process and the outputs we deliver.
> Thank you.
> Buttons: **View Final Output** → link_to_output · **Share Feedback** → feedback page (**Phase 3**; in the MVP show only View Final Output and leave out the feedback paragraph) · Footer: F-REQ

**N9 — Design Request Feedback** · Subject: `Design Request Feedback: {title}` · Label: DESIGN REQUEST FEEDBACK
> We hope you've had a chance to review the final design output for {title}.
> If you could spare a few minutes, we would greatly appreciate your feedback on your experience with the Marketing Brand Team—from the request process to the design output itself.
> Your feedback will help us identify what we're doing well and where we can improve.
> Thank you for your time and support!
> Button: **Share Feedback** → feedback page · Footer: F-REQ

**N10 — Design Request Due in 3 Days** · Subject: `Design Request Due in 3 Days` · Label: DESIGN TASK CHECK-IN
> Just a friendly reminder that a design task is due in **3 days**.
> Please check the status of the task and ensure it remains on track for completion on or before the due date.
> Request: {title} · Request ID: {code} · Requested by: {requester_name} / {team} · Date needed: {date_needed}
> Button: **View Request** → admin Request Details · Footer: F-REMIND

Email rules: log every send in `notifications_log`; never send the same once-only email twice; in development, send all emails to the owner's address only (env flag `EMAIL_TEST_MODE=true`).

---

## 9. Feedback form (Phase 3)

Title: **Marketing Design Request Feedback**. Intro: "We'd love to know how we did! Your feedback helps us improve our design process and the outputs we deliver. Please submit a separate feedback form for each design output you received."
Request ID is pre-filled from the link (only the requester's own **Completed** requests, one feedback per request).

**Design Request Process** — "How would you rate your overall experience with the design request process, from submitting the request and communicating with the team to receiving the final output?" (1–5 stars)
1 – The process was difficult or unclear, with significant issues in communication or coordination. · 2 – The process had several challenges that affected the experience. · 3 – The process was generally okay, with some areas that could be improved. · 4 – The process was smooth and easy to navigate, with only minor issues. · 5 – The process was smooth, clear, and easy from request to delivery.

**Design Output** — "How would you rate the overall quality and usefulness of the design output you received?" (1–5 stars)
1 – The output did not meet the intended purpose and required significant improvement. · 2 – The output had several areas that needed improvement. · 3 – The output was generally usable but had some areas that could be improved. · 4 – The output was effective and met most of the intended needs. · 5 – The output was effective, well-executed, and served its intended purpose well.

**Additional Comments (optional)** — "Do you have any feedback or suggestions about the design request process or the output itself? Share what worked well, what could be improved, or anything you'd like the Marketing Design team to know. You can write your comments in English or Filipino."

Thank-you page: "Thank you for your feedback! We really appreciate you taking the time to share your thoughts with us. If you have other design outputs you'd like to share feedback on, you may submit another feedback form." Button: **Submit Another Feedback**.
Feedback Date is recorded automatically on submit.

---

## 10. Build phases & acceptance criteria

> Rule: finish and test one phase before starting the next. Dates are targets (Asia/Manila).

### Phase 0 — Setup (Oct 1–2)
- Guide me through creating: GitHub repo, Supabase project, Vercel project linked to GitHub, Resend account.
- Scaffold Next.js + TypeScript + Tailwind + shadcn/ui; `.env.example`; `PROGRESS.md`; `BACKLOG.md`.
- Draft a short email I can send IT asking for a DNS record so Resend can send from a Stratpoint subdomain (used for login emails and notifications). Until it's verified, use Supabase's built-in email for testing only.
- ✅ Done when: a "Hello Marketing Design Hub" page is live on a Vercel URL.

### Phase 1 — MVP (Oct 2–7) ← **test date: Wed Oct 7**
Scope: §5 tables (except feedback), §6 seed data, login + roles, screens 7.1 #1–4 and 7.2 #1–2, emails **N1** (immediate only) and **N8** (without the feedback button). Accept/Return/Reassign is handled by admins changing the Status/Designer dropdowns.
- ✅ A @stratpoint.com user can sign in (now: sign up, confirm email, sign in with password); a non-Stratpoint email cannot.
- ✅ Requester submits each of the 10 request types, sees the right questions, gets an MDR-26-#### ID and the confirmation page.
- ✅ Requester sees only their own requests in My Design Requests; search and filters work.
- ✅ Admin/Designer sees all requests in the Pipeline; can change Status, Designer and Link to Output inline and in the details window; Date Started auto-fills; changes appear in the activity log.
- ✅ N1 arrives for a new request; N8 arrives when status → Completed.
- ✅ Deployed to Vercel production URL; seed team emails confirmed with me.

### Phase 1.5 — Pilot & fixes (Oct 8–14)
- Real use by the design team plus 2–3 requesters. Fix the issues listed in `BACKLOG.md`. No new features.

### Phase 2 — Full workflow (Oct 15–30)
- Accept/Return (with reason) buttons for reviewers; Accept/Reassign (Full plate / Other concerns + reason) for the assigned designer; admin Reassign (keeps current status).
- Returned view for the requester (7.1 #5); all statuses enforced (Link to Output required for For requester's review and Completed).
- Emails N2, N3 (once), N4, N6, N7.
- ✅ Done when one request can go from submit to Completed using only buttons, with the right email at each step.

### Phase 3 — Feedback & reminders (Nov 2–13)
- Feedback form (§9), Overall Feedback column in both tables, Feedback page, Share Feedback on home + in N8.
- Scheduled jobs (Vercel Cron, 8AM Asia/Manila, weekdays): N1 daily repeat, N3 daily repeat, N9, N10.
- ✅ Done when averages exclude Marketing-team requesters and no email is ever sent twice by mistake.

### Phase 4 — Dashboard & reports (Nov 16–Dec 4)
- Dashboard, Pendings page, Analytics (§7.2 #4–6), CSV export. Turnaround excludes weekends.
- ✅ Done when the monthly report for October can be read entirely from the Analytics page.

### Phase 5 — Admin settings & polish (Dec 7–18)
- Form builder: per request type, add/edit/reorder/hide questions and options, set required and "Output Needed"; edits never break old requests (label snapshots).
- Manage users/roles (including merging duplicate accounts), designers, teams, request types.
- Optional: add Google sign-in (restricted to stratpoint.com) once IT approves; existing accounts link by email.
- See Design SLAs page (editable rich text; content from the team).
- Mobile check, accessibility check, empty states, loading states.

---

## 11. Non-functional requirements
- **Security:** RLS on every table; requesters can read only their own requests and answers; only admins/designers write pipeline fields; server-side domain check on login.
- **Reliability:** daily Supabase backups (on a paid tier) or a weekly CSV export job; error tracking is optional (Vercel logs are enough at first).
- **Performance:** pipeline table usable with 2,000+ requests (server-side pagination/filtering).
- **Cost:** free tiers for MVP/pilot. Expect ~$20–25/month (Supabase Pro) once in daily use; Resend free tier covers ~3,000 emails/month.
- **Note:** free Supabase projects pause after 7 days without activity. Since Oct 26 a GitHub scheduled job (`.github/workflows/keep-supabase-awake.yml`, on `main`, also runnable by hand from the Actions tab) calls staging and production with the public anon key (GitHub secrets `SUPABASE_{STAGING,PROD}_{URL,ANON_KEY}`); since Dec 14 it runs daily and calls `keep_alive()` (`0051_keep_alive.sql`, returns the time, no data), because staging was paused on Dec 8 while the old permission-denied ping was the only traffic. A project that's already paused must be resumed in the Supabase dashboard first. GitHub turns scheduled jobs off after 60 days without commits to the repo.

---

## 12. Open items (ask me when you reach them)
1. Real email addresses for Jerome, Steve, Sofia and Riann.
2. Whether to add Google sign-in later (decided: email + password for now, Oct 16).
3. Sender address for emails (e.g. `designhub@<subdomain>.stratpoint.com`).
4. ~~Final Approver fields~~ — confirmed Oct 14: kept, as a Myself / Other dropdown (see §6.1).
5. Which spec questions are required (see the note under §6).
6. Content for the See Design SLAs page (Phase 5).

---

## 13. Build notes (decisions made during the build)

- **Who uses what.** Marketing members (Admins/Designers) use the app as the pipeline tracker. Everyone else at Stratpoint is a Requester and only files requests, tracks their own requests, and (Phase 3) shares feedback. Requester screens must stay simple: no staff menus, no pipeline jargon.
- **Feedback scope (confirmed Oct 15).** Only the §9 star-rating form after Completed (Phase 3). No in-app revision comments; revisions are coordinated outside the app.
- **`requests.output_needed`** is a stored copy of the ★ answer (or "Others"), written once at submit so the pipeline can search/sort/filter it quickly. It is the one exception to "compute, don't store".
- **General Information** questions (§6.1) are built into the form and saved as columns on `requests`; only per-type specification questions live in `form_questions`.
- **Roles** come from the `team_members` roster, managed in Settings → Members (`save_team_member` / `remove_team_member` database functions). They apply on the person's next page load. `config/team.ts` and `npm run seed:team` were retired on Oct 16.
- **Migrations** live in `supabase/migrations/`. Apply them in order (Supabase SQL Editor or `npx supabase db push`). After a migration, regenerate `src/lib/supabase/database.types.ts`.
- **N1 recipients** = Lead Designers + members with "Gets team emails" ticked (owner decision, Oct 16).
- **Settings → Members was pulled forward from Phase 5** at the owner's request (Oct 16). The rest of Phase 5 (form builder, SLA page, merging accounts) stays in Phase 5.
- **Email link format:** the Confirm signup and Reset Password templates link to `{{ .RedirectTo }}?token_hash=…&type=signup|recovery` (see `docs/supabase-auth-setup.md`), so links work in any browser. `/auth/confirm` sends `recovery` links to `/reset-password` and also accepts the default `?code=` link.
- **Emails are sent after the save** (`after()` from `next/server`) and never undo it. Each send is logged in `notifications_log`. A failed send frees the once-only slot so it can be retried.
- **Two Supabase projects (Oct 16), both in Singapore:**
  - **Production** `ejkmuekrulshkmccjtxb`: Vercel *Production* environment (`main`). Claude MCP server `supabase`.
  - **Staging** `usnjrpnwhqascimtbzqk`: Vercel *Preview* environment (`staging` and feature branches) and local `.env.local`. Claude MCP server `supabase-staging`. Production's local values are in `.env.prod.backup` (gitignored).
  - Every migration is applied to **staging first**, tested there, then to production when `staging` is merged into `main`. Staging's sign-in settings (hook, templates, SMTP, redirect URLs) were set through the Supabase Management API.
- **Speed (Oct 16):** the app's server runs in Vercel's Singapore region (`vercel.json`, `sin1`) next to the database. Sessions are checked locally with `auth.getClaims()` (ES256 keys), the signed-in person's profile and roles load in one query, and `loading.tsx` skeletons show instantly. Keep new pages to one round of parallel queries where possible.
- **Requester edits (Oct 16):** a requester can edit their own request while it is a *New request* with no designer assigned (`update_request()`; the type can't change). Edits show in the activity log. The bottom of the New Design Request form tells requesters this.
- **"Track My Request"** is written in **bold** wherever it appears in text, so people recognise it as a page.
- **Oct 17 rules (owner):** "Rejected" is shown as **Returned** everywhere (database value stays `rejected`). Every Marketing team member (Admin, Lead Designer, Designer) can edit a request's title and General Information, including Date Needed; only Admins and Lead Designers assign designers. **Automatic status:** assigning a designer to a *New request* → *Designer assigned (not yet started)*; removing the designer → *New request*; swapping designers mid-work keeps the status. Every Request Specifications question is required (N/A allowed). People can change their display name; filed requests keep theirs.
- **Oct 18 rules (owner):** staff can edit specification answers (`update_request_specs()`, same checks as submitting; Output Needed follows the starred answer). In progress / For requester's review / For revision / Completed require an assigned designer. **Feedback (§9) was pulled forward from Phase 3**: `feedback` table + `submit_feedback()`, entry points from home (Request ID box + list), the request page and N8; team Feedback page at `/admin/feedback` (averages exclude Marketing-team requesters). N9 reminders and scheduled jobs stay in Phase 3. Pipeline has a tab per Designer / Lead Designer (since Oct 21 everyone opens on All + Open, and each tab shows its open count). Any unsaved form asks before leaving.
- **Phase 2 workflow (built Oct 18, owner decisions):** after the reviewer assigns a designer the status stays *New request* (tag "Waiting for <designer> to accept") until the designer's Accept sets *Designer assigned (not yet started)*; that status can't be picked by hand, and *Returned* only comes from Return (with reason). Ask to reassign clears the designer and returns to *New request* with the reason. For requester's review and Completed need a Link to Output; the designer is locked once Completed. Pipeline dropdowns follow the same rules (choosing a designer = the reviewer's Accept, sends N3). Emails: N2 returned, N3 assigned (once per designer), N4 designer accepted, N6 designer swapped, N7 for requester's review. **Dashboard and Pendings** (Phase 4) were pulled forward; Analytics stays in Phase 4. Charts use Recharts (approved Oct 18), one hue per chart.
- **Oct 20 rules (owner):** a request can be tagged as **associated with a deal** (requester ticks it on the form; Deal Name and Deal Size in whole pesos are then required; staff can edit them in Edit details). *Deal Requests* (`/admin/deals`) lists them with Deal Name / Deal Size columns. *Cancelled* and *Returned* live on *Inactive Requests* (`/admin/inactive`), not in the pipeline. Pipeline tabs show Open work by default with an Open / Completed / All switch. Filters are tick boxes (several values, comma-separated in the URL); tables have rows per page (`?size=`). The request page's back link returns to the list it was opened from (`src/components/data-table/ListMemory.tsx`). Return is only possible before a designer is assigned. For revision also needs a Link to Output. Notification codes (N1, N2…) never appear in the app's text.
- **Oct 21 rules (owner):** New request can't be picked once the designer accepted; Cancelled and Returned requests keep their designer and Link to Output (`0011_closed_requests.sql`). Status, Team and Type filters grey out options with no requests in the current tab/view (`facetsInView()` in `src/lib/requests/list.ts`), on staff lists and My Requests. Deal Requests is read-only in the table (edit on the request page). The deal question is a required Yes / No. The browser tab always reads the app name ("Marketing Creative Hub" since Oct 27) (pages don't set their own titles). **Analytics** (`/admin/analytics`, `src/lib/analytics.ts`) was pulled forward from Phase 4: two tabs (Oct 21): Monthly report (month list or custom range, opens on the current month) and Month on Month (full year, year picker), same reports, month-by-month only on Month on Month, no CSV export; the Monthly report's Designer Productivity counts requests completed in the period (by Date Completed) per type, credited to the designer assigned at completion, with open at month-end and feedback on those completed requests whenever submitted ("4.8 ★ (3 of 5)", Marketing excluded) — Month on Month keeps the older table; deal totals leave out Returned/Cancelled; "Accepted" = reached Designer assigned or later; "Open at the end" = New request, Not started, In progress, For review, For revision (the Pendings categories), from the activity log. Month on Month has "Monthly Pipeline Summary" + rule-based Key insights; both tabs end with an Inactive Requests section. My Requests views: Open / On Hold / Completed / Inactive / All. **N10** (3-day reminder) was pulled forward from Phase 3: `/api/cron/due-reminders`, weekdays 00:00 UTC (8AM Manila) in `vercel.json`, protected by `CRON_SECRET`; once per request and Date Needed, to Jerome (`src/config/links.ts`) + the assigned designer; skipped for On hold, Cancelled, Returned and Completed. **N1 daily repeat** pulled forward Oct 22: same cron run, `sendUnassignedReminders()` + `src/emails/N1Reminder.tsx`; New requests with no designer email Lead Designers + "Gets team emails" + all designers once per day (`N1_REMINDER:<date>`) until assigned, starting at the second weekday 8AM check after waiting starts (filing or the last designer removal / reassign request; `secondCheckDay()`, changed Oct 22: filed Mon 10PM → first reminder Wed 8AM). N3 daily repeat and N9 stay in Phase 3. Later on Oct 21: pipeline views are Open / On Hold / Completed / All (Open excludes On hold); Link to Output must be an http(s) link (`src/lib/links.ts`, `0012_output_link_check.sql`); designers still get the assignment email for On hold requests. Requesters can cancel their own request (reason required) any time before Completed (`cancel_my_request()`, `0013_requester_cancel.sql`); the assigned designer gets the "Design Request Cancelled" email (`src/emails/N11Cancelled.tsx`), nobody if unassigned. Cancelled/Returned requests: only the status can change (details and answers locked in the database).
- **Oct 22 (owner):** appearance is Light (default) / Dark / System per person, chosen under the name menu, saved in `profiles.theme` (`0014_theme.sql`) and the `mdh-theme` cookie (`src/lib/theme/shared.ts`; a `<head>` script applies it before paint; the saved account choice is applied once per browser visit — sessionStorage `mdh-theme-synced`, cleared on sign-out — and saving revalidates the layout, so kept pages can't flip it back). Dark colours: brand `#3b72dc` (text `#8fb3f8`), light tags/notices carry `dark:` variants. Request table rows open the request on click (`rowHref` on `DataTable`), except on the row's own controls. The staff menu can be shrunk to icons (`Sidebar.tsx`, cookie `mdh-sidebar`). Below the `md` width the sidebar and the top bar's page links are hidden; a ☰ button in the top bar (every page) opens a slide-out menu with Home, My Requests and, for the team, the Marketing team menu (`MobileMenu.tsx`, drawn on `document.body` because the header's blur traps fixed children; team items from `StaffMenu.tsx`, shared with the sidebar; owner Oct 24). The back link on My Requests detail remembers the list (`BackToList within="/my-requests"`). Designers see their own pipeline tab right after Unassigned. Sign-up shows a spam/"Not spam" pop-up.
- **Oct 22 rules (owner, later):** In progress / For requester's review / For revision / Completed need the assigned designer's Accept (`0015_require_acceptance.sql`). A New request's first designer comes only from Accept & assign on the request page (table/page Designer dropdowns locked until then; UI rule). When it's someone's turn the request page shows a highlighted action bar. "Project Overview and Objective" is General Information for every type (`requests.project_overview`, required; `0017_project_overview.sql`), right after Request Title; the old per-type question is inactive. Approver Name suggests the requester's last 5 approvers; × hides one until used again (`profiles.hidden_approvers`, `0016`). Left menu: Design Pipeline dropdown (Unassigned + designers with open counts). Designer filter (`?assignee=`) on Pendings and My Requests; Feedback's designer filter greys designers without feedback and drops former ones without any.
- **Taking requests (owner, Oct 22, `0018_designers_take_requests.sql`):** anyone in the Designer list can take a New request with no designer **for themselves** (Take this request button, or their own name in the Designer dropdown); it counts as accepted (status → Designer assigned) and emails the requester (skipped when they filed it) + "Gets team emails". Once a request has a designer, any designer can change it to anyone (status stays; picking yourself = accepted, someone else must Accept); the requester gets the Reassigned email only, and a new designer picked by someone else gets the Assigned email. Only Admins/Lead Designers remove the designer or put someone else on a fresh request (Accept & assign). Return stays with Lead Designers. The activity log notes "Took the request".
- **Oct 22 (owner, later):** the Members option "Gets team emails" is shown as **Copy me on request updates** (column "Copied on updates"; database field stays `gets_team_emails`): New Design Request, New Request Reminder, Assigned and Accepted copies. Feedback rows open the request on click (`LinkRow`, shared with `DataTable`); rating and Team filters hide ratings and teams with no feedback.
- **Super Admin (owner, Oct 22, `0019_super_admin_role.sql` + `0020_super_admin.sql`):** new `super_admin` tag; `is_admin()` = Super Admin or Admin, `is_manager()` (reviewer) = Super Admin or Lead Designer, `can_manage_members()` = Super Admin, Admin or Lead Designer. In the app: `isSuperAdmin`, `isAdmin`, `isManager` (reviewer), `canManageMembers`. The owner's Admin tag became Super Admin (production gets the same at go-live).
- **Oct 22 (owner, last round):** Edit request details also changes Date Needed (the Pipeline section keeps its quick date editor). Team cancellations need a note (`cancel_request()`, `0021_staff_cancel_note.sql`; picking Cancelled in a Status dropdown opens a note pop-up; a plain status change to Cancelled is refused, and reopening clears the note). No email; the requester sees the note; the tag says who cancelled. Shrunk-menu labels show instantly (`MenuTip`). Feedback rating filters list 5 ★ first.
- **Filters (owner, Oct 22, later):** every tick-box filter shows a count beside each option (what you'd get with it ticked: current tab/view, search and the other filters; `facetsInView()` returns counts) and hides options with none instead of greying them (a ticked one stays). Feedback has a "Has comments" chip (`?comments=1`, `toggles` on `DataTableToolbar`). Date ranges (Request date on the lists, Analytics custom range) use one calendar: start date, then end date, then Apply (Oct 23; nothing changes until Apply) (`RangeCalendar`). Analytics' report switch (Monthly report / Month on Month), period or year picker and Jump to share one sticky bar (`PeriodControls`) on a band in the page's own colour (no border) that fades into the page at the bottom; in a narrow space (container queries) the tab names shorten and Jump to becomes a dropdown, a list icon on phones (Oct 23). The shrunk menu sits above page content, including Analytics' pinned Jump to bar (z-[35], below the header's z-40), so its labels aren't covered.
- **Analytics, Oct 23 (owner):** Dashboard Top 5 types count active requests only. Analytics uses the Dashboard's feedback card (`FeedbackSummary`); turnaround per type of request on both tabs (`typeTurnaround`; Month on Month per month with ↑ slower / ↓ faster arrows and a year average); Month on Month shows requests per team / type as stacked monthly bars + tables (`teamMonths`, `typeMonths`; Monthly report keeps the donuts), the designer table as months · Total completed · Avg. turnaround · Feedback, and deals and inactive requests per month with an expandable type breakdown (`MonthBreakdown`). Rule-based insights (`Insights`, hidden until "Show insights"; Month on Month only since Oct 23 — the Monthly report keeps only Key takeaways) for feedback, Requests in vs Completed vs Open, the Monthly Pipeline Summary and designers (designer insights explain slower work types). Every Analytics table uses alternating row colours (`.zebra`; sticky first cells use `bg-inherit`). Month on Month leaves out months before the first request (2026 starts in October); first columns of Analytics tables are sticky (Month / name / type, narrower and wrapping on phones) and monthly charts scroll sideways on phones (Oct 24). Analytics Overview order (Oct 26): Request flow → What stands out → Where active requests stand | Who asked → Feedback card (the whole card opens the Feedback page) → on Month on Month, a "Feedback by month" card right under it with the table shown and `Insights` below it (Oct 26). **Two-row metrics (owner, Oct 24, `src/components/MetricRows.tsx`, Dashboard + Analytics):** All requests (total, Waiting for a designer = New not yet accepted, Accepted, Inactive; % of total) and Accepted work (Open, Completed, On hold, Average turnaround; % of accepted). Dashboard status chart = "Active requests by status" (accepted statuses + on hold, % of accepted) with a Waiting box. **Rates (owner, Oct 24):** Accepted and Inactive are shares of all requests; Completed and Open are shares of Accepted, and Open counts accepted work only (Designer assigned → For revision), with New requests shown as "+N waiting for a designer" (`openAcceptedAtEnd`, `waitingAtEnd`); every rate carries a note on its basis. Dashboard Requests by status order: … Completed, On hold, Returned, Cancelled (last two grey). Tile colours are shared in `src/lib/tones.ts` (Analytics Request flow and, since Oct 24, the Dashboard's top tiles). **Overview redesign (owner's mock-up, Oct 23, `analytics/OverviewParts.tsx`):** Request flow tiles + Inactive, turnaround and feedback cards, "What stands out" (the key takeaways), Where the requests stand (4 groups) and Who asked (moved from Brand Team, which now has Volume · Types · Turnaround on Month on Month; the Monthly report shows Turnaround and Request types side by side). Counts there show their share. The inactive table counts every returned/cancelled request; its description says Deal size adds up only those with a deal. **Hick's Law (owner, Oct 23, Analytics only):** Key takeaways (3 rule-based lines) under Overview; Brand Team shows one view at a time (`SectionViews` in `analytics/Views.tsx`: Volume · Teams · Types · Turnaround · Status, Volume on Month on Month only) with the two monthly charts merged; Requests by status in 4 groups (`StatusGroups`); the Monthly designer per-type columns open on request (`ShowTable`, `ShortOrFull`); the Period list shows the last 6 months. Pop-ups follow the visible screen area on phones/tablets so the keyboard doesn't cover them (`useFitVisibleArea` in `dialog.tsx`).
- **Rename (owner, Oct 27):** the app is **Marketing Creative Hub** (`theme.appName`: top bar, home, sign-in pages, browser tab, email layout). Sender `Marketing Creative Hub <marketingcreativehub@ejoo.site>` (`EMAIL_FROM` in Vercel Preview + Production and `.env.local`; `SpamNotice.tsx`). Vercel project renamed `marketing-creative-hub`: production `marketing-creative-hub.vercel.app` (the old `marketing-design-hub.vercel.app` still serves the app; make it redirect at go-live), staging `marketing-creative-hub-git-staging-strat-marketing.vercel.app`. Wording kept: "Marketing Design Pipeline", the feedback form title and `MDR-` IDs. The team is called **Marketing Brand Team** (owner, Oct 27: final-output email, feedback form comments question, request-submitted page; the dynamic social media option "First cut of full video production (for Brand team)", migration 0022). Supabase sign-in sender, subjects, templates and Site URL are changed by the owner in both projects (`docs/supabase-auth-setup.md`).
- **Requester FAQs (owner, Oct 28, `0023_faqs.sql`):** a Frequently Asked Questions section at the bottom of the home page (native `<details>`, visible FAQs in `position` order). Edited in **Settings → Requester FAQs** (`/admin/settings/faqs`; Settings now has tabs, `SettingsTabs.tsx`) by Super Admins and Lead Designers only (owner, Oct 28: `is_manager()` in RLS, `user.isManager` in the app; Admins don't see the tab; everyone signed in reads visible ones). Reorder by dragging the grip (pointer events on `window`, no library; arrow keys on a focused grip). Answers are saved as plain text with codes: **bold**, *italic*, __underline__, [text](https://… or mailto:…), "- " bullets, blank-line paragraphs (`src/lib/faq-format.ts`, shown by `src/components/FaqAnswer.tsx`). They're edited in a what-you-see editor with a toolbar (owner, Oct 28: `FaqAnswerEditor.tsx`, browser editing commands, no library; paperclip = link; pastes are cleaned to the same codes, so no HTML is ever saved). Concerns go to the assigned designer or Jerome Casupanan (owner). Home card: "Tell the Brand team what you need."
- **Admin limits (owner, Nov 20, `0043_admins_no_status.sql`):** Admins with no Designer, Lead Designer or Super Admin tag (`is_admin_only()` in SQL, `adminOnly()` in `src/lib/statuses.ts`) can't change the status at all, On hold and Cancel included (`cancel_request()` refuses them too); the status dropdown is disabled for them. Designers keep more say in Creative Hub than Admins. Earlier rule below.
- **Admin limits (owner, Oct 30, `0025_admin_status_limits.sql`):** an Admin with no Designer, Lead Designer or Super Admin tag (`holdOrCancelOnly()` in `src/lib/statuses.ts`) can only change the status to On hold or Cancelled (the Cancel note pop-up), and can't change the designer. A separate trigger `requests_admin_limits` enforces it (skipped for `app.workflow` functions); `updateRequest()` and the dropdowns follow. Details and Link to Output stay editable.
- **Copy me, two boxes (owner, Oct 30, `0026_copy_me_two_boxes.sql`):** `gets_team_emails` became `copy_lead_emails` (N1, New Request Reminder, N10; forced off for Lead Designers in `save_team_member` and hidden in the form) plus new `copy_requester_emails` (N4, N6). N3 goes to the assigned designer only. N10 goes to all Lead Designers + `copy_lead_emails` + the assigned designer (`DUE_REMINDER_LEAD_EMAIL` removed). Both started unticked.
- **Completed Requests (owner, Oct 30, `/admin/completed`):** menu item after Pendings; `scope: "completed"` in `listRequests()`. One summary box, Total completed · % of accepted, computed like the Dashboard tile (this year's requests; `ACCEPTED_STATUSES` in `src/lib/statuses.ts` is shared). Filters: Team, Type, Request date, Designer (no Status, no Show switch). The pipeline's Show switch is Open / On Hold / All (`ViewSwitch list=…`: Deal Requests and My Requests keep Completed); `/admin/pipeline?view=completed` redirects here with its other filters.
- **Auto sign-out (owner, Oct 28, `src/lib/idle.ts`):** requesters are signed out after 2 hours with no activity and when the browser closes; anyone with a team tag (`is_staff()`) after 5 hours, and closing the browser keeps them signed in. No laptop-sleep rule. Activity = page loads (not prefetches), clicks, typing, scrolling, in any tab (`mdh-active` cookie, ms). Browser closed = `mdh-active` present but the session cookie `mdh-open` missing (Chrome's "Continue where you left off" can keep it; the 2-hour rule still applies). The middleware checks on every page load (one `is_staff` call only when the answer depends on it) and redirects to `/login?reason=idle&next=…`; `IdleSignOut.tsx` (in `AppHeader`) shows "Still there?" 5 minutes before, then POSTs `/auth/signout` and opens the sign-in page, which returns to the same page.
- **Privacy clean-up (owner, Oct 28, `0024_anonymize_old_data.sql`):** `anonymize_old_data()` runs monthly (pg_cron, 1st at 18:00 UTC). Requests closed (Completed / Cancelled / Returned) with no change for 5 years (`updated_at`) get placeholders: requester "Former requester #<6 hex of md5(requester_id)>" + `former-requester-…@example.invalid`, approver "Former approver" (or the requester's tag if they approved it), designer → the inactive "Former designer" row (that request only); activity log `actor_id` → null with `actor_label` "Former requester" / "Former team member"; email log recipients emptied; text answers, "Other:" text, Project Overview, feedback comments, reasons and log notes → "Removed after 5 years"; `anonymized_at` set. Title, ratings, dates, type, team, status and Request ID stay. Accounts with no sign-in for 5 years are deleted unless on the Marketing team list or they still have a request not yet anonymized (their requests and feedback stay with `requester_id` null). On their own anonymized request the requester sees their current name (`withOwnDetails()`). The run turns off the request triggers until it ends (same transaction). Can't be undone.
- **Email design (Oct 18):** logo + app name title, centred text, status tag (hex colours in `src/lib/statuses.ts`). Email images (logo, hub icon) load from the live app's `public/brand/` (`https://marketing-support-hub.vercel.app/brand/…`, owner Nov 14; was each Supabase project's `brand` bucket), so they ship with each release; bump `?v=` when an image changes. Supabase's own emails use `docs/emails/*.html`.
- **Test emails (Oct 18):** while `EMAIL_TEST_MODE=true`, every app email goes to the app's creator, `erylljanna.ong@stratpoint.com` (`EMAIL_TEST_RECIPIENT` locally and in Vercel Preview + Production). Since go-live (Oct 30) Production has `EMAIL_TEST_MODE=false` (real recipients); Preview and local keep `true`. Any value other than `false` means test mode.
- **Links to Output (owner, Nov 4, `0027_output_links.sql`):** `link_to_output` (Link 1) plus `link_to_output_2/3` and optional names `link_label_1/2/3` (max 60; blank → "Open link" when it's the only link, else "Link N", `outputLinks()` in `src/lib/links.ts`). `updateRequest()` packs filled links upward and, with 2+ links, requires a name on each (app rule, Nov 4); the database requires any one of the three for review / revision / Completed, checks https on all three (`requests_check_link`) and logs `link_to_output_2/3`. UI: `LinkEditor` (one pop-up for all three, `compact` in tables; `notStarted` hides the pencil until `date_started` is set, matching the `requests_links_need_work` trigger, owner Nov 13), `OutputLinksCell` / `OutputLinkList`; emails use `OutputLinksValue`.
- **Member names (owner, Nov 6, `0030_sync_member_names.sql`):** `team_members.full_name` follows `profiles.full_name` (the account name wins; option B, `0031`/`0032`): `save_team_member` uses the account name when there is one (the form locks it), `handle_new_user` prefers the sign-up name over the Members name, and the `profiles_sync_member_name` trigger (on profile insert and name change) updates the Members row. `designer_display_name` is separate.
- **Feedback email (owner, Nov 6, N12):** `notifyFeedback()` after `submitFeedback()`; to Lead Designers + `copy_lead_emails` + the assigned designer; Marketing-team feedback included with a not-in-averages note. Footer F-DESIGN.
- **Several designers (owner, Nov 12, `0033_multiple_designers.sql`):** a request has any number of designers, all equal, in `request_designers` (request_id, designer_id, response pending/accepted, responded_at, added_at, added_by; RLS: staff and the request's requester read, no direct writes). Only `set_request_designers()` (Super Admins / Lead Designers; the whole list at once, adding yourself = accepted), `add_me_as_designer()` (Take this request on a New request with none; "Add me as a designer" once it has one, not Completed / Cancelled / Returned; accepted, no emails) and `designer_respond()` (acts on your own pending row; Ask to reassign removes only you) change them; each calls `sync_request_designers()` (not callable by users), which keeps `requests.designer_ids` (everyone, in order added), `assigned_designer_id` / `designer_response` / `designer_responded_at` as a summary (first accepted designer, else first added; accepted if anyone accepted) and moves the status (none left → New request; first acceptance → Designer assigned). The request guard refuses any other change to these columns (`app.designer_sync`) and stops a designer who hasn't accepted from changing the status or links (also in `cancel_request`). Emails: N3 per designer added by someone else; N4 once per request (`accepted_notice_at`); N6 only when the whole team was replaced (`designer_change_pending`), sent when the first new designer accepts, naming them; N10 / N11 / N12 to every designer. Lists use `designer_ids` (tabs, counts, `?designer=` / `?assignee=` match any). Analytics credits every accepted designer in full; team totals count each request once. Embedding `designers` straight from `requests` is now ambiguous in PostgREST (two relationships): embed `request_designers(…, designer:designers(…))` instead. Apply 0033 to production together with this code (the old code's `designer:designers(…)` embeds fail once the table exists).
- **Marketing Support Hub (owner, Nov 13):** `theme.suiteName` = "Marketing Support Hub" (browser tab, `AuthShell`, `SpamNotice`, email sender `EMAIL_FROM`); `theme.appName` = "Creative Hub" (top bar, requester home). Emails (Nov 14): blue top strip, small "Marketing Support Hub › Creative Hub" trail, then the hub icon (`public/brand/creative-hub.png`) + "Creative Hub" as the title; `FOOTERS` end with the hub name in bold; footer "Marketing Support Hub · Creative Hub | Stratpoint Technologies". Sign-in, sign-up confirm and password reset go to `/hubs` (hub chooser: Creative Hub → `/`; beside it a generic "Something new is on the way · Coming soon" card with no hub name, Nov 14) unless there's a `next` page; all other paths are unchanged so old links work. Top bar: "Marketing Support Hub" (→ `/hubs`) › "Creative Hub" (→ `/`).
- **On hold reminder (owner, Nov 24, `0046_on_hold_nudge.sql`, N13):** `requests.on_hold_since` / `on_hold_from` / `on_hold_checked_at` kept by the `requests_track_on_hold` trigger. `sendOnHoldReminders()` in the daily cron emails the request's designers + Lead Designers (no copies, not the requester) when 30 days have passed since the latest of going On hold, Keep on hold or the last N13 (`N13_ON_HOLD:<date>`). `OnHoldBar` on the staff request page: Keep on hold (`keep_on_hold()`), Resume (`resume_request()`: back to `on_hold_from` under `app.workflow`, so Designer assigned is allowed; no email), Cancel (`CancelDialog`). Same people who can change the status.
- **Reports and archive (owner, Nov 24, `0047_reports_archive.sql`):** Analytics' Download report (`/admin/analytics/download?tab=mom&year=` or `?from=&to=`, team only) returns the summary CSV (`reportCsv()` in `src/lib/reports.ts`, built from `loadAnalytics`; no names). Archiving works per calendar year (Manila): `archive_status(year)` is ready when every request filed that year is Completed/Cancelled/Returned and the last closed 2+ years ago; Hub settings → Archive (`/admin/settings/archive`, Super Admins and Lead Designers; `HubSettingsTabs`) — `/admin/settings/archive/download?year=` returns the anonymized pipeline CSV (labels per person, no specs/overview/history) and records `archive_exports`; `archiveYear()` (Super Admin) saves `serializeAnalytics()` of the year's Month on Month into `archived_years` and calls `archive_year()` (needs the same person's export in the last 24h and the typed count; deletes cascade to answers, log, feedback, designers, email log). Analytics: archived years show their saved report on Month on Month; their months/custom ranges show a note.
- **Review rounds and First Draft Deadline (owner, Nov 26, `0048_review_stages.sql` + `0049_first_draft_and_rounds.sql`):** statuses For review – 1st draft (`for_review`) → For revision → For review – V2 → For revision → For review – V3 → Completed. `requests.review_round` (latest round, 0–3) and `first_draft_at` (first 1st draft) are set only by the `requests_review_rounds` trigger: rounds can't be skipped, going back a round is for Super Admins / Lead Designers (`is_manager()`) and, since Nov 27 (`0050_designers_correct_rounds.sql`), the request's accepted designers (`canCorrectRound` on `StatusSelect`), and after V3 only Completed, On hold or Cancelled (In progress / For revision refused; `app.workflow` functions such as Resume are exempt). App side: `REVIEW_STATUSES`, `OPEN_WORK_STATUSES`, `PENDING_TABS[].statuses` (For Review tab = all three), `reviewLock()` in `src/lib/statuses.ts`; N7 once per round (`N7_FOR_REVIEW`, `_V2`, `_V3`). `requests.first_draft_due` = **First Draft Deadline**, required on the form (`clean_request_payload`: not in the past, on or before the Final Deadline; staff spec edits pass `require_first_draft=false`; older requests have none). `date_needed` is labelled **Final Deadline** everywhere (keeps the SLA link). Turnaround (`src/lib/turnaround.ts`): to 1st draft = working days request → `first_draft_at`; to completed as before; on time = Completed by the Final Deadline; `turnaroundRow` (Dashboard and Analytics) shows to 1st draft, to completed, Average review rounds (owner, Dec 1, replaced "1st draft on time", which stays in the report download) and Final Deadline met. Analytics' **Turnaround and Reviews** section (`ReviewSection.tsx`): for requests completed in the period that went through review, 1st draft → completed, waiting on the requester (review rounds) vs with the designer (For revision / In progress after the 1st draft), in fractional working days (`workingTime`), and rounds per request. Archived reports saved earlier get empty values (`EMPTY_TURNAROUND`).
- **Creative Brief form (owner, Dec 14, `0052_creative_brief_form.sql`, Release 1 of 3):** the form follows the Brand & Creatives Creative Brief: Requester and Approval → Request Overview (Title, Project Overview and Background, general `overview` questions, deal) → Type → Request Specifications → Audience and Message → Common Creative Inputs → Timeline (estimated tier, deadlines, RUSH, Fixed external date) → Requester Acknowledgement (required tick, `requests.acknowledged_at`). General questions live in `form_questions` with no type and a `section` (overview / audience / timeline / common); the per-type Target Audience, Copy, Mandatory graphics, Design pegs and Other important information are inactive (old answers stay, and staff spec edits only replace answers to active questions). Every question is required (N/A allowed); staff spec edits pass `staff_specs` (nothing required, RUSH not re-checked); submit/update strip it. `loadFormQuestions()` / `loadTierData()` in `src/lib/requests/form-data.ts`. **Tiers:** `tiers` (5 rows: days, revision rounds, WIP points) and `tier_mapping` (type + Output Needed option → tier; option '' = the type's default for "Other" answers), edited in Hub settings → Tiers (`/admin/settings/tiers`; everyone on the team sees it, Designers / Lead Designers / Super Admins edit, `can_edit_tiers()`); Hub settings is in every team member's menu (FAQs and Archive stay managers-only). `estimate_tier()` / `is_rush_for()` (and `src/lib/tiers.ts` in the browser) set `requests.tier` and `is_rush`: RUSH when either deadline is fewer working days away than the tier's turnaround; then `bu_head_name` / `bu_head_email` are required (recorded only; anonymized after 5 years), except when the Business Unit is Marketing (`teams.is_marketing`, `0053`): still RUSH with a short note, no BU Head. "Before you submit" Definition of Ready panel (`ReadyChecklist`). `date_needed` is labelled **Final Delivery Deadline** everywhere ("Final Delivery" in table headers).
- **Request form settings and Access (owner, Dec 15, `0054_form_builder_access.sql` + `0055_na_help_text.sql`, Release 1.5):** Hub settings → Request form (`/admin/settings/form`, `FormEditor`, `QuestionDialog`, `PreviewDialog`, `TypesDialog`, actions in `form/actions.ts`) edits `form_questions` and `request_types` directly under RLS; changes are live on save. New `field_type` values `email` and `number` (`min_value` / `max_value`), and `allow_na`: the requester ticks "Not applicable" (`DynamicQuestion`), saved as "N/A" (`NOT_APPLICABLE`, `isNotApplicable()` in `schema.ts`; `clean_request_payload` accepts it only when `allow_na`). Staff spec edits skip option and min/max checks. The `form_questions_guard` trigger refuses deleting answered questions, changing an answered question's type or type of request, empty or duplicate options, and clears fields that don't apply; `form_questions_move_tiers` moves a `tier_mapping` row when an Output Needed option is renamed in place; `request_types_default_tier` gives a new type Tier 3. Types are hidden, never deleted. **Settings → Access** (`/settings/access`): `setting_access` (user_id, area: `request_form` / `tiers` / `faqs` / `announcements`) replaces `announcement_posters`; `has_setting_access(area)` = Super Admin, or ticked and still on the team; `can_post_announcements()` / `can_edit_tiers()` call it, and the FAQ, form question and type policies use it. App: `canEditForm`, `canEditTiers`, `canEditFaqs`, `canPostAnnouncements` on `CurrentUser` (`src/lib/access.ts` lists the areas). Members managers see the table; only Super Admins tick. Workflow permissions and Archive stay role-based. Email answers are cleared by `anonymize_old_data()` after 5 years.
- **Fixed fields (owner, Dec 15, `0056_fixed_fields.sql` + `0057_fixed_fields_grants.sql`):** the form's built-in fields have editable wording in `form_fixed_fields` (key, section, label, help_text, options = wording by saved value); editors may update only label / help_text / options (column grants; the `form_fixed_fields_guard` trigger refuses adding or removing option values). `src/lib/requests/fixed-fields.ts` holds the keys, defaults (`toFixedFields()`) and what each is for; `loadFixedFields()` feeds `NewRequestForm` (`fixed` prop). Help text uses the FAQ codes (`FaqInlineText`; the acknowledgement uses `FaqAnswer numbered`). Labels elsewhere in the app (request page, emails, tables) keep their own wording. Business units (`teams`) are edited in the Business Unit field's pop-up by the people with Request form access (hidden, never deleted; `is_marketing` tick).
- **Tiers in the workflow, V4, RUSH tag, WIP, On hold reason (owner, Dec 14, `0058_review_v4.sql` + `0059_tier_rounds_on_hold.sql`, Release 2 part A):** the request's designers and Super Admins / Lead Designers confirm or change `requests.tier` on Accept & assign (tier saved first), Take, Accept and the request page's Tier row (`TierPicker.tsx`: `useTierChoice`, `TierPicker`, `TierEditor`; action `setRequestTier`; `set_request_tier()` logs `tier` and `rush`). A tier change re-checks the deadlines from today (`isRush`): RUSH whose deadlines now fit asks Keep / Remove RUSH, a non-RUSH request that no longer fits asks Tag as RUSH / Leave as is; no approval needed after acceptance. **V4:** `for_review_v4`; the last review round = 1 + the tier's revision rounds (`last_review_round()` in SQL, `lastReviewRound()` in `statuses.ts`; no tier = V3); `requests_review_rounds` refuses rounds past it and In progress / For revision after it; `StatusSelect lastRound` hides later rounds; N7 has a V4 copy; analytics `finishedAt` has four entries (older archived reports three). **RUSH tag** (`RushTag.tsx`) beside the Request ID in `PipelineTable` (all staff lists) and on the request page; Rush chip on Pipeline and Pendings (`ListParams.rush`, `facetsInView().rush`). **WIP points** (`wipPoints()` in `src/lib/tiers.ts`): tier points (no tier = 1) over open work per designer on it, including requests they were assigned but haven't accepted yet (New request with designers → For revision; owner, Dec 15); pipeline tabs (with a note under the page title) and Accept & assign. The requester's My Requests list shows the On hold reason under the tag (Dec 15). **On hold** only through `put_on_hold()` (reason 1–1000; the `requests_on_hold_note` trigger refuses other signed-in changes to On hold and clears `requests.on_hold_reason` on leaving it); `OnHoldDialog` from the Status dropdown; the reason shows in `OnHoldBar` and in an amber box on the requester's page; the log entry `on_hold_reason` carries it; `anonymize_old_data()` clears it after 5 years.
- **RUSH on the request page (owner, Dec 15, `0060_tier_on_completed.sql`):** the Tier row's **Change tier or RUSH** button (`TierEditor`) sets the tier and a direct RUSH / Not rush choice (the deadlines check is a hint while the Final Delivery Deadline is ahead); `set_request_tier()` also works on Completed requests so past requests can be tagged (Cancelled and Returned stay locked).
- **Marketing Lead, RUSH approvals, proposed dates (owner, Dec 14, `0061_marketing_lead_role.sql` + `0062_rush_approval_dates.sql`, Release 2 part B):** new `marketing_lead` tag (only Super Admins give or remove it, `save_team_member`); counts in `is_staff()` and, without a Designer / Lead Designer / Super Admin tag, in `is_admin_only()` (no status or designer changes; app: `isMarketingLead`, `adminOnly()` checks it, page viewers pass it). **RUSH approval:** `requests.rush_status` (pending / approved / declined) + `rush_decided_by/_at`, `rush_decline_reason`, kept by the `requests_rush_rules` trigger (insert: pending when RUSH and the Business Unit isn't Marketing; a requester edit that makes it RUSH asks again; cleared when no longer RUSH, Marketing or closed; clients can't change these columns). `request_designers_rush_wait` refuses designers while pending. `decide_rush()` (Marketing Leads; decline needs a reason, sets `is_rush` false). Page **Rush Approvals** (`/admin/rush-approvals`, Marketing Leads decide, Super Admins see it; menu item with the pending count) and the request page's red bar (`RushDecisionButtons`). Emails: N14 to Marketing Leads on submit / requester edit (`notifyRushApproval`) and every weekday 8AM while pending (`sendRushApprovalReminders`); N15 to Lead Designers + copies on the decision; N16 to the requester when declined. The N1 daily reminder skips requests waiting for approval. **Proposed dates:** `proposed_first_draft_due`, `proposed_date_needed`, `proposed_by/_at`, `proposed_note`; `propose_dates()` (Super Admins / Lead Designers, New request or Designer assigned, not while RUSH approval is pending); `accept_proposed_dates()` (the requester; dates become the deadlines); not accepting = `cancel_my_request()` with a filled-in reason. The trigger refuses In progress and later while a proposal is open and clears it when the request closes. UI: `DatesProposal.tsx` (`ProposeDatesButton`: "Dates not feasible" in the review bar and in the Pipeline card; `DatesPanel`: waiting / declined bars), requester `ProposedDatesBox` (Accept new dates / Cancel request, coordinate with `datesContact` in `src/config/links.ts`). Emails: N17 to the requester per proposal and every weekday 8AM until they answer (`sendDatesFollowUps`); N18 to the request's designers + Lead Designers when they accept. Pipeline status notes show both waits.
- **Turnaround from settled dates, waiting time, emails in the log (owner, Dec 15, `0063_dates_settled.sql`, Release 2 part C):** `requests.dates_settled_at` is kept only by the `requests_zz_dates_settled` trigger (runs after the other before-triggers): set the first time the request is accepted work (Designer assigned or later, or On hold from there) with no proposed dates open, and moved to now when the requester accepts proposed dates on accepted work; existing requests were filled from the first accepted status in the activity log (else the first designer acceptance). `turnaroundStart()` / `daysToComplete()` in `src/lib/turnaround.ts` (falls back to `created_at`) drive turnaround to 1st draft, to completed, per type and per designer (Dashboard, Analytics, report). **Waiting time** (`avgWaiting` / `waited` in `DeadlineStats`, `waitEnd()`): fractional working days from filing to the dates being settled, or to Returned / Cancelled (`updated_at`, closed requests are locked) for requests never settled; counted in the period the wait ended; first tile of the Turnaround row (`MetricRows` takes 5 tiles), a column in the by-month review table and in the report CSV. The team's request page shows "Dates settled" and merges every sent automated email into the Activity Log (`loadEmailLog()` in `src/lib/email/log.ts`, service role since `notifications_log` has no read policies; names from `emailName()` in `log-names.ts`, test sends left out; recipients by account name, first 3 + "and N more").
- **Revision requests, Approve final output, auto-closure (owner, Dec 14, `0064_revisions_approval.sql`, Release 3):** `revision_requests` (round = the review round it answers, body 1–5000, status open / in_progress / resolved, `on_behalf`, created/started/resolved by + at, `resolved_note`; one unresolved per request; RLS: staff and the request's requester read; writes only through functions). `request_revision()` (the requester, or `is_request_team()` = accepted designer / Super Admin / Lead Designer on their behalf; only in a review status with rounds left, `last_review_round()`) moves the request to For revision; `update_revision()` (creator or requester, while open); `start_revision()` (team, "Work in progress"); `resolve_revision()` (team, optional note, request must be For revision) moves it to `review_stage_status(round + 1)`. Leaving For revision for a review round or Completed any other way resolves the open one (`requests_close_revisions`). `approve_final_output()` (requester, review status) → Completed. `requests.review_since` (trigger `requests_track_review`) = start of the current review round; `sendReviewFollowUps()` in the daily cron: N20 reminder after 2 working days (`N20_REVIEW_1:<review_since>`), the final one 2 working days after the first went out (`N20_REVIEW_2:…`), then `auto_complete_review()` (service role only; log `auto_completed` by "System") + N21 2 working days after that; each step waits for the previous email, requester only. Emails: N19 Revisions Requested to the request's designers; N7 now has the designer's note, rounds left, an "Approve or Request Revisions" button and the auto-close notice. UI: `RevisionsBox.tsx` on both request pages (shown once `review_round > 0`), actions in `src/lib/requests/revision-actions.ts`, loader `src/lib/requests/revisions.ts` (requesters see team members as "The design team"). `anonymize_old_data()` also clears revision texts, `rush_decline_reason` and `proposed_note`.
- **Rush Approvals follow-ups (owner, Dec 16):** the form's Requester and Approval and Timeline cards are `overflow-visible` so suggestion lists aren't clipped (`Card` has `overflow-hidden`). BU Head Name uses `ApproverNameInput` (`heading`, `inputClassName` props) with `recentBuHeads()` (last 5 distinct BU Heads on the requester's own requests, placeholders skipped, same `hidden_approvers` list). Marketing Leads get Rush Approvals in the top bar (`RushNavLink.tsx`, pending count; `NavLink except` keeps Design Pipeline unhighlighted there). Rush Approvals: View full request button per waiting card, Recent decisions rows are `LinkRow`s.
- **Social Media Planner, step 1 (owner, Dec 16, `0065_social_planner.sql`):** `/planner` in the Marketing Support Hub (own layout with `SuiteHeader`; `isStaff` only, others go to `/hubs`; hub card for staff, the "Coming soon" card for everyone else). `social_posts` (title, `status` idea / planned / published, `publish_date` + `publish_time` — ideas have no date, enforced by a check — `fields` jsonb keyed by field key, `position` for the ideas list, `design_request_id` for step 2; `social_posts_touch` sets created/updated by + at; RLS: `is_staff()` for everything) and `social_fields` (key, label, help, `field_type` text / long_text / url / suggest / select / multi_select, options, required, order, active; staff read; seeded with Campaign, Sub-campaign, Asset Type, Platforms, Link to SocMed Copy, Type of Content Promoted, Content Link, Notes). Required fields apply only once a post has a date; values of removed fields are kept. `suggest` fields offer values used on earlier posts (`<datalist>`). UI: `PlannerBoard.tsx` (Month / Week via `?view=&date=`, Mon–Sun, weekends shaded, native drag and drop with an optimistic move, Ideas panel with quick add), `PostDialog.tsx`, actions `savePost` / `movePost` / `deletePost`; helpers in `src/lib/planner.ts`. Plan: step 2 link to Creative Hub requests (File Design Request pre-fills the form; design status + output links on the post), step 3 field editor + managed lists (Settings → Access area), step 4 reports. Started fresh (no import from the Sheet, owner).
- **Social Media Planner, round 2 (owner, Dec 16, `0066_planner_round2.sql`):** owner decisions: **one design request per post** (unique `design_request_id`), blocked dates **shade + warn**, the **whole Marketing team** edits planner settings (RLS `is_staff()`; no Access area). Status `placeholder` (date/time not final). `content_finalized` (needed for File Design Request), `published_links` (≤10). `social_post_activity` written by `social_posts_log` (added_idea, added, plotted, rescheduled, moved_to_ideas, status, content_done, request_linked/unlinked, links) and `requests_social_activity` (design_status on review / completed / cancelled / returned of the linked request). `social_dates` (title, holiday/awareness, month, day, on_calendar + optional release_time, blocked, note; yearly). `social_fields.option_colors` (select fields; Campaign = `COLOR_FIELD`, converted to a dropdown) and the `social_fields_guard` trigger (key fixed, options needed for dropdown/choices). Pages: `/planner` (Calendar; week `?time=1` By time grid, `filed=` banner), `/planner/reports`, `/planner/settings` (`?tab=dates`), tabs in `planner/layout.tsx`. File Design Request → `/requests/new?post=<id>` (staff only; title, overview, social media type static/dynamic from Asset Type, Final Delivery Deadline one working day before publishing) and `submitRequest(values, socialPostId)` links it and returns to the planner. Platform badges in `src/components/planner/PlatformIcon.tsx` (drawn, no package). Loaders in `src/lib/planner-data.ts`. Times always show as 12-hour (`timeText`); the time box in the form follows the computer's setting. The hub page shows the planner card to staff and "Coming soon" to everyone.
- **Social Media Planner, round 3 (owner, Dec 16, `0067_planner_round3.sql`):** status `scheduled` (planned → scheduled → published; on the calendar the Published tick is enabled only once Scheduled, `setQuickStatus`; the post form still allows any status). `design_template` + `design_links` (Use template instead of a request; a template clears the request). `social_posts_touch` keeps `content_finalized` true while a request is linked; linking (`lookupRequest`) and unlinking are staged in the form and saved with Save. `social_date_categories` (name, colour; Holiday / Awareness day / Birthday seeded) replace `social_dates.kind` (`category_id`). `social_month_themes` (month `YYYY-MM`, theme; the box under the toolbar saves on blur). `notification_subscriptions` (user_id, topic — `planner_reminders` for now; extend the check for new topics) edited in Planner Settings → Email reminders; `sendPlannerReminders()` in the daily cron (one digest per weekday, key `PLANNER_REMINDER:<date>`, `requestId: null`; `notifications_log_once_only_general` dedupes once-only emails with no request) lists posts in the next 3 days still Planned or Placeholder. `EmailLayout hub` prop names another space (no Creative Hub icon). Calendar: By time places posts by minute (`lanes()` for overlaps, drop snaps to 5 min), `MonthPicker` popover, `Reminders` panel (this week / next week / needs attention in 5 days: not scheduled or no design), leave-without-saving confirm in `PostDialog`. Settings options: `useDragOrder`, Sort A–Z, `ColorPick` popover.
- **Social Media Planner, round 4 (owner, Dec 16, `0068_planner_round4.sql`):** `social_posts.template_status` (not_started / for_review / ready; set to not_started on Use template; logged as `template_status`). `social_fields.allow_other` ("Other: ___", saved with `OTHER_PREFIX`), `depends_on` (key of another dropdown) + `option_parents` (option → parent option; none = any) — `optionsFor()` filters, the post form clears answers that no longer fit, `savePost` checks them; `social_fields_guard` keeps both to dropdown / choices and refuses other parents. `social_dates.blocked` now means **greyed out only** (owner: posts can still be added; no confirm). The planner tab bar is sticky (`top-14`), the theme is a textarea, By time tiles are 30 minutes tall and ignore the pointer while dragging. The planner reminder only emails when a post is within 3 days (no posts in that window = no email).
- **Social Media Planner, round 5 (owner, Dec 16, no migration):** `TILE_FIELDS` (campaign, asset_type = "Artwork Type", platforms) keep their label, response type and visibility (`isTileField`, enforced in `saveField` and the editor); their options stay editable. Owner kept Campaign / Sub-campaign (no Category fields); on staging the owner's tagging table was set up as Campaign options + Sub-campaign connected options + Industry (dropdown) / Service / Initiative (choices), all with Other. `PostDialog`: outside click / Escape always asks (`onPointerDownOutside`, `onEscapeKeyDown`), Save disabled until `dirty`. Calendar filters (`FilterMenu`; status / campaign / platform / artwork, `localStorage` `planner-filters`), Artwork Type on month tiles, the theme textarea sizes to its lines and folds after 2, "Add an idea" opens the post form with no date. Connected-field options are edited grouped by parent option. **Go-live:** planner settings live in data (`social_fields`, `social_date_categories`, `social_dates`): copy staging's rows to production after the migrations.
- **Planner: Not applicable, option descriptions, renames (owner, Dec 16, `0069_planner_na_option_help.sql`):** `social_fields.allow_na` (post form "Not applicable" tick, saved as `NOT_APPLICABLE` "N/A", counts as an answer; connected checks skip it) and `option_help` (option → description, shown under the field when picked). `saveField` takes `renames` (old → new, tracked by the editor's `orig`) and `carryRenames()` updates connected fields' `option_parents` and existing posts' answers. Connected options drag within groups (one `useDragOrder` list across nested `ol`s).
- **Planner holidays, round 2 (owner, Dec 16, `0070_planner_date_rules.sql`):** `social_dates.rule` (`date` = month + day; `nth_weekday` = `nth` 1–4 or -1 last + `weekday` 0 = Sunday + month), `year` (one-off; null = every year), `blocked` (greys out the day) on by default, `on_calendar` = the "Prepare a post" entry; release time is no longer used. `dateMatches()` / `datesOn()` / `dateRuleText()` in `src/lib/planner.ts`. Calendar: empty-space click opens a small menu (New post / Mark as holiday → `DateDialog` with `preset`, one year by default); filters show counts and hide empty options (`facet()`); ‹ › in the Monday / Sunday headers; the theme folds with an explicit max height (the Textarea uses `field-sizing: content`, which ignores `rows`).
- **Planner round 6 (owner, Dec 16, `0071_planner_delete_fields.sql`):** `deleteField()` deletes a field only when no post has an answer, it isn't a tile field and nothing depends on it (otherwise hide). Holiday labels always show on the calendar ("Prepare a post" only when `on_calendar`) and open `DateDialog` to edit; Settings lists only yearly dates (`year` null). By time tiles use `chip(p, false, true)` (one line) and also accept drops (`minuteIn()` against the day column). The calendar toolbar is sticky at `top-[113px]` under the planner tabs.
- **Planner events (owner, Dec 16, `0072_planner_events.sql`):** events live in `social_dates` with `event_type` (live / online / hybrid), no `category_id` and `blocked` false (check `social_dates_event_or_category`). `DateDialog kind="event"` (type of event, Prepare a post on by default, no category / grey out); `dateColor()` / `EVENT_COLOR` for the calendar label (calendar-check icon + type). Added from the calendar's empty-space menu; edited by clicking them; not listed in Settings.
- **Planner zoom and 30-minute rows (owner, Dec 16):** By time uses `HOUR_PX = 112` (30-minute rows with half-hour labels; compact tiles show time then title). The calendar box has CSS `zoom` (`ZOOMS` 0.5–1.3, `localStorage` `planner-zoom`); `minuteIn()` / `minuteAt()` divide by the zoom so drops and clicks land on the right time.
- **Planner event details (owner, Dec 16, `0073_planner_event_details.sql`):** `social_dates.start_time` / `end_time` (end ≥ start) / `location` (≤200) for events; events are always one date (`rule` date + `year`), edited in `DateDialog` event mode (Date, Time from – to, Location or platform). Time boxes follow the computer's 12/24-hour setting; the app shows 12-hour everywhere else.
- **Planner reports: special days (owner, Dec 16):** `reports/DaysSection.tsx` expands holidays / events over each day of the period (`dateMatches`), then compares posts per regular weekday (not greyed, no event) vs greyed-out day vs event day, counts by category / event type, Prepare a post reminders, and a month table (posts per working day = weekdays not greyed out).
- **Planner published lock (owner, Dec 16, `0074_planner_published_lock.sql`):** `social_posts_published_lock` refuses date / time changes while a post stays published and moving a published post to Ideas (untick Published first); the calendar doesn't let published posts drag and the form locks their date / time. `social_posts_log` (copied from 0068) logs `unpublished` / `unscheduled` when those statuses are taken back.
- **Planner form errors and idea clean-up (owner, Dec 16):** `savePost` errors carry `field` (title, date or a field key); `PostDialog` checks the same gaps first (`firstGap()`), scrolls to `[data-field=…]`, focuses it and outlines it (`errorRing`). Ideas: tick boxes + `deleteIdeas()` (ideas only, confirm pop-up); Reminders lists ideas older than 30 days (`created_at`) in a collapsible section with the same tick-and-delete.
- **Planner speed (owner, Dec 16):** planner actions call `revalidatePath("/planner", "layout")`, which already sends the refreshed page with the action's response, so the planner's client components no longer call `router.refresh()` afterwards (it re-rendered everything a second time). The calendar page reads earlier answers (for `suggest` fields) only when such a field exists.
- **Planner cancelled posts and placeholder reminders (owner, Dec 16, `0075_planner_cancelled_posts.sql`):** status `cancelled` (faded, struck through, no quick ticks; excluded from Reminders, the email reminder query and report counts, with its own Reports tile). The calendar page loads placeholders up to the end of this month; Reminders shows "Placeholders to firm up" for any past their date and, in the month's last 7 days, all of this month's.
- **Planner events and small screens (owner, Dec 17, `0076_planner_event_placeholder.sql`):** `social_dates.tentative` (event placeholder, dashed on the calendar); events drag with `text/plain` = `event:<id>` and move via `moveEvent()` after a confirm (holidays don't drag). Below `md` the calendar is an agenda (`agendaDays`: days with posts or holidays, plus today); the toolbar is sticky from `md`, legend from `sm`, zoom from `md`. The planner layout has no max width (`2xl:px-10`). Planner changes now reach live through planner-only releases branched from `main` (see v0.110.0).
- **Planner post view (owner, Dec 17):** `PostDialog` opens a saved post read-only (`editMode` false, `PostView`); the pencil (top right) or Edit switches to the form; outside click / Escape asks only while editing. Date / time inputs get `min-width: 0` and left-aligned values in `globals.css` (iOS overflow). Empty-space menu order: New post, Add event, Mark as holiday.
- **Planner time box (owner, Dec 17):** `src/components/planner/TimeInput.tsx` is a typed text box (`timeSuggestions()`: "9", "930", "9:30", "9:30a", "21:00"; without a / p both AM and PM are offered, 7–11 AM first, 12 and 1–6 PM first); Enter or blur takes the first suggestion; value "HH:MM" 24-hour or "". Used for every planner time (post form, event From / To, scheduled-move pop-up).
- **Marketing Planner (owner, Dec 17):** the Social Media Planner is shown as **Marketing Planner** (hub card, `planner/layout.tsx`, `PlannerReminder` subject and `hub`); route, tables and code names stay `planner` / `social_*`. `DateDialog viewFirst` (calendar only) opens a saved holiday / event as `DateView` with a pencil; `PostView` shows "(time not set)" without a release time.
- **Planner status chips and full history (owner, Dec 17, `0077_planner_log_all_edits.sql`):** `PostView` shows `STATUS_CHOICES` as chips; a click calls `setQuickStatus` (now any status but Idea). `social_posts_log` also writes `title` and one `field` row per changed answer (detail JSON `{key, from, to}`); `editText()` in `PostDialog` reads them (added / removed for lists, "updated" for long text).
- **Planner reminder email (owner, Dec 17):** `EmailLayout hubIcon` (file in `public/brand`, e.g. `planner.png?v=1`) shows another space's icon; `details` may be empty (no details block). `sendPlannerReminders()` reads Planned / Placeholder / Scheduled posts in the next 3 days with their design and lists those that still need something (`needs()`: not yet scheduled, still a placeholder, no artwork yet, artwork in progress, template design not ready) in `PlannerReminder`'s three-column table.
- **Planner platform links (owner, Dec 17, `0078_planner_platform_links.sql`):** `social_posts.platform_links` jsonb (Platforms answer → URL). `linkPlatforms(fields)` in `src/lib/planner.ts` = ticked platforms except Google Chat. Shown only while Published: `PlatformLinkRow` in `PostView` saves one link with `setPlatformLink()` (published, ticked platform, http(s), empty removes); the edit form sends `platform_links` with `savePost` (kept unchanged when not published, pruned to `linkPlatforms`). `social_posts_log` writes `platform_link` (detail JSON platform / from / to). `published_links` stay as "Other links" when a post already has them.
- **Planner event audience (owner, Dec 17, `0079_planner_event_audience.sql`):** `social_dates.audience` internal / external (events only, check `social_dates_audience_events_only`; new events default External, older ones null). `AUDIENCE_LABELS` / `AUDIENCE_STYLES` in `src/lib/planner.ts`; tag on calendar event labels and in `DateView`. Event `DateDialog` is `sm:max-w-lg` with date + time in one row. `blocked` is worded "Non-working holiday (can still add a post)".
- **Planner approvals (owner, Dec 17, `0080_planner_approvals.sql` + `0081_planner_approval_fields.sql`):** two `social_fields` dropdowns, `bu_approval` (Final Content Approval (Business Unit)) and `lead_approval` (Marketing Lead's Final GO), answered in `social_posts.fields`; notes in `bu_approval_note` / `lead_approval_note` (required for "Go without approval", check `social_posts_go_without_note`). `social_fields_guard` keeps them visible dropdowns with "Approved" and "Go without approval" (no depends / Other); `social_fields_keep_approvals` stops deleting them; since `0082_planner_approval_na.sql` they may allow Not applicable ("N/A"), which counts like Approved (`approvalOk`, the gate, the reminder email); `saveField` / `deleteField` / `FieldsEditor` match (`isApprovalField`, `FIXED_APPROVAL_OPTIONS`). `social_posts_approvals_gate` refuses becoming Scheduled / Published unless both are Approved or Go without approval; `savePost` (only on the status change), `setQuickStatus`, the calendar `quick()` ticks and the status chips check the same (`approvalsOk`). `PostDialog` renders them as chips (`ApprovalPicker` in the form, `ApprovalRow` in the details saving via `setApproval()`; clicking the picked chip clears it). Field changes log as `field`, notes as `approval_note`; the reminder email lists approvals not yet in.
- **Planner reopen cancelled (owner, Dec 17):** dropping a Cancelled post on a date opens the `cancelledMove` pop-up in `PlannerBoard` (Reopen as Placeholder / Planned, date + `TimeInput`; or "Keep cancelled, just move"); `movePost(id, date, time, reopenAs)` sets the status only for cancelled posts.
- **Planner speed, round 2 (owner, Dec 17):** the database was fast (2–20 ms); the wait was trips in a row plus buttons waiting for the server. `PostDialog` status chips, `ApprovalRow` and `PlatformLinkRow` update optimistically and revert on error; Activity loads on `<details onToggle>` (`activityOpen`, `refreshActivity()`), because server actions from one page run one at a time; `savePost` loads `activeFields` and the post in parallel. `getCurrentUser` is `cache()`d, so the layout re-run on `revalidatePath("/planner", "layout")` costs no extra query.
- **Planner Artwork Copy Status (owner, Dec 17, `0083_planner_copy_status.sql`):** replaces Content finalized. `social_fields` row `copy_status` (`COPY_FIELD`, `isCopyField`, `isSystemField`: visible dropdown, can't be deleted; no depends / Other / N/A) answered in `social_posts.fields`; `social_fields.design_options` = options that allow a design request / template (`designAllowed()`; ticked per option in `FieldsEditor`; the guard keeps it to existing options). Shown in the Design box (skipped in the field lists): `OptionSelect` (popover dropdown with green dots, owner Dec 17) in the form and in `CopyStatusRow` in the details (`setCopyStatus()`, optimistic); File Design Request / Use template (also in the details) need `designOk`. `content_finalized` is no longer written by the app. New posts start at "Not started" (else the first option), in `PostDialog` and `savePost`.
- **Planner duplicate (owner, Dec 17):** `PostDialog onDuplicate` (copy icon at `right-[5rem]` in view mode) → `PlannerBoard` opens `PostDialog copyOf={post}` with `post` null: copies title, date, time, status (Scheduled / Published / Cancelled → Planned) and fields minus approvals and `copy_status` (back to the first stage); `dirty` is always true for a copy; `sameAsCopy` shows a yellow note while title (normalised) and date match. `duplicateIds` (same date + normalised title, not cancelled) gives tiles a red ring and a "Possible duplicate" tooltip.
- **Planner search (owner, Dec 17):** `postSearchText()` / `searchWords()` / `matchesSearch()` in `src/lib/planner.ts` (every word must match). `PlannerBoard` `shown()` = filters + search (calendar, agenda, Ideas via `shownIdeas`); `SearchBox` (debounced 300 ms) calls `searchPosts(q)`, which narrows the read by the longest word that isn't a status / month / weekday / day number (`title`, `fields->>key` for each field, matching Request IDs), then applies `matchesSearch`; upcoming first, then past, then ideas; 30 max.
- **Planner duplicate events (owner, Dec 17):** `DateDialog onDuplicate` (copy icon at `right-[4.5rem]`, events in view mode only) → `PlannerBoard` `copyingDate` opens `DateDialog copyOf={event}` with `date` null: every value comes from the copy (`src = date ?? copyOf`), saved as a new row; `dirty` is always true; `sameAsCopy` shows a yellow note while the name (normalised) and date match.
- **Planner SocMed Copy Status and Notifications (owner, Dec 17, `0084_planner_socmed_status.sql`):** `social_fields` row `socmed_status` (`SOCMED_FIELD`, `isSocmedField`, `isStageField`; `FIXED_SOCMED_OPTIONS` "Not started" / "Approved" kept by `social_fields_guard` and `saveField`; no depends / Other / N/A; can't be deleted). New posts get `startingStages()` (both status fields). `social_posts_approvals_gate` also needs it on Approved (`scheduleGap()`, `socmedOk()`; `setCopyStatus(id, value, key)` refuses un-approving a Scheduled / Published post). `PostDialog` shows it with `OptionSelect` / `CopyStatusRow fieldKey`. Topic `planner_socmed_copy`: `sendSocmedCopyReminders()` in the daily cron (key `PLANNER_SOCMED:<date>`) lists Planned / Placeholder / Scheduled posts with `workingDaysUntil() <= SOCMED_REMINDER_DAYS` (7) still Not started; `SocmedCopyReminder` email. Planner emails skip Saturdays / Sundays (`isWeekendDay`, besides the Mon–Fri cron). Planner Settings → Notifications (`?tab=notifications`, `NotificationsEditor`) lists `PLANNER_TOPICS` (`src/lib/planner-notifications.ts`: name, what, how often) with a tick per team member.
- **Planner platform order (owner, Dec 17):** `sortPlatforms()` / `platformRank()` in `src/lib/planner.ts` (LinkedIn, Facebook, X, Instagram, TikTok, YouTube, Email, Google Chat, then others as ticked) used by `PlatformIcons`, `linkPlatforms()` and the details Platforms row; saved answers keep their order.
- **Planner copy post links (owner, Dec 17):** `CopyButton` in `PostDialog` (`navigator.clipboard.writeText`, tick for 1.5 s): one per saved `PlatformLinkRow`, and "Copy all" in the Post links header (`${platform} - ${url}` joined by a blank line, platform order from `linkPlatforms()`, `published_links` as "Other - …").
- **Planner read-only posts (owner, Dec 17):** `frozen` in `PostDialog` (saved post on Scheduled / Published / Cancelled): no pencil / Edit, `PostView frozen` shows approvals, SocMed and Artwork Copy Status as text (`stageText`) and hides the design buttons; status chips and `PlatformLinkRow` stay. Server: `isFrozen()` / `FROZEN_ERROR` in `actions.ts` (`savePost` without a status change, `setApproval`, `setCopyStatus`); calendar moves are unchanged.
- **Planner "entry" wording (owner, Dec 17):** what the team sees says **entry / entries** instead of post (it can be a social post, a Google Chat announcement or an email): New entry, Entry form, Prepare an entry, reminder emails, reports. Exceptions: "Post links" / "Paste the post link" (the post on each platform). Code names, routes, tables and log actions stay `post` / `social_posts`. Write new planner text with "entry".
- **Planner "+ Add" menu (owner, Dec 17):** `addItems(date, time)` in `PlannerBoard` is the one list of things to add (New entry, Add event, Mark as holiday, New idea `buttonOnly`); the toolbar's "+ Add" `DropdownMenu modal={false}` (dates start today) and the empty-space menu (`blankMenu`, skips `buttonOnly`) both map it. Add new kinds of planner items there.
- **Planner working days (owner, Dec 17):** `plannerWorkingDaysUntil(date, today, greyed)` in `src/lib/planner.ts` skips Saturdays, Sundays and `social_dates` with `blocked` (greyed out, via `dateMatches`); `sendSocmedCopyReminders()` loads them and looks 31 days ahead. Since Dec 21 Creative Hub's turnaround, reminders and RUSH check use them too (see Hub days off).
- **Planner working-day windows (owner, Dec 17):** `plannerWorkingDayEnd(today, n, greyed)` in `src/lib/planner.ts`: `sendPlannerReminders()` covers today → 3 working days (`greyedHolidays()` in `notifications.ts`), `Reminders` "Needs attention" today → 5 working days (`dates` prop, `blocked` only); `planner/page.tsx` loads `upcoming` up to the later of next week's end and today + 21 days.
- **Planner pinned Save (owner, Dec 18):** the edit `DialogFooter` in `PostDialog` and `DateDialog` is `sticky -bottom-4 bg-muted` inside the scrolling `DialogContent` (`-bottom-4` offsets its `p-4`, else it stops 1rem above the edge); `PostDialog` saves on Ctrl+S / ⌘S while editing (`onKeyDown`, same checks as the Save button).
- **Planner report pies (owner, Dec 18):** `/planner/reports` opens with Key points (plain sentences), then "What we're releasing": `PIE_FIELDS` (campaign, service, industry, content_type, asset_type — Service before Industry, owner Dec 18; labels from `social_fields`) as `ShareCard` (`reports/ShareCard.tsx`: takeaway, `ShareDonut`, legend table); answers past 7 fold into "All others" (`foldShares(data, max, otherLabel)`), typed-in Other answers group as "Other (typed in)", Not applicable / Not answered grey and last; `?show=published` counts only Published entries in those pies. Service (multi-answer) is a pie too (`ShareCard multi`: counts once per answer, shares of entries, `ShareDonut total`); Platforms stay bars, with `PlatformIcon` after each name in a fixed slot next to the bar (`BarDatum.icon`; owner Dec 18: icons in one column). The page opens on the current month (Manila); Whole year links use `month=all`.
- **Hub days off (owner, Dec 21):** `src/lib/holidays.ts`: `loadOffDays(db)` expands the planner's greyed-out holidays (`social_dates.blocked`, RLS staff / service role) into Manila dates (2026 → next year); `isWorkingDay`, `addWorkingDays`, `workingDaysBetween` (from inclusive, to exclusive = date-fns `differenceInBusinessDays` when there are no holidays). The cron route skips every sender on a non-working day and passes `off` to `sendDueReminders` (N10: deadline ≤ `addWorkingDays(today, 3)`, "Due in 3 Working Days"), `sendUnassignedReminders` (`secondCheckDay(since, off)`) and `sendReviewFollowUps`. `workingDays` / `workingTime` / `daysToComplete` / `deadlineStats` take `off` (default none); `loadAnalytics` and the Dashboard load it. **RUSH too (owner, Dec 21, `0085_rush_holidays.sql`):** `is_holiday(d)` / `off_days(from, to)` (security definer, dates only, any signed-in user; same rules as `dateMatches()`), `working_days_until()` skips them so `is_rush_for()` does; `loadTierData()` returns `offDays` (`loadOffDayList()`), passed to `buildRequestSchema` / `requestIsRush` / `isRush` / `TierContext.offDays`; the planner pre-fill deadline uses `previousWorkingDay()`.
- **Lead Designer's review of Releases 1–3 (owner, Dec 22, `0086_wip_cap.sql`):** **WIP cap** `wip_cap()` = 4 (`WIP_CAP` in `src/lib/tiers.ts`); WIP = tier points (no tier 1) over `is_wip_status()` (In progress, review rounds, For revision) per accepted designer (`designer_wip()`, `wipPoints()` now takes `request_designers`). `requests_wip_cap` (before update of status) refuses moving into active work from a non-active status (Resume included) when any accepted designer would exceed the cap (42501); no overrides; accept / take / assign aren't capped. `StatusSelect` calls `checkWipStart()` first and opens `WipCapDialog` (active work list, Put on hold via `OnHoldDialog`, re-check, Keep as Not started). Tabs / Accept & assign show `n/4`. `LAST_ROUND_NOTE` (`statuses.ts`) on the requester's `RevisionsBox` (with File a new request) and in N7 at the last round. `RUSH_NOTE` = the Lead Designer's wording; Marketing RUSH requests don't mention skipping the BU Head; Rush Approvals keeps its own sentence. Approve final output opens a thank-you pop-up linking `/feedback/<code>`. `sendEmail` takes `cc`; N20 / N21 cc the accepted designers.
- **Unsaved changes everywhere in settings (owner, Dec 22):** `UnsavedChangesGuard` also catches the browser Back button: while any guard is active the page has one extra history entry for the same address (`__mdhTrap`, a copy of Next.js's state); a popstate off it re-adds it and the newest active guard asks (module-level `asks`); Leave goes `history.go(-2)` (or `router.replace` for links), and a guard that turns inactive on the page removes the entry (`dropTrap`). `useLeaveGuard({ dirty, onClose, onSave })` returns `tryClose` (use in `onOpenChange` and Cancel) and `guard` (render inside the pop-up): Save changes / Keep editing / Leave without saving; form pop-ups pass `formRef.current?.requestSubmit()` as `onSave`. Used by MemberDialog, AnnouncementDialog, FaqDialog, QuestionDialog, FixedFieldDialog (+ `TeamsManager onDirtyChange`), TypesDialog (no Save: typed names); the planner FieldDialog / DateDialog keep their own prompt (now with Save) plus an `UnsavedChangesGuard`. Checkbox pages (Access, Notifications) save on tick and need none. New settings editors with a Save button should use `useLeaveGuard`.
- **Duplicate request (owner, Dec 23):** requester's request page → **Duplicate request** → `/requests/new?copy=<code>` (own requests only, `getRequestByCode(..., { requesterId })`); `requestToFormValues()` (shared with Edit request) fills the form; past deadlines, hidden types / business units and answers to hidden questions are dropped; acknowledgement unticked. `requestFingerprint(values, questions, requesterEmail)` (title, overview, business unit, type, both deadlines, approver email, deal, answers to the type's and general questions; spacing / capitals ignored; requester name and BU Head not counted): `NewRequestForm copyOf` shows a yellow note and turns Submit off while it equals the source; `submitRequest()` refuses a submission matching any of the requester's requests with the same type and Final Delivery Deadline (Cancelled aside). Unchanged details of a copy (`unchangedFields(original, current)`: field names and `answer:<id>`, originals that were empty don't count) get a soft amber `SameAsCopy` highlight (`Field` by `htmlFor`, `QuestionList` by answer) and a reminder above Submit counting the visible ones (owner: review wording, not "change at least one detail").
- **Staging strip (owner, Dec 23):** `src/components/StagingStrip.tsx` in the root layout shows a thin orange "Staging: test site, not the live Marketing Support Hub" bar on every page when `VERCEL_ENV === "preview"` (staging and other preview builds); nothing on live or locally. It is `sticky top-0 z-50`; the root layout sets `--strip-h` (1.25rem) on `<html>` on staging, `globals.css` defaults it to 0, and every sticky bar adds it (`top-[var(--strip-h)]`, `top-[calc(3.5rem+var(--strip-h))]`, …). New sticky bars must do the same. `SameAsCopy` keeps its wrapper `div` in a copy and only toggles colour / tag (swapping it in and out remounted inputs and dropped focus).
- **Form error message (owner, Dec 23):** the New / Edit request form's invalid-submit toast asks to agree to the Requester Acknowledgement when it's missing ("Please agree to the Requester Acknowledgement.") (alone or with other fields) and otherwise says "Please fill in the fields marked in red.", so it isn't confused with a copy's amber `SameAsCopy` highlights.
- **Planner Year view and Holidays & events filter (owner, Dec 23):** `PlannerView` includes `year` (`visibleDays` = Jan 1 – Dec 31, `shiftAnchor` by year, title = the year); `YearView` in `PlannerBoard` draws twelve small months with dots for entries (not cancelled), events (`EVENT_COLOR`) and birthdays (`isBirthday()`: category name contains "birthday", the category's colour), and greys blocked holidays; days link to their week, month names to the month; the month theme box is hidden there. The Holidays & events filter (`dateKind()`: "event" or the category id; `localStorage` `planner-date-filter`) narrows the date labels and markers only; `blockedOn` still shades every greyed-out day.
- **Dashboard links (owner, Nov 20):** Top 5 types of request rows (name and bar) open `/admin/pipeline?view=all&type=<id>&from=<Jan 1>&to=<today>`; `BarList` makes the bar clickable whenever a row has `href`.
- **Announcements (owner, Nov 20):** `announcements` + `announcement_posters` (0038). Shown on `/hubs` only (not work screens): `AnnouncementBanner` (up to 3 `in_banner`, 7s rotation, paused on hover/focus and reduced motion) and `AnnouncementsPanel` (megaphone, all live ones). Live = `starts_on <= today <= ends_on` (Manila dates). Closing the banner is per tab (`sessionStorage`), cleared on sign-out and on the login page; edits/new banners show again. Max 3 banner announcements live or scheduled (checked in the save action). `can_post_announcements()` = Super Admin, or ticked (Admins too since 0044; 0042 had made Admins automatic) in Settings → Announcements and still on the team; posters see Settings even as Designers (`canOpenSettings`). The button opens `link_url` or `details` (one of the two, 0039; FAQ formatting codes, shown with `FaqAnswer` in a pop-up). Priority (0041, was `tone`): urgent/important/new/fyi in `PRIORITY_STYLES` (colour, label tag, description); sorted with `byPriority`; Urgent banners can't be closed (✕ hides only non-urgent ones). Posters add/edit from the `/hubs` megaphone panel (`AnnouncementDialog` loaded with `next/dynamic`); a Settings gear on `/hubs` for `canOpenSettings`. **Suite Settings (owner, Nov 20):** `/settings` (layout with `SuiteHeader`) holds Members and Announcements for the whole Marketing Support Hub; reached from the `/hubs` gear and the profile menu (`UserMenu showSettings`). Creative Hub keeps "Hub settings" (`/admin/settings/faqs`, managers only). Hub-specific settings stay inside each hub. **Usage (owner, Nov 24, 0045):** `/settings/usage` for everyone on the team (`canOpenSettings` = `isStaff`); `app_usage()` (staff only, security definer) returns database size, uploaded-file total/count and the 6 biggest public tables, compared with the Free plan limits in the page (500 MB database, 1 GB files; change `LIMITS` if the plan changes).
- **Project names (owner, Nov 14):** Vercel project renamed `marketing-support-hub` (ID unchanged); live link `marketing-support-hub.vercel.app`, with `marketing-creative-hub.vercel.app` and `marketing-design-hub.vercel.app` redirecting 308 (path kept); staging `marketing-support-hub-git-staging-strat-marketing.vercel.app`. Both Supabase projects renamed Marketing Support Hub (refs unchanged). Supabase sign-in sender `Marketing Support Hub <marketingsupporthub@ejoo.site>`.
- **Go-live (Oct 30, v0.60.4):** production runs `main` and migrations 0001–0026 (0027–0029 added Nov 4, 0030–0032 Nov 6, 0033–0035 Nov 12). Keys were replaced before go-live: Supabase publishable (`sb_publishable_…`, in `NEXT_PUBLIC_SUPABASE_ANON_KEY`) and secret (`sb_secret_…`, in `SUPABASE_SERVICE_ROLE_KEY`) keys in both projects with the legacy JWT keys disabled, a new Resend key (also the SMTP password in both projects) and a new `CRON_SECRET`. Apply future migrations to production one per call (two in the same second collide on the migration version).
- **Brand (Oct 17; colour changed Oct 22 and Nov 10):** colour `#008ce0` (Stratpoint Primary Blue, since Nov 10; was `#3b94e4`) for fills (`--brand`, `theme.brand`) and `#1f6fbf` for small blue text (`--brand-ink`, `theme.brandInk`; `.text-brand` uses it), icon tile recoloured to match; was `#0046bf`, app name in Inter bold, owner's light bulb + pen icon (`docs/brand/`). Emails come from `marketingcreativehub@ejoo.site` (was `marketingdesignhub@`, changed Oct 27), so the app shows a "check your spam folder" note until email moves to a Stratpoint domain (`src/components/SpamNotice.tsx`).

---

## 14. Branch flow

Every change follows the same path:

```
dev ──► feature/<short-name> ──► dev ──► staging (testing) ──► main (live)
```

1. **Start** every change on a new `feature/<short-name>` branch created from the latest `dev`.
2. **Merge** the finished feature branch into `dev`.
3. **Merge** `dev` into `staging` to test it.
4. **Merge** `staging` into `main` to go live.

**Never commit directly to `dev`, `staging`, or `main`.** Changes reach them only by merging.

---

## 15. Best practices

- **Atomic commits.** One logical change per commit.
- **Conventional Commit messages.** Start each message with a type: `feat:` (new feature), `fix:` (bug fix), `docs:` (documentation), `refactor:` (code change with no behavior change), `chore:` (setup, dependencies, housekeeping). Example: `fix: show correct status on request detail page`.
- **Semantic versioning (`x.y.z`) for every release.** Bump the version in `package.json`:
  - `fix:` → patch (`1.2.3` → `1.2.4`)
  - `feat:` → minor (`1.2.3` → `1.3.0`)
  - breaking change → major (`1.2.3` → `2.0.0`)
- **Check before every merge.** Run `npm run lint` and `npm run build`; both must pass.
- **No secrets in code.** Keep them in `.env.local` and Vercel environment variables.
- **Reuse before you build.** Use existing components first. **Ask me before adding any new package.**
- **Row Level Security stays on for every table**, including new ones.
