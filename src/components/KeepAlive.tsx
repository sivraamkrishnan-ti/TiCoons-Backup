import { ReactNode, useEffect, useRef } from 'react';

interface KeepAliveProps {
  children: ReactNode;
  id: string;
}

const cache = new Map<string, HTMLDivElement>();

export function KeepAlive({ children, id }: KeepAliveProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const cachedWrapper = cache.get(id);
    if (cachedWrapper) {
      // Clear the current wrapper first
      while (wrapper.firstChild) {
        wrapper.removeChild(wrapper.firstChild);
      }
      
      // If we have a cached version, move its children to the new wrapper
      const cachedChildren = Array.from(cachedWrapper.children);
      cachedChildren.forEach(child => {
        wrapper.appendChild(child.cloneNode(true));
      });
    }

    // Store the wrapper in cache when mounting or updating
    return () => {
      const currentWrapper = wrapperRef.current;
      if (currentWrapper && currentWrapper.children.length > 0) {
        cache.set(id, currentWrapper.cloneNode(true) as HTMLDivElement);
      }
    };
  }, [id]);

  return (
    <div 
      ref={wrapperRef} 
      data-keep-alive-id={id} 
      style={{ 
        height: '100%', 
        width: '100%',
        position: 'relative'
      }}
    >
      {children}
    </div>
  );
} 