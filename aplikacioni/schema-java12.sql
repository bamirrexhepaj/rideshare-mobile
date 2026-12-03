-- Java 12: pranim i sigurt dhe atomik. Mund të aplikohet më shumë se një herë.
-- Kërkon skemat e javëve 5, 10 dhe 11 (profilet, kerkesa_udhetimi, njoftimet).

-- Kufizim kundër vendeve negative (shtohet vetëm nëse mungon).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'udhetimet'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%vende >= 0%'
  ) THEN
    ALTER TABLE udhetimet ADD CONSTRAINT udhetimet_vende_jo_negative CHECK (vende >= 0);
  END IF;
END
$$;

-- Versioni i vjetër pa ID-në e udhëtimit hiqet, që të mos mbetet rrugë anësore.
DROP FUNCTION IF EXISTS prano_kerkesen(BIGINT, TEXT);

-- Një thirrje = një transaksion. Bllokon udhëtimin, pastaj kërkesën; kontrollon
-- pronarin, statusin pending dhe vendet > 0; ul vendin, pranon kërkesën dhe
-- shton njoftimin e javës 11 së bashku. Çdo gjendje e papritur hedh gabim dhe
-- PostgreSQL e kthen mbrapsht të gjithë ndryshimin.
CREATE OR REPLACE FUNCTION prano_kerkesen(p_ride_id TEXT, p_request_id BIGINT, p_driver_id TEXT)
RETURNS TABLE (request_id BIGINT, request_status TEXT, seats_left INTEGER, outcome TEXT)
LANGUAGE plpgsql
AS $$
DECLARE
  v_owner TEXT;
  v_role TEXT;
  v_seats INTEGER;
  v_status TEXT;
  v_rows INTEGER;
BEGIN
  SELECT u.shofer_id, u.vende INTO v_owner, v_seats
  FROM udhetimet u WHERE u.id = p_ride_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT p_request_id, NULL::TEXT, NULL::INTEGER, 'not_found'::TEXT;
    RETURN;
  END IF;

  SELECT p.roli INTO v_role FROM profilet p WHERE p.github_id = v_owner;
  IF v_owner IS DISTINCT FROM p_driver_id OR v_role IS DISTINCT FROM 'shofer' THEN
    RETURN QUERY SELECT p_request_id, NULL::TEXT, NULL::INTEGER, 'forbidden'::TEXT;
    RETURN;
  END IF;

  SELECT k.status INTO v_status
  FROM kerkesa_udhetimi k
  WHERE k.id = p_request_id AND k.ride_id = p_ride_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT p_request_id, NULL::TEXT, NULL::INTEGER, 'not_found'::TEXT;
    RETURN;
  END IF;
  IF v_status = 'accepted' THEN
    RETURN QUERY SELECT p_request_id, v_status, v_seats, 'already_accepted'::TEXT;
    RETURN;
  END IF;
  IF v_status IS DISTINCT FROM 'pending' OR v_seats IS NULL OR v_seats <= 0 THEN
    RETURN QUERY SELECT p_request_id, v_status, v_seats, 'no_seats'::TEXT;
    RETURN;
  END IF;

  UPDATE udhetimet SET vende = vende - 1 WHERE id = p_ride_id AND vende > 0;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'prano_kerkesen: vendi nuk u ul (rreshta: %)', v_rows;
  END IF;

  UPDATE kerkesa_udhetimi SET status = 'accepted'
  WHERE id = p_request_id AND ride_id = p_ride_id AND status = 'pending';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'prano_kerkesen: kërkesa nuk u pranua (rreshta: %)', v_rows;
  END IF;

  INSERT INTO njoftimet (request_id, recipient_id, type)
  SELECT k.id, k.passenger_id, 'accepted'
  FROM kerkesa_udhetimi k
  WHERE k.id = p_request_id
  ON CONFLICT (request_id, type) DO NOTHING;

  RETURN QUERY SELECT p_request_id, 'accepted'::TEXT, v_seats - 1, 'accepted'::TEXT;
END;
$$;
