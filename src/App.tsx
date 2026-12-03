/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AuthProvider } from './context/AuthContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { ClubPortalPage } from './pages/ClubPortalPage';
import { AuthPage } from './pages/AuthPages';
import { MemberDashboardPage } from './pages/MemberDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import {
  VerifyCertificatePage,
  VerifyLookupPage,
  VerifyMemberPage,
} from './pages/VerifyPages';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/clubs/cyber-aegis"
                element={<ClubPortalPage forcedClubId="cyber-aegis" />}
              />
              <Route
                path="/clubs/cyber-aegis/:section"
                element={<ClubPortalPage forcedClubId="cyber-aegis" />}
              />
              <Route
                path="/clubs/ai-ds"
                element={<ClubPortalPage forcedClubId="ai-ds" />}
              />
              <Route
                path="/clubs/ai-ds/:section"
                element={<ClubPortalPage forcedClubId="ai-ds" />}
              />
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
              <Route path="/dashboard" element={<MemberDashboardPage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/verify" element={<VerifyLookupPage />} />
              <Route path="/verify/member/:token" element={<VerifyMemberPage />} />
              <Route path="/verify/certificate/:certCode" element={<VerifyCertificatePage />} />
              <Route path="*" element={<LandingPage />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
