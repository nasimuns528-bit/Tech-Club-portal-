-- GITAMW Technical Clubs Management Portal
-- Migration 002: Certificates, Projects, Achievements, Gallery & Content Approvals Extension

-- 1. Extend Certificates table
ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS file_url TEXT,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS publication_status TEXT NOT NULL DEFAULT 'published'
    CHECK (publication_status IN ('published', 'draft')),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. Extend Projects table
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS problem_statement TEXT,
  ADD COLUMN IF NOT EXISTS proposed_solution TEXT,
  ADD COLUMN IF NOT EXISTS project_leader TEXT,
  ADD COLUMN IF NOT EXISTS mentor_name TEXT,
  ADD COLUMN IF NOT EXISTS demo_video_url TEXT,
  ADD COLUMN IF NOT EXISTS report_url TEXT,
  ADD COLUMN IF NOT EXISTS report_name TEXT,
  ADD COLUMN IF NOT EXISTS review_feedback TEXT;

ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_status_check;
ALTER TABLE public.projects
  ADD CONSTRAINT projects_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'changes_requested', 'archived'));

-- 3. Extend Achievements table
ALTER TABLE public.achievements
  ADD COLUMN IF NOT EXISTS achievement_level TEXT DEFAULT 'College'
    CHECK (achievement_level IN ('College', 'University', 'State', 'National', 'International', 'Other')),
  ADD COLUMN IF NOT EXISTS image_urls JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 4. Gallery Albums & Extended Gallery Images
CREATE TABLE IF NOT EXISTS public.gallery_albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  event_name TEXT,
  event_date DATE,
  category TEXT NOT NULL,
  publication_status TEXT NOT NULL DEFAULT 'published' CHECK (publication_status IN ('published', 'draft')),
  created_by UUID REFERENCES public.users(uid),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.gallery_images
  ADD COLUMN IF NOT EXISTS album_id UUID REFERENCES public.gallery_albums(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS event_date DATE,
  ADD COLUMN IF NOT EXISTS publication_status TEXT NOT NULL DEFAULT 'published'
    CHECK (publication_status IN ('published', 'draft')),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 5. Content Approvals Log Table
CREATE TABLE IF NOT EXISTS public.content_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id TEXT NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('certificate', 'project', 'achievement', 'gallery_image')),
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('published', 'unpublished', 'approved', 'rejected', 'changes_requested', 'archived', 'revoked')),
  feedback TEXT,
  reviewed_by UUID REFERENCES public.users(uid),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.gallery_albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_approvals ENABLE ROW LEVEL SECURITY;

-- Public read only published certificates & gallery items
DROP POLICY IF EXISTS "Public read certificates" ON public.certificates;
CREATE POLICY "Public read published certificates" ON public.certificates
  FOR SELECT USING (publication_status = 'published' OR public.can_manage_club(club_id));

DROP POLICY IF EXISTS "Public read gallery" ON public.gallery_images;
CREATE POLICY "Public read published gallery" ON public.gallery_images
  FOR SELECT USING (publication_status = 'published' OR public.can_manage_club(club_id));

CREATE POLICY "Public read published gallery albums" ON public.gallery_albums
  FOR SELECT USING (publication_status = 'published' OR public.can_manage_club(club_id));

CREATE POLICY "Managers manage gallery albums" ON public.gallery_albums
  FOR ALL USING (public.can_manage_club(club_id));

CREATE POLICY "Managers read content approvals" ON public.content_approvals
  FOR SELECT USING (public.can_manage_club(club_id));

CREATE POLICY "Managers create content approvals" ON public.content_approvals
  FOR INSERT WITH CHECK (public.can_manage_club(club_id));
