-- Make cell_phone nullable (it is now optional) and ensure phone_no stays nullable.
ALTER TABLE leave_requests
  ALTER COLUMN cell_phone DROP NOT NULL;
