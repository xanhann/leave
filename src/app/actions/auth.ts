"use server";

import { createServerClient } from "@/lib/supabase/server-client";

export type LinkStaffResult =
  | { success: true }
  | { success: false; error: string };

export async function linkStaffRecord(
  authUserId: string,
  email: string
): Promise<LinkStaffResult> {
  const supabase = createServerClient();

  const { count, error } = await supabase
    .from("staff")
    .update({ auth_user_id: authUserId })
    .eq("email", email)
    .is("auth_user_id", null)
    .select();

  if (error) {
    return { success: false, error: "Database error: " + error.message };
  }

  if (!count || count === 0) {
    // No matching staff row — clean up the orphaned auth user so they
    // can try again with the correct email.
    await supabase.auth.admin.deleteUser(authUserId);
    return {
      success: false,
      error:
        "No staff record found for this email address, or it is already linked to another account. " +
        "Please contact your administrator.",
    };
  }

  return { success: true };
}
