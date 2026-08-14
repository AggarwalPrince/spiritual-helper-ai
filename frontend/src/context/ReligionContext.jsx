import { createContext, useContext, useEffect, useState } from "react";
import { applyReligionTheme, getReligion } from "../theme";
import { saveReligion, loadReligion, clearReligion } from "../utils/storage";

const ReligionContext = createContext(null);

export function ReligionProvider({ children }) {
  const [religionKey, setReligionKey] = useState(() => loadReligion());
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    applyReligionTheme(religionKey);
  }, [religionKey]);

  // Switching religion triggers a brief crossfade before the new theme
  // colors land, so the swap never feels like an abrupt color-snap.
  function selectReligion(key) {
    setIsTransitioning(true);
    saveReligion(key);
    window.setTimeout(() => {
      setReligionKey(key);
      window.setTimeout(() => setIsTransitioning(false), 420);
    }, 220);
  }

  function forgetReligion() {
    clearReligion();
    setReligionKey(null);
  }

  const religion = getReligion(religionKey);

  return (
    <ReligionContext.Provider
      value={{ religionKey, religion, selectReligion, forgetReligion, isTransitioning }}
    >
      {children}
    </ReligionContext.Provider>
  );
}

export function useReligion() {
  const ctx = useContext(ReligionContext);
  if (!ctx) throw new Error("useReligion must be used inside ReligionProvider");
  return ctx;
}
