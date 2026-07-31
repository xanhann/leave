// NOTE: these must be `type` aliases, not `interface` — postgrest-js's internal
// generics require Row/Insert/Update to structurally satisfy Record<string, unknown>,
// which plain interfaces don't (no implicit index signature), silently collapsing
// every query result to `never`.

export type ApprovalStatus = "pending" | "approved" | "rejected";
export type WorkflowStatus = "pending_supervisor" | "pending_branch_head" | "approved" | "rejected";
export type StaffRole = "staff" | "supervisor" | "branch_head" | "admin" | "scribe";

export type StaffRow = {
  id: string;
  name: string;
  rank: string;
  posting_branch: string;
  basic_annual_pay: number | null;
  salary_range: string;
  annual_entitlement: number;
  supervisor_id: string | null;
  approving_authority_id: string | null;
  email: string | null;
  auth_user_id: string | null;
  role: StaffRole;
  force_password_change: boolean;
};

export type LeaveRequestRow = {
  id: string;
  staff_id: string | null;
  previous_year_approved: number;
  current_year_entitlement: number;
  total_leave_due: number;
  days_already_taken: number;
  balance_of_leave: number;
  days_required: number;
  date_departure: string;
  date_return: string;
  leave_address: string;
  phone_no: string | null;
  cell_phone: string | null;
  date_submitted: string;
  status: WorkflowStatus;
  // Per-request routing
  selected_supervisor_id: string | null;
  selected_approving_authority_id: string | null;
  supervisor_approval_status: ApprovalStatus;
  supervisor_comments: string | null;
  supervisor_approved_date: string | null;
  // Supervisor recommendation
  recommendation_days: number | null;
  branch_head_approval_status: ApprovalStatus;
  branch_head_comments: string | null;
  branch_head_approved_date: string | null;
  days_approved: number | null;
  leave_advance_amount: number | null;
  entry_method: "digital" | "manual";
  created_by_id: string | null;
  scribe_created_at: string | null;
  last_edited_by: string | null;
  last_edited_at: string | null;
};

export type StaffWithBalance = StaffRow & {
  daysAlreadyTaken: number;
};

// Admin-editable leave entitlement per rank. A template for new staff and for
// the staff form's pre-fill — it does not itself govern existing staff, whose
// figure lives on staff.annual_entitlement.
export type RankEntitlementRow = {
  rank: string;
  days: number;
  updated_at: string;
  updated_by: string | null;
};

// A single past approved leave request — used in leave history on approval cards.
export type PreviousLeave = {
  id: string;
  date_departure: string;
  date_return: string;
  days_approved: number | null;
  days_required: number;
};

// Enriched type used in approval dashboards — includes the applicant's core details
// plus their leave history and entitlement for graphical display on approval cards.
export type LeaveRequestWithApplicant = LeaveRequestRow & {
  applicant: {
    id: string;
    name: string;
    rank: string;
    posting_branch: string;
    annual_entitlement: number;
    previousApprovedLeave: PreviousLeave[];
  };
};

export type Database = {
  public: {
    Tables: {
      staff: {
        Row: StaffRow;
        Insert: Partial<
          Pick<
            StaffRow,
            | "id"
            | "basic_annual_pay"
            | "annual_entitlement"
            | "supervisor_id"
            | "approving_authority_id"
            | "email"
            | "auth_user_id"
            | "role"
            | "force_password_change"
          >
        > &
          Pick<StaffRow, "name" | "rank" | "posting_branch" | "salary_range">;
        Update: Partial<StaffRow>;
        Relationships: [];
      };
      leave_requests: {
        Row: LeaveRequestRow;
        Insert: Partial<
          Pick<
            LeaveRequestRow,
            | "id"
            | "previous_year_approved"
            | "days_already_taken"
            | "phone_no"
            | "date_submitted"
            | "status"
            | "selected_supervisor_id"
            | "selected_approving_authority_id"
            | "supervisor_approval_status"
            | "supervisor_comments"
            | "supervisor_approved_date"
            | "recommendation_days"
            | "branch_head_approval_status"
            | "branch_head_comments"
            | "branch_head_approved_date"
            | "days_approved"
            | "leave_advance_amount"
            | "cell_phone"
            | "entry_method"
            | "created_by_id"
            | "scribe_created_at"
            | "last_edited_by"
            | "last_edited_at"
          >
        > &
          Pick<
            LeaveRequestRow,
            | "staff_id"
            | "current_year_entitlement"
            | "days_required"
            | "date_departure"
            | "date_return"
            | "leave_address"
          >;
        Update: Partial<LeaveRequestRow>;
        Relationships: [];
      };
      rank_entitlements: {
        Row: RankEntitlementRow;
        Insert: Partial<Pick<RankEntitlementRow, "updated_at" | "updated_by">> &
          Pick<RankEntitlementRow, "rank" | "days">;
        Update: Partial<RankEntitlementRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};
