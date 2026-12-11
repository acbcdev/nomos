import { useSyncExternalStore } from "react";

function subscribe(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

const snapshot = () => navigator.onLine;

export function useOnline() {
  return useSyncExternalStore(subscribe, snapshot);
}
