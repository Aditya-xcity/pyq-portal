import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Shell from './components/Shell';
import Gateway from './pages/Gateway';
import Explorer from './pages/Explorer';
import ExternalPage from './pages/ExternalPage';
import Library from './pages/Library';
import NotFound from './pages/NotFound';
import { Loading } from './components/States';

// The document viewer is only needed once a paper is opened.
const Viewer = lazy(() => import('./pages/Viewer'));

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Gateway />} />
        <Route path="/pyq" element={<Explorer />} />
        <Route
          path="/pyq/doc/:id"
          element={
            <Suspense fallback={<Loading label="Opening viewer…" />}>
              <Viewer />
            </Suspense>
          }
        />
        <Route path="/notes" element={<ExternalPage kind="notes" />} />
        <Route path="/lab-manuals" element={<ExternalPage kind="lab-manual" />} />
        <Route path="/syllabus" element={<ExternalPage kind="syllabus" />} />
        <Route path="/front-pages" element={<ExternalPage kind="front-page" />} />
        <Route path="/library" element={<Library />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Shell>
  );
}
