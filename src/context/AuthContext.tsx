import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { BOOTSTRAP_SUPER_ADMIN_EMAIL } from '../lib/permissions';
import { DEFAULT_CLUBS } from '../lib/clubDefaults';
import { AppNotification, ClubId, UserProfile } from '../types/portal';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (
    email: string,
    password: string,
    fullName: string,
    studentId?: string,
    department?: string,
    academicYear?: string
  ) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const ensureUserProfile = useCallback(async (user: User) => {
    const userRef = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(userRef);
      const isBootstrapAdmin =
        user.emailVerified && user.email === BOOTSTRAP_SUPER_ADMIN_EMAIL;

      if (!snap.exists()) {
        const newProfile: Record<string, unknown> = {
          uid: user.uid,
          email: user.email || '',
          fullName: user.displayName || user.email?.split('@')[0] || 'Student',
          role: isBootstrapAdmin ? 'SUPER_ADMIN' : 'STUDENT_MEMBER',
          assignedClub: isBootstrapAdmin ? 'both' : 'none',
          emailNotificationsEnabled: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (user.photoURL) {
          newProfile.photoUrl = user.photoURL;
        }
        await setDoc(userRef, newProfile);
        const createdSnap = await getDoc(userRef);
        if (createdSnap.exists()) {
          setProfile(createdSnap.data() as UserProfile);
        }
      } else {
        const existing = snap.data() as UserProfile;
        setProfile(existing);
      }

      if (isBootstrapAdmin) {
        const clubIds: ClubId[] = ['cyber-aegis', 'ai-ds'];
        for (const clubId of clubIds) {
          const clubRef = doc(db, 'clubs', clubId);
          const clubSnap = await getDoc(clubRef);
          if (!clubSnap.exists()) {
            const def = DEFAULT_CLUBS[clubId];
            await setDoc(clubRef, {
              ...def,
              updatedAt: serverTimestamp(),
              updatedBy: user.uid,
            });
          }
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await ensureUserProfile(user);
        } catch (err) {
          console.error('Profile sync error:', err);
        }
      } else {
        setProfile(null);
        setNotifications([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [ensureUserProfile]);

  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setNotifications([]);
      return;
    }
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', firebaseUser.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
            return tb - ta;
          });
        setNotifications(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser]);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleAuthProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (
    email: string,
    password: string,
    fullName: string,
    studentId?: string,
    department?: string,
    academicYear?: string
  ) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: fullName.trim() });
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification dispatch is best-effort if provider restricts
    }
    const userRef = doc(db, 'users', cred.user.uid);
    const payload: Record<string, unknown> = {
      uid: cred.user.uid,
      email: email.trim(),
      fullName: fullName.trim(),
      role: 'STUDENT_MEMBER',
      assignedClub: 'none',
      emailNotificationsEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (studentId?.trim()) payload.studentId = studentId.trim();
    if (department?.trim()) payload.department = department.trim();
    if (academicYear?.trim()) payload.academicYear = academicYear.trim();

    await setDoc(userRef, payload);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      setProfile(snap.data() as UserProfile);
    }
  };

  const requestPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setProfile(null);
    setNotifications([]);
  };

  const refreshProfile = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setFirebaseUser(auth.currentUser);
    const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
    if (snap.exists()) {
      setProfile(snap.data() as UserProfile);
    }
  };

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        notifications,
        unreadCount,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        requestPasswordReset,
        resendVerification,
        signOut,
        refreshProfile,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
