import { useLayoutEffect, useRef } from 'react';

// Ref to the latest value, for observers and callbacks that outlive the render that created them.
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
