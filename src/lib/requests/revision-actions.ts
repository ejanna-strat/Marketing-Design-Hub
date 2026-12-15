"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getAppUrl } from "@/lib/app-url";
import { requireUser } from "@/lib/auth";
import { notifyFinalOutput, notifyForReview, notifyRevisionRequested } from "@/lib/email/notifications";
import { createClient } from "@/lib/supabase/server";

// Release 3 (owner, Dec 14): revision requests and Approve final output, used
// by both the requester's page and the team's request page. The database
// functions do every check (who, which status, rounds left).

type Result = { ok: true } | { ok: false; error: string };

const failed = (error: { code?: string; message: string }, fallback: string): Result => ({
  ok: false,
  error: error.code === "P0001" || error.code === "42501" ? error.message : fallback,
});

function refresh(code?: string) {
  if (code) {
    revalidatePath(`/my-requests/${code}`);
    revalidatePath(`/admin/requests/${code}`);
  }
  revalidatePath("/my-requests");
  revalidatePath("/admin", "layout");
}

const MAX = 5000;

// The requester (or the request's designers / a Lead Designer on their
// behalf) asks for revisions: one request = one round. The designers get an
// email.
export async function requestRevision(requestId: string, body: string): Promise<Result> {
  await requireUser();
  if (!z.uuid().safeParse(requestId).success) return { ok: false, error: "Request not found." };
  const text = body.trim();
  if (!text) return { ok: false, error: "Please write the revisions you need." };
  if (text.length > MAX) return { ok: false, error: "Please keep the revisions under 5,000 characters." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_revision", { p_request_id: requestId, p_body: text });
  if (error) {
    console.error("request_revision failed", error);
    return failed(error, "We couldn't send the revisions. Please try again.");
  }
  const result = data as { request_code: string; revision_id: string };
  const appUrl = await getAppUrl();
  after(() => notifyRevisionRequested(requestId, result.revision_id, appUrl));
  refresh(result.request_code);
  return { ok: true };
}

// Editing a revision request before a designer starts on it.
export async function editRevision(revisionId: string, body: string, code: string): Promise<Result> {
  await requireUser();
  if (!z.uuid().safeParse(revisionId).success) return { ok: false, error: "Revision not found." };
  const text = body.trim();
  if (!text) return { ok: false, error: "Please write the revisions you need." };
  if (text.length > MAX) return { ok: false, error: "Please keep the revisions under 5,000 characters." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_revision", { p_revision_id: revisionId, p_body: text });
  if (error) {
    console.error("update_revision failed", error);
    return failed(error, "We couldn't save the changes. Please try again.");
  }
  refresh(code);
  return { ok: true };
}

// A designer clicks Work in progress: the requester can't edit it any more.
export async function startRevision(revisionId: string, code: string): Promise<Result> {
  await requireUser();
  if (!z.uuid().safeParse(revisionId).success) return { ok: false, error: "Revision not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_revision", { p_revision_id: revisionId });
  if (error) {
    console.error("start_revision failed", error);
    return failed(error, "We couldn't save that. Please try again.");
  }
  refresh(code);
  return { ok: true };
}

// A designer clicks Resolved (optional note): the request moves to the next
// review round and the requester gets the review email with the note.
export async function resolveRevision(revisionId: string, note: string, requestId: string): Promise<Result> {
  await requireUser();
  if (!z.uuid().safeParse(revisionId).success || !z.uuid().safeParse(requestId).success)
    return { ok: false, error: "Revision not found." };
  const text = note.trim();
  if (text.length > 2000) return { ok: false, error: "Please keep the note under 2,000 characters." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("resolve_revision", { p_revision_id: revisionId, p_note: text || null });
  if (error) {
    console.error("resolve_revision failed", error);
    return failed(error, "We couldn't save that. Please try again.");
  }
  const result = data as { request_code: string; round: number };
  const appUrl = await getAppUrl();
  after(() => notifyForReview(requestId, appUrl, result.round, text || null));
  refresh(result.request_code);
  return { ok: true };
}

// The requester approves the final output: the request becomes Completed
// and they get the final-output email (with the feedback link).
export async function approveFinalOutput(requestId: string): Promise<Result> {
  await requireUser();
  if (!z.uuid().safeParse(requestId).success) return { ok: false, error: "Request not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("approve_final_output", { p_request_id: requestId });
  if (error) {
    console.error("approve_final_output failed", error);
    return failed(error, "We couldn't approve the output. Please try again.");
  }
  const appUrl = await getAppUrl();
  after(() => notifyFinalOutput(requestId, appUrl));
  refresh((data as { request_code: string }).request_code);
  return { ok: true };
}
