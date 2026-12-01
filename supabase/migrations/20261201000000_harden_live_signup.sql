-- Make public signup resilient to optional doctor provisioning failures.
-- Public signup remains restricted to patient/chw/doctor/supervisor; admin is never assignable.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requested_role text;
  requested_lang text;
  user_full_name text;
  user_phone text;
  user_subcenter text;
  initial_status text;
BEGIN
  requested_role := lower(nullif(trim(NEW.raw_user_meta_data ->> 'role'), ''));
  IF requested_role IS NULL OR requested_role NOT IN ('patient', 'chw', 'doctor', 'supervisor') THEN
    RAISE EXCEPTION 'Public signup role is missing or not allowed';
  END IF;

  -- Assign only a role that passed the allow-list above.
  requested_lang := lower(coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'language_pref'), ''), 'en'));
  IF requested_lang NOT IN ('en', 'hi', 'kn', 'mr') THEN
    requested_lang := 'en';
  END IF;

  user_full_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
    'New User'
  );
  user_phone := nullif(trim(NEW.raw_user_meta_data ->> 'phone'), '');
  user_subcenter := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'village'), ''),
    nullif(trim(NEW.raw_user_meta_data ->> 'subcenter'), ''),
    'Primary Health Subcenter'
  );
  initial_status := CASE WHEN requested_role = 'patient' THEN 'approved' ELSE 'pending' END;

  BEGIN
    INSERT INTO public.profiles (
      id, full_name, role, status, language_pref, phone, subcenter, created_at, updated_at
    ) VALUES (
      NEW.id, user_full_name, requested_role, initial_status, requested_lang,
      user_phone, user_subcenter, now(), now()
    ) ON CONFLICT (id) DO NOTHING;
  EXCEPTION WHEN unique_violation THEN
    -- Phone is unique in the known schema. A duplicate phone must not block auth signup.
    INSERT INTO public.profiles (
      id, full_name, role, status, language_pref, phone, subcenter, created_at, updated_at
    ) VALUES (
      NEW.id, user_full_name, requested_role, initial_status, requested_lang,
      NULL, user_subcenter, now(), now()
    ) ON CONFLICT (id) DO NOTHING;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.handle_doctor_approval_provisioning()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.role = 'doctor' AND NEW.status = 'approved' THEN
    BEGIN
      INSERT INTO public.doctors (profile_id, full_name, specialty, hospital, phone)
      VALUES (
        NEW.id,
        coalesce(nullif(trim(NEW.full_name), ''), 'New Doctor'),
        'General Medicine / PHC Clinician',
        coalesce(nullif(trim(NEW.subcenter), ''), 'Community Health Centre'),
        NEW.phone
      )
      ON CONFLICT (profile_id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        hospital = coalesce(EXCLUDED.hospital, public.doctors.hospital),
        phone = coalesce(EXCLUDED.phone, public.doctors.phone);
    EXCEPTION WHEN OTHERS THEN
      -- The doctors registry is secondary; never roll back auth.users/profile signup for it.
      RAISE WARNING 'Doctor provisioning failed for profile %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_doctor_approval_provisioning ON public.profiles;
CREATE TRIGGER trg_doctor_approval_provisioning
  AFTER INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_doctor_approval_provisioning();
