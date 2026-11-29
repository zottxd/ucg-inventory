CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sam_account_name TEXT NOT NULL UNIQUE,
  upn TEXT UNIQUE,
  display_name TEXT,
  mail TEXT,
  department TEXT,
  title TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'super_admin')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_users_role_idx ON public.app_users(role);

CREATE OR REPLACE FUNCTION public.set_app_users_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS app_users_updated_at ON public.app_users;
CREATE TRIGGER app_users_updated_at BEFORE UPDATE ON public.app_users
FOR EACH ROW EXECUTE FUNCTION public.set_app_users_updated_at();

CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.app_users u
    WHERE u.role IN ('admin', 'super_admin')
      AND lower(COALESCE(u.upn, '')) = lower(COALESCE(auth.jwt() ->> 'email', auth.jwt() ->> 'upn', ''))
  );
$$;

ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS app_users_select ON public.app_users;
DROP POLICY IF EXISTS app_users_admin_update ON public.app_users;
CREATE POLICY app_users_select ON public.app_users FOR SELECT TO authenticated
USING (public.is_app_admin() OR lower(upn) = lower(COALESCE(auth.jwt() ->> 'email', auth.jwt() ->> 'upn', '')));
CREATE POLICY app_users_admin_update ON public.app_users FOR UPDATE TO authenticated
USING (public.is_app_admin()) WITH CHECK (role IN ('user', 'admin', 'super_admin'));

CREATE OR REPLACE FUNCTION public.is_app_super_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.app_users u
    WHERE u.role = 'super_admin'
      AND lower(COALESCE(u.upn, '')) = lower(COALESCE(auth.jwt() ->> 'email', auth.jwt() ->> 'upn', ''))
  );
$$;

DROP POLICY IF EXISTS app_users_admin_update ON public.app_users;
CREATE POLICY app_users_admin_update ON public.app_users FOR UPDATE TO authenticated
USING (public.is_app_super_admin()) WITH CHECK (role IN ('user', 'admin', 'super_admin'));

DROP POLICY IF EXISTS app_users_super_admin_delete ON public.app_users;
CREATE POLICY app_users_super_admin_delete ON public.app_users FOR DELETE TO authenticated
USING (public.is_app_super_admin());

-- Для уже созданной таблицы:
-- ALTER TABLE public.app_users DROP CONSTRAINT IF EXISTS app_users_role_check;
-- ALTER TABLE public.app_users ADD CONSTRAINT app_users_role_check CHECK (role IN ('user', 'admin', 'super_admin'));
