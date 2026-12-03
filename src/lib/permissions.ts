import { ClubId, UserProfile, UserRole } from '../types/portal';

export const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'shaiknasimoon09@gmail.com';

export function isSuperAdmin(profile: UserProfile | null, authEmail?: string | null, emailVerified?: boolean): boolean {
  if (emailVerified && authEmail === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
    return true;
  }
  return profile?.role === 'SUPER_ADMIN';
}

export function canManageClub(profile: UserProfile | null, clubId: ClubId, authEmail?: string | null, emailVerified?: boolean): boolean {
  if (isSuperAdmin(profile, authEmail, emailVerified)) return true;
  if (!profile) return false;
  const managerRoles: UserRole[] = ['FACULTY_COORDINATOR', 'CLUB_PRESIDENT', 'AUTHORIZED_CLUB_LEAD'];
  if (!managerRoles.includes(profile.role)) return false;
  return profile.assignedClub === clubId || profile.assignedClub === 'both';
}

export function isSeniorClubAdmin(profile: UserProfile | null, clubId: ClubId, authEmail?: string | null, emailVerified?: boolean): boolean {
  if (isSuperAdmin(profile, authEmail, emailVerified)) return true;
  if (!profile) return false;
  const seniorRoles: UserRole[] = ['FACULTY_COORDINATOR', 'CLUB_PRESIDENT'];
  if (!seniorRoles.includes(profile.role)) return false;
  return profile.assignedClub === clubId || profile.assignedClub === 'both';
}

export function isClubPresidentUser(profile: UserProfile | null, clubId: ClubId, authEmail?: string | null, emailVerified?: boolean): boolean {
  if (isSuperAdmin(profile, authEmail, emailVerified)) return true;
  if (!profile || profile.role !== 'CLUB_PRESIDENT') return false;
  return profile.assignedClub === clubId || profile.assignedClub === 'both';
}

export function isFacultyCoordinatorUser(profile: UserProfile | null, clubId: ClubId, authEmail?: string | null, emailVerified?: boolean): boolean {
  if (isSuperAdmin(profile, authEmail, emailVerified)) return true;
  if (!profile || profile.role !== 'FACULTY_COORDINATOR') return false;
  return profile.assignedClub === clubId || profile.assignedClub === 'both';
}

export function isAnyClubManager(profile: UserProfile | null, authEmail?: string | null, emailVerified?: boolean): boolean {
  if (isSuperAdmin(profile, authEmail, emailVerified)) return true;
  if (!profile) return false;
  return ['FACULTY_COORDINATOR', 'CLUB_PRESIDENT', 'AUTHORIZED_CLUB_LEAD'].includes(profile.role);
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Admin';
    case 'FACULTY_COORDINATOR':
      return 'Faculty Coordinator';
    case 'CLUB_PRESIDENT':
      return 'Club President';
    case 'AUTHORIZED_CLUB_LEAD':
      return 'Authorized Club Lead';
    case 'STUDENT_MEMBER':
      return 'Student / Member';
    default:
      return 'Public Visitor';
  }
}

export function getClubLabel(scope: string): string {
  if (scope === 'cyber-aegis') return 'Cyber Aegis Club';
  if (scope === 'ai-ds') return 'AI & DS Club';
  if (scope === 'both') return 'Both Clubs';
  return 'Unassigned';
}
