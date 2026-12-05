import { useCallback, useEffect, useState } from 'react';

const readPath = () => {
  if (typeof window === 'undefined') return '/';
  const raw = window.location.hash.replace(/^#/, '');
  return raw || '/';
};

export function useHashRoute() {
  const [path, setPath] = useState(readPath);

  useEffect(() => {
    const onHash = () => setPath(readPath());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((to) => {
    if (readPath() === to) {
      setPath(to);
      return;
    }
    window.location.hash = to;
  }, []);

  return [path, navigate];
}
