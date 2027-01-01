import { useEffect, useState, type ReactNode } from "react";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import { AccessPage } from "./access-page";

/** Whether someone is already working on this device. */
async function hasEntered() {
  return (await readLocalAuthorizations()).some((saved) => getLocalActiveUser(saved.businessId));
}

/**
 * Shows the entry in place of any screen while nobody has entered on this device.
 * The address stays, so entering opens the screen that was asked for.
 */
export function FrontDoor({ children }: { children: ReactNode }) {
  const [entered, setEntered] = useState<boolean>();

  useEffect(() => {
    // When the device storage cannot be read, the screen itself explains what failed.
    void hasEntered().then(setEntered, () => setEntered(true));
  }, []);

  if (entered === undefined) return null;
  return entered ? children : <AccessPage onEntered={() => setEntered(true)} />;
}
