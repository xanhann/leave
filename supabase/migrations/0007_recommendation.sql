-- Migration 0007: supervisor recommendation days
-- Run in: Supabase Dashboard → SQL Editor

ALTER TABLE leave_requests
  ADD COLUMN IF NOT EXISTS recommendation_days integer;
