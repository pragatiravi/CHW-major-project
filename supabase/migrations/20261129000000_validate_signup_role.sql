-- Reject unknown public signup roles instead of silently assigning CHW.
-- Role/status remain assigned by this SECURITY DEFINER auth.users trigger.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requested_role text;
  requested_lang text;
BEGIN
  requested_role := lower(nullif(trim(NEW.raw_user_meta_data ->> 'role'), ''));
  IF requested_role IS NULL OR requested_role NOT IN ('chw', 'doctor', 'supervisor', 'patient') THEN
    RAISE EXCEPTION 'Public signup role is missing or not allowed';
  END IF;

  requested_lang := coalesce(NEW.raw_user_meta_data ->> 'language_pref', 'en');
  IF requested_lang NOT IN ('en', 'hi', 'kn', 'mr') THEN requested_lang := 'en'; END IF;

  INSERT INTO public.profiles (
    id, full_name, role, status, language_pref, phone, subcenter, created_at, updated_at
  ) VALUES (
    NEW.id,
    coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
    requested_role,
    CASE WHEN requested_role = 'patient' THEN 'approved' ELSE 'pending' END,
    requested_lang,
    nullif(trim(NEW.raw_user_meta_data ->> 'phone'), ''),
    coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'village'), ''), nullif(trim(NEW.raw_user_meta_data ->> 'subcenter'), ''), 'Primary Health Subcenter'),
    now(), now()
  ) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
