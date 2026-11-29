-- 1. Добавляем поле для фото
ALTER TABLE it_assets ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE it_assets ADD COLUMN IF NOT EXISTS photos JSONB DEFAULT '[]'::jsonb;
ALTER TABLE equipment_assets ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE equipment_assets ADD COLUMN IF NOT EXISTS photos JSONB DEFAULT '[]'::jsonb;

-- 2. Создаём bucket в Supabase Storage (через Dashboard):
-- Название: 'equipment-photos'
-- Public: true

-- 3. Очищаем конфликтующие RLS политики
DROP POLICY IF EXISTS "Authenticated users can view own location assets" ON it_assets;
DROP POLICY IF EXISTS "Only admins can create it_assets" ON it_assets;
DROP POLICY IF EXISTS "Only admins can delete assets" ON it_assets;
DROP POLICY IF EXISTS "Only admins can delete it_assets" ON it_assets;
DROP POLICY IF EXISTS "Only admins can modify assets" ON it_assets;
DROP POLICY IF EXISTS "Only admins to update assets" ON it_assets;
DROP POLICY IF EXISTS "Only admins to update it_assets" ON it_assets;
DROP POLICY IF EXISTS "Users can read all assets" ON it_assets;

CREATE POLICY "it_assets_select" ON it_assets
FOR SELECT TO authenticated USING (true);

CREATE POLICY "it_assets_insert" ON it_assets
FOR INSERT TO authenticated WITH CHECK (public.is_app_admin());

CREATE POLICY "it_assets_update" ON it_assets
FOR UPDATE TO authenticated USING (public.is_app_admin());

CREATE POLICY "it_assets_delete" ON it_assets
FOR DELETE TO authenticated USING (public.is_app_admin());

-- Проверка
SELECT policyname, roles FROM pg_policies WHERE tablename = 'it_assets';

-- Разрешаем клиентским ролям получать следующий ID при INSERT в таблицы с identity/serial.
GRANT USAGE, SELECT ON SEQUENCE public.it_assets_id_seq TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.equipment_assets_id_seq TO anon, authenticated;
