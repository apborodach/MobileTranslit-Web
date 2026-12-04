import React, { useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { ToastProvider } from './context/ToastContext';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { FirebaseSetupScreen } from './components/FirebaseSetupScreen';
import { AuthScreen } from './components/AuthScreen';
import { AppShell } from './components/AppShell';
import { EditorPage } from './pages/EditorPage';
import { TeamPage } from './pages/TeamPage';
import { ProfilePage } from './pages/ProfilePage';
import { GitSyncModal } from './components/GitSyncModal';
import { FileManagerModal } from './components/FileManagerModal';

const AppRoutes: React.FC = () => {
  const { firebaseReady, authLoading, currentUser } = useWorkspace();
  const [gitSyncOpen, setGitSyncOpen] = useState(false);
  const [fileManagerOpen, setFileManagerOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [bulkReplaceOpen, setBulkReplaceOpen] = useState(false);

  if (!firebaseReady) {
    return <FirebaseSetupScreen />;
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slatebg text-slate-300">
        <RefreshCw className="h-8 w-8 animate-spin text-skyaccent" />
        <p className="mt-3 text-sm font-medium">Восстановление сессии MobileTranslit...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen />;
  }

  return (
    <>
      <AppShell
        onOpenGitSync={() => setGitSyncOpen(true)}
        onOpenFileManager={() => setFileManagerOpen(true)}
      >
        <Routes>
          <Route
            path="/"
            element={
              <EditorPage
                glossaryOpen={glossaryOpen}
                setGlossaryOpen={setGlossaryOpen}
                bulkReplaceOpen={bulkReplaceOpen}
                setBulkReplaceOpen={setBulkReplaceOpen}
                onOpenGitSync={() => setGitSyncOpen(true)}
                onOpenFileManager={() => setFileManagerOpen(true)}
              />
            }
          />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>

      <GitSyncModal open={gitSyncOpen} onClose={() => setGitSyncOpen(false)} />
      <FileManagerModal open={fileManagerOpen} onClose={() => setFileManagerOpen(false)} />
    </>
  );
};

export const App: React.FC = () => {
  return (
    <HashRouter>
      <ToastProvider>
        <WorkspaceProvider>
          <AppRoutes />
        </WorkspaceProvider>
      </ToastProvider>
    </HashRouter>
  );
};

export default App;
