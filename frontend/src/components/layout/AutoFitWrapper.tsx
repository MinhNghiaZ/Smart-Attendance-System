"use client";

import React, { useEffect, useRef, useState } from 'react';

interface AutoFitWrapperProps {
  children: React.ReactNode;
}

export default function AutoFitWrapper({ children }: AutoFitWrapperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current || !contentRef.current) return;
      
      // Get the container's available height
      const containerHeight = containerRef.current.clientHeight;
      
      // Temporarily remove transform to get the true unscaled height of the content
      const currentTransform = contentRef.current.style.transform;
      const currentWidth = contentRef.current.style.width;
      
      contentRef.current.style.transform = 'none';
      contentRef.current.style.width = '100%';
      
      const contentHeight = contentRef.current.scrollHeight;
      
      // Put back original styles so we don't flash
      contentRef.current.style.transform = currentTransform;
      contentRef.current.style.width = currentWidth;
      
      if (contentHeight > 0 && contentHeight > containerHeight) {
        // Calculate the ratio needed to fit the content exactly in the container
        // We subtract a small margin (e.g., 8px) so it doesn't touch the absolute edge
        const newScale = (containerHeight - 8) / contentHeight;
        setScale(newScale);
      } else {
        setScale(1);
      }
    };

    updateScale();

    // Re-calculate on resize
    const resizeObserver = new ResizeObserver(() => {
      window.requestAnimationFrame(updateScale);
    });

    if (containerRef.current) resizeObserver.observe(containerRef.current);
    if (contentRef.current) resizeObserver.observe(contentRef.current);

    return () => resizeObserver.disconnect();
  }, [children]); // Also re-calculate when children change

  return (
    <div 
      ref={containerRef} 
      className="w-full h-full overflow-hidden flex flex-col items-center justify-start"
    >
      <div 
        ref={contentRef}
        className="origin-top"
        style={{
          transform: `scale(${scale})`,
          // Inverse scale the width so it still occupies 100% of the visible container width
          width: scale < 1 ? `${(1 / scale) * 100}%` : '100%',
        }}
      >
        {children}
      </div>
    </div>
  );
}
