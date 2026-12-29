"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getAppUrl } from "@/lib/app-url";
import { requireUser } from "@/lib/auth";
import { notifyContentApproved, notifyContentReview, notifyContentRevisions } from "@/lib/email/content-notifications";
import { createClient } from "@/lib/supabase/server";

// The content review flow (owner, Dec 29). Every change goes through a
// database function that checks who may do it; emails go out after the save.

type Result = { ok: true } | { ok: false; error: string };
const refresh = () => revalidatePath("/content", "layout");
const failed = (error: { code?: string; message: string } | null, fallback: string): Result => {
  console.error("content review failed", error);
  return { ok: false, error: error && ["42501", "22023"].includes(error.code ?? "") ? error.message : fallback };
};
const isId = (id: string) => z.uuid().safeParse(id).success;

// A reviewer asks for revisions, or adds their notes to the open round; the
// writer can add them on a reviewer's behalf.
export async function requestContentRevision(id: string, body: string, onBehalf = false): Promise<Result> {
  const user = await requireUser();
  if (!isId(id)) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("content_request_revision", {
    p_request: id,
    p_body: body,
    p_on_behalf: onBehalf,
  });
  if (error) return failed(error, "We couldn't send the revisions. Please try again.");
  const appUrl = await getAppUrl();
  after(() => notifyContentRevisions(id, user.fullName, body.trim(), appUrl));
  refresh();
  return { ok: true };
}

export async function updateContentRevisionNote(noteId: string, body: string): Promise<Result> {
  await requireUser();
  if (!isId(noteId)) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("content_update_revision_note", { p_note: noteId, p_body: body });
  if (error) return failed(error, "We couldn't save your changes. Please try again.");
  refresh();
  return { ok: true };
}

// The writer: Work in progress → Revising.
export async function startContentRevision(id: string): Promise<Result> {
  await requireUser();
  if (!isId(id)) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("content_start_revision", { p_request: id });
  if (error) return failed(error, "We couldn't start the revisions. Please try again.");
  refresh();
  return { ok: true };
}

// The writer: Resolved → For review – Revisions Applied (or Final Output); the reviewers get an email.
export async function resolveContentRevision(id: string, note: string): Promise<Result> {
  await requireUser();
  if (!isId(id)) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("content_resolve_revision", { p_request: id, p_note: note });
  if (error) return failed(error, "We couldn't resolve the revisions. Please try again.");
  const appUrl = await getAppUrl();
  after(() => notifyContentReview(id, appUrl, note.trim() || null));
  refresh();
  return { ok: true };
}

// Any reviewer approves; the Main approver's approval moves it on (the writers get an email).
export async function approveContent(id: string, note: string): Promise<Result> {
  const user = await requireUser();
  if (!isId(id)) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("content_approve", { p_request: id, p_note: note });
  if (error) return failed(error, "We couldn't save your approval. Please try again.");
  if (data === "draft_approved" || data === "final_approved") {
    const appUrl = await getAppUrl();
    after(() => notifyContentApproved(id, user.fullName, appUrl));
  }
  refresh();
  return { ok: true };
}

// The Marketing Lead approves on the Main approver's behalf after the wait.
export async function leadApproveContent(id: string, reason: string): Promise<Result> {
  const user = await requireUser();
  if (!isId(id)) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("content_lead_approve", { p_request: id, p_reason: reason });
  if (error) return failed(error, "We couldn't approve it. Please try again.");
  const appUrl = await getAppUrl();
  after(() => notifyContentApproved(id, user.fullName, appUrl, { reason: reason.trim() }));
  refresh();
  return { ok: true };
}

// The writer moves on to the final output without the Main approver's sign-off.
export async function moveContentToFinal(id: string): Promise<Result> {
  await requireUser();
  if (!isId(id)) return { ok: false, error: "Not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("content_move_to_final", { p_request: id });
  if (error) return failed(error, "We couldn't move it on. Please try again.");
  refresh();
  return { ok: true };
}
