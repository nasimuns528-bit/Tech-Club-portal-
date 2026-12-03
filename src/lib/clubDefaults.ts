import { ClubId, ClubInfo } from '../types/portal';

export const COLLEGE_NAME = 'Gouthami Institute of Technology and Management for Women';
export const COLLEGE_SHORT = 'GITAMW';
export const DEPARTMENT_NAME = 'Department of Computer Science and Engineering';

export const COLLEGE_LOGO_PATH = '/assets/aistudio/image_4f1fdf0b.png';
export const CYBER_AEGIS_LOGO_PATH = '/assets/aistudio/image_eafb445a.png';
export const HERO_IMAGE_PATH = '/assets/aistudio/image_eddf8e6b.png';
export const CYBER_BANNER_PATH = '/src/assets/images/cyber_aegis_banner_1795668013140.jpg';
export const AIDS_BANNER_PATH = '/src/assets/images/aids_club_banner_1795668014434.jpg';

export const DEFAULT_CLUBS: Record<ClubId, ClubInfo> = {
  'cyber-aegis': {
    id: 'cyber-aegis',
    name: 'Cyber Aegis Club',
    category: 'Cyber Security',
    subtitle: 'Cyber Security Club',
    tagline: 'Learn · Practice · Build · Defend',
    description:
      'Dedicated to ethical hacking, cryptography, network defense, digital forensics, and practical defensive engineering for women technologists.',
    welcomeMessage:
      'Welcome to Cyber Aegis Club at GITAMW. Explore hands-on security labs, CTF challenges, vulnerability research, and secure systems engineering.',
    logoUrl: CYBER_AEGIS_LOGO_PATH,
    collegeLogoUrl: COLLEGE_LOGO_PATH,
    mission:
      'To cultivate security-first engineering mindsets among students through structured lab exercises, ethical hacking workshops, and defensive architecture practice.',
    vision:
      'To build an empowered community of women cybersecurity practitioners capable of protecting critical digital infrastructure.',
    objectives: [
      'Conduct weekly hands-on Capture The Flag (CTF) and network defense clinics.',
      'Promote foundational mastery in cryptography, web application security, and Linux hardening.',
      'Mentor students for national cybersecurity hackathons and industry certifications.',
      'Maintain transparent technical documentation and peer-reviewed security projects.',
    ],
    facultyCoordinator: {
      name: 'To be updated by Faculty Coordinator',
      designation: 'Faculty Coordinator — Department of CSE',
      department: 'Computer Science and Engineering',
      email: '',
      photoUrl: '',
      bio: 'Faculty profile details can be updated directly from the Club Admin Console.',
    },
    clubLeadership: [],
    officeBearers: [],
    contactEmail: '',
  },
  'ai-ds': {
    id: 'ai-ds',
    name: 'AI & DS Club',
    category: 'Artificial Intelligence and Data Science',
    subtitle: 'Artificial Intelligence and Data Science Club',
    tagline: 'Imagine · Innovate · Implement',
    description:
      'Advancing applied machine learning, statistical data science, natural language processing, computer vision, and ethical AI innovation.',
    welcomeMessage:
      'Welcome to the AI & DS Club at GITAMW. Collaborate on real datasets, model engineering workshops, research reading groups, and applied AI prototypes.',
    logoUrl: '',
    collegeLogoUrl: COLLEGE_LOGO_PATH,
    mission:
      'To bridge theoretical machine learning and statistical data science with reproducible, socially responsible software prototypes.',
    vision:
      'To nurture analytical leaders and applied AI researchers from GITAMW ready to solve complex real-world problems.',
    objectives: [
      'Host practical workshops on Python data pipelines, deep learning, and model evaluation.',
      'Organize inter-collegiate datathons, Kaggle-style challenges, and paper reading circles.',
      'Guide student teams from dataset curation to deployed full-stack AI applications.',
      'Document reproducible experiments, project portfolios, and annual research reports.',
    ],
    facultyCoordinator: {
      name: 'To be updated by Faculty Coordinator',
      designation: 'Faculty Coordinator — Department of CSE',
      department: 'Computer Science and Engineering',
      email: '',
      photoUrl: '',
      bio: 'Faculty profile details can be updated directly from the Club Admin Console.',
    },
    clubLeadership: [],
    officeBearers: [],
    contactEmail: '',
  },
};

export const ANNOUNCEMENT_CATEGORIES = [
  'General Notices',
  'Club Meetings',
  'Technical Sessions',
  'Workshops',
  'Hackathons',
  'Competitions',
  'Important Instructions',
  'Registration Deadlines',
];

export const FEEDBACK_CATEGORIES = [
  'Overall Experience',
  'Club Activities',
  'Technical Sessions',
  'Events',
  'Management',
  'Suggestions',
  'Other',
];

export const GALLERY_CATEGORIES = [
  'Event Photographs',
  'Workshop Photographs',
  'Technical Sessions',
  'Hackathon Photographs',
  'Club Celebrations',
  'Guest Lectures',
  'Competition Photographs',
];

export const REPORT_CATEGORIES = [
  'Weekly Session Reports',
  'Monthly Activity Reports',
  'Event Reports',
  'Workshop Reports',
  'Annual Reports',
  'Achievement Reports',
  'Club Documentation',
];

export const CERTIFICATE_TYPES = [
  'Participation Certificate',
  'Workshop Certificate',
  'Technical Session Certificate',
  'Competition Certificate',
  'Achievement Certificate',
  'Club Membership Certificate',
  'Appreciation Certificate',
];

export const TIMELINE_CATEGORIES = [
  'Club Inauguration',
  'Leadership Appointments',
  'Technical Sessions',
  'Expert Talks',
  'Workshops',
  'Hackathons',
  'Competitions',
  'Project Launches',
  'Achievements',
  'Awards and Recognitions',
  'Important Announcements',
];

export const PERFORMANCE_CATEGORIES = [
  'Attendance and Participation',
  'Technical Presentations',
  'Quiz Participation',
  'Event Organization',
  'Project Development',
  'Hackathon Participation',
  'Technical Contributions',
  'Volunteering and Leadership',
  'Research and Documentation',
  'Task Completion',
];

export const ACHIEVEMENT_LEVELS = [
  'College',
  'University',
  'State',
  'National',
  'International',
  'Other',
] as const;

export const ACHIEVEMENT_CATEGORIES = [
  'Hackathon',
  'Competition',
  'Research Paper',
  'Certification',
  'Institutional Award',
  'CTF Challenge',
  'Innovation Award',
];

export const PROJECT_CATEGORIES = [
  'Security Tooling',
  'Network Security',
  'Cryptography',
  'Digital Forensics',
  'Machine Learning',
  'Deep Learning',
  'Natural Language Processing',
  'Computer Vision',
  'Data Engineering',
  'Full-Stack Web',
  'IoT & Embedded',
];

export const CLUB_POSITIONS = [
  'Faculty Coordinator',
  'President',
  'Vice President',
  'Secretary',
  'Technical Coordinator',
  'Treasurer',
  'Club Lead',
  'Core Member',
  'Member',
] as const;

