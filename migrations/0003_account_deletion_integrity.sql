-- Deleting the identity removes its records atomically. A request authorized just
-- before deletion cannot recreate a record after the identity disappears.
CREATE TRIGGER account_records_delete_with_user
AFTER DELETE ON "user"
BEGIN
  DELETE FROM account_records WHERE owner_id = OLD.id;
END;
CREATE TRIGGER account_records_require_user_insert
BEFORE INSERT ON account_records
WHEN NOT EXISTS (SELECT 1 FROM "user" WHERE id = NEW.owner_id)
BEGIN
  SELECT RAISE(ABORT, 'Account does not exist');
END;
CREATE TRIGGER account_records_require_user_update
BEFORE UPDATE ON account_records
WHEN NOT EXISTS (SELECT 1 FROM "user" WHERE id = NEW.owner_id)
BEGIN
  SELECT RAISE(ABORT, 'Account does not exist');
END;
