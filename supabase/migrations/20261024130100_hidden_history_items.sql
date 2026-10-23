-- A *Remove* on 15.8's tier history and credit history hides a row from the
-- player profile. It never deletes it: audit_log is the audit trail, and the
-- credit ledger is the balance (D56), so removing either would rewrite the
-- record the coach reads back when a balance is disputed. Hidden rows are
-- listed here instead and filtered out on the profile screen.

CREATE TABLE hidden_history_items (
  item_kind  text NOT NULL CHECK (item_kind IN ('tier_change', 'credit_transaction')),
  -- audit_log ids are bigint and credit_transactions ids are uuid, so text.
  item_id    text NOT NULL,
  player_id  uuid NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  hidden_by  uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles (id),
  hidden_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_kind, item_id)
);

CREATE INDEX hidden_history_items_player_idx ON hidden_history_items (player_id);

ALTER TABLE hidden_history_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY hidden_history_items_select_staff ON hidden_history_items
  FOR SELECT TO authenticated USING (is_staff());

-- Tier history is coach-only (audit_log, 7.3), so only the coach hides it.
CREATE POLICY hidden_history_items_insert_staff ON hidden_history_items
  FOR INSERT TO authenticated
  WITH CHECK (
    hidden_by = auth.uid()
    AND (is_coach() OR (is_staff() AND item_kind = 'credit_transaction'))
  );

GRANT SELECT, INSERT ON hidden_history_items TO authenticated;
